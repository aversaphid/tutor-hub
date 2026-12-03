import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { z } from "zod";

export const dynamic = "force-dynamic";

let schemaEnsured = false;
async function ensureCurriculumSchema() {
  if (schemaEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CurriculumItem" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "studentId" TEXT NOT NULL,
        "topic" TEXT NOT NULL,
        "category" TEXT,
        "status" TEXT NOT NULL DEFAULT 'NOT_STARTED',
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "notes" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "CurriculumItem_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
    `);
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "CurriculumItem_studentId_sortOrder_idx" ON "CurriculumItem"("studentId", "sortOrder");`
    );
    const cols = (await prisma.$queryRawUnsafe(`PRAGMA table_info("User");`)) as Array<{ name: string }>;
    if (!cols.some((c) => c.name === "showCurriculumToStudent")) {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "User" ADD COLUMN "showCurriculumToStudent" BOOLEAN NOT NULL DEFAULT false;`
      );
    }
    schemaEnsured = true;
  } catch (err) {
    console.warn("[Curriculum] Schema ensure notice:", err);
  }
}

const VALID_STATUSES = [
  "NOT_STARTED",
  "NOT_COVERED",
  "NOVICE",
  "PRACTISED",
  "MASTERED",
] as const;

const CreateItemSchema = z.object({
  studentId: z.string().min(1),
  topic: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().max(100).optional().nullable(),
  status: z.enum(VALID_STATUSES).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  topics: z
    .array(
      z.object({
        topic: z.string().trim().min(1).max(200),
        category: z.string().trim().max(100).optional().nullable(),
        status: z.enum(VALID_STATUSES).optional(),
      })
    )
    .optional(),
});

const PatchSchema = z.object({
  studentId: z.string().min(1).optional(),
  showCurriculumToStudent: z.boolean().optional(),
  id: z.string().min(1).optional(),
  topic: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().max(100).optional().nullable(),
  status: z.enum(VALID_STATUSES).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

async function authorizeStaffForStudent(
  user: { id: string; role: string },
  studentId: string
): Promise<{ ok: boolean; status?: number; error?: string }> {
  if (user.role === "HEAD_TUTOR") {
    return { ok: true };
  }
  if (user.role !== "TUTOR") {
    return { ok: false, status: 403, error: "Forbidden." };
  }

  const student = await prisma.user.findUnique({
    where: { id: studentId },
    select: { id: true, assignedTutorId: true },
  });
  if (!student) {
    return { ok: false, status: 404, error: "Student not found." };
  }

  if (student.assignedTutorId === user.id) {
    return { ok: true };
  }

  const hasTaught = await prisma.session.findFirst({
    where: { tuteeId: studentId, tutorId: user.id },
    select: { id: true },
  });

  if (!hasTaught) {
    return { ok: false, status: 403, error: "Forbidden. You are not assigned to this student." };
  }

  return { ok: true };
}

export async function GET(request: Request) {
  try {
    await ensureCurriculumSchema();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const studentIdParam = searchParams.get("studentId");

    const targetStudentId =
      user.role === "TUTEE" ? user.id : studentIdParam;

    if (!targetStudentId) {
      return NextResponse.json(
        { error: "studentId query parameter is required." },
        { status: 400 }
      );
    }

    if (user.role !== "TUTEE") {
      const authz = await authorizeStaffForStudent(user, targetStudentId);
      if (!authz.ok) {
        return NextResponse.json({ error: authz.error }, { status: authz.status || 403 });
      }
    }

    const student = await prisma.user.findUnique({
      where: { id: targetStudentId },
      select: {
        id: true,
        name: true,
        showCurriculumToStudent: true,
      },
    });

    if (!student) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    if (user.role === "TUTEE" && !student.showCurriculumToStudent) {
      return NextResponse.json({
        student: { id: student.id, name: student.name, showCurriculumToStudent: false },
        hidden: true,
        items: [],
      });
    }

    const items = await prisma.curriculumItem.findMany({
      where: { studentId: targetStudentId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({
      student,
      hidden: false,
      items,
    });
  } catch (err) {
    console.error("GET /api/curriculum error:", err);
    return NextResponse.json({ error: "Failed to fetch curriculum checklist." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureCurriculumSchema();
    const user = await getCurrentUser();
    if (!user || (user.role !== "TUTOR" && user.role !== "HEAD_TUTOR")) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = await request.json();
    const parsed = CreateItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Validation error." },
        { status: 400 }
      );
    }

    const { studentId, topic, category, status, notes, topics } = parsed.data;
    const authz = await authorizeStaffForStudent(user, studentId);
    if (!authz.ok) {
      return NextResponse.json({ error: authz.error }, { status: authz.status || 403 });
    }

    const existingCount = await prisma.curriculumItem.count({
      where: { studentId },
    });

    if (topics && topics.length > 0) {
      const created = await prisma.$transaction(
        topics.map((t, idx) =>
          prisma.curriculumItem.create({
            data: {
              studentId,
              topic: t.topic,
              category: t.category || null,
              status: t.status || "NOT_STARTED",
              sortOrder: existingCount + idx,
            },
          })
        )
      );
      return NextResponse.json({ success: true, items: created }, { status: 201 });
    }

    if (!topic) {
      return NextResponse.json({ error: "Topic name is required." }, { status: 400 });
    }

    const item = await prisma.curriculumItem.create({
      data: {
        studentId,
        topic,
        category: category || null,
        status: status || "NOT_STARTED",
        notes: notes || null,
        sortOrder: existingCount,
      },
    });

    return NextResponse.json({ success: true, item }, { status: 201 });
  } catch (err) {
    console.error("POST /api/curriculum error:", err);
    return NextResponse.json({ error: "Failed to add curriculum topic." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    await ensureCurriculumSchema();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = await request.json();
    const parsed = PatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Validation error." },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // 1. Toggle student visibility (staff only)
    if (data.studentId && typeof data.showCurriculumToStudent === "boolean") {
      if (user.role !== "TUTOR" && user.role !== "HEAD_TUTOR") {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
      const authz = await authorizeStaffForStudent(user, data.studentId);
      if (!authz.ok) {
        return NextResponse.json({ error: authz.error }, { status: authz.status || 403 });
      }

      const updatedStudent = await prisma.user.update({
        where: { id: data.studentId },
        data: { showCurriculumToStudent: data.showCurriculumToStudent },
        select: { id: true, name: true, showCurriculumToStudent: true },
      });

      return NextResponse.json({ success: true, student: updatedStudent });
    }

    // 2. Update checklist item
    if (!data.id) {
      return NextResponse.json({ error: "Item id is required." }, { status: 400 });
    }

    const existing = await prisma.curriculumItem.findUnique({
      where: { id: data.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Topic item not found." }, { status: 404 });
    }

    // Students may only update the status of their own visible topics
    if (user.role === "TUTEE") {
      if (existing.studentId !== user.id) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
      const studentRecord = await prisma.user.findUnique({
        where: { id: user.id },
        select: { showCurriculumToStudent: true },
      });
      if (!studentRecord?.showCurriculumToStudent) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
      if (
        !data.status ||
        data.topic !== undefined ||
        data.category !== undefined ||
        data.notes !== undefined
      ) {
        return NextResponse.json(
          { error: "Students can only update topic confidence level." },
          { status: 403 }
        );
      }

      const updated = await prisma.curriculumItem.update({
        where: { id: data.id },
        data: { status: data.status },
      });
      return NextResponse.json({ success: true, item: updated });
    }

    if (user.role !== "TUTOR" && user.role !== "HEAD_TUTOR") {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const authz = await authorizeStaffForStudent(user, existing.studentId);
    if (!authz.ok) {
      return NextResponse.json({ error: authz.error }, { status: authz.status || 403 });
    }

    const updated = await prisma.curriculumItem.update({
      where: { id: data.id },
      data: {
        ...(data.topic !== undefined ? { topic: data.topic } : {}),
        ...(data.category !== undefined ? { category: data.category || null } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.notes !== undefined ? { notes: data.notes || null } : {}),
      },
    });

    return NextResponse.json({ success: true, item: updated });
  } catch (err) {
    console.error("PATCH /api/curriculum error:", err);
    return NextResponse.json({ error: "Failed to update curriculum item." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== "TUTOR" && user.role !== "HEAD_TUTOR")) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Item id is required." }, { status: 400 });
    }

    const existing = await prisma.curriculumItem.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Topic item not found." }, { status: 404 });
    }

    const authz = await authorizeStaffForStudent(user, existing.studentId);
    if (!authz.ok) {
      return NextResponse.json({ error: authz.error }, { status: authz.status || 403 });
    }

    await prisma.curriculumItem.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/curriculum error:", err);
    return NextResponse.json({ error: "Failed to delete curriculum item." }, { status: 500 });
  }
}
