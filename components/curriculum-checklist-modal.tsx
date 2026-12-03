"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  ListChecks,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  Circle,
  Loader2,
  Search,
  Sparkles,
  BookOpen,
  MinusCircle,
  Compass,
} from "lucide-react";
import {
  CurriculumLevel,
  ExamBoard,
  CURRICULUM_LEVEL_LABELS,
  EXAM_BOARD_LABELS,
  getPresetTopics,
} from "@/lib/curriculum-presets";

export type CurriculumStatus =
  | "NOT_STARTED"
  | "NOT_COVERED"
  | "NOVICE"
  | "PRACTISED"
  | "MASTERED";

export interface CurriculumItem {
  id: string;
  studentId: string;
  topic: string;
  category: string | null;
  status: CurriculumStatus;
  sortOrder: number;
  notes: string | null;
}

interface CurriculumChecklistModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: { id: string; name: string } | null;
  readOnly?: boolean;
  allowStatusUpdate?: boolean;
  onSelectTopicForNotes?: (topic: string) => void;
}

const STATUS_META: Record<
  CurriculumStatus,
  {
    label: string;
    next: CurriculumStatus;
    badgeClass: string;
    icon: React.ReactNode;
  }
> = {
  NOT_STARTED: {
    label: "Not Started",
    next: "NOT_COVERED",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700",
    icon: <Circle className="w-3.5 h-3.5 text-slate-400" />,
  },
  NOT_COVERED: {
    label: "Not Covered",
    next: "NOVICE",
    badgeClass:
      "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/60",
    icon: <MinusCircle className="w-3.5 h-3.5 text-rose-500" />,
  },
  NOVICE: {
    label: "Novice",
    next: "PRACTISED",
    badgeClass:
      "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60",
    icon: <Compass className="w-3.5 h-3.5 text-amber-500" />,
  },
  PRACTISED: {
    label: "Practised",
    next: "MASTERED",
    badgeClass:
      "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60",
    icon: <Clock className="w-3.5 h-3.5 text-sky-500" />,
  },
  MASTERED: {
    label: "Mastered",
    next: "NOT_STARTED",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60",
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />,
  },
};

const ALL_STATUSES: CurriculumStatus[] = [
  "NOT_STARTED",
  "NOT_COVERED",
  "NOVICE",
  "PRACTISED",
  "MASTERED",
];

export default function CurriculumChecklistModal({
  isOpen,
  onClose,
  student,
  readOnly = false,
  allowStatusUpdate = false,
  onSelectTopicForNotes,
}: CurriculumChecklistModalProps) {
  const canUpdateStatus = !readOnly || allowStatusUpdate;
  const [items, setItems] = useState<CurriculumItem[]>([]);
  const [showToStudent, setShowToStudent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CurriculumStatus | "ALL">("ALL");

  // Add single / bulk / preset state
  const [newTopic, setNewTopic] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [addMode, setAddMode] = useState<"preset" | "single" | "bulk">("preset");
  const [presetLevel, setPresetLevel] = useState<CurriculumLevel>("GCSE_HIGHER");
  const [presetBoard, setPresetBoard] = useState<ExamBoard>("EDEXCEL");
  const [bulkText, setBulkText] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [togglingVisibility, setTogglingVisibility] = useState(false);

  useEffect(() => {
    if (!isOpen || !student?.id) return;
    let active = true;
    setLoading(true);
    setError("");
    fetch(`/api/curriculum?studentId=${encodeURIComponent(student.id)}`)
      .then(async (res) => {
        if (!res.ok) {
          const d = await res.json().catch(() => null);
          throw new Error(d?.error || "Failed to load checklist");
        }
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setItems(data.items || []);
        setShowToStudent(Boolean(data.student?.showCurriculumToStudent));
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Could not load curriculum checklist.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, student?.id]);

  const stats = useMemo(() => {
    const total = items.length;
    const mastered = items.filter((i) => i.status === "MASTERED").length;
    const practised = items.filter((i) => i.status === "PRACTISED").length;
    const novice = items.filter((i) => i.status === "NOVICE").length;
    const notCovered = items.filter((i) => i.status === "NOT_COVERED").length;
    const notStarted = total - mastered - practised - novice - notCovered;
    const pct =
      total > 0
        ? Math.round(((mastered + practised * 0.5 + novice * 0.25) / total) * 100)
        : 0;
    return { total, mastered, practised, novice, notCovered, notStarted, pct };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.topic.toLowerCase().includes(q) ||
        (item.category || "").toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, statusFilter]);

  const handleToggleVisibility = async () => {
    if (readOnly || !student?.id || togglingVisibility) return;
    const next = !showToStudent;
    setTogglingVisibility(true);
    setShowToStudent(next);
    try {
      const res = await fetch("/api/curriculum", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id, showCurriculumToStudent: next }),
      });
      if (!res.ok) {
        setShowToStudent(!next);
      }
    } catch {
      setShowToStudent(!next);
    } finally {
      setTogglingVisibility(false);
    }
  };

  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !student?.id || !newTopic.trim() || isAdding) return;
    setIsAdding(true);
    setError("");
    try {
      const res = await fetch("/api/curriculum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.id,
          topic: newTopic.trim(),
          category: newCategory.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to add topic");
      if (data.item) setItems((prev) => [...prev, data.item]);
      setNewTopic("");
    } catch (err: any) {
      setError(err?.message || "Failed to add topic");
    } finally {
      setIsAdding(false);
    }
  };

  const handleBulkAdd = async () => {
    if (readOnly || !student?.id || !bulkText.trim() || isAdding) return;
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setIsAdding(true);
    setError("");
    try {
      const topics = lines.map((line) => {
        const colonIdx = line.indexOf(":");
        if (colonIdx > 0 && colonIdx < 30) {
          return {
            category: line.slice(0, colonIdx).trim(),
            topic: line.slice(colonIdx + 1).trim(),
          };
        }
        return {
          category: newCategory.trim() || null,
          topic: line,
        };
      }).filter((t) => t.topic.length > 0);

      const res = await fetch("/api/curriculum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id, topics }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to add topics");
      if (Array.isArray(data.items)) {
        setItems((prev) => [...prev, ...data.items]);
      }
      setBulkText("");
      setAddMode("single");
    } catch (err: any) {
      setError(err?.message || "Failed to add topics");
    } finally {
      setIsAdding(false);
    }
  };

  const handleLoadPreset = async () => {
    if (readOnly || !student?.id || isAdding) return;
    const presetList = getPresetTopics(presetLevel, presetBoard);
    const existingSet = new Set(items.map((i) => i.topic.trim().toLowerCase()));
    const toAdd = presetList.filter((p) => !existingSet.has(p.topic.trim().toLowerCase()));

    if (toAdd.length === 0) {
      setError("All topics from this preset are already in this student's checklist.");
      return;
    }

    setIsAdding(true);
    setError("");
    try {
      const res = await fetch("/api/curriculum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id, topics: toAdd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to load preset topics");
      if (Array.isArray(data.items)) {
        setItems((prev) => [...prev, ...data.items]);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load preset topics");
    } finally {
      setIsAdding(false);
    }
  };

  const handleChangeStatus = async (item: CurriculumItem, nextStatus: CurriculumStatus) => {
    if (!canUpdateStatus || nextStatus === item.status) return;
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: nextStatus } : i))
    );
    try {
      const res = await fetch("/api/curriculum", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: nextStatus }),
      });
      if (!res.ok) {
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, status: item.status } : i))
        );
      }
    } catch {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, status: item.status } : i))
      );
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (readOnly) return;
    const prevItems = items;
    setItems((prev) => prev.filter((i) => i.id !== id));
    try {
      const res = await fetch(`/api/curriculum?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) setItems(prevItems);
    } catch {
      setItems(prevItems);
    }
  };

  if (!isOpen || !student) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-7 space-y-4 relative max-h-[90vh] flex flex-col"
      >
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          title="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="space-y-1.5 pr-8">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" />
              <span>Topic Checklist</span>
            </span>

            {!readOnly && (
              <button
                type="button"
                onClick={handleToggleVisibility}
                disabled={togglingVisibility}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showToStudent
                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
                title="Toggle whether this student/parent can view this checklist in their portal"
              >
                {showToStudent ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{showToStudent ? "Visible to Student" : "Hidden from Student"}</span>
              </button>
            )}
          </div>
          <h3 className="text-xl font-extrabold text-slate-800 dark:text-slate-100">
            {student.name}&apos;s Curriculum Progress
          </h3>
          {stats.total > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex-wrap gap-1">
                <span>
                  {stats.mastered} Mastered &bull; {stats.practised} Practised &bull; {stats.novice} Novice &bull; {stats.notCovered} Not Covered &bull; {stats.notStarted} Not Started
                </span>
                <span className="text-indigo-600 dark:text-indigo-400 font-bold">{stats.pct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                <div
                  className="bg-emerald-500 transition-all duration-300"
                  style={{ width: `${(stats.mastered / stats.total) * 100}%` }}
                />
                <div
                  className="bg-sky-400 transition-all duration-300"
                  style={{ width: `${(stats.practised / stats.total) * 100}%` }}
                />
                <div
                  className="bg-amber-400 transition-all duration-300"
                  style={{ width: `${(stats.novice / stats.total) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Add Topics Form (Tutor/Admin only) */}
        {!readOnly && (
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAddMode("preset")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                    addMode === "preset"
                      ? "bg-indigo-600 text-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Load Preset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode("single")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    addMode === "single"
                      ? "bg-[#48A5EE] text-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  + Custom Topic
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode("bulk")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    addMode === "bulk"
                      ? "bg-[#48A5EE] text-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  Bulk Paste
                </button>
              </div>
            </div>

            {addMode === "preset" ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={presetLevel}
                  onChange={(e) => setPresetLevel(e.target.value as CurriculumLevel)}
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  {(Object.keys(CURRICULUM_LEVEL_LABELS) as CurriculumLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {CURRICULUM_LEVEL_LABELS[lvl]}
                    </option>
                  ))}
                </select>

                {presetLevel !== "KS3" && (
                  <select
                    value={presetBoard}
                    onChange={(e) => setPresetBoard(e.target.value as ExamBoard)}
                    className="sm:w-36 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    {(Object.keys(EXAM_BOARD_LABELS) as ExamBoard[])
                      .filter((b) => presetLevel.startsWith("ALEVEL") || b !== "OCR_MEI")
                      .map((b) => (
                        <option key={b} value={b}>
                          {EXAM_BOARD_LABELS[b]}
                        </option>
                      ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={handleLoadPreset}
                  disabled={isAdding}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {isAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Load ({getPresetTopics(presetLevel, presetBoard).length})</span>
                </button>
              </div>
            ) : addMode === "bulk" ? (
              <div className="space-y-2">
                <textarea
                  rows={4}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={"Algebra: Quadratic Equations\nAlgebra: Simultaneous Equations\nGeometry: Circle Theorems"}
                  className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="Default category (optional)"
                    className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                  />
                  <button
                    type="button"
                    onClick={handleBulkAdd}
                    disabled={isAdding || !bulkText.trim()}
                    className="px-3.5 py-1.5 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                  >
                    {isAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>Add All</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAddSingle} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Category (optional)"
                  className="sm:w-36 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
                <input
                  type="text"
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="e.g. Completing the Square"
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
                <button
                  type="submit"
                  disabled={isAdding || !newTopic.trim()}
                  className="px-3.5 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {isAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Add</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* Filter Bar */}
        {items.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter topics..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
              />
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {(["ALL", ...ALL_STATUSES] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    statusFilter === st
                      ? "bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {st === "ALL" ? "All" : STATUS_META[st].label}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>
        )}

        {/* Topic List */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[160px]">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-xs text-slate-500 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#48A5EE]" />
              <span>Loading topics...</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-400">
              {items.length === 0
                ? readOnly
                  ? "No curriculum topics added yet."
                  : "No topics added yet. Add custom topics above to start tracking progress."
                : "No topics match your current filter."}
            </div>
          ) : (
            filteredItems.map((item) => {
              const meta = STATUS_META[item.status] || STATUS_META.NOT_STARTED;
              return (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {item.category && (
                        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                          {item.category}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {item.topic}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {onSelectTopicForNotes && (
                      <button
                        type="button"
                        onClick={() => onSelectTopicForNotes(item.topic)}
                        className="px-2 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Add topic to lesson notes"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Add to Notes</span>
                      </button>
                    )}

                    {!canUpdateStatus ? (
                      <span
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 ${meta.badgeClass}`}
                      >
                        {meta.icon}
                        <span>{meta.label}</span>
                      </span>
                    ) : (
                      <div
                        className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors ${meta.badgeClass}`}
                      >
                        {meta.icon}
                        <select
                          value={item.status}
                          onChange={(e) =>
                            handleChangeStatus(item, e.target.value as CurriculumStatus)
                          }
                          aria-label={`Status for ${item.topic}`}
                          className="bg-transparent text-[11px] font-bold focus:outline-none cursor-pointer pr-0.5"
                        >
                          {ALL_STATUSES.map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                            >
                              {STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        title="Remove topic"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
