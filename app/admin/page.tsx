"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import ChangePasswordModal from "@/components/change-password-modal";
import AddToCalendar from "@/components/add-to-calendar";
import { exportSessionsToCSV } from "@/lib/csv-export";
import { downloadMultiEventICS, getCanonicalPortalUrl, CalendarEvent } from "@/lib/calendar";
import { parseEmailList } from "@/lib/email-utils";
import FormulaSheetModal from "@/components/formula-sheet-modal";
import EmailTemplateModal from "@/components/email-template-modal";
import LessonCountdownBadge from "@/components/lesson-countdown-badge";
import {
  Calendar,
  Users,
  Key,
  Copy,
  Check,
  AlertTriangle,
  Clock,
  History,
  Lock,
  UserPlus,
  CalendarPlus,
  Play,
  Video,
  Save,
  CheckCircle2,
  Sparkles,
  UserCheck,
  ShieldCheck,
  RefreshCw,
  Search,
  Filter,
  ArrowUpDown,
  Star,
  DollarSign,
  Archive,
  BookOpen,
  Trash2,
  Bell,
  Settings,
  Download,
  Repeat,
  Calculator,
  X,
  CalendarClock,
  XCircle,
  ChevronDown,
  GraduationCap,
  Edit3,
  HardDrive,
  Database,
  UploadCloud,
  TrendingUp,
  FileJson,
  Info,
  RotateCcw,
  FastForward,
  ShieldAlert,
  Unlock,
  Loader2,
  HelpCircle,
  FileText,
  Mail,
  Phone,
  ExternalLink,
} from "lucide-react";
import dynamic from "next/dynamic";
import RescheduleModal from "@/components/reschedule-modal";
import CancelLessonModal from "@/components/cancel-lesson-modal";
import DelayReasonModal from "@/components/delay-reason-modal";
import DelayDropdownMenu from "@/components/delay-dropdown-menu";
import SessionAuditModal from "@/components/session-audit-modal";
import CalendarSubscriptionModal from "@/components/calendar-subscription-modal";

// Dynamic imports for secondary heavy modals & tabs to keep initial page bundle lean
const SharedResourcesHub = dynamic(() => import("@/components/shared-resources-hub"), { ssr: false });
const CasioCalculatorModal = dynamic(() => import("@/components/casio-calculator-modal"), { ssr: false });
const UserWeeklyCalendarModal = dynamic(() => import("@/components/user-weekly-calendar-modal"), { ssr: false });
const FindOpenSlotModal = dynamic(() => import("@/components/find-open-slot-modal"), { ssr: false });
const RevenueAnalyticsHub = dynamic(() => import("@/components/revenue-analytics-hub"), { ssr: false });
import { playSessionStartChime, playDelayAlertChime } from "@/lib/audio-cues";
import { formatTutorName, formatCurrency, TIME_OPTIONS_5MIN, addMinutesToTime } from "@/lib/format";
import { addDaysPreservingWallClock, getZonedParts } from "@/lib/timezone";
import TimeSelect from "@/components/time-select";
import StudentCombobox from "@/components/student-combobox";
import { useRouter } from "next/navigation";
import { resolveActiveSession } from "@/lib/session-utils";
import { useOnlinePresence } from "@/hooks/use-presence";
import OnlineBadge from "@/components/online-badge";

import {
  BillingDurationMode,
  DEFAULT_BILLING_DURATION_MODE,
  calculateSessionAmounts,
  getSessionStudentPay,
  getSessionTutorPay,
} from "@/lib/billing";

export default function AdminPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const { isOnline, handlePresenceEvent } = useOnlinePresence(currentUser?.id);
  const [activeTab, setActiveTab] = useState<"lessons" | "students" | "tutors" | "resources" | "audit" | "settings" | "analytics">("lessons");

  const [sessions, setSessions] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [tutors, setTutors] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditLogsLoaded, setAuditLogsLoaded] = useState(false);
  const [isFetchingAuditLogs, setIsFetchingAuditLogs] = useState(false);
  const [loading, setLoading] = useState(true);

  // Active-only users for selection combo lists
  const activeStudents = useMemo(() => students.filter((s) => s.active !== false), [students]);
  const activeTutors = useMemo(() => tutors.filter((t) => t.active !== false), [tutors]);

  // System Settings state
  const [subwaySurfersEnabled, setSubwaySurfersEnabled] = useState(false);
  const [billingDurationMode, setBillingDurationMode] = useState<BillingDurationMode>(DEFAULT_BILLING_DURATION_MODE);
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState("");
  const [isCalendarSubOpen, setIsCalendarSubOpen] = useState(false);
  const [storageUsage, setStorageUsage] = useState<{
    usedBytes: number;
    maxBytes: number;
    availableBytes: number;
    usedPercent: number;
    fileCount: number;
    formattedUsed: string;
    formattedMax: string;
    formattedAvailable: string;
    isEmergencyThresholdReached: boolean;
    emergencyThresholdBytes: number;
    emergencyThresholdPercent: number;
  } | null>(null);
  const [isCleaningStorage, setIsCleaningStorage] = useState(false);
  const [storageCleanMessage, setStorageCleanMessage] = useState("");

  // Search, filter, and sort state for lessons
  const [lessonSearchTerm, setLessonSearchTerm] = useState("");
  const [lessonTutorFilter, setLessonTutorFilter] = useState("ALL");
  const [lessonStudentFilter, setLessonStudentFilter] = useState("ALL");
  const [lessonDateRange, setLessonDateRange] = useState<"ALL" | "TODAY" | "THIS_WEEK" | "THIS_MONTH">("ALL");
  const [lessonSortBy, setLessonSortBy] = useState<"soonest" | "newest" | "oldest" | "student" | "tutor" | "rating">("soonest");

  // Search, filter, and sort state for Students directory
  const [studentSearchTerm, setStudentSearchTerm] = useState("");
  const [studentTutorFilter, setStudentTutorFilter] = useState("ALL");
  const [studentLessonFilter, setStudentLessonFilter] = useState<"ALL" | "HAS_UPCOMING" | "NO_UPCOMING">("ALL");
  const [studentStatusFilter, setStudentStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE" | "FLAGGED" | "PIN_LOCKED">("ALL");
  const [studentSortBy, setStudentSortBy] = useState<"name_asc" | "name_desc" | "tutor" | "newest">("name_asc");
  const [unlockingStudentId, setUnlockingStudentId] = useState<string | null>(null);
  const [pinResetSuccessMessage, setPinResetSuccessMessage] = useState("");

  // Email Template Modal
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailModalStudent, setEmailModalStudent] = useState<any>(null);
  const [emailModalInitialEmail, setEmailModalInitialEmail] = useState<string | null>(null);
  const [emailModalSelectAll, setEmailModalSelectAll] = useState(false);
  const [emailModalTeamsUrl, setEmailModalTeamsUrl] = useState("");
  const [emailModalTutorName, setEmailModalTutorName] = useState("");

  const handleOpenEmailModal = (
    student: any,
    initialEmail?: string | null,
    selectAll: boolean = false
  ) => {
    if (!student) return;
    setEmailModalStudent(student);
    setEmailModalInitialEmail(initialEmail || null);
    setEmailModalSelectAll(selectAll);

    const assignedTutor = tutors.find((t: any) => t.id === student.assignedTutorId);
    const tutorName = assignedTutor?.name || currentUser?.name || "Your Tutor";
    setEmailModalTutorName(tutorName);

    let teamsUrl = "";
    const candidateSession =
      sessions.find(
        (s: any) =>
          (s.tuteeId === student.id || s.tutee?.id === student.id) &&
          s.teamsMeetingUrl?.trim() &&
          (s.status === "IN_PROGRESS" || s.status === "SCHEDULED" || s.status === "DELAYED")
      ) ||
      sessions.find(
        (s: any) =>
          (s.tuteeId === student.id || s.tutee?.id === student.id) &&
          s.teamsMeetingUrl?.trim()
      );

    if (candidateSession?.teamsMeetingUrl) {
      teamsUrl = candidateSession.teamsMeetingUrl.trim();
    } else if (teamsUrlInput.trim()) {
      teamsUrl = teamsUrlInput.trim();
    } else {
      const anyTeams = sessions.find((s: any) => s.teamsMeetingUrl?.trim())?.teamsMeetingUrl;
      if (anyTeams) {
        teamsUrl = anyTeams.trim();
      } else {
        try {
          teamsUrl = (localStorage.getItem("tutor_default_teams_url") || "").trim();
        } catch {}
      }
    }

    setEmailModalTeamsUrl(teamsUrl);
    setIsEmailModalOpen(true);
  };

  // Search, filter, and sort state for Tutors directory
  const [tutorSearchTerm, setTutorSearchTerm] = useState("");
  const [tutorStudentFilter, setTutorStudentFilter] = useState("ALL");
  const [tutorRoleFilter, setTutorRoleFilter] = useState<"ALL" | "HEAD_TUTOR" | "TUTOR">("ALL");
  const [tutorSortBy, setTutorSortBy] = useState<"name_asc" | "name_desc" | "students_count" | "newest">("name_asc");

  // Live / Next Lesson Quick Controls (strictly scoped to Admin's own lessons)
  const [activeLesson, setActiveLesson] = useState<any>(null);
  const [teamsUrlInput, setTeamsUrlInput] = useState("");
  const [isUpdatingTeams, setIsUpdatingTeams] = useState(false);
  const [teamsSuccess, setTeamsSuccess] = useState("");
  const [nextTeamsUrlInput, setNextTeamsUrlInput] = useState("");
  const [isUpdatingNextTeams, setIsUpdatingNextTeams] = useState(false);
  const [nextTeamsSuccess, setNextTeamsSuccess] = useState("");
  const [studentScopeTab, setStudentScopeTab] = useState<"my" | "all">("my");
  const [actionMessage, setActionMessage] = useState("");

  // New Lesson Modal State (NO lesson topic input!)
  const [isNewLessonOpen, setIsNewLessonOpen] = useState(false);
  const [selectedTutorId, setSelectedTutorId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [lessonDate, setLessonDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [lessonStartTime, setLessonStartTime] = useState("10:00");
  const [lessonEndTime, setLessonEndTime] = useState("11:00");
  const [teamsUrl, setTeamsUrl] = useState("");
  const [newLessonUnlockMinutes, setNewLessonUnlockMinutes] = useState<number>(5);
  const [notes, setNotes] = useState("");
  const [newLessonAdminReminder, setNewLessonAdminReminder] = useState("");
  const [conflictError, setConflictError] = useState("");
  const [allowLessonOverlap, setAllowLessonOverlap] = useState(false);
  const [isSubmittingLesson, setIsSubmittingLesson] = useState(false);
  const [isRepeating, setIsRepeating] = useState(false);
  const [repeatWeeks, setRepeatWeeks] = useState(4);
  const [repeatIntervalWeeks, setRepeatIntervalWeeks] = useState(1);

  // Edit Admin Personal Reminder Modal State
  const [reminderModalSession, setReminderModalSession] = useState<any>(null);
  const [editReminderText, setEditReminderText] = useState("");
  const [isSavingReminder, setIsSavingReminder] = useState(false);

  // Edit Student/Tutor Lesson Notes Modal State
  const [notesModalSession, setNotesModalSession] = useState<any>(null);
  const [editNotesText, setEditNotesText] = useState("");
  const [isSavingNotes, setIsSavingNotes] = useState(false);

  // Cycling Magic Link State
  const [cyclingStudentId, setCyclingStudentId] = useState<string | null>(null);

  // Delay Reason Modal
  const [delayModal, setDelayModal] = useState<{
    isOpen: boolean;
    minutes: number;
    sessionId?: string;
    studentName?: string;
  }>({
    isOpen: false,
    minutes: 10,
  });
  const [isSubmittingDelay, setIsSubmittingDelay] = useState(false);

  // New User Modal State (Student or Tutor)
  const [isNewUserOpen, setIsNewUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserParentEmail, setNewUserParentEmail] = useState("");
  const [newUserParentPhone, setNewUserParentPhone] = useState("");
  const [newUserRole, setNewUserRole] = useState<"TUTOR" | "TUTEE">("TUTEE");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserPin, setNewUserPin] = useState("");
  const [newUserAssignedTutorId, setNewUserAssignedTutorId] = useState("");
  const [newUserStudentPay, setNewUserStudentPay] = useState("");
  const [newUserTutorPay, setNewUserTutorPay] = useState("");
  const [userError, setUserError] = useState("");
  const [isSubmittingUser, setIsSubmittingUser] = useState(false);

  // Edit Student Modal State
  const [isEditStudentOpen, setIsEditStudentOpen] = useState(false);
  const [editStudentTarget, setEditStudentTarget] = useState<any>(null);
  const [editStudentName, setEditStudentName] = useState("");
  const [editStudentParentEmail, setEditStudentParentEmail] = useState("");
  const [editStudentParentPhone, setEditStudentParentPhone] = useState("");
  const [editStudentAssignedTutorId, setEditStudentAssignedTutorId] = useState("");
  const [editStudentStudentPay, setEditStudentStudentPay] = useState("");
  const [editStudentTutorPay, setEditStudentTutorPay] = useState("");
  const [editStudentPin, setEditStudentPin] = useState("");
  const [editStudentActive, setEditStudentActive] = useState(true);
  const [isSubmittingEditStudent, setIsSubmittingEditStudent] = useState(false);
  const [editStudentError, setEditStudentError] = useState("");

  // Weekly Calendar Modal State
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [calendarModalUser, setCalendarModalUser] = useState<any>(null);

  // Helper to format a local Date into YYYY-MM-DD avoiding UTC offset shifts
  const formatLocalDate = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  // Batch Archive by Date Range State
  const [isBatchArchiveOpen, setIsBatchArchiveOpen] = useState(false);
  const [batchArchiveStartDate, setBatchArchiveStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [batchArchiveEndDate, setBatchArchiveEndDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [isBatchArchiving, setIsBatchArchiving] = useState(false);
  const [batchArchiveMessage, setBatchArchiveMessage] = useState("");

  // Reassign Tutor Modal State
  const [reassignModalStudent, setReassignModalStudent] = useState<any>(null);
  const [newAssignedTutorId, setNewAssignedTutorId] = useState("");
  const [isReassigning, setIsReassigning] = useState(false);

  // Password Modal for current admin
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  // Set User Password Modal State (Admin can set/override passwords for any user/tutor)
  const [passwordModalUser, setPasswordModalUser] = useState<any>(null);
  const [adminNewPassword, setAdminNewPassword] = useState("");
  const [adminConfirmPassword, setAdminConfirmPassword] = useState("");
  const [passwordModalError, setPasswordModalError] = useState("");
  const [passwordModalSuccess, setPasswordModalSuccess] = useState("");
  const [isSubmittingAdminPassword, setIsSubmittingAdminPassword] = useState(false);

  // Settings Tab: Change Own Admin Password
  const [adminSelfCurrentPassword, setAdminSelfCurrentPassword] = useState("");
  const [adminSelfNewPassword, setAdminSelfNewPassword] = useState("");
  const [adminSelfConfirmPassword, setAdminSelfConfirmPassword] = useState("");
  const [adminSelfPasswordError, setAdminSelfPasswordError] = useState("");
  const [adminSelfPasswordSuccess, setAdminSelfPasswordSuccess] = useState("");
  const [isSubmittingAdminSelfPassword, setIsSubmittingAdminSelfPassword] = useState(false);

  // Settings Tab: Set Tutor Password
  const [settingsSelectedTutorId, setSettingsSelectedTutorId] = useState("");
  const [settingsTutorNewPassword, setSettingsTutorNewPassword] = useState("");
  const [settingsTutorConfirmPassword, setSettingsTutorConfirmPassword] = useState("");
  const [settingsTutorPasswordError, setSettingsTutorPasswordError] = useState("");
  const [settingsTutorPasswordSuccess, setSettingsTutorPasswordSuccess] = useState("");
  const [isSubmittingSettingsTutorPassword, setIsSubmittingSettingsTutorPassword] = useState(false);

  // Copied Key state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(Date.now());

  // Count strictly upcoming lessons (unpaid, not completed/cancelled, and end time in future)
  const upcomingLessonsCount = useMemo(() => {
    return sessions.filter((s) => {
      const endMs = new Date(s.scheduledEndTime).getTime();
      const isDone = s.status === "COMPLETED" || s.status === "CANCELLED";
      return !s.tutorPaid && !isDone && endMs > currentTime;
    }).length;
  }, [sessions, currentTime]);

  // Helper to find previous lesson's Teams meeting URL for a student
  const getPreviousLessonTeamsUrl = useCallback(
    (session: any): string | null => {
      if (!session) return null;
      const tuteeId = session.tuteeId || session.tutee?.id;
      if (!tuteeId) return null;

      const currentStart = new Date(session.scheduledStartTime).getTime();

      const past = sessions
        .filter((s: any) => {
          const sTuteeId = s.tuteeId || s.tutee?.id;
          if (sTuteeId !== tuteeId || s.id === session.id) return false;
          if (s.status === "CANCELLED") return false;
          const sStart = new Date(s.scheduledStartTime).getTime();
          return sStart < currentStart && Boolean(s.teamsMeetingUrl?.trim());
        })
        .sort(
          (a: any, b: any) =>
            new Date(b.scheduledStartTime).getTime() - new Date(a.scheduledStartTime).getTime()
        );

      return past[0]?.teamsMeetingUrl?.trim() || null;
    },
    [sessions]
  );

  // Admin's own assigned sessions (strictly for their personal teaching queue)
  const mySessions = useMemo(() => {
    if (!currentUser?.id) return [];
    return sessions.filter(
      (s: any) => s.tutorId === currentUser.id || s.tutor?.id === currentUser.id
    );
  }, [sessions, currentUser?.id]);

  // Automatically sync activeLesson from admin's own sessions (strictly scoped to admin!)
  useEffect(() => {
    if (!currentUser?.id) {
      setActiveLesson(null);
      return;
    }
    const current = resolveActiveSession(mySessions, currentTime);
    setActiveLesson(current || null);
  }, [mySessions, currentTime, currentUser?.id]);

  // Keep teamsUrlInput in sync when activeLesson changes
  useEffect(() => {
    setTeamsUrlInput(activeLesson?.teamsMeetingUrl || "");
  }, [activeLesson?.id, activeLesson?.teamsMeetingUrl]);

  // Uncompleted previous lessons that ended in the past for the admin but were never marked completed
  const uncompletedPastLessons = useMemo(() => {
    const now = currentTime;
    return mySessions.filter(
      (s: any) =>
        s.status === "IN_PROGRESS" &&
        new Date(s.scheduledEndTime).getTime() <= now
    );
  }, [mySessions, currentTime]);

  // The next upcoming scheduled or delayed lesson after the active/live lesson (scoped to admin)
  const nextLesson = useMemo(() => {
    const now = currentTime;
    if (!activeLesson) return null;
    const activeStartMs = new Date(activeLesson.scheduledStartTime).getTime();

    const upcoming = mySessions
      .filter((s: any) => {
        if (s.status === "COMPLETED" || s.status === "CANCELLED") return false;
        if (s.id === activeLesson.id) return false;
        const endMs = new Date(s.scheduledEndTime).getTime();
        const startMs = new Date(s.scheduledStartTime).getTime();
        if (endMs <= now) return false;
        if (startMs < activeStartMs) return false;
        return true;
      })
      .sort(
        (a: any, b: any) =>
          new Date(a.scheduledStartTime).getTime() -
          new Date(b.scheduledStartTime).getTime()
      );

    return upcoming[0] || null;
  }, [mySessions, activeLesson?.id, activeLesson?.scheduledStartTime, currentTime]);

  // Keep nextTeamsUrlInput in sync when nextLesson changes
  useEffect(() => {
    setNextTeamsUrlInput(nextLesson?.teamsMeetingUrl || "");
  }, [nextLesson?.id, nextLesson?.teamsMeetingUrl]);

  // Helper to retrieve extra notes & homework from the previous lesson for a student
  const getPreviousLessonNotes = useCallback(
    (session: any): string | null => {
      if (!session) return null;
      const tuteeId = session.tuteeId || session.tutee?.id;
      if (!tuteeId) return null;

      const currentStart = new Date(session.scheduledStartTime).getTime();

      const pastForStudent = sessions
        .filter((s: any) => {
          const sTuteeId = s.tuteeId || s.tutee?.id;
          if (sTuteeId !== tuteeId || s.id === session.id) return false;
          if (s.status === "CANCELLED") return false;
          const sStart = new Date(s.scheduledStartTime).getTime();
          return sStart < currentStart && (s.status === "COMPLETED" || Boolean(s.feedbackNotes));
        })
        .sort(
          (a: any, b: any) =>
            new Date(b.scheduledStartTime).getTime() - new Date(a.scheduledStartTime).getTime()
        );

      const previousLesson = pastForStudent[0];
      return previousLesson?.feedbackNotes?.trim() || null;
    },
    [sessions]
  );

  const activeLessonPrevNotes = useMemo(
    () => getPreviousLessonNotes(activeLesson),
    [activeLesson, getPreviousLessonNotes]
  );

  const nextLessonPrevNotes = useMemo(
    () => getPreviousLessonNotes(nextLesson),
    [nextLesson, getPreviousLessonNotes]
  );

  const activeLessonPrevTeamsUrl = useMemo(
    () => getPreviousLessonTeamsUrl(activeLesson),
    [activeLesson, getPreviousLessonTeamsUrl]
  );

  const nextLessonPrevTeamsUrl = useMemo(
    () => getPreviousLessonTeamsUrl(nextLesson),
    [nextLesson, getPreviousLessonTeamsUrl]
  );

  const selectedStudentPrevTeamsUrl = useMemo(() => {
    if (!selectedStudentId) return null;
    const past = sessions
      .filter((s: any) => {
        const sTuteeId = s.tuteeId || s.tutee?.id;
        if (sTuteeId !== selectedStudentId || s.status === "CANCELLED") return false;
        return Boolean(s.teamsMeetingUrl?.trim());
      })
      .sort(
        (a: any, b: any) =>
          new Date(b.scheduledStartTime).getTime() - new Date(a.scheduledStartTime).getTime()
      );
    return past[0]?.teamsMeetingUrl?.trim() || null;
  }, [selectedStudentId, sessions]);

  // Complete / Review Lesson Modal State
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [completeTargetLesson, setCompleteTargetLesson] = useState<any>(null);
  const [completeRating, setCompleteRating] = useState<number>(5);
  const [completeCovered, setCompleteCovered] = useState<string>("");
  const [completeNotes, setCompleteNotes] = useState<string>("");
  const [isSubmittingComplete, setIsSubmittingComplete] = useState<boolean>(false);

  // Formula sheet & Casio Calculator modal state
  const [isFormulaSheetOpen, setIsFormulaSheetOpen] = useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);

  // Reschedule Modal state
  const [rescheduleTargetLesson, setRescheduleTargetLesson] = useState<any>(null);
  const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);

  // Cancel Lesson Modal state
  const [cancelTargetLesson, setCancelTargetLesson] = useState<any>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);

  // Per-Session Audit Timeline Modal state
  const [sessionAuditTarget, setSessionAuditTarget] = useState<any>(null);
  const [sessionAuditLogs, setSessionAuditLogs] = useState<any[]>([]);
  const [isLoadingSessionAudit, setIsLoadingSessionAudit] = useState(false);
  const [isSessionAuditOpen, setIsSessionAuditOpen] = useState(false);

  // Collapsible Lesson Sections state (Upcoming expanded by default, others collapsed)
  const [isUpcomingOpen, setIsUpcomingOpen] = useState(true);
  const [isCompletedOpen, setIsCompletedOpen] = useState(false);
  const [isCancelledOpen, setIsCancelledOpen] = useState(false);
  const [isArchivedOpen, setIsArchivedOpen] = useState(false);

  // Find Open Slot Modal state
  const [isFindSlotOpen, setIsFindSlotOpen] = useState(false);
  const [findSlotInitialStudentId, setFindSlotInitialStudentId] = useState("");

  const handleSelectFoundSlot = ({
    studentId,
    tutorId,
    date,
    startTime,
    endTime,
  }: {
    studentId: string;
    tutorId: string;
    date: string;
    startTime: string;
    endTime: string;
  }) => {
    setSelectedStudentId(studentId);
    setSelectedTutorId(tutorId);
    setLessonDate(date);
    setLessonStartTime(startTime);
    setLessonEndTime(endTime);
    setIsRepeating(false);
    setRepeatWeeks(1);
    setConflictError("");
    setIsNewLessonOpen(true);
  };

  // System Backup & Restore State
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [backupPayloadToRestore, setBackupPayloadToRestore] = useState<any>(null);
  const [backupValidationSummary, setBackupValidationSummary] = useState<any>(null);
  const [backupStatusMessage, setBackupStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleExportBackup = async () => {
    setIsExportingBackup(true);
    setBackupStatusMessage(null);
    try {
      const res = await fetch("/api/admin/backup");
      if (!res.ok) throw new Error("Failed to generate backup");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const disposition = res.headers.get("Content-Disposition");
      let filename = `lbmaths-backup-${new Date().toISOString().slice(0, 10)}.json`;
      if (disposition && disposition.includes("filename=")) {
        filename = disposition.split("filename=")[1].replace(/["']/g, "");
      }
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      setBackupStatusMessage({ type: "success", text: `Backup successfully downloaded as ${filename}` });
    } catch (err: any) {
      setBackupStatusMessage({ type: "error", text: err.message || "Failed to download system backup" });
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleBackupFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setBackupStatusMessage(null);
    setBackupPayloadToRestore(null);
    setBackupValidationSummary(null);

    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const json = JSON.parse(text);

      // Validate with API
      const res = await fetch("/api/admin/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "validate", backup: json }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid backup file structure");
      }

      setBackupPayloadToRestore(json);
      setBackupValidationSummary(data.summary);
    } catch (err: any) {
      setBackupStatusMessage({ type: "error", text: err.message || "Could not read backup file. Make sure it is valid JSON." });
    } finally {
      e.target.value = "";
    }
  };

  const handleExecuteRestore = async () => {
    if (!backupPayloadToRestore) return;
    setIsRestoringBackup(true);
    setBackupStatusMessage(null);

    try {
      const res = await fetch("/api/admin/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", backup: backupPayloadToRestore }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to restore backup");
      }

      setBackupStatusMessage({
        type: "success",
        text: `Restoration complete! Restored ${data.restored.users} users, ${data.restored.sessions} sessions, ${data.restored.unavailabilities} unavailabilities, and ${data.restored.resources} resources.`,
      });
      setBackupPayloadToRestore(null);
      setBackupValidationSummary(null);

      // Refresh all admin data
      await refreshAllData();
    } catch (err: any) {
      setBackupStatusMessage({ type: "error", text: err.message || "Failed to restore database from backup." });
    } finally {
      setIsRestoringBackup(false);
    }
  };

  useEffect(() => {
    initAdminData();
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    const handleSwitchTab = (e: any) => {
      if (e.detail) setActiveTab(e.detail);
    };
    window.addEventListener("switch-tab", handleSwitchTab);

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("tab") === "settings") {
        setActiveTab("settings");
      } else if (params.get("tab") === "resources") {
        setActiveTab("resources");
      }
    }

    return () => {
      clearInterval(timer);
      window.removeEventListener("switch-tab", handleSwitchTab);
    };
  }, []);

  // In-flight guard to prevent duplicate concurrent data refreshes
  const isRefreshingRef = useRef(false);

  // When an active lesson is upcoming, schedule a single precision timer to sync at exact start time
  useEffect(() => {
    if (!activeLesson || (activeLesson.status !== "SCHEDULED" && activeLesson.status !== "DELAYED")) return;
    const startMs = new Date(activeLesson.scheduledStartTime).getTime();
    const endMs = new Date(activeLesson.scheduledEndTime).getTime();
    const now = Date.now();

    if (now >= endMs) return;

    // Calculate delay until start time with a 500ms grace buffer
    const delay = Math.max(0, startMs - now) + 500;

    const timer = setTimeout(() => {
      refreshAllData();
    }, delay);

    return () => clearTimeout(timer);
  }, [activeLesson?.id, activeLesson?.status, activeLesson?.scheduledStartTime, activeLesson?.scheduledEndTime]);

  // Active lesson ref for zero-latency SSE callback isolation
  const activeLessonRef = useRef<any>(null);
  activeLessonRef.current = activeLesson;

  // Real-time Server-Sent Events (SSE) listener: instant session synchronization with zero polling
  useEffect(() => {
    if (!currentUser?.id || typeof window === "undefined" || !("EventSource" in window)) return;

    let es: EventSource | null = null;
    let retryTimeout: NodeJS.Timeout | null = null;

    const connectSSE = () => {
      try {
        es = new EventSource("/api/events");
        es.onopen = () => {
          if (typeof window !== "undefined") {
            (window as any).__th_sse_active = true;
          }
        };
        es.addEventListener("session-update", (e: any) => {
          try {
            const data = e.data ? JSON.parse(e.data) : null;
            if (data?.type === "SETTINGS_UPDATED") {
              window.dispatchEvent(new CustomEvent("th_settings_updated", { detail: data }));
            }
          } catch {}
          refreshAllData();
        });
        es.addEventListener("presence-snapshot", (e: any) => {
          try {
            const data = JSON.parse(e.data);
            handlePresenceEvent("presence-snapshot", data);
          } catch {}
        });
        es.addEventListener("presence-update", (e: any) => {
          try {
            const data = JSON.parse(e.data);
            handlePresenceEvent("presence-update", data);
          } catch {}
        });
        es.addEventListener("calculator-sync", (e: any) => {
          try {
            const data = JSON.parse(e.data);
            if (!data) return;
            if (typeof window !== "undefined") {
              (window as any).__last_calculator_sync = data;
            }
            if (data?.actionType === "SYNC_TOGGLE" && data?.isSynced) {
              setIsCalculatorOpen(true);
            }
            window.dispatchEvent(new CustomEvent("th_calculator_sync", { detail: data }));
          } catch {}
        });
        es.onerror = () => {
          if (typeof window !== "undefined") {
            (window as any).__th_sse_active = false;
          }
          es?.close();
          es = null;
          retryTimeout = setTimeout(connectSSE, 10000);
        };
      } catch {
        if (typeof window !== "undefined") {
          (window as any).__th_sse_active = false;
        }
      }
    };

    connectSSE();

    return () => {
      if (typeof window !== "undefined") {
        (window as any).__th_sse_active = false;
      }
      if (retryTimeout) clearTimeout(retryTimeout);
      if (es) es.close();
    };
  }, [currentUser?.id]);

  const initAdminData = async () => {
    setLoading(true);
    try {
      const meRes = await fetch("/api/auth/me");
      if (!meRes.ok) {
        router.push("/login");
        return;
      }

      const meData = await meRes.json();
      if (meData.user.role !== "HEAD_TUTOR") {
        // If regular tutor, redirect to tutor dashboard
        router.push("/tutor");
        return;
      }

      setCurrentUser(meData.user);
      await refreshAllData();
    } catch {
      router.push("/login");
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = async (force = false) => {
    if ((auditLogsLoaded && !force) || isFetchingAuditLogs) return;
    setIsFetchingAuditLogs(true);
    try {
      const res = await fetch("/api/admin/audit-logs");
      if (res.ok) {
        const d = await res.json();
        setAuditLogs(d.auditLogs || []);
        setAuditLogsLoaded(true);
      }
    } catch {
    } finally {
      setIsFetchingAuditLogs(false);
    }
  };

  const refreshAllData = async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    try {
      const [sessRes, usersRes, settingsRes] = await Promise.all([
        fetch("/api/sessions"),
        fetch("/api/admin/users"),
        fetch("/api/admin/settings"),
      ]);

      if (sessRes.status === 304) {
        // Sessions have not changed, existing state is up to date
      } else if (sessRes.ok) {
        const d = await sessRes.json();
        const list: any[] = d.sessions || [];
        setSessions(list);

        const mySess = currentUser?.id
          ? list.filter((s: any) => s.tutorId === currentUser.id || s.tutor?.id === currentUser.id)
          : [];
        const current = resolveActiveSession(mySess, Date.now());

        if (current) {
          setActiveLesson(current);
          setTeamsUrlInput(current.teamsMeetingUrl || "");
        } else {
          setActiveLesson(null);
        }
      }
      if (usersRes.status !== 304 && usersRes.ok) {
        const d = await usersRes.json();
        const allUsers: any[] = d.users || [];
        setStudents(allUsers.filter((u) => u.role === "TUTEE"));
        setTutors(allUsers.filter((u) => u.role === "TUTOR" || u.role === "HEAD_TUTOR"));
      }
      if (settingsRes.status !== 304 && settingsRes.ok) {
        const d = await settingsRes.json();
        if (typeof d.subwaySurfersEnabled === "boolean") {
          setSubwaySurfersEnabled(d.subwaySurfersEnabled);
        }
        if (d.billingDurationMode === "ROUND_NEAREST_HOUR" || d.billingDurationMode === "PROPORTIONAL") {
          setBillingDurationMode(d.billingDurationMode);
        }
        if (d.storageUsage) {
          setStorageUsage(d.storageUsage);
        }
      }
      // If the admin is actively viewing the audit logs tab, refresh them too
      if (auditLogsLoaded) {
        await loadAuditLogs(true);
      }
    } catch { } finally {
      isRefreshingRef.current = false;
    }
  };

  const handleToggleBillingDurationMode = async (mode: BillingDurationMode) => {
    setIsUpdatingSettings(true);
    setSettingsMessage("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingDurationMode: mode }),
      });
      if (res.ok) {
        const data = await res.json();
        setBillingDurationMode(data.billingDurationMode);
        setSettingsMessage(
          `Billing calculation updated to: ${
            data.billingDurationMode === "PROPORTIONAL"
              ? "Proportional (half hour = half cost)"
              : "Nearest Hour Rounding (1h25 -> 1h, 1h30 -> 2h)"
          }`
        );
        window.dispatchEvent(
          new CustomEvent("th_settings_updated", {
            detail: { billingDurationMode: data.billingDurationMode },
          })
        );
        await refreshAllData();
      } else {
        const errData = await res.json().catch(() => ({}));
        setSettingsMessage(errData.error || "Failed to update billing mode. Please try again.");
      }
    } catch (err: any) {
      setSettingsMessage(err.message || "Network error updating billing mode.");
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const handleToggleSubwaySurfers = async (enabled: boolean) => {
    setIsUpdatingSettings(true);
    setSettingsMessage("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subwaySurfersEnabled: enabled }),
      });
      if (res.ok) {
        const data = await res.json();
        setSubwaySurfersEnabled(data.subwaySurfersEnabled);
        setSettingsMessage(
          data.subwaySurfersEnabled
            ? "Subway Surfers option is now enabled in the accessibility menu."
            : "Subway Surfers option has been hidden from the accessibility menu."
        );
        // Broadcast to local window for instantaneous update
        window.dispatchEvent(
          new CustomEvent("th_settings_updated", {
            detail: { subwaySurfersEnabled: data.subwaySurfersEnabled },
          })
        );
      } else {
        const errData = await res.json().catch(() => ({}));
        setSettingsMessage(errData.error || "Failed to update settings. Please try again.");
      }
    } catch (err: any) {
      setSettingsMessage(err.message || "Network error updating settings.");
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  // Manual Storage Cleanup & Headroom Check
  const handleManualStorageCleanup = async () => {
    setIsCleaningStorage(true);
    setStorageCleanMessage("");
    try {
      const res = await fetch("/api/admin/storage/cleanup", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        if (data.storageUsage) {
          setStorageUsage(data.storageUsage);
        }
        setStorageCleanMessage(data.message || "Storage cleanup completed successfully.");
      } else {
        setStorageCleanMessage(data.error || "Failed to run storage cleanup.");
      }
    } catch (err: any) {
      setStorageCleanMessage(err.message || "Network error running storage cleanup.");
    } finally {
      setIsCleaningStorage(false);
    }
  };

  // Toggle Tutor Paid Status
  const handleToggleTutorPaid = async (session: any) => {
    try {
      const nextPaid = !session.tutorPaid;
      const res = await fetch(`/api/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tutorPaid: nextPaid }),
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage(nextPaid ? `Lesson marked as PAID.` : `Lesson marked as NOT PAID.`);
        await refreshAllData();
        setTimeout(() => setActionMessage(""), 4000);
      } else {
        alert(data.error || "Failed to update payment status");
      }
    } catch {
      alert("Network error");
    }
  };

  // Delete Lesson Handler
  const handleDeleteSession = async (sessionId: string, title?: string) => {
    if (!confirm(`Are you sure you want to delete ${title || "this lesson"}? This action cannot be undone.`)) return;

    try {
      const res = await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setActionMessage("Lesson deleted successfully.");
        await refreshAllData();
        setTimeout(() => setActionMessage(""), 4000);
      } else {
        alert(data.error || "Failed to delete lesson.");
      }
    } catch {
      alert("Network error deleting lesson.");
    }
  };

  // Reset Student PIN Lock Handler
  const handleResetPinLock = async (student: any) => {
    if (!student?.id) return;
    setUnlockingStudentId(student.id);
    try {
      const res = await fetch(`/api/students/${student.id}/reset-pin`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok) {
        setPinResetSuccessMessage(data.message || `PIN lock reset for ${student.name}`);
        setTimeout(() => setPinResetSuccessMessage(""), 4000);
        // Immediately update state locally
        setStudents((prev) =>
          prev.map((s) =>
            s.id === student.id
              ? { ...s, pinLockedUntil: null, failedPinAttempts: 0 }
              : s
          )
        );
        await refreshAllData();
      } else {
        alert(data.error || "Failed to reset PIN lock.");
      }
    } catch {
      alert("Network error resetting PIN lock.");
    } finally {
      setUnlockingStudentId(null);
    }
  };

  // Delete Student Handler
  const handleDeleteStudent = async (studentId: string, studentName: string, isFlagged?: boolean, daysSinceLesson?: number) => {
    const confirmMessage = isFlagged
      ? `Are you sure you want to permanently delete student "${studentName}"?\n\nThis student has had no lessons for ${daysSinceLesson !== undefined ? `${daysSinceLesson} days` : "an extended period"} and is flagged for deletion in accordance with our Privacy Policy data retention rules (UK GDPR Art. 5(1)(e)). This will permanently erase their profile, access credentials, and all associated lesson records.`
      : `Are you sure you want to delete student "${studentName}"? This will permanently remove all their scheduled lessons and credentials.`;

    if (!confirm(confirmMessage)) return;

    try {
      const res = await fetch(`/api/admin/users?id=${studentId}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setActionMessage(`Student "${studentName}" deleted successfully.`);
        await refreshAllData();
        setTimeout(() => setActionMessage(""), 4000);
      } else {
        alert(data.error || "Failed to delete student.");
      }
    } catch {
      alert("Network error deleting student.");
    }
  };

  // Delete Tutor Handler
  const handleDeleteTutor = async (tutorId: string, tutorName: string) => {
    if (!confirm(`Are you sure you want to delete tutor "${tutorName}"? Any assigned students will have their tutor unassigned.`)) return;

    try {
      const res = await fetch(`/api/admin/users?id=${tutorId}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setActionMessage(`Tutor "${tutorName}" deleted successfully.`);
        await refreshAllData();
        setTimeout(() => setActionMessage(""), 4000);
      } else {
        alert(data.error || "Failed to delete tutor.");
      }
    } catch {
      alert("Network error deleting tutor.");
    }
  };

  // Set User Password (Admin directly sets/overrides passwords, cannot view them)
  const handleAdminSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModalUser) return;
    if (!adminNewPassword || adminNewPassword.length < 8) {
      setPasswordModalError("Password must be at least 8 characters.");
      return;
    }
    if (adminNewPassword !== adminConfirmPassword) {
      setPasswordModalError("Passwords do not match.");
      return;
    }

    setIsSubmittingAdminPassword(true);
    setPasswordModalError("");
    setPasswordModalSuccess("");

    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: passwordModalUser.id,
          newPassword: adminNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasswordModalError(data.error || "Failed to update password.");
        return;
      }

      setPasswordModalSuccess(`Password successfully updated for ${formatTutorName(passwordModalUser.name)}!`);
      setTimeout(() => {
        setPasswordModalUser(null);
        setAdminNewPassword("");
        setAdminConfirmPassword("");
        setPasswordModalSuccess("");
      }, 1500);
    } catch {
      setPasswordModalError("An unexpected network error occurred.");
    } finally {
      setIsSubmittingAdminPassword(false);
    }
  };

  // Change Own Admin Password from Settings Tab
  const handleAdminChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminSelfPasswordError("");
    setAdminSelfPasswordSuccess("");

    if (!adminSelfCurrentPassword) {
      setAdminSelfPasswordError("Current password is required.");
      return;
    }
    if (adminSelfNewPassword.length < 8) {
      setAdminSelfPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (adminSelfNewPassword !== adminSelfConfirmPassword) {
      setAdminSelfPasswordError("New passwords do not match.");
      return;
    }

    setIsSubmittingAdminSelfPassword(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: adminSelfCurrentPassword,
          newPassword: adminSelfNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminSelfPasswordError(data.error || "Failed to update password.");
        return;
      }
      setAdminSelfPasswordSuccess("Your admin password has been updated successfully!");
      setAdminSelfCurrentPassword("");
      setAdminSelfNewPassword("");
      setAdminSelfConfirmPassword("");
    } catch {
      setAdminSelfPasswordError("Network error. Please try again.");
    } finally {
      setIsSubmittingAdminSelfPassword(false);
    }
  };

  // Set Tutor Password from Settings Tab
  const handleSettingsSetTutorPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsTutorPasswordError("");
    setSettingsTutorPasswordSuccess("");

    if (!settingsSelectedTutorId) {
      setSettingsTutorPasswordError("Please select a tutor account.");
      return;
    }
    if (settingsTutorNewPassword.length < 8) {
      setSettingsTutorPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (settingsTutorNewPassword !== settingsTutorConfirmPassword) {
      setSettingsTutorPasswordError("Passwords do not match.");
      return;
    }

    const selectedTutor = tutors.find((t) => t.id === settingsSelectedTutorId);
    setIsSubmittingSettingsTutorPassword(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: settingsSelectedTutorId,
          newPassword: settingsTutorNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsTutorPasswordError(data.error || "Failed to update password.");
        return;
      }
      setSettingsTutorPasswordSuccess(
        `Password successfully set for ${formatTutorName(selectedTutor?.name || "tutor")}!`
      );
      setSettingsTutorNewPassword("");
      setSettingsTutorConfirmPassword("");
    } catch {
      setSettingsTutorPasswordError("Network error. Please try again.");
    } finally {
      setIsSubmittingSettingsTutorPassword(false);
    }
  };

  // Clear All Audit Logs Handler
  const handleClearAuditLogs = async () => {
    if (!confirm("Are you sure you want to clear ALL activity logs? This will wipe the audit trail.")) return;

    try {
      const res = await fetch("/api/admin/audit-logs", { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        setActionMessage("All activity logs cleared.");
        await refreshAllData();
        setTimeout(() => setActionMessage(""), 4000);
      } else {
        alert(data.error || "Failed to clear logs.");
      }
    } catch {
      alert("Network error clearing logs.");
    }
  };

  // When student is selected in Schedule Modal, auto-select their normal assigned tutor
  const handleStudentSelectInModal = (stId: string, _st?: any, regularTutorId?: string) => {
    setSelectedStudentId(stId);
    if (!stId) return;
    const st = students.find((s) => s.id === stId);
    if (st && st.assignedTutorId) {
      setSelectedTutorId(st.assignedTutorId);
    } else if (regularTutorId) {
      setSelectedTutorId(regularTutorId);
    } else if (currentUser) {
      setSelectedTutorId(currentUser.id);
    }
  };

  // Toggle Tutor or Student Confirmation
  const handleToggleConfirmation = async (sessionId: string, type: "tutor" | "tutee", currentValue: boolean) => {
    const field = type === "tutor" ? "tutorConfirmed" : "tuteeConfirmed";
    const nextValue = !currentValue;
    // Optimistic update
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, [field]: nextValue } : s))
    );
    if (activeLesson?.id === sessionId) {
      setActiveLesson((prev: any) => (prev ? { ...prev, [field]: nextValue } : null));
    }
    try {
      const res = await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: nextValue }),
      });
      if (!res.ok) {
        await refreshAllData();
      } else {
        setActionMessage(
          `${type === "tutor" ? "Tutor" : "Student"} marked as ${nextValue ? "CONFIRMED ✓" : "PENDING"}.`
        );
        setTimeout(() => setActionMessage(""), 3000);
      }
    } catch {
      await refreshAllData();
    }
  };

  // Save/Update Admin Personal Reminder
  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderModalSession) return;
    setIsSavingReminder(true);
    try {
      const res = await fetch(`/api/sessions/${reminderModalSession.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminReminder: editReminderText.trim() || null }),
      });
      if (res.ok) {
        setActionMessage("Personal reminder updated!");
        setReminderModalSession(null);
        await refreshAllData();
        setTimeout(() => setActionMessage(""), 3000);
      } else {
        alert("Failed to update reminder.");
      }
    } catch {
      alert("Network error updating reminder.");
    } finally {
      setIsSavingReminder(false);
    }
  };

  // Save/Update Student & Tutor Lesson Notes
  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notesModalSession) return;
    setIsSavingNotes(true);
    try {
      const res = await fetch(`/api/sessions/${notesModalSession.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: editNotesText.trim() || null }),
      });
      if (res.ok) {
        setActionMessage("Lesson notes updated!");
        setNotesModalSession(null);
        await refreshAllData();
        setTimeout(() => setActionMessage(""), 3000);
      } else {
        alert("Failed to update lesson notes.");
      }
    } catch {
      alert("Network error updating lesson notes.");
    } finally {
      setIsSavingNotes(false);
    }
  };

  // Schedule Same Time Next Week (+7 days) or Biweekly (+14 days)
  const handleScheduleSameTimeNextWeek = (session: any, weeksAhead = 1) => {
    setSelectedStudentId(session.tuteeId || session.tutee?.id || "");
    setSelectedTutorId(session.tutorId || session.tutor?.id || "");
    const origStart = new Date(session.scheduledStartTime);
    const origEnd = new Date(session.scheduledEndTime);
    const nextStart = addDaysPreservingWallClock(origStart, weeksAhead * 7);
    const nextEnd = addDaysPreservingWallClock(origEnd, weeksAhead * 7);

    const parts = getZonedParts(nextStart);
    const endParts = getZonedParts(nextEnd);
    const pad = (n: number) => String(n).padStart(2, "0");
    const dateStr = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
    const startStr = `${pad(parts.hour)}:${pad(parts.minute)}`;
    const endStr = `${pad(endParts.hour)}:${pad(endParts.minute)}`;

    setLessonDate(dateStr);
    setLessonStartTime(startStr);
    setLessonEndTime(endStr);
    setTeamsUrl(session.teamsMeetingUrl || "");
    setNewLessonUnlockMinutes(session.unlockEarlyMinutes || 5);
    setNotes(session.notes || "");
    setNewLessonAdminReminder(session.adminReminder || "");
    setIsRepeating(false);
    setRepeatWeeks(1);
    setRepeatIntervalWeeks(weeksAhead);
    setConflictError("");
    setAllowLessonOverlap(false);
    setIsNewLessonOpen(true);
  };

  // Real-time conflict detection for New Lesson modal
  const newLessonConflict = useMemo(() => {
    if (!isNewLessonOpen || !lessonDate || !lessonStartTime || !lessonEndTime) return null;
    const [startH, startM] = lessonStartTime.split(":").map(Number);
    const [endH, endM] = lessonEndTime.split(":").map(Number);
    const [year, month, day] = lessonDate.split("-").map(Number);
    const start = new Date(year, month - 1, day, startH, startM, 0, 0);
    const end = new Date(year, month - 1, day, endH, endM, 0, 0);
    if (end <= start) return null;

    const tid = selectedTutorId || currentUser?.id;
    const sid = selectedStudentId;
    if (!tid && !sid) return null;

    const conflict = sessions.find((s) => {
      if (s.status === "CANCELLED") return false;
      const sStart = new Date(s.scheduledStartTime);
      const sEnd = new Date(s.scheduledEndTime);
      const overlaps = sStart < end && sEnd > start;
      if (!overlaps) return false;
      return (tid && s.tutorId === tid) || (sid && s.tuteeId === sid);
    });

    if (!conflict) return null;
    const isTutorConflict = tid && conflict.tutorId === tid;
    const conflictStartStr = new Date(conflict.scheduledStartTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const conflictEndStr = new Date(conflict.scheduledEndTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return isTutorConflict
      ? `Tutor ${formatTutorName(conflict.tutor?.name)} is already teaching ${conflict.tutee?.name || "a student"} (${conflictStartStr} – ${conflictEndStr}).`
      : `Student ${conflict.tutee?.name || "Student"} already has an active lesson with ${formatTutorName(conflict.tutor?.name)} (${conflictStartStr} – ${conflictEndStr}).`;
  }, [isNewLessonOpen, lessonDate, lessonStartTime, lessonEndTime, selectedTutorId, selectedStudentId, currentUser, sessions]);

  // Schedule Lesson (Conflict Engine) - Supports bulk recurring weekly or biweekly!
  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) {
      setConflictError("Please select a student.");
      return;
    }
    if (!lessonDate || !lessonStartTime || !lessonEndTime) {
      setConflictError("Please select date, start time, and end time.");
      return;
    }
    if (lessonStartTime >= lessonEndTime) {
      setConflictError("End time must be after start time.");
      return;
    }

    if (newLessonConflict && !allowLessonOverlap) {
      setConflictError("Schedule conflict detected. Please select another time or check 'Allow overlap anyway'.");
      return;
    }

    setIsSubmittingLesson(true);

    try {
      const startIso = new Date(`${lessonDate}T${lessonStartTime}:00`).toISOString();
      const endIso = new Date(`${lessonDate}T${lessonEndTime}:00`).toISOString();

      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tutorId: selectedTutorId || currentUser.id,
          tuteeId: selectedStudentId,
          scheduledStartTime: startIso,
          scheduledEndTime: endIso,
          teamsMeetingUrl: teamsUrl || undefined,
          unlockEarlyMinutes: newLessonUnlockMinutes,
          notes: notes || undefined,
          adminReminder: newLessonAdminReminder.trim() || undefined,
          repeatWeeks: isRepeating ? repeatWeeks : 1,
          repeatIntervalWeeks: isRepeating ? repeatIntervalWeeks : 1,
          allowOverlap: allowLessonOverlap,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setConflictError(data.error || "Failed to schedule lesson.");
        return;
      }

      setIsNewLessonOpen(false);
      setSelectedStudentId("");
      setSelectedTutorId("");
      setLessonDate(new Date().toISOString().split("T")[0]);
      setLessonStartTime("10:00");
      setLessonEndTime("11:00");
      setTeamsUrl("");
      setNewLessonUnlockMinutes(5);
      setNotes("");
      setNewLessonAdminReminder("");
      setIsRepeating(false);
      setRepeatWeeks(4);
      setRepeatIntervalWeeks(1);
      setAllowLessonOverlap(false);
      await refreshAllData();
      setActionMessage(data.message || "Lesson scheduled successfully!");
      setTimeout(() => setActionMessage(""), 4000);
    } catch {
      setConflictError("Network error. Please try again.");
    } finally {
      setIsSubmittingLesson(false);
    }
  };

  // Add Student or Tutor
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError("");

    setIsSubmittingUser(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newUserName,
          email: newUserRole === "TUTOR" ? newUserEmail : undefined,
          parentEmail: newUserRole === "TUTEE" ? (newUserParentEmail.trim() || undefined) : undefined,
          parentPhone: newUserRole === "TUTEE" ? (newUserParentPhone.trim() || undefined) : undefined,
          role: newUserRole,
          password: newUserRole === "TUTOR" ? newUserPassword : undefined,
          pin: newUserRole === "TUTEE" ? newUserPin : undefined,
          assignedTutorId: newUserRole === "TUTEE" ? newUserAssignedTutorId || null : undefined,
          studentPay: newUserRole === "TUTEE" && newUserStudentPay ? parseFloat(newUserStudentPay) : undefined,
          tutorPay: newUserRole === "TUTEE" && newUserTutorPay ? parseFloat(newUserTutorPay) : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setUserError(data.error || "Failed to create user.");
        return;
      }

      setIsNewUserOpen(false);
      setNewUserName("");
      setNewUserEmail("");
      setNewUserParentEmail("");
      setNewUserParentPhone("");
      setNewUserPassword("");
      setNewUserPin("");
      setNewUserAssignedTutorId("");
      setNewUserStudentPay("");
      setNewUserTutorPay("");
      await refreshAllData();
      setActionMessage(`${newUserRole === "TUTOR" ? "Tutor" : "Student"} ${data.user.name} created!`);
      setTimeout(() => setActionMessage(""), 4000);
    } catch {
      setUserError("Network error.");
    } finally {
      setIsSubmittingUser(false);
    }
  };

  // Open Edit Student Modal
  const handleOpenEditStudent = (student: any) => {
    setEditStudentTarget(student);
    setEditStudentName(student.name || "");
    setEditStudentParentEmail(student.parentEmail || student.email || "");
    setEditStudentParentPhone(student.parentPhone || "");
    setEditStudentAssignedTutorId(student.assignedTutorId || "");
    setEditStudentStudentPay(
      student.studentPay !== null && student.studentPay !== undefined
        ? String(student.studentPay)
        : ""
    );
    setEditStudentTutorPay(
      student.tutorPay !== null && student.tutorPay !== undefined
        ? String(student.tutorPay)
        : ""
    );
    setEditStudentPin(student.pin || "");
    setEditStudentActive(student.active !== false);
    setEditStudentError("");
    setIsEditStudentOpen(true);
  };

  // Toggle User Active Status (Student or Tutor)
  const handleToggleUserActive = async (userId: string, currentActive: boolean) => {
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, active: !currentActive }),
      });
      const data = await res.json();
      if (res.ok) {
        await refreshAllData();
        setActionMessage(data.message || "User active status updated!");
        setTimeout(() => setActionMessage(""), 4000);
      } else {
        alert(data.error || "Failed to update user status.");
      }
    } catch {
      alert("Network error updating user status.");
    }
  };

  // Cycle Magic Link for Student (generates new link, invalidates old)
  const handleCycleMagicLink = async (studentId: string, studentName: string) => {
    if (
      !confirm(
        `Are you sure you want to cycle the Magic Link for "${studentName}"?\n\nThis will immediately generate a new Magic Link and permanently invalidate the old link.`
      )
    ) {
      return;
    }
    setCyclingStudentId(studentId);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cycleMagicKey: true,
          studentId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to cycle Magic Link.");
        return;
      }
      const newKey = data.magicKey || data.student?.magicKey;
      if (newKey) {
        setStudents((prev) =>
          prev.map((s) => (s.id === studentId ? { ...s, magicKey: newKey } : s))
        );
        if (editStudentTarget?.id === studentId) {
          setEditStudentTarget((prev: any) => (prev ? { ...prev, magicKey: newKey } : null));
        }
        if (activeLesson?.tutee?.id === studentId) {
          setActiveLesson((prev: any) =>
            prev ? { ...prev, tutee: { ...prev.tutee, magicKey: newKey } } : null
          );
        }
        setSessions((prev) =>
          prev.map((sess) =>
            sess.tutee?.id === studentId
              ? { ...sess, tutee: { ...sess.tutee, magicKey: newKey } }
              : sess
          )
        );
        setActionMessage(`New Magic Link generated for ${studentName}! Old link is now invalid.`);
        setTimeout(() => setActionMessage(""), 4000);
      }
      await refreshAllData();
    } catch {
      alert("Network error while cycling Magic Link.");
    } finally {
      setCyclingStudentId(null);
    }
  };

  // Save Edit Student
  const handleSaveEditStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStudentTarget) return;
    setEditStudentError("");

    setIsSubmittingEditStudent(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: editStudentTarget.id,
          name: editStudentName.trim() || undefined,
          parentEmail: editStudentParentEmail.trim() || null,
          parentPhone: editStudentParentPhone.trim() || null,
          assignedTutorId: editStudentAssignedTutorId || null,
          studentPay: editStudentStudentPay ? parseFloat(editStudentStudentPay) : null,
          tutorPay: editStudentTutorPay ? parseFloat(editStudentTutorPay) : null,
          pin: editStudentPin.trim() || undefined,
          active: editStudentActive,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setEditStudentError(data.error || "Failed to update student.");
        return;
      }

      setIsEditStudentOpen(false);
      await refreshAllData();
      setActionMessage(`Student "${data.student?.name || editStudentName}" updated successfully!`);
      setTimeout(() => setActionMessage(""), 4000);
    } catch {
      setEditStudentError("Network error updating student.");
    } finally {
      setIsSubmittingEditStudent(false);
    }
  };

  // Open Weekly Calendar for Student or Tutor
  const handleOpenCalendar = (user: any) => {
    setCalendarModalUser(user);
    setIsCalendarModalOpen(true);
  };

  // Open Timetable from top-level admin header action
  const handleOpenTimetable = () => {
    const target =
      (currentUser && tutors.find((t) => t.id === currentUser.id)) ||
      currentUser ||
      tutors[0] ||
      students[0] || {
        id: "admin",
        name: "Admin Timetable",
        role: "HEAD_TUTOR",
      };
    handleOpenCalendar(target);
  };

  // Batch Archive by Date Range Handler
  const handleBatchArchive = async (targetSessions?: any[]) => {
    if (!batchArchiveStartDate || !batchArchiveEndDate) {
      alert("Please select both a start and end date.");
      return;
    }

    const start = new Date(batchArchiveStartDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(batchArchiveEndDate);
    end.setHours(23, 59, 59, 999);

    if (end < start) {
      alert("End date must be after start date.");
      return;
    }

    const targets =
      targetSessions ||
      sessions.filter((s) => {
        if (s.tutorPaid || s.status === "CANCELLED") return false;
        const sStart = new Date(s.scheduledStartTime);
        return sStart >= start && sStart <= end;
      });

    if (targets.length === 0) {
      alert("No completed unpaid lessons found in the selected date range.");
      return;
    }

    if (
      !confirm(
        `Are you sure you want to move ${targets.length} completed unpaid lesson${
          targets.length === 1 ? "" : "s"
        } between ${start.toLocaleDateString()} and ${end.toLocaleDateString()} to Archived (Marked as Paid)?`
      )
    ) {
      return;
    }

    setIsBatchArchiving(true);
    setBatchArchiveMessage("");

    try {
      const sessionIds = targets.map((s) => s.id);
      const res = await fetch("/api/sessions/batch-archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          sessionIds,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        if (data.count === 0) {
          alert(data.message || "No matching lessons were archived.");
          return;
        }

        // Optimistically update local session state immediately so UI updates instantaneously
        const targetIdSet = new Set(sessionIds);
        const nowIso = new Date().toISOString();
        setSessions((prev) =>
          prev.map((s) =>
            targetIdSet.has(s.id)
              ? { ...s, tutorPaid: true, tutorPaidAt: nowIso }
              : s
          )
        );

        setActionMessage(data.message || "Lessons moved to Archived successfully!");
        setBatchArchiveMessage(data.message);
        await refreshAllData();
        setTimeout(() => {
          setActionMessage("");
          setBatchArchiveMessage("");
        }, 5000);
      } else {
        alert(data.error || "Failed to batch archive lessons.");
      }
    } catch {
      alert("Network error executing batch archive.");
    } finally {
      setIsBatchArchiving(false);
    }
  };

  // Tutor-Specific Batch Settlement
  const handleSettleTutor = async (tutor: any, tutorSessions: any[], totalPayout: number) => {
    if (!tutorSessions || tutorSessions.length === 0) return;
    const tutorName = formatTutorName(tutor?.name);
    if (
      !confirm(
        `Are you sure you want to mark all ${tutorSessions.length} completed unpaid lesson${
          tutorSessions.length === 1 ? "" : "s"
        } for ${tutorName} (${formatCurrency(totalPayout)}) as Paid?`
      )
    ) {
      return;
    }

    setIsBatchArchiving(true);
    try {
      const sessionIds = tutorSessions.map((s) => s.id);
      const res = await fetch("/api/sessions/batch-archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: new Date(0).toISOString(),
          endDate: new Date("2099-12-31T23:59:59.999Z").toISOString(),
          sessionIds,
          tutorId: tutor?.id,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        const targetIdSet = new Set(sessionIds);
        const nowIso = new Date().toISOString();
        setSessions((prev) =>
          prev.map((s) =>
            targetIdSet.has(s.id)
              ? { ...s, tutorPaid: true, tutorPaidAt: nowIso }
              : s
          )
        );
        setActionMessage(`Settled ${tutorSessions.length} lessons for ${tutorName} (${formatCurrency(totalPayout)})!`);
        playSessionStartChime();
        await refreshAllData();
        setTimeout(() => setActionMessage(""), 5000);
      } else {
        alert(data.error || "Failed to settle tutor lessons.");
      }
    } catch {
      alert("Network error settling tutor lessons.");
    } finally {
      setIsBatchArchiving(false);
    }
  };

  // Permanent Tutor Reassignment
  const handleReassignTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignModalStudent) return;
    setIsReassigning(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: reassignModalStudent.id,
          assignedTutorId: newAssignedTutorId || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to reassign tutor.");
        return;
      }

      setReassignModalStudent(null);
      await refreshAllData();
      setActionMessage(`Assigned tutor updated for ${data.student?.name}!`);
      setTimeout(() => setActionMessage(""), 4000);
    } catch {
      alert("Network error.");
    } finally {
      setIsReassigning(false);
    }
  };

  // Save Teams URL
  const handleSaveTeamsUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLesson) return;
    setIsUpdatingTeams(true);
    setTeamsSuccess("");

    try {
      const res = await fetch(`/api/sessions/${activeLesson.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamsMeetingUrl: teamsUrlInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Invalid Teams link");
        return;
      }
      setTeamsSuccess("Teams link saved!");
      setActiveLesson(data.session);
      await refreshAllData();
      setTimeout(() => setTeamsSuccess(""), 4000);
    } catch {
      alert("Network error.");
    } finally {
      setIsUpdatingTeams(false);
    }
  };

  const handleUsePreviousTeamsUrl = async () => {
    if (!activeLesson || !activeLessonPrevTeamsUrl) return;
    setTeamsUrlInput(activeLessonPrevTeamsUrl);
    setIsUpdatingTeams(true);
    setTeamsSuccess("");
    try {
      const res = await fetch(`/api/sessions/${activeLesson.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamsMeetingUrl: activeLessonPrevTeamsUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to update Teams link");
        return;
      }
      setTeamsSuccess("Teams link set to previous lesson link!");
      setActiveLesson(data.session);
      await refreshAllData();
      setTimeout(() => setTeamsSuccess(""), 4000);
    } catch {
      alert("Network error.");
    } finally {
      setIsUpdatingTeams(false);
    }
  };

  const handleSetSessionPreviousTeamsUrl = async (session: any) => {
    const prevUrl = getPreviousLessonTeamsUrl(session);
    if (!session || !prevUrl) return;
    try {
      const res = await fetch(`/api/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamsMeetingUrl: prevUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to update Teams link");
        return;
      }
      setActionMessage(`Teams link set from previous lesson for ${session.tutee?.name || "student"}!`);
      if (activeLesson?.id === session.id) {
        setActiveLesson(data.session);
        setTeamsUrlInput(prevUrl);
      }
      await refreshAllData();
      setTimeout(() => setActionMessage(""), 4000);
    } catch {
      alert("Network error.");
    }
  };

  // Start Now
  const handleStartNow = async () => {
    if (!activeLesson) return;
    try {
      const res = await fetch(`/api/sessions/${activeLesson.id}/start`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to start lesson.");
        return;
      }
      playSessionStartChime();
      setActionMessage("Lesson is now LIVE!");
      setActiveLesson(data.session);
      await refreshAllData();
      setTimeout(() => setActionMessage(""), 4000);
    } catch {
      alert("Network error.");
    }
  };

  // Delay Lesson Handlers
  const handleOpenDelayModal = (minutes: number, targetSession?: any) => {
    const s = targetSession || activeLesson;
    if (!s) return;
    setDelayModal({
      isOpen: true,
      minutes,
      sessionId: s.id,
      studentName: s.tutee?.name,
    });
  };

  const handleConfirmDelay = async (minutes: number, reason?: string, targetSessionId?: string) => {
    const targetId = targetSessionId || delayModal.sessionId || activeLesson?.id;
    if (!targetId) return;
    setIsSubmittingDelay(true);
    try {
      const res = await fetch(`/api/sessions/${targetId}/delay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          delayMinutes: minutes,
          reason: reason?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to delay lesson.");
        return;
      }
      playDelayAlertChime();
      const reasonMsg = reason?.trim() ? ` (${reason.trim()})` : "";
      setActionMessage(`Lesson delayed by ${minutes}m${reasonMsg}.`);
      setDelayModal({ isOpen: false, minutes: 10 });
      if (activeLesson && activeLesson.id === targetId) {
        setActiveLesson(data.session);
      }
      await refreshAllData();
      setTimeout(() => setActionMessage(""), 4000);
    } catch {
      alert("Network error.");
    } finally {
      setIsSubmittingDelay(false);
    }
  };

  const [isResettingStartTime, setIsResettingStartTime] = useState(false);

  const handleResetStartTime = async (sessionToReset?: any) => {
    const s = sessionToReset || activeLesson;
    if (!s) return;
    const delayInfo = s.delayMinutes > 0 ? ` (removes ${s.delayMinutes}m delay)` : "";
    if (!confirm(`Reset start time for "${s.title}" back to original schedule${delayInfo}?`)) return;

    setIsResettingStartTime(true);
    try {
      const res = await fetch(`/api/sessions/${s.id}/reset-start`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to reset start time.");
        return;
      }
      setActionMessage(data.message || "Start time reset to original schedule.");
      setDelayModal((prev) => ({ ...prev, isOpen: false }));
      await refreshAllData();
      setTimeout(() => setActionMessage(""), 4000);
    } catch {
      alert("Network error while resetting start time.");
    } finally {
      setIsResettingStartTime(false);
    }
  };

  const handleDelay = (minutes: number, targetSession?: any) => handleOpenDelayModal(minutes, targetSession);

  // Open Complete / Review Lesson Feedback Modal
  const openCompleteModal = (session: any) => {
    if (!session) return;
    setCompleteTargetLesson(session);
    setCompleteRating(session.feedbackRating || 5);
    setCompleteCovered(session.feedbackCovered || "");
    setCompleteNotes(session.feedbackNotes || "");
    setIsCompleteModalOpen(true);
  };

  const handleCloseAdminCompleteModal = async () => {
    if (completeTargetLesson && completeNotes.trim() !== (completeTargetLesson.feedbackNotes || "").trim()) {
      try {
        await fetch(`/api/sessions/${completeTargetLesson.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ feedbackNotes: completeNotes.trim() }),
        });
        await refreshAllData();
      } catch (err) {
        console.error("Admin auto-save notes on modal close error:", err);
      }
    }
    setIsCompleteModalOpen(false);
    setCompleteTargetLesson(null);
  };

  // Submit Lesson Completion & Feedback
  const handleSubmitComplete = async (skipFeedback = false) => {
    if (!completeTargetLesson) return;

    // Warning if completing before scheduled start time
    const startTime = new Date(completeTargetLesson.scheduledStartTime).getTime();
    if (Date.now() < startTime) {
      const isConfirmed = window.confirm(
        "Are you sure? This lesson hasn't started yet according to the schedule."
      );
      if (!isConfirmed) return;
    }

    setIsSubmittingComplete(true);
    try {
      const payload = skipFeedback
        ? {}
        : {
          feedbackRating: completeRating,
          feedbackCovered: completeCovered.trim() || undefined,
          feedbackNotes: completeNotes.trim() || undefined,
        };

      const res = await fetch(`/api/sessions/${completeTargetLesson.id}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to complete lesson.");
        setIsSubmittingComplete(false);
        return;
      }

      setActionMessage(data.message || "Lesson saved and marked as completed.");
      setIsCompleteModalOpen(false);
      setCompleteTargetLesson(null);
      await refreshAllData();
      setTimeout(() => setActionMessage(""), 4000);
    } catch {
      alert("Network error.");
    } finally {
      setIsSubmittingComplete(false);
    }
  };

  // Export current week's schedule as multi-event .ics file
  const handleExportWeekSchedule = () => {
    const now = new Date();
    const currentDay = now.getDay();
    const diffToMonday = (currentDay === 0 ? -6 : 1) - currentDay;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    const weekSessions = sessions.filter((s) => {
      const t = new Date(s.scheduledStartTime).getTime();
      return t >= monday.getTime() && t <= sunday.getTime() && s.status !== "CANCELLED";
    });

    if (weekSessions.length === 0) {
      alert(
        `No lessons scheduled for this week (${monday.toLocaleDateString([], {
          weekday: "short",
          month: "short",
          day: "numeric",
        })} - ${sunday.toLocaleDateString([], {
          weekday: "short",
          month: "short",
          day: "numeric",
        })}).`
      );
      return;
    }

    const portalUrl = getCanonicalPortalUrl();
    const events: CalendarEvent[] = weekSessions.map((s) => {
      const studentDirectUrl = s.tutee?.magicKey
        ? `${portalUrl}/student?key=${encodeURIComponent(s.tutee.magicKey)}`
        : `${portalUrl}/student`;
      return {
        id: s.id,
        title: `${s.title} (${s.tutee?.name || "Student"} & ${formatTutorName(s.tutor?.name)})`,
        description: `LB Maths Tuition Lesson.\nTutor: ${formatTutorName(s.tutor?.name)}\nStudent: ${s.tutee?.name || "Student"}\nMeeting: ${s.teamsMeetingUrl || "See portal lobby"}\nStudent Direct Link: ${studentDirectUrl}\nNotes: ${s.notes || "None"}`,
        location: s.teamsMeetingUrl || `${portalUrl}/admin`,
        url: s.teamsMeetingUrl || `${portalUrl}/admin`,
        startTime: s.scheduledStartTime,
        endTime: s.scheduledEndTime,
        tutorName: formatTutorName(s.tutor?.name) || "Tutor",
        studentName: s.tutee?.name,
        studentMagicKey: s.tutee?.magicKey || undefined,
      };
    });

    const dateSlug = monday.toISOString().slice(0, 10);
    downloadMultiEventICS(events, `lb-maths-week-${dateSlug}.ics`);
    setActionMessage(`Exported ${events.length} lessons for the week to .ics calendar.`);
    setTimeout(() => setActionMessage(""), 4000);
  };

  // Cancel Lesson Handler - opens modal for optional cancellation reason
  const handleCancelSession = (session: any) => {
    if (!session) return;
    setCancelTargetLesson(session);
    setIsCancelModalOpen(true);
  };

  // Open Reschedule Modal
  const handleOpenReschedule = (session: any) => {
    if (!session) return;
    setRescheduleTargetLesson(session);
    setIsRescheduleOpen(true);
  };

  // Open Per-Session Audit Timeline Modal
  const handleOpenSessionAudit = async (session: any) => {
    if (!session) return;
    setSessionAuditTarget(session);
    setIsSessionAuditOpen(true);
    setIsLoadingSessionAudit(true);
    setSessionAuditLogs([]);
    try {
      const res = await fetch(`/api/admin/audit-logs?sessionId=${session.id}`);
      if (res.ok) {
        const data = await res.json();
        setSessionAuditLogs(data.auditLogs || []);
      }
    } catch (err) {
      console.error("Failed to fetch session audit logs:", err);
    } finally {
      setIsLoadingSessionAudit(false);
    }
  };

  const copyMagicLink = async (key?: string | null) => {
    if (!key) return;
    const url = `${getCanonicalPortalUrl()}/student?key=${encodeURIComponent(key)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } catch { }
  };

  // Data retention policy: 90 days of no lessons flags student profile for erasure per UK GDPR Art. 5(1)(e)
  const RETENTION_THRESHOLD_DAYS = 90;

  // Helper to compute inactivity and data retention flag for a student
  const getStudentInactivityInfo = (st: any) => {
    const studentSessions = sessions.filter(
      (s) => s.tuteeId === st.id && s.status !== "CANCELLED"
    );

    const now = currentTime;
    const hasUpcoming = studentSessions.some(
      (s) => new Date(s.scheduledEndTime).getTime() > now
    );

    if (hasUpcoming) {
      return {
        daysSinceLastLesson: 0,
        lastLessonDate: null,
        hasUpcoming: true,
        isFlaggedForRetention: false,
        noLessonsEver: studentSessions.length === 0,
      };
    }

    let referenceMs: number;
    let lastLessonDate: Date | null = null;

    if (studentSessions.length > 0) {
      const pastTimes = studentSessions.map((s) => new Date(s.scheduledEndTime).getTime());
      referenceMs = Math.max(...pastTimes);
      lastLessonDate = new Date(referenceMs);
    } else {
      referenceMs = new Date(st.createdAt || 0).getTime();
      lastLessonDate = null;
    }

    const daysSinceLastLesson = Math.max(0, Math.floor((now - referenceMs) / (1000 * 60 * 60 * 24)));
    const isFlaggedForRetention = daysSinceLastLesson >= RETENTION_THRESHOLD_DAYS;

    return {
      daysSinceLastLesson,
      lastLessonDate,
      hasUpcoming: false,
      isFlaggedForRetention,
      noLessonsEver: studentSessions.length === 0,
    };
  };

  const flaggedStudentsCount = useMemo(() => {
    return students.filter((st) => getStudentInactivityInfo(st).isFlaggedForRetention).length;
  }, [students, sessions, currentTime]);

  const lockedStudentsCount = useMemo(() => {
    return students.filter(
      (st) => st.pinLockedUntil && new Date(st.pinLockedUntil).getTime() > currentTime
    ).length;
  }, [students, currentTime]);

  // Memoized filtered students list
  const filteredStudents = useMemo(() => {
    return students
      .filter((st) => {
        // 1. Search term: matches student name, PIN, magic key, or assigned tutor name
        if (studentSearchTerm.trim()) {
          const q = studentSearchTerm.toLowerCase();
          const matchName = st.name.toLowerCase().includes(q);
          const matchPin = (st.pin || "").toLowerCase().includes(q);
          const matchKey = (st.magicKey || "").toLowerCase().includes(q);
          const matchTutor = (st.assignedTutor?.name || "").toLowerCase().includes(q);
          if (!matchName && !matchPin && !matchKey && !matchTutor) return false;
        }

        // 2. Filter by assigned tutor
        if (studentTutorFilter === "UNASSIGNED") {
          if (st.assignedTutorId) return false;
        } else if (studentTutorFilter !== "ALL") {
          if (st.assignedTutorId !== studentTutorFilter) return false;
        }

        // 3. Filter by lesson status
        if (studentLessonFilter !== "ALL") {
          const now = Date.now();
          const hasUpcoming = sessions.some(
            (s) =>
              s.tuteeId === st.id &&
              s.status !== "COMPLETED" &&
              s.status !== "CANCELLED" &&
              new Date(s.scheduledEndTime).getTime() > now
          );
          if (studentLessonFilter === "HAS_UPCOMING" && !hasUpcoming) return false;
          if (studentLessonFilter === "NO_UPCOMING" && hasUpcoming) return false;
        }

        // 4. Filter by student account status or retention flag
        if (studentStatusFilter === "ACTIVE" && st.active === false) return false;
        if (studentStatusFilter === "INACTIVE" && st.active !== false) return false;
        if (studentStatusFilter === "FLAGGED") {
          const info = getStudentInactivityInfo(st);
          if (!info.isFlaggedForRetention) return false;
        }
        if (studentStatusFilter === "PIN_LOCKED") {
          const isLocked = Boolean(st.pinLockedUntil && new Date(st.pinLockedUntil).getTime() > currentTime);
          if (!isLocked) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (studentSortBy === "name_asc") return a.name.localeCompare(b.name);
        if (studentSortBy === "name_desc") return b.name.localeCompare(a.name);
        if (studentSortBy === "tutor") {
          const tA = a.assignedTutor?.name || "zzz";
          const tB = b.assignedTutor?.name || "zzz";
          return tA.localeCompare(tB);
        }
        if (studentSortBy === "newest") {
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        }
        return 0;
      });
  }, [students, studentSearchTerm, studentTutorFilter, studentLessonFilter, studentStatusFilter, studentSortBy, sessions, currentTime]);

  // Memoized filtered tutors list
  const filteredTutors = useMemo(() => {
    return tutors
      .filter((t) => {
        // 1. Search term: matches tutor name, email, or any assigned student's name
        if (tutorSearchTerm.trim()) {
          const q = tutorSearchTerm.toLowerCase();
          const matchName = t.name.toLowerCase().includes(q);
          const matchEmail = (t.email || "").toLowerCase().includes(q);
          const matchStudent = (t.assignedStudents || []).some((st: any) =>
            st.name.toLowerCase().includes(q)
          );
          if (!matchName && !matchEmail && !matchStudent) return false;
        }

        // 2. Filter by student
        if (tutorStudentFilter === "HAS_STUDENTS") {
          if (!t.assignedStudents || t.assignedStudents.length === 0) return false;
        } else if (tutorStudentFilter === "NO_STUDENTS") {
          if (t.assignedStudents && t.assignedStudents.length > 0) return false;
        } else if (tutorStudentFilter !== "ALL") {
          const hasAssigned = (t.assignedStudents || []).some(
            (st: any) => st.id === tutorStudentFilter
          );
          const hasSession = sessions.some(
            (s) => s.tutorId === t.id && s.tuteeId === tutorStudentFilter
          );
          if (!hasAssigned && !hasSession) return false;
        }

        // 3. Filter by role
        if (tutorRoleFilter !== "ALL") {
          if (t.role !== tutorRoleFilter) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (tutorSortBy === "name_asc") return a.name.localeCompare(b.name);
        if (tutorSortBy === "name_desc") return b.name.localeCompare(a.name);
        if (tutorSortBy === "students_count") {
          return (b.assignedStudents?.length || 0) - (a.assignedStudents?.length || 0);
        }
        if (tutorSortBy === "newest") {
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        }
        return 0;
      });
  }, [tutors, tutorSearchTerm, tutorStudentFilter, tutorRoleFilter, tutorSortBy, sessions]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0b1120]">
        <Navbar />
        <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
          Loading Admin Dashboard...
        </div>
      </div>
    );
  }

  const isAdminLessonLive =
    activeLesson &&
    (activeLesson.status === "IN_PROGRESS" ||
      (currentTime >= new Date(activeLesson.scheduledStartTime).getTime() &&
        currentTime < new Date(activeLesson.scheduledEndTime).getTime() &&
        activeLesson.status !== "COMPLETED" &&
        activeLesson.status !== "CANCELLED"));

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0b1120] text-slate-800 dark:text-slate-100 transition-colors duration-200">
      <Navbar user={currentUser} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#1e293b] p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#48A5EE]">
              Admin Hub
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight mt-0.5">
              LB Maths Tuition Dashboard
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Schedule lessons, manage students &amp; PINs, and assign tutors
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsCalculatorOpen(true)}
              className="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer border border-slate-200/80 dark:border-slate-700"
              title="Open Casio fx-83GTX ClassWiz Scientific Calculator"
            >
              <Calculator className="w-4 h-4 text-[#48A5EE]" />
              <span>fx-83GTX</span>
            </button>
            <button
              onClick={() => setIsFormulaSheetOpen(true)}
              className="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer border border-slate-200/80 dark:border-slate-700"
              title="Open quick GCSE & A-Level Maths Formula Reference"
            >
              <BookOpen className="w-4 h-4 text-[#48A5EE]" />
              <span>Formula Sheet</span>
            </button>
            <button
              onClick={handleOpenTimetable}
              className="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer border border-slate-200/80 dark:border-slate-700"
              title="Open Interactive Weekly Timetable & Schedule Grid"
            >
              <Calendar className="w-4 h-4 text-[#48A5EE]" />
              <span>Timetable</span>
            </button>
            <button
              onClick={() => {
                setFindSlotInitialStudentId("");
                setIsFindSlotOpen(true);
              }}
              className="py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
              title="Find available open slots matching tutor and student calendars"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Find Open Slot</span>
            </button>
            <button
              onClick={() => {
                setSelectedStudentId("");
                setIsNewLessonOpen(true);
              }}
              className="py-2.5 px-4 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>Schedule Lesson</span>
            </button>
          </div>
        </div>


        {/* NEXT / ACTIVE SCHEDULED MEETING DECK (With visible PIN and Magic Link) */}
        {activeLesson && (
          <div className="bg-white dark:bg-[#1e293b] rounded-3xl p-4 sm:p-6 border-2 border-[#48A5EE]/40 shadow-sm space-y-4">
            {/* 1. Header: Details on left, PIN & Magic Link card on right */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      isAdminLessonLive
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : activeLesson.status === "DELAYED"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        : "bg-[#48A5EE]/15 text-[#48A5EE]"
                    }`}
                  >
                    ● {isAdminLessonLive ? "Live Now" : activeLesson.status === "DELAYED" ? `Delayed (+${activeLesson.delayMinutes}m)` : activeLesson.status === "IN_PROGRESS" ? "In Progress" : activeLesson.status}
                  </span>

                  <LessonCountdownBadge
                    startTime={activeLesson.scheduledStartTime}
                    currentTime={currentTime}
                    status={activeLesson.status}
                    isLive={isAdminLessonLive}
                  />

                  <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {new Date(activeLesson.scheduledStartTime).toLocaleDateString([], {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                    <span>&bull;</span>
                    <Clock className="w-3.5 h-3.5 text-[#48A5EE]" />
                    {new Date(activeLesson.scheduledStartTime).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    –{" "}
                    {new Date(activeLesson.scheduledEndTime).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                <h3 className="text-lg sm:text-xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">
                  {activeLesson.title}
                </h3>

                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                  <span className="flex items-center gap-1.5">
                    <span>Tutor: <strong className="text-slate-700 dark:text-slate-200">{formatTutorName(activeLesson.tutor?.name)}</strong></span>
                    <OnlineBadge isOnline={isOnline(activeLesson.tutor?.id)} label="Online" offlineLabel="Offline" size="xs" />
                  </span>
                  <span>&bull;</span>
                  <span className="flex items-center gap-1.5">
                    <span>Student: <strong className="text-slate-700 dark:text-slate-200">{activeLesson.tutee?.name}</strong></span>
                    <OnlineBadge isOnline={isOnline(activeLesson.tutee?.id)} label="Student Online" offlineLabel="Student Offline" size="xs" />
                  </span>
                </div>

                {/* STUDENT TOPIC FOR TODAY */}
                {activeLesson.studentTopic && (
                  <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>Student&apos;s topic: {activeLesson.studentTopic}</span>
                  </div>
                )}
              </div>

              {/* VISIBLE STUDENT PIN & MAGIC LINK FOR THIS SCHEDULED MEETING */}
              <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <Key className="w-3.5 h-3.5 text-[#48A5EE]" />
                  <span className="text-xs text-slate-500 dark:text-slate-400">PIN:</span>
                  <strong className="text-xs font-mono font-extrabold text-slate-800 dark:text-slate-100">
                    {activeLesson.tutee?.pin || "----"}
                  </strong>
                </div>

                <button
                  onClick={() => copyMagicLink(activeLesson.tutee?.magicKey)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] font-bold text-xs transition-colors cursor-pointer"
                  title="1-Click Copy Magic Link"
                >
                  {copiedKey === activeLesson.tutee?.magicKey ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <button
                  onClick={() => handleCycleMagicLink(activeLesson.tutee?.id, activeLesson.tutee?.name)}
                  disabled={cyclingStudentId === activeLesson.tutee?.id}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 text-slate-600 dark:text-slate-300 hover:text-amber-800 transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                  title="Cycle Magic Link (generate new link, invalidate old)"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cyclingStudentId === activeLesson.tutee?.id ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            {/* 2. DEDICATED DELAY NOTICE BANNER (Clean horizontal banner when delayed) */}
            {(activeLesson.delayMinutes > 0 || activeLesson.status === "DELAYED") && (
              <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-300 font-semibold min-w-0">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div className="space-y-0.5">
                    <span className="font-bold">
                      Lesson start delayed by {activeLesson.delayMinutes} minutes.
                    </span>
                    {activeLesson.delayReason && (
                      <p className="text-amber-700 dark:text-amber-300/90 text-[11px] font-medium break-words">
                        Reason: {activeLesson.delayReason}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleResetStartTime(activeLesson)}
                  disabled={isResettingStartTime}
                  className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-bold text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer self-start sm:self-auto shrink-0 disabled:opacity-50"
                  title={`Reset start time back to original schedule (removes ${activeLesson.delayMinutes}m delay)`}
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Reset Start Time</span>
                </button>
              </div>
            )}

            {/* 3. PERSONAL REMINDER, STUDENT/TUTOR NOTES & ATTENDANCE CONFIRMATION TOGGLES */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {/* Badges/Buttons Group */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Reminder Badge/Button */}
                {activeLesson.adminReminder ? (
                  <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs shrink-0">
                    <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-semibold">Reminder: {activeLesson.adminReminder}</span>
                    <button
                      onClick={() => {
                        setReminderModalSession(activeLesson);
                        setEditReminderText(activeLesson.adminReminder || "");
                      }}
                      className="ml-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 underline hover:text-amber-900 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setReminderModalSession(activeLesson);
                      setEditReminderText("");
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer border border-slate-200 dark:border-slate-700 shrink-0"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#48A5EE]" />
                    <span>+ Add Reminder</span>
                  </button>
                )}

                {/* Notes Badge/Button */}
                {activeLesson.notes ? (
                  <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs shrink-0">
                    <FileText className="w-3.5 h-3.5 text-[#48A5EE] shrink-0" />
                    <span className="font-semibold">Notes: {activeLesson.notes}</span>
                    <button
                      onClick={() => {
                        setNotesModalSession(activeLesson);
                        setEditNotesText(activeLesson.notes || "");
                      }}
                      className="ml-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 underline hover:text-blue-900 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setNotesModalSession(activeLesson);
                      setEditNotesText("");
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer border border-slate-200 dark:border-slate-700 shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#48A5EE]" />
                    <span>+ Add Notes</span>
                  </button>
                )}
              </div>

              {/* Attendance Confirmation Group (kept together on one line) */}
              <div className="flex items-center gap-1.5 shrink-0">
                {/* Tutor Confirmation Toggle */}
                <button
                  type="button"
                  onClick={() => handleToggleConfirmation(activeLesson.id, "tutor", Boolean(activeLesson.tutorConfirmed))}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border whitespace-nowrap ${
                    activeLesson.tutorConfirmed
                      ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                  title="Click to toggle Tutor Confirmation"
                >
                  {activeLesson.tutorConfirmed ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Tutor: Confirmed ✓</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Tutor: Pending</span>
                    </>
                  )}
                </button>

                {/* Student Confirmation Toggle */}
                <button
                  type="button"
                  onClick={() => handleToggleConfirmation(activeLesson.id, "tutee", Boolean(activeLesson.tuteeConfirmed))}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border whitespace-nowrap ${
                    activeLesson.tuteeConfirmed
                      ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                  title="Click to toggle Student Confirmation"
                >
                  {activeLesson.tuteeConfirmed ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Student: Confirmed ✓</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Student: Pending</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 4. DEDICATED FULL-WIDTH ACTION BUTTONS TOOLBAR */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              {!isAdminLessonLive && (
                <button
                  onClick={handleStartNow}
                  className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Start Lesson Now</span>
                </button>
              )}

              <DelayDropdownMenu
                session={activeLesson}
                onApplyDelay={(mins, reason) => handleConfirmDelay(mins, reason, activeLesson.id)}
                onOpenReasonModal={(mins, s) => handleOpenDelayModal(mins, s)}
                onResetStartTime={handleResetStartTime}
                isResettingStartTime={isResettingStartTime}
              />
              {(activeLesson.delayMinutes > 0 || activeLesson.status === "DELAYED") && (
                <button
                  type="button"
                  onClick={() => handleResetStartTime(activeLesson)}
                  disabled={isResettingStartTime}
                  className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  title={`Reset start time back to original schedule (removes ${activeLesson.delayMinutes}m delay)`}
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Reset Start Time</span>
                </button>
              )}

              <button
                onClick={() => openCompleteModal(activeLesson)}
                className="py-2 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
                title="Mark lesson completed and optionally add personal rating, topics & notes"
              >
                <CheckCircle2 className="w-3.5 h-3.5 inline mr-1 text-emerald-600" />
                <span>Mark Done / Review</span>
              </button>

              <button
                onClick={() => handleOpenReschedule(activeLesson)}
                className="py-2 px-3 rounded-xl bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-bold text-xs border border-purple-200 dark:border-purple-800 transition-colors cursor-pointer flex items-center gap-1"
                title="Reschedule this lesson"
              >
                <CalendarClock className="w-3.5 h-3.5 text-purple-500" />
                <span>Reschedule</span>
              </button>

              <button
                onClick={() => handleCancelSession(activeLesson)}
                className="py-2 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 font-bold text-xs border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer flex items-center gap-1"
                title="Cancel this lesson"
              >
                <XCircle className="w-3.5 h-3.5 text-rose-500" />
                <span>Cancel</span>
              </button>

              <button
                onClick={() => handleOpenSessionAudit(activeLesson)}
                className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer flex items-center gap-1"
                title="View lesson history & audit trail"
              >
                <History className="w-3.5 h-3.5 text-slate-500" />
                <span>Audit</span>
              </button>
            </div>

            {/* Quick Teams Link input */}
            <form onSubmit={handleSaveTeamsUrl} className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs flex-wrap gap-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 flex-wrap">
                  <Video className="w-4 h-4 text-[#48A5EE] shrink-0" />
                  <span>Teams Meeting Link</span>
                  <span
                    className="font-normal text-slate-400 cursor-help hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                    title={`This link will be displayed to the student ${activeLesson?.unlockEarlyMinutes ?? 5} minutes before the lesson`}
                  >
                    (Enter ~{(activeLesson?.unlockEarlyMinutes ?? 5) + 5} mins before lesson):
                  </span>
                  {activeLesson?.teamsMeetingUrl ? (
                    teamsUrlInput.trim() === activeLesson.teamsMeetingUrl.trim() ? (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shadow-2xs"
                        title="Teams meeting link is saved and active for this lesson"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Saved &amp; Sent to Student</span>
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shadow-2xs"
                        title="You have unsaved changes in the input. Click 'Save Link' to update."
                      >
                        <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Unsaved Changes</span>
                      </span>
                    )
                  ) : teamsUrlInput.trim() ? (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shadow-2xs"
                      title="Click 'Save Link' to save and send to student"
                    >
                      <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Unsaved Link</span>
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                      title="No Teams meeting link has been saved yet"
                    >
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>Link Pending</span>
                    </span>
                  )}
                </span>
                {teamsSuccess && (
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{teamsSuccess}</span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  placeholder="https://teams.microsoft.com/l/meetup-join/..."
                  value={teamsUrlInput}
                  onChange={(e) => setTeamsUrlInput(e.target.value)}
                  className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
                <div className="flex items-center gap-2 shrink-0">
                  {activeLessonPrevTeamsUrl && teamsUrlInput !== activeLessonPrevTeamsUrl && (
                    <button
                      type="button"
                      onClick={handleUsePreviousTeamsUrl}
                      disabled={isUpdatingTeams}
                      className="flex-1 sm:flex-initial py-2 px-3.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-bold text-xs shadow-2xs transition-all cursor-pointer whitespace-nowrap disabled:opacity-50 flex items-center justify-center gap-1.5"
                      title={`Set to link used in previous lesson: ${activeLessonPrevTeamsUrl}`}
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span>Use Previous Link</span>
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isUpdatingTeams}
                    className="flex-1 sm:flex-initial py-2 px-4 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold text-xs shadow-sm transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5 inline mr-1" />
                    <span>Save Link</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* Subtle Admin Quick Stats Strip */}
        {(() => {
          const now = new Date();
          const todayLessons = sessions.filter((s) => {
            const d = new Date(s.scheduledStartTime);
            return (
              d.getFullYear() === now.getFullYear() &&
              d.getMonth() === now.getMonth() &&
              d.getDate() === now.getDate() &&
              s.status !== "CANCELLED"
            );
          });
          const completedUnpaid = sessions.filter(
            (s) => !s.tutorPaid && s.status !== "CANCELLED" && (s.status === "COMPLETED" || new Date(s.scheduledEndTime).getTime() <= now.getTime())
          );
          const totalUnpaid = completedUnpaid.reduce((sum, s) => sum + getSessionTutorPay(s, billingDurationMode), 0);
          const pendingConfirmations = sessions.filter(
            (s) => (s.status === "SCHEDULED" || s.status === "DELAYED") && new Date(s.scheduledEndTime).getTime() > now.getTime() && (!s.tuteeConfirmed || !s.tutorConfirmed)
          );

          return (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white dark:bg-[#1e293b] border border-slate-200/80 dark:border-slate-800 text-xs shadow-xs">
              <div className="flex flex-wrap items-center gap-3 sm:gap-6 text-slate-600 dark:text-slate-300 font-medium">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#48A5EE]" />
                  <span>Today&apos;s Lessons:</span>
                  <strong className="text-slate-800 dark:text-slate-100">{todayLessons.length}</strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>Pending Tutor Payout:</span>
                  <strong className="text-amber-700 dark:text-amber-400">
                    {formatCurrency(totalUnpaid)} ({completedUnpaid.length} {completedUnpaid.length === 1 ? "lesson" : "lessons"})
                  </strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-purple-500" />
                  <span>Pending Attendance:</span>
                  <strong className="text-purple-700 dark:text-purple-300">{pendingConfirmations.length}</strong>
                </span>
              </div>
            </div>
          );
        })()}

        {/* Tab Switcher */}
        <div className="grid grid-cols-7 sm:flex sm:items-center gap-1 sm:gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          <button
            onClick={() => setActiveTab("lessons")}
            className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-1.5 py-2 px-0.5 sm:px-4 rounded-xl text-center font-bold transition-all cursor-pointer ${activeTab === "lessons"
                ? "bg-[#48A5EE] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            title={`${upcomingLessonsCount} upcoming lessons scheduled`}
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden text-[9px] leading-tight">Lessons</span>
            <span className="hidden sm:inline text-xs">Lessons ({upcomingLessonsCount})</span>
          </button>
          <button
            onClick={() => setActiveTab("students")}
            className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-1.5 py-2 px-0.5 sm:px-4 rounded-xl text-center font-bold transition-all cursor-pointer relative ${activeTab === "students"
                ? "bg-[#48A5EE] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
          >
            <div className="relative">
              <Users className="w-3.5 h-3.5 shrink-0" />
              {lockedStudentsCount > 0 && (
                <span className="sm:hidden absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
              )}
            </div>
            <span className="sm:hidden text-[9px] leading-tight">Students</span>
            <span className="hidden sm:inline text-xs">Students &amp; PINs ({students.length})</span>
            {lockedStudentsCount > 0 && (
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold animate-pulse">
                {lockedStudentsCount} locked
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("tutors")}
            className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-1.5 py-2 px-0.5 sm:px-4 rounded-xl text-center font-bold transition-all cursor-pointer ${activeTab === "tutors"
                ? "bg-[#48A5EE] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
          >
            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden text-[9px] leading-tight">Tutors</span>
            <span className="hidden sm:inline text-xs">Tutors ({tutors.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("resources")}
            className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-1.5 py-2 px-0.5 sm:px-4 rounded-xl text-center font-bold transition-all cursor-pointer ${activeTab === "resources"
                ? "bg-[#48A5EE] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden text-[9px] leading-tight">Library</span>
            <span className="hidden sm:inline text-xs">Shared Resources</span>
          </button>
          <button
            onClick={() => {
              setActiveTab("audit");
              loadAuditLogs();
            }}
            className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-1.5 py-2 px-0.5 sm:px-4 rounded-xl text-center font-bold transition-all cursor-pointer ${activeTab === "audit"
                ? "bg-[#48A5EE] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden text-[9px] leading-tight">Logs</span>
            <span className="hidden sm:inline text-xs">Activity Logs {auditLogsLoaded ? `(${auditLogs.length})` : ""}</span>
          </button>
          <button
            onClick={() => setActiveTab("analytics")}
            className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-1.5 py-2 px-0.5 sm:px-4 rounded-xl text-center font-bold transition-all cursor-pointer ${activeTab === "analytics"
                ? "bg-[#48A5EE] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
          >
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden text-[9px] leading-tight">Stats</span>
            <span className="hidden sm:inline text-xs">Business Analytics</span>
          </button>
          <button
            onClick={() => setActiveTab("settings")}
            className={`flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-1.5 py-2 px-0.5 sm:px-4 rounded-xl text-center font-bold transition-all cursor-pointer ${activeTab === "settings"
                ? "bg-[#48A5EE] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
          >
            <Settings className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden text-[9px] leading-tight">Settings</span>
            <span className="hidden sm:inline text-xs">Settings</span>
          </button>
        </div>

        {/* TAB 1: ALL LESSONS BREAKDOWN (Upcoming, Completed Unpaid, Archived Paid) */}
        {activeTab === "lessons" && (() => {
          const nowMs = currentTime;

          // Filter by search term, tutor, student, and date range
          const filtered = sessions.filter((s) => {
            if (lessonTutorFilter !== "ALL" && s.tutorId !== lessonTutorFilter) return false;
            if (lessonStudentFilter !== "ALL" && s.tuteeId !== lessonStudentFilter) return false;

            // Date Range / Month Filter
            if (lessonDateRange !== "ALL") {
              const sDate = new Date(s.scheduledStartTime);
              const nowDate = new Date(nowMs);

              if (lessonDateRange === "TODAY") {
                const isToday =
                  sDate.getFullYear() === nowDate.getFullYear() &&
                  sDate.getMonth() === nowDate.getMonth() &&
                  sDate.getDate() === nowDate.getDate();
                if (!isToday) return false;
              } else if (lessonDateRange === "THIS_WEEK") {
                const day = nowDate.getDay();
                const diffToMonday = (day === 0 ? -6 : 1) - day;
                const monday = new Date(nowDate);
                monday.setDate(nowDate.getDate() + diffToMonday);
                monday.setHours(0, 0, 0, 0);

                const sunday = new Date(monday);
                sunday.setDate(monday.getDate() + 6);
                sunday.setHours(23, 59, 59, 999);

                const sTime = sDate.getTime();
                if (sTime < monday.getTime() || sTime > sunday.getTime()) return false;
              } else if (lessonDateRange === "THIS_MONTH") {
                const isThisMonth =
                  sDate.getFullYear() === nowDate.getFullYear() &&
                  sDate.getMonth() === nowDate.getMonth();
                if (!isThisMonth) return false;
              }
            }

            if (lessonSearchTerm.trim()) {
              const q = lessonSearchTerm.toLowerCase();
              const stName = (s.tutee?.name || "").toLowerCase();
              const tuName = (s.tutor?.name || "").toLowerCase();
              const title = (s.title || "").toLowerCase();
              const covered = (s.feedbackCovered || "").toLowerCase();
              if (!stName.includes(q) && !tuName.includes(q) && !title.includes(q) && !covered.includes(q)) {
                return false;
              }
            }
            return true;
          });

          // Sort function: for past/archived lessons, "soonest" defaults to closest in time (most recent first)
          const sortList = (list: any[], isPast = false) => {
            return [...list].sort((a, b) => {
              if (lessonSortBy === "soonest") {
                if (isPast) {
                  return new Date(b.scheduledStartTime).getTime() - new Date(a.scheduledStartTime).getTime();
                }
                return new Date(a.scheduledStartTime).getTime() - new Date(b.scheduledStartTime).getTime();
              }
              if (lessonSortBy === "newest") {
                return new Date(b.scheduledStartTime).getTime() - new Date(a.scheduledStartTime).getTime();
              }
              if (lessonSortBy === "oldest") {
                return new Date(a.scheduledStartTime).getTime() - new Date(b.scheduledStartTime).getTime();
              }
              if (lessonSortBy === "student") {
                return (a.tutee?.name || "").localeCompare(b.tutee?.name || "");
              }
              if (lessonSortBy === "tutor") {
                return (a.tutor?.name || "").localeCompare(b.tutor?.name || "");
              }
              if (lessonSortBy === "rating") {
                return (b.feedbackRating || 0) - (a.feedbackRating || 0);
              }
              return 0;
            });
          };

          // 1. Upcoming: strictly unpaid, NOT completed/cancelled, and scheduled end time is in the future
          const upcomingList = sortList(
            filtered.filter((s) => {
              const endMs = new Date(s.scheduledEndTime).getTime();
              const isDone = s.status === "COMPLETED" || s.status === "CANCELLED";
              return !s.tutorPaid && !isDone && endMs > nowMs;
            }),
            false
          );

          // 2. Completed (Tutor Not Paid): strictly unpaid, NOT cancelled, and (completed OR scheduled end time has passed)
          const completedUnpaidList = sortList(
            filtered.filter((s) => {
              const endMs = new Date(s.scheduledEndTime).getTime();
              const isDoneOrPassed = s.status === "COMPLETED" || endMs <= nowMs;
              return !s.tutorPaid && s.status !== "CANCELLED" && isDoneOrPassed;
            }),
            true
          );

          // Total payout sum for all completed unpaid lessons
          const totalUnpaidTutorPayout = completedUnpaidList.reduce(
            (sum, s) => sum + getSessionTutorPay(s, billingDurationMode),
            0
          );

          // Breakdown of completed unpaid lessons grouped by tutor
          const unpaidTutorBreakdown = (() => {
            const map = new Map<string, { tutor: any; sessions: any[]; totalPayout: number }>();
            for (const s of completedUnpaidList) {
              const tid = s.tutorId || "unknown";
              const existing = map.get(tid) || {
                tutor: s.tutor,
                sessions: [],
                totalPayout: 0,
              };
              existing.sessions.push(s);
              existing.totalPayout += getSessionTutorPay(s, billingDurationMode);
              map.set(tid, existing);
            }
            return Array.from(map.values());
          })();

          // Matching lessons for batch archive date range
          const batchMatchingSessions = completedUnpaidList.filter((s) => {
            if (!batchArchiveStartDate || !batchArchiveEndDate) return true;
            const sStart = new Date(s.scheduledStartTime);
            const start = new Date(batchArchiveStartDate);
            start.setHours(0, 0, 0, 0);
            const end = new Date(batchArchiveEndDate);
            end.setHours(23, 59, 59, 999);
            return sStart >= start && sStart <= end;
          });
          const batchMatchingPayout = batchMatchingSessions.reduce(
            (sum, s) => sum + getSessionTutorPay(s, billingDurationMode),
            0
          );

          // 3. Archived (Tutor Paid): tutorPaid === true
          const archivedPaidList = sortList(
            filtered.filter((s) => s.tutorPaid),
            true
          );

          // 4. Cancelled: status === "CANCELLED"
          const cancelledList = sortList(
            filtered.filter((s) => s.status === "CANCELLED"),
            true
          );

          return (
            <div className="space-y-6">
              {/* Search, Filter & Sort Toolbar */}
              <div className="bg-white dark:bg-[#1e293b] rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      placeholder="Search by student, tutor, or topics covered..."
                      value={lessonSearchTerm}
                      onChange={(e) => setLessonSearchTerm(e.target.value)}
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 text-xs focus:outline-none focus:border-[#48A5EE]"
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Tutor Filter */}
                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                      <Filter className="w-3.5 h-3.5 text-[#48A5EE]" />
                      <select
                        value={lessonTutorFilter}
                        onChange={(e) => setLessonTutorFilter(e.target.value)}
                        className="bg-transparent text-slate-700 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer"
                      >
                        <option value="ALL">All Tutors</option>
                        {tutors.map((t) => (
                          <option key={t.id} value={t.id}>
                            {formatTutorName(t.name)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Student Filter */}
                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                      <Users className="w-3.5 h-3.5 text-[#48A5EE]" />
                      <select
                        value={lessonStudentFilter}
                        onChange={(e) => setLessonStudentFilter(e.target.value)}
                        className="bg-transparent text-slate-700 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer"
                      >
                        <option value="ALL">All Students</option>
                        {students.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Date Range / Month Filter */}
                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                      <Calendar className="w-3.5 h-3.5 text-[#48A5EE]" />
                      <select
                        value={lessonDateRange}
                        onChange={(e) => setLessonDateRange(e.target.value as any)}
                        className="bg-transparent text-slate-700 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer"
                      >
                        <option value="ALL">All Dates</option>
                        <option value="TODAY">Today</option>
                        <option value="THIS_WEEK">This Week</option>
                        <option value="THIS_MONTH">This Month</option>
                      </select>
                    </div>

                    {/* Sort Order */}
                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#48A5EE]" />
                      <select
                        value={lessonSortBy}
                        onChange={(e) => setLessonSortBy(e.target.value as any)}
                        className="bg-transparent text-slate-700 dark:text-slate-200 font-semibold focus:outline-none cursor-pointer"
                      >
                        <option value="soonest">Soonest First</option>
                        <option value="newest">Newest First</option>
                        <option value="oldest">Oldest First</option>
                        <option value="student">Student (A-Z)</option>
                        <option value="tutor">Tutor (A-Z)</option>
                        <option value="rating">Rating (Highest)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Status Summary Pills */}
                <div className="grid grid-cols-4 sm:flex sm:flex-wrap sm:items-center gap-1 sm:gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setIsUpcomingOpen(!isUpcomingOpen)}
                    className="py-1 px-1 sm:px-3 rounded-xl bg-[#48A5EE]/10 text-[#48A5EE] font-bold hover:bg-[#48A5EE]/20 transition-colors flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer text-center text-[10px] sm:text-xs"
                    title={isUpcomingOpen ? "Click to collapse" : "Click to expand"}
                  >
                    <span className="sm:hidden leading-tight">Upcoming ({upcomingList.length})</span>
                    <span className="hidden sm:inline">Upcoming: {upcomingList.length}</span>
                    <ChevronDown className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 transition-transform duration-200 ${isUpcomingOpen ? "rotate-180" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCompletedOpen(!isCompletedOpen)}
                    className="py-1 px-1 sm:px-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer text-center text-[10px] sm:text-xs"
                    title={isCompletedOpen ? "Click to collapse" : "Click to expand"}
                  >
                    <span className="sm:hidden leading-tight">Unpaid ({completedUnpaidList.length})</span>
                    <span className="hidden sm:inline">Pending Tutor Payout: {completedUnpaidList.length}</span>
                    <ChevronDown className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 transition-transform duration-200 ${isCompletedOpen ? "rotate-180" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCancelledOpen(!isCancelledOpen)}
                    className="py-1 px-1 sm:px-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer text-center text-[10px] sm:text-xs"
                    title={isCancelledOpen ? "Click to collapse" : "Click to expand"}
                  >
                    <span className="sm:hidden leading-tight">Cancelled ({cancelledList.length})</span>
                    <span className="hidden sm:inline">Cancelled: {cancelledList.length}</span>
                    <ChevronDown className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 transition-transform duration-200 ${isCancelledOpen ? "rotate-180" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsArchivedOpen(!isArchivedOpen)}
                    className="py-1 px-1 sm:px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer text-center text-[10px] sm:text-xs"
                    title={isArchivedOpen ? "Click to collapse" : "Click to expand"}
                  >
                    <span className="sm:hidden leading-tight">Paid ({archivedPaidList.length})</span>
                    <span className="hidden sm:inline">Archived &amp; Paid: {archivedPaidList.length}</span>
                    <ChevronDown className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 transition-transform duration-200 ${isArchivedOpen ? "rotate-180" : ""}`} />
                  </button>
                </div>
              </div>

              {/* 1. UPCOMING LESSONS (Shown at top) */}
              <div className="bg-white dark:bg-[#1e293b] rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <button
                  type="button"
                  onClick={() => setIsUpcomingOpen(!isUpcomingOpen)}
                  className={`w-full p-4 sm:p-5 flex items-center justify-between hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors text-left cursor-pointer ${isUpcomingOpen ? "border-b border-slate-100 dark:border-slate-800" : ""
                    }`}
                >
                  <div>
                    <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#48A5EE]" />
                      <span>Upcoming Lessons</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Future scheduled or in-progress lessons. Older finished lessons move automatically below.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-full bg-[#48A5EE]/15 text-[#48A5EE] text-xs font-bold">
                      {upcomingList.length} Scheduled
                    </span>
                    <div className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isUpcomingOpen ? "rotate-180" : ""}`} />
                    </div>
                  </div>
                </button>

                {isUpcomingOpen && (
                  <div className="space-y-3 pt-3">

                    {upcomingList.length === 0 ? (
                      <div className="text-center py-10 px-4 space-y-2">
                        <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
                        <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">No Upcoming Lessons</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Click &quot;Schedule Lesson&quot; above to book a new session.
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Mobile Card List (No horizontal scrolling on phone) */}
                        <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800">
                          {upcomingList.map((s) => {
                            const isRowLive =
                              s.status === "IN_PROGRESS" ||
                              (currentTime >= new Date(s.scheduledStartTime).getTime() &&
                                currentTime < new Date(s.scheduledEndTime).getTime() &&
                                s.status !== "COMPLETED" &&
                                s.status !== "CANCELLED");

                            return (
                              <div
                                key={s.id}
                                className="p-4 space-y-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors"
                              >
                                {/* 1. Student Name, Tutor, Online Badge & Live Status */}
                                <div className="flex items-start justify-between gap-2">
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenReschedule(s)}
                                        className="text-left font-bold text-slate-800 dark:text-slate-100 text-sm hover:text-[#48A5EE] transition-colors cursor-pointer"
                                      >
                                        {s.tutee?.name}
                                      </button>
                                      <OnlineBadge isOnline={isOnline(s.tutee?.id)} size="xs" showOffline={false} />
                                    </div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                                      with <span className="text-slate-700 dark:text-slate-200 font-semibold">{formatTutorName(s.tutor?.name)}</span>
                                      {s.title && s.title !== "Maths Tuition" && (
                                        <span className="ml-1 text-slate-400">({s.title})</span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                        isRowLive
                                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                          : s.status === "DELAYED"
                                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                          : "bg-[#48A5EE]/15 text-[#48A5EE]"
                                      }`}
                                    >
                                      {isRowLive
                                        ? "LIVE NOW"
                                        : s.status === "DELAYED" && s.delayMinutes
                                        ? `DELAYED (+${s.delayMinutes}m)`
                                        : s.status === "IN_PROGRESS"
                                        ? "IN PROGRESS"
                                        : s.status}
                                    </span>
                                    {s.delayReason && (
                                      <span className="text-[10px] text-amber-700 dark:text-amber-400 max-w-[120px] truncate" title={s.delayReason}>
                                        {s.delayReason}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* 2. Personal Reminder & Notes */}
                                {(s.adminReminder || s.notes) && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {s.adminReminder && (
                                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[10px]">
                                        <Bell className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                        <span className="font-medium truncate max-w-[180px]" title={s.adminReminder}>
                                          {s.adminReminder}
                                        </span>
                                        <button
                                          onClick={() => {
                                            setReminderModalSession(s);
                                            setEditReminderText(s.adminReminder || "");
                                          }}
                                          className="text-[9px] text-amber-700 dark:text-amber-300 underline font-bold cursor-pointer ml-0.5"
                                        >
                                          Edit
                                        </button>
                                      </div>
                                    )}
                                    {s.notes && (
                                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-[10px]">
                                        <FileText className="w-2.5 h-2.5 text-[#48A5EE] shrink-0" />
                                        <span className="font-medium truncate max-w-[180px]" title={s.notes}>
                                          {s.notes}
                                        </span>
                                        <button
                                          onClick={() => {
                                            setNotesModalSession(s);
                                            setEditNotesText(s.notes || "");
                                          }}
                                          className="text-[9px] text-blue-700 dark:text-blue-300 underline font-bold cursor-pointer ml-0.5"
                                        >
                                          Edit
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* 3. Time, Teams Link & PIN */}
                                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs">
                                  <div className="space-y-0.5">
                                    <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 text-[11px] font-mono">
                                      <Clock className="w-3 h-3 text-[#48A5EE]" />
                                      <span>
                                        {new Date(s.scheduledStartTime).toLocaleDateString([], {
                                          weekday: "short",
                                          month: "short",
                                          day: "numeric",
                                        })}{" "}
                                        &bull;{" "}
                                        {new Date(s.scheduledStartTime).toLocaleTimeString([], {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[11px]">
                                      {s.teamsMeetingUrl ? (
                                        <a
                                          href={s.teamsMeetingUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-[#48A5EE] font-semibold hover:underline inline-flex items-center gap-1"
                                        >
                                          <Video className="w-3 h-3" />
                                          <span>Teams Link</span>
                                        </a>
                                      ) : (
                                        <div className="flex items-center gap-1.5 text-[10px]">
                                          <span className="text-slate-400 italic">No Teams</span>
                                          {getPreviousLessonTeamsUrl(s) && (
                                            <button
                                              type="button"
                                              onClick={() => handleSetSessionPreviousTeamsUrl(s)}
                                              className="font-bold text-purple-600 dark:text-purple-400 underline cursor-pointer"
                                            >
                                              + Use Prev
                                            </button>
                                          )}
                                        </div>
                                      )}
                                      <AddToCalendar session={s} compact />
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px]">
                                      PIN: {s.tutee?.pin || "----"}
                                    </span>
                                    <button
                                      onClick={() => copyMagicLink(s.tutee?.magicKey)}
                                      className="px-2.5 py-1 rounded-lg bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] font-bold text-[11px] transition-colors cursor-pointer"
                                    >
                                      {copiedKey === s.tutee?.magicKey ? "Copied!" : "Link"}
                                    </button>
                                  </div>
                                </div>

                                {/* 4. Attendance Toggles & Delay */}
                                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleConfirmation(s.id, "tutor", Boolean(s.tutorConfirmed))}
                                      className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer border ${
                                        s.tutorConfirmed
                                          ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                                          : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                      }`}
                                    >
                                      <span>Tutor</span>
                                      <span className={s.tutorConfirmed ? "text-emerald-600 dark:text-emerald-400 font-extrabold" : ""}>
                                        {s.tutorConfirmed ? "✓" : "—"}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleToggleConfirmation(s.id, "tutee", Boolean(s.tuteeConfirmed))}
                                      className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer border ${
                                        s.tuteeConfirmed
                                          ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                                          : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                      }`}
                                    >
                                      <span>Student</span>
                                      <span className={s.tuteeConfirmed ? "text-emerald-600 dark:text-emerald-400 font-extrabold" : ""}>
                                        {s.tuteeConfirmed ? "✓" : "—"}
                                      </span>
                                    </button>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenDelayModal(s.delayMinutes || 10, s)}
                                      className={`px-2 py-1 rounded-lg font-bold text-[10px] transition-colors cursor-pointer flex items-center gap-0.5 border ${
                                        Boolean(s.delayMinutes && s.delayMinutes > 0)
                                          ? "bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                                          : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                      }`}
                                    >
                                      <FastForward className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                      <span>{Boolean(s.delayMinutes && s.delayMinutes > 0) ? `+${s.delayMinutes}m` : "+ Delay"}</span>
                                    </button>
                                    {Boolean(s.delayMinutes && s.delayMinutes > 0) && (
                                      <button
                                        type="button"
                                        onClick={() => handleResetStartTime(s)}
                                        disabled={isResettingStartTime}
                                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[10px] border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-50"
                                      >
                                        <RotateCcw className="w-2.5 h-2.5 text-slate-500" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* 5. Action Buttons Row */}
                                <div className="flex items-center gap-1.5 pt-1">
                                  <button
                                    onClick={() => handleOpenReschedule(s)}
                                    className="flex-1 py-1.5 px-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 text-purple-700 dark:text-purple-300 font-bold text-xs inline-flex items-center justify-center gap-1 transition-all cursor-pointer border border-purple-200 dark:border-purple-800"
                                  >
                                    <CalendarClock className="w-3.5 h-3.5 text-purple-500" />
                                    <span>Reschedule</span>
                                  </button>
                                  <button
                                    onClick={() => handleScheduleSameTimeNextWeek(s, 1)}
                                    className="py-1.5 px-2.5 rounded-xl bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] font-bold text-xs inline-flex items-center justify-center gap-1 transition-all cursor-pointer"
                                    title="Schedule next week (+7 days)"
                                  >
                                    <Repeat className="w-3 h-3" />
                                    <span>+1w</span>
                                  </button>
                                  <button
                                    onClick={() => handleScheduleSameTimeNextWeek(s, 2)}
                                    className="py-1.5 px-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-bold text-xs inline-flex items-center justify-center gap-1 transition-all cursor-pointer border border-purple-200 dark:border-purple-800"
                                    title="Schedule biweekly (+14 days)"
                                  >
                                    <Repeat className="w-3 h-3 text-purple-500" />
                                    <span>+2w</span>
                                  </button>
                                  <button
                                    onClick={() => handleCancelSession(s)}
                                    className="py-1.5 px-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold text-xs inline-flex items-center justify-center gap-1 transition-all cursor-pointer border border-rose-200 dark:border-rose-800"
                                    title="Cancel this lesson"
                                  >
                                    <XCircle className="w-3.5 h-3.5 text-rose-500" />
                                    <span>Cancel</span>
                                  </button>
                                  <button
                                    onClick={() => handleOpenSessionAudit(s)}
                                    className="p-1.5 rounded-xl text-slate-500 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors cursor-pointer"
                                    title="View Audit Trail"
                                  >
                                    <History className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteSession(s.id, s.title)}
                                    className="p-1.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                    title="Delete Lesson Permanently"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop Table View */}
                        <div className="hidden sm:block overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">
                              <tr>
                                <th className="px-3.5 py-2.5">Student &amp; Tutor</th>
                                <th className="px-3 py-2.5">Date &amp; Time</th>
                                <th className="px-3 py-2.5 text-center">Status &amp; Attendance</th>
                                <th className="px-3 py-2.5 text-center">PIN &amp; Delay</th>
                                <th className="px-3 py-2.5 text-center">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {upcomingList.map((s) => {
                                const isRowLive =
                                  s.status === "IN_PROGRESS" ||
                                  (currentTime >= new Date(s.scheduledStartTime).getTime() &&
                                    currentTime < new Date(s.scheduledEndTime).getTime() &&
                                    s.status !== "COMPLETED" &&
                                    s.status !== "CANCELLED");

                                return (
                                <tr
                                  key={s.id}
                                  onClick={(e) => {
                                    if ((e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
                                    handleOpenReschedule(s);
                                  }}
                                  className="hover:bg-blue-50/50 dark:hover:bg-blue-950/20 cursor-pointer transition-colors group/row"
                                  title="Click on lesson to edit time or reschedule"
                                >
                                  {/* 1. Student & Tutor */}
                                  <td className="px-3.5 py-2.5">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenReschedule(s)}
                                        className="text-left font-bold text-slate-800 dark:text-slate-100 hover:text-[#48A5EE] dark:hover:text-[#48A5EE] transition-colors cursor-pointer group flex items-center gap-1"
                                        title="Click to edit lesson time or reschedule"
                                      >
                                        <span>{s.tutee?.name}</span>
                                        <CalendarClock className="w-3 h-3 opacity-0 group-hover:opacity-100 text-[#48A5EE] transition-opacity shrink-0" />
                                      </button>
                                      <OnlineBadge isOnline={isOnline(s.tutee?.id)} size="xs" showOffline={false} />
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 flex-wrap">
                                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                                        with {formatTutorName(s.tutor?.name)}
                                      </span>
                                      {s.title && s.title !== "Maths Tuition" && (
                                        <>
                                          <span className="text-slate-300 dark:text-slate-600">&bull;</span>
                                          <span className="truncate max-w-[130px]" title={s.title}>{s.title}</span>
                                        </>
                                      )}
                                    </div>

                                    {/* Compact Personal Reminder & Notes */}
                                    <div className="flex flex-wrap items-center gap-1 mt-1">
                                      {s.adminReminder ? (
                                        <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[10px]">
                                          <Bell className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                          <span className="font-medium truncate max-w-[95px]" title={s.adminReminder}>
                                            {s.adminReminder}
                                          </span>
                                          <button
                                            onClick={() => {
                                              setReminderModalSession(s);
                                              setEditReminderText(s.adminReminder || "");
                                            }}
                                            className="text-[9px] text-amber-700 dark:text-amber-300 underline hover:text-amber-900 cursor-pointer font-bold"
                                            title="Edit Reminder"
                                          >
                                            Edit
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          onClick={() => {
                                            setReminderModalSession(s);
                                            setEditReminderText("");
                                          }}
                                          className="inline-flex items-center gap-0.5 text-[10px] text-slate-400 hover:text-[#48A5EE] transition-colors cursor-pointer"
                                          title="Add personal reminder"
                                        >
                                          <Bell className="w-2.5 h-2.5" />
                                          <span>+ Remind</span>
                                        </button>
                                      )}

                                      {s.notes ? (
                                        <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-[10px]">
                                          <FileText className="w-2.5 h-2.5 text-[#48A5EE] shrink-0" />
                                          <span className="font-medium truncate max-w-[95px]" title={s.notes}>
                                            {s.notes}
                                          </span>
                                          <button
                                            onClick={() => {
                                              setNotesModalSession(s);
                                              setEditNotesText(s.notes || "");
                                            }}
                                            className="text-[9px] text-blue-700 dark:text-blue-300 underline hover:text-blue-900 cursor-pointer font-bold"
                                            title="Edit Notes"
                                          >
                                            Edit
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          onClick={() => {
                                            setNotesModalSession(s);
                                            setEditNotesText("");
                                          }}
                                          className="inline-flex items-center gap-0.5 text-[10px] text-slate-400 hover:text-[#48A5EE] transition-colors cursor-pointer"
                                          title="Add notes"
                                        >
                                          <FileText className="w-2.5 h-2.5" />
                                          <span>+ Note</span>
                                        </button>
                                      )}
                                    </div>
                                  </td>

                                  {/* 2. Date & Time */}
                                  <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenReschedule(s)}
                                      className="text-left font-semibold text-slate-700 dark:text-slate-200 hover:text-[#48A5EE] dark:hover:text-[#48A5EE] transition-colors cursor-pointer group flex items-center gap-1 font-mono"
                                      title="Click to edit lesson time or reschedule"
                                    >
                                      <span>
                                        {new Date(s.scheduledStartTime).toLocaleDateString([], {
                                          weekday: "short",
                                          month: "short",
                                          day: "numeric",
                                        })}{" "}
                                        &bull;{" "}
                                        {new Date(s.scheduledStartTime).toLocaleTimeString([], {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })}
                                      </span>
                                      <CalendarClock className="w-3 h-3 text-slate-400 group-hover:text-[#48A5EE] transition-colors shrink-0" />
                                    </button>
                                    <div className="mt-1 flex items-center gap-2 font-sans text-[10px]">
                                      {s.teamsMeetingUrl ? (
                                        <a
                                          href={s.teamsMeetingUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-[#48A5EE] font-semibold hover:underline inline-flex items-center gap-1"
                                          title="Open Microsoft Teams Meeting"
                                        >
                                          <Video className="w-3 h-3" />
                                          <span>Teams</span>
                                        </a>
                                      ) : (
                                        <div className="flex items-center gap-1">
                                          <span className="text-slate-400 italic text-[10px]">No Teams</span>
                                          {getPreviousLessonTeamsUrl(s) && (
                                            <button
                                              type="button"
                                              onClick={() => handleSetSessionPreviousTeamsUrl(s)}
                                              className="text-[10px] font-bold text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 underline cursor-pointer flex items-center gap-0.5"
                                              title={`Set to link from previous lesson: ${getPreviousLessonTeamsUrl(s)}`}
                                            >
                                              <RotateCcw className="w-2.5 h-2.5" />
                                              <span>+ Prev</span>
                                            </button>
                                          )}
                                        </div>
                                      )}
                                      <AddToCalendar session={s} compact />
                                    </div>
                                  </td>

                                  {/* 3. Status & Attendance */}
                                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isRowLive
                                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                            : s.status === "DELAYED"
                                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                              : "bg-[#48A5EE]/15 text-[#48A5EE]"
                                          }`}
                                      >
                                        {isRowLive
                                          ? "LIVE NOW"
                                          : s.status === "DELAYED" && s.delayMinutes
                                          ? `DELAYED (+${s.delayMinutes}m)`
                                          : s.status === "IN_PROGRESS"
                                          ? "IN PROGRESS"
                                          : s.status}
                                      </span>
                                    </div>
                                    {s.delayReason && (
                                      <div
                                        className="text-[10px] text-amber-700 dark:text-amber-400 truncate max-w-[120px] mx-auto mt-0.5"
                                        title={s.delayReason}
                                      >
                                        {s.delayReason}
                                      </div>
                                    )}
                                    {/* Compact Confirmation Toggles */}
                                    <div className="flex items-center justify-center gap-1.5 mt-1">
                                      <button
                                        type="button"
                                        onClick={() => handleToggleConfirmation(s.id, "tutor", Boolean(s.tutorConfirmed))}
                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer border ${s.tutorConfirmed
                                            ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                                            : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-200"
                                          }`}
                                        title={`Tutor attendance: ${s.tutorConfirmed ? "Confirmed ✓" : "Pending —"}. Click to toggle.`}
                                      >
                                        <span>Tutor</span>
                                        <span className={s.tutorConfirmed ? "text-emerald-600 dark:text-emerald-400" : ""}>{s.tutorConfirmed ? "✓" : "—"}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleToggleConfirmation(s.id, "tutee", Boolean(s.tuteeConfirmed))}
                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer border ${s.tuteeConfirmed
                                            ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                                            : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-200"
                                          }`}
                                        title={`Student attendance: ${s.tuteeConfirmed ? "Confirmed ✓" : "Pending —"}. Click to toggle.`}
                                      >
                                        <span>Student</span>
                                        <span className={s.tuteeConfirmed ? "text-emerald-600 dark:text-emerald-400" : ""}>{s.tuteeConfirmed ? "✓" : "—"}</span>
                                      </button>
                                    </div>
                                  </td>

                                  {/* 4. PIN & Delay */}
                                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                    <div className="flex items-center justify-center gap-1">
                                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[10px]">
                                        PIN: {s.tutee?.pin || "----"}
                                      </span>
                                      <button
                                        onClick={() => copyMagicLink(s.tutee?.magicKey)}
                                        className="px-1.5 py-0.5 rounded-md bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] font-bold text-[10px] transition-colors cursor-pointer"
                                        title="Copy Magic Link"
                                      >
                                        {copiedKey === s.tutee?.magicKey ? "Copied!" : "Link"}
                                      </button>
                                    </div>
                                    <div className="flex items-center justify-center gap-1 mt-1">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenDelayModal(s.delayMinutes || 10, s)}
                                        className={`px-1.5 py-0.5 rounded-md font-bold text-[10px] transition-colors cursor-pointer flex items-center gap-0.5 border ${
                                          Boolean(s.delayMinutes && s.delayMinutes > 0)
                                            ? "bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                                            : "bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                        }`}
                                        title={Boolean(s.delayMinutes && s.delayMinutes > 0) ? `Change delay (currently +${s.delayMinutes}m)` : "Add custom delay or reason"}
                                      >
                                        <FastForward className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                        <span>{Boolean(s.delayMinutes && s.delayMinutes > 0) ? `+${s.delayMinutes}m` : "+ Delay"}</span>
                                      </button>
                                      {Boolean(s.delayMinutes && s.delayMinutes > 0) ? (
                                        <button
                                          type="button"
                                          onClick={() => handleResetStartTime(s)}
                                          disabled={isResettingStartTime}
                                          className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 font-semibold text-[10px] transition-colors cursor-pointer flex items-center gap-0.5 border border-slate-200 dark:border-slate-700 disabled:opacity-50"
                                          title="Reset start time to original scheduled time"
                                        >
                                          <RotateCcw className="w-2.5 h-2.5 text-slate-500 shrink-0" />
                                          <span>Reset</span>
                                        </button>
                                      ) : null}
                                    </div>
                                  </td>

                                  {/* 5. Actions */}
                                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                    <div className="flex flex-col items-center gap-1 min-w-[130px]">
                                      <div className="flex items-center gap-1 w-full justify-center">
                                        <button
                                          onClick={() => handleOpenReschedule(s)}
                                          className="flex-1 px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-bold text-[10px] transition-colors cursor-pointer flex items-center justify-center gap-1 border border-purple-200 dark:border-purple-800"
                                          title="Reschedule this lesson"
                                        >
                                          <CalendarClock className="w-2.5 h-2.5 text-purple-500 shrink-0" />
                                          <span>Reschedule</span>
                                        </button>
                                        <button
                                          onClick={() => handleCancelSession(s)}
                                          className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 font-bold text-[10px] transition-colors cursor-pointer flex items-center justify-center gap-0.5 border border-rose-200 dark:border-rose-800"
                                          title="Cancel this lesson"
                                        >
                                          <XCircle className="w-2.5 h-2.5 text-rose-500 shrink-0" />
                                          <span>Cancel</span>
                                        </button>
                                      </div>
                                      <div className="flex items-center gap-1 w-full justify-center">
                                        <button
                                          onClick={() => handleScheduleSameTimeNextWeek(s, 1)}
                                          className="px-1.5 py-0.5 rounded-md bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] font-bold text-[10px] transition-colors cursor-pointer flex items-center gap-0.5"
                                          title="Schedule next week (+7 days)"
                                        >
                                          <Repeat className="w-2.5 h-2.5 shrink-0" />
                                          <span>+1w</span>
                                        </button>
                                        <button
                                          onClick={() => handleScheduleSameTimeNextWeek(s, 2)}
                                          className="px-1.5 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 text-purple-700 dark:text-purple-300 font-bold text-[10px] transition-colors cursor-pointer flex items-center gap-0.5 border border-purple-200 dark:border-purple-800"
                                          title="Schedule biweekly (+14 days)"
                                        >
                                          <Repeat className="w-2.5 h-2.5 text-purple-500 shrink-0" />
                                          <span>+2w</span>
                                        </button>
                                        <button
                                          onClick={() => handleOpenSessionAudit(s)}
                                          className="p-1 rounded-md text-slate-500 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors cursor-pointer"
                                          title="View Lesson Audit Trail"
                                        >
                                          <History className="w-3 h-3" />
                                        </button>
                                        <button
                                          onClick={() => handleDeleteSession(s.id, s.title)}
                                          className="p-1 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                          title="Delete Lesson Permanently"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* 2. COMPLETED (TUTOR NOT PAID) */}
              <div className="bg-white dark:bg-[#1e293b] rounded-2xl sm:rounded-3xl border border-amber-200 dark:border-amber-800/80 overflow-hidden shadow-sm">
                <button
                  type="button"
                  onClick={() => setIsCompletedOpen(!isCompletedOpen)}
                  className={`w-full p-4 sm:p-5 bg-amber-50/50 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-amber-100/40 dark:hover:bg-amber-900/30 transition-colors text-left cursor-pointer ${isCompletedOpen ? "border-b border-amber-200 dark:border-amber-800/80" : ""
                    }`}
                >
                  <div>
                    <h3 className="text-base font-extrabold text-amber-950 dark:text-amber-200 flex items-center gap-2">
                      <DollarSign className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>Completed Lessons &bull; Tutor Not Paid ({completedUnpaidList.length})</span>
                      {completedUnpaidList.filter((s) => !s.feedbackCovered).length > 0 && (
                        <span className="ml-1 px-2.5 py-0.5 rounded-full bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 text-xs font-bold border border-red-200 dark:border-red-800 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 text-red-500" />
                          <span>
                            {completedUnpaidList.filter((s) => !s.feedbackCovered).length} Report
                            {completedUnpaidList.filter((s) => !s.feedbackCovered).length > 1 ? "s" : ""} Needed
                          </span>
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                      These lessons have completed or passed. Review what was covered, the student rating, and toggle to Paid once settled.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <span className="px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 text-xs font-bold font-mono border border-amber-200 dark:border-amber-800">
                      Total Payout: {formatCurrency(totalUnpaidTutorPayout)}
                    </span>
                    <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      {isCompletedOpen ? "Hide" : "Show"}
                    </span>
                    <div className="p-1 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isCompletedOpen ? "rotate-180" : ""}`} />
                    </div>
                  </div>
                </button>

                {isCompletedOpen && (
                  <div className="space-y-0">
                    {/* Section Payout Bar & Batch Archive Button */}
                    <div className="p-4 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                          <DollarSign className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                            Total Unpaid Tutor Payout:{" "}
                            <span className="font-extrabold font-mono text-sm">
                              {formatCurrency(totalUnpaidTutorPayout)}
                            </span>
                          </div>
                          <div className="text-[11px] text-amber-700 dark:text-amber-400">
                            Across {completedUnpaidList.length} completed lesson
                            {completedUnpaidList.length === 1 ? "" : "s"} awaiting tutor settlement
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsBatchArchiveOpen(!isBatchArchiveOpen)}
                        className="py-2 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all cursor-pointer self-start sm:self-auto shrink-0"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>{isBatchArchiveOpen ? "Hide Date Range Filter" : "Select by Date Range & Archive"}</span>
                      </button>
                    </div>

                    {/* Tutor-Specific Quick Settlement Strip */}
                    {unpaidTutorBreakdown.length > 0 && (
                      <div className="p-3.5 bg-amber-50/40 dark:bg-amber-950/20 border-b border-amber-200/70 dark:border-amber-900/50 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Settle by Tutor ({unpaidTutorBreakdown.length} tutor{unpaidTutorBreakdown.length > 1 ? "s" : ""} pending)</span>
                          </span>
                          <span className="text-[10px] text-amber-700/80 dark:text-amber-400">
                            One-click settlement per tutor
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {unpaidTutorBreakdown.map(({ tutor, sessions: tSessions, totalPayout: tPayout }) => (
                            <div
                              key={tutor?.id || "unknown"}
                              className="flex items-center gap-2.5 py-1.5 px-3 rounded-2xl bg-white dark:bg-slate-800 border border-amber-200/80 dark:border-amber-800/80 shadow-2xs text-xs"
                            >
                              <div>
                                <span className="font-extrabold text-slate-800 dark:text-slate-100">
                                  {formatTutorName(tutor?.name)}
                                </span>
                                <div className="text-[10px] text-amber-800 dark:text-amber-300 font-mono font-bold">
                                  {tSessions.length} lesson{tSessions.length === 1 ? "" : "s"} &bull; {formatCurrency(tPayout)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSettleTutor(tutor, tSessions, tPayout)}
                                disabled={isBatchArchiving}
                                className="py-1 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow-xs flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                                title={`Mark all ${tSessions.length} completed lessons for ${formatTutorName(tutor?.name)} as Paid`}
                              >
                                <Check className="w-3 h-3" />
                                <span>Settle</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Batch Date-Range Archive Toolbar */}
                    {isBatchArchiveOpen && (
                      <div className="p-4 bg-amber-100/40 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 space-y-3 animate-in fade-in">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                              <Archive className="w-3.5 h-3.5 text-amber-600" />
                              <span>Batch Move Lessons to Archived</span>
                            </h4>
                            <p className="text-[11px] text-amber-800/80 dark:text-amber-400">
                              Select lessons between dates and move all of them from &quot;To Be Paid&quot; to &quot;Archived&quot;.
                            </p>
                          </div>

                          {/* Quick Presets */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                const now = new Date();
                                const day = now.getDay();
                                const diff = day === 0 ? -6 : 1 - day;
                                const mon = new Date(now);
                                mon.setDate(now.getDate() + diff);
                                const sun = new Date(mon);
                                sun.setDate(mon.getDate() + 6);
                                setBatchArchiveStartDate(formatLocalDate(mon));
                                setBatchArchiveEndDate(formatLocalDate(sun));
                              }}
                              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-50 cursor-pointer"
                            >
                              This Week
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const now = new Date();
                                const day = now.getDay();
                                const diff = day === 0 ? -6 : 1 - day;
                                const lastMon = new Date(now);
                                lastMon.setDate(now.getDate() + diff - 7);
                                const lastSun = new Date(lastMon);
                                lastSun.setDate(lastMon.getDate() + 6);
                                setBatchArchiveStartDate(formatLocalDate(lastMon));
                                setBatchArchiveEndDate(formatLocalDate(lastSun));
                              }}
                              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-50 cursor-pointer"
                            >
                              Last Week
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const now = new Date();
                                const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
                                const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                                setBatchArchiveStartDate(formatLocalDate(firstDay));
                                setBatchArchiveEndDate(formatLocalDate(lastDay));
                              }}
                              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-50 cursor-pointer"
                            >
                              This Month
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextYear = new Date();
                                nextYear.setFullYear(nextYear.getFullYear() + 1);
                                setBatchArchiveStartDate("2020-01-01");
                                setBatchArchiveEndDate(formatLocalDate(nextYear));
                              }}
                              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-50 cursor-pointer"
                            >
                              All Unpaid
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                          <div className="flex items-center gap-2">
                            <label className="text-[11px] font-bold text-amber-900 dark:text-amber-300">From:</label>
                            <input
                              type="date"
                              value={batchArchiveStartDate}
                              onChange={(e) => setBatchArchiveStartDate(e.target.value)}
                              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none"
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <label className="text-[11px] font-bold text-amber-900 dark:text-amber-300">To:</label>
                            <input
                              type="date"
                              value={batchArchiveEndDate}
                              onChange={(e) => setBatchArchiveEndDate(e.target.value)}
                              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none"
                            />
                          </div>

                          <div className="flex items-center gap-3 sm:ml-auto">
                            <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                              <span>{batchMatchingSessions.length} selected</span>
                              <span className="text-amber-700 dark:text-amber-400 font-mono ml-1">
                                ({formatCurrency(batchMatchingPayout)})
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleBatchArchive(batchMatchingSessions)}
                              disabled={isBatchArchiving || batchMatchingSessions.length === 0}
                              className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{isBatchArchiving ? "Moving..." : `Move ${batchMatchingSessions.length} to Archived`}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {completedUnpaidList.length === 0 ? (
                      <div className="text-center py-10 px-4 space-y-1">
                        <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                        <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">All Payouts Settled!</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          There are currently no completed lessons awaiting tutor payment.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {completedUnpaidList.map((s) => (
                          <div
                            key={s.id}
                            className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-amber-50/20 dark:hover:bg-amber-950/10 transition-colors"
                          >
                            <div className="space-y-2 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold text-sm text-slate-800 dark:text-slate-100">
                                  {s.tutee?.name}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">&bull;</span>
                                <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                                  Tutor: <strong>{formatTutorName(s.tutor?.name)}</strong>
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">&bull;</span>
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                  {new Date(s.scheduledStartTime).toLocaleDateString([], {
                                    weekday: "short",
                                    month: "short",
                                    day: "numeric",
                                  })}{" "}
                                  {new Date(s.scheduledStartTime).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>

                                {/* 5-Star Rating Badge */}
                                {s.feedbackRating ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-xs font-bold">
                                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                    <span>{s.feedbackRating}/5 Stars</span>
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-slate-400 italic">No rating submitted</span>
                                )}

                                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-bold">
                                  Tutor Not Paid
                                </span>

                                {!s.feedbackCovered && (
                                  <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 dark:bg-red-950/80 dark:text-red-300 text-[10px] font-bold flex items-center gap-1 border border-red-200 dark:border-red-800">
                                    <AlertTriangle className="w-3 h-3 text-red-500 shrink-0" />
                                    <span>Report Needed</span>
                                  </span>
                                )}

                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.tutorConfirmed ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                                  }`}>
                                  Tutor: {s.tutorConfirmed ? "Confirmed ✓" : "Pending"}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.tuteeConfirmed ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                                  }`}>
                                  Student: {s.tuteeConfirmed ? "Confirmed ✓" : "Pending"}
                                </span>

                                {s.adminReminder && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[10px] font-semibold">
                                    <Bell className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                    <span>Reminder: {s.adminReminder}</span>
                                  </span>
                                )}
                              </div>

                              {/* Pay Breakdown Banner Under Lesson Header */}
                              {(() => {
                                const amounts = calculateSessionAmounts(s, billingDurationMode);
                                return (
                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-100/80 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-xs font-semibold">
                                      <DollarSign className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                      <span>Needs to be Paid to Tutor:</span>
                                      <strong className="font-extrabold text-amber-800 dark:text-amber-300 font-mono">
                                        {amounts.baseTutorRate !== null
                                          ? formatCurrency(amounts.tutorPay)
                                          : "Rate not set"}
                                      </strong>
                                      {amounts.baseTutorRate !== null && amounts.multiplier !== 1 && (
                                        <span className="text-[10px] font-medium text-amber-700 dark:text-amber-400 opacity-90">
                                          ({formatCurrency(amounts.baseTutorRate)}/hr × {amounts.multiplier}h)
                                        </span>
                                      )}
                                    </div>

                                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold">
                                      <span>Student Fee:</span>
                                      <strong className="font-extrabold text-slate-900 dark:text-slate-100 font-mono">
                                        {amounts.baseStudentRate !== null
                                          ? formatCurrency(amounts.studentPay)
                                          : "Rate not set"}
                                      </strong>
                                      {amounts.baseStudentRate !== null && amounts.multiplier !== 1 && (
                                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                          ({formatCurrency(amounts.baseStudentRate)}/hr × {amounts.multiplier}h)
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })()}

                              {/* What was covered by tutor */}
                              {s.feedbackCovered ? (
                                <div className="text-xs bg-slate-50 dark:bg-slate-900/80 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                                  <span className="font-bold text-[#48A5EE] mr-1">Reported by Tutor ({formatTutorName(s.tutor?.name) || "Tutor"}):</span>
                                  <span>{s.feedbackCovered}</span>
                                  {s.feedbackNotes && (
                                    <p className="text-slate-500 dark:text-slate-400 mt-1 italic">
                                      Notes: &quot;{s.feedbackNotes}&quot;
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center justify-between text-xs bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300">
                                  <span className="flex items-center gap-1.5 font-medium">
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                    Lesson report pending from tutor.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => openCompleteModal(s)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-200/80 dark:bg-amber-900/80 hover:bg-amber-300 dark:hover:bg-amber-800 font-bold text-[11px] text-amber-950 dark:text-amber-200 cursor-pointer transition-colors flex items-center gap-1"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>Add Report</span>
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Mark Paid Toggle & Delete */}
                            <div className="shrink-0 flex items-center gap-2">
                              <button
                                onClick={() => handleScheduleSameTimeNextWeek(s, 1)}
                                className="py-2 px-3 rounded-xl bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                                title="Schedule next week (+7 days)"
                              >
                                <Repeat className="w-3.5 h-3.5" />
                                <span>+1 Wk</span>
                              </button>
                              <button
                                onClick={() => handleScheduleSameTimeNextWeek(s, 2)}
                                className="py-2 px-3 rounded-xl bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer border border-purple-200 dark:border-purple-800"
                                title="Schedule biweekly (+14 days)"
                              >
                                <Repeat className="w-3.5 h-3.5 text-purple-500" />
                                <span>+2 Wks</span>
                              </button>
                              <button
                                onClick={() => openCompleteModal(s)}
                                className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                                title="Rate lesson, edit topics covered, or view/update tutor notes"
                              >
                                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                                <span>{s.feedbackCovered ? "Edit Feedback" : "Review"}</span>
                              </button>
                              <button
                                onClick={() => handleToggleTutorPaid(s)}
                                className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                              >
                                <Check className="w-4 h-4" />
                                <span>Mark as Paid</span>
                              </button>
                              <button
                                onClick={() => handleOpenSessionAudit(s)}
                                className="p-2 rounded-xl text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors cursor-pointer"
                                title="View Lesson Audit History"
                              >
                                <History className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteSession(s.id, s.title)}
                                className="p-2 rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                title="Delete Lesson"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 3. CANCELLED LESSONS */}
              <div className="bg-white dark:bg-[#1e293b] rounded-2xl sm:rounded-3xl border border-rose-200 dark:border-rose-900/60 overflow-hidden shadow-sm">
                <button
                  type="button"
                  onClick={() => setIsCancelledOpen(!isCancelledOpen)}
                  className={`w-full p-4 sm:p-5 bg-rose-50/50 dark:bg-rose-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-rose-100/40 dark:hover:bg-rose-900/30 transition-colors text-left cursor-pointer ${isCancelledOpen ? "border-b border-rose-200 dark:border-rose-900/60" : ""
                    }`}
                >
                  <div>
                    <h3 className="text-base font-extrabold text-rose-950 dark:text-rose-200 flex items-center gap-2">
                      <XCircle className="w-4 h-4 text-rose-500" />
                      <span>Cancelled Lessons ({cancelledList.length})</span>
                    </h3>
                    <p className="text-xs text-rose-800/80 dark:text-rose-300/80">
                      Lessons that were cancelled. Click Reschedule to reactivate them at a new date &amp; time.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {cancelledList.length > 0 && (
                      <span className="px-3 py-1 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-bold">
                        {cancelledList.length} Cancelled
                      </span>
                    )}
                    <span className="text-xs font-semibold text-rose-800 dark:text-rose-300">
                      {isCancelledOpen ? "Hide" : "Show"}
                    </span>
                    <div className="p-1 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300">
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isCancelledOpen ? "rotate-180" : ""}`} />
                    </div>
                  </div>
                </button>

                {isCancelledOpen && (
                  <div className="space-y-3">

                    {cancelledList.length === 0 ? (
                      <div className="text-center py-8 px-4 space-y-1 text-xs text-slate-400">
                        No cancelled lessons. All scheduled lessons are active.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {cancelledList.map((s) => (
                          <div
                            key={s.id}
                            className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <div className="space-y-1.5 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold text-sm text-slate-800 dark:text-slate-100">
                                  {s.tutee?.name}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">&bull;</span>
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                  {s.title}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">&bull;</span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                  Tutor: <strong>{formatTutorName(s.tutor?.name)}</strong>
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">&bull;</span>
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                  {new Date(s.scheduledStartTime).toLocaleDateString([], {
                                    weekday: "short",
                                    month: "short",
                                    day: "numeric",
                                  })}{" "}
                                  {new Date(s.scheduledStartTime).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                                  ● Cancelled
                                </span>
                              </div>

                              {s.notes && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                  <strong>Notes:</strong> &quot;{s.notes}&quot;
                                  <button
                                    onClick={() => {
                                      setNotesModalSession(s);
                                      setEditNotesText(s.notes || "");
                                    }}
                                    className="text-[10px] text-blue-600 dark:text-blue-400 underline hover:text-blue-800 cursor-pointer font-bold"
                                    title="Edit Notes"
                                  >
                                    Edit
                                  </button>
                                </p>
                              )}
                            </div>

                            {/* Action Buttons */}
                            <div className="shrink-0 flex items-center gap-2">
                              <button
                                onClick={() => handleOpenReschedule(s)}
                                className="py-2 px-3.5 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white text-xs font-bold shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                                title="Reschedule this cancelled lesson"
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                                <span>Reschedule Lesson</span>
                              </button>
                              <button
                                onClick={() => handleScheduleSameTimeNextWeek(s, 1)}
                                className="py-2 px-3 rounded-xl bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                                title="Schedule next week (+7 days)"
                              >
                                <Repeat className="w-3.5 h-3.5" />
                                <span>+1 Wk</span>
                              </button>
                              <button
                                onClick={() => handleOpenSessionAudit(s)}
                                className="p-2 rounded-xl text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors cursor-pointer"
                                title="View Lesson Audit History"
                              >
                                <History className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteSession(s.id, s.title)}
                                className="p-2 rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                title="Delete Permanently"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 4. ARCHIVED (TUTOR PAID) */}
              <div className="bg-white dark:bg-[#1e293b] rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <button
                  type="button"
                  onClick={() => setIsArchivedOpen(!isArchivedOpen)}
                  className={`w-full p-4 sm:p-5 flex items-center justify-between hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors text-left cursor-pointer ${isArchivedOpen ? "border-b border-slate-100 dark:border-slate-800" : ""
                    }`}
                >
                  <div>
                    <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <Archive className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Archived Lessons &bull; Tutor Paid ({archivedPaidList.length})</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Historical completed lessons where tutor payout has been marked as settled.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {isArchivedOpen ? "Hide" : "Show"}
                    </span>
                    <div className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isArchivedOpen ? "rotate-180" : ""}`} />
                    </div>
                  </div>
                </button>

                {isArchivedOpen && (
                  <div className="space-y-3">

                    {archivedPaidList.length === 0 ? (
                      <div className="text-center py-10 px-4 space-y-1 text-xs text-slate-400">
                        No archived paid lessons yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {archivedPaidList.map((s) => (
                          <div
                            key={s.id}
                            className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <div className="space-y-1.5 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold text-sm text-slate-800 dark:text-slate-100">
                                  {s.tutee?.name}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">&bull;</span>
                                <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                                  Tutor: <strong>{formatTutorName(s.tutor?.name)}</strong>
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">&bull;</span>
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                  {new Date(s.scheduledStartTime).toLocaleDateString([], {
                                    weekday: "short",
                                    month: "short",
                                    day: "numeric",
                                  })}
                                </span>

                                {s.feedbackRating && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold">
                                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                    <span>{s.feedbackRating}/5</span>
                                  </span>
                                )}

                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] font-bold">
                                  Paid &amp; Archived
                                </span>

                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.tutorConfirmed ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                                  }`}>
                                  Tutor: {s.tutorConfirmed ? "Confirmed ✓" : "Pending"}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.tuteeConfirmed ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                                  }`}>
                                  Student: {s.tuteeConfirmed ? "Confirmed ✓" : "Pending"}
                                </span>

                                {s.adminReminder && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[10px] font-semibold">
                                    <Bell className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                    <span>Reminder: {s.adminReminder}</span>
                                  </span>
                                )}
                              </div>

                              {/* Paid Breakdown */}
                              {(() => {
                                const amounts = calculateSessionAmounts(s, billingDurationMode);
                                return (
                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200 text-xs font-semibold">
                                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                      <span>Paid to Tutor:</span>
                                      <span className="font-extrabold text-emerald-700 dark:text-emerald-300 font-mono">
                                        {amounts.baseTutorRate !== null
                                          ? formatCurrency(amounts.tutorPay)
                                          : "Rate not set"}
                                      </span>
                                      {amounts.baseTutorRate !== null && amounts.multiplier !== 1 && (
                                        <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 opacity-90">
                                          ({formatCurrency(amounts.baseTutorRate)}/hr × {amounts.multiplier}h)
                                        </span>
                                      )}
                                    </div>

                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold">
                                      <span>Student Fee:</span>
                                      <span className="font-extrabold text-slate-900 dark:text-slate-100 font-mono">
                                        {amounts.baseStudentRate !== null
                                          ? formatCurrency(amounts.studentPay)
                                          : "Rate not set"}
                                      </span>
                                      {amounts.baseStudentRate !== null && amounts.multiplier !== 1 && (
                                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                          ({formatCurrency(amounts.baseStudentRate)}/hr × {amounts.multiplier}h)
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })()}

                              {s.feedbackCovered && (
                                <div className="text-xs bg-slate-50 dark:bg-slate-900/80 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                                  <span className="font-bold text-[#48A5EE] mr-1">Reported by Tutor ({formatTutorName(s.tutor?.name) || "Tutor"}):</span>
                                  <span>{s.feedbackCovered}</span>
                                  {s.feedbackNotes && (
                                    <p className="text-slate-500 dark:text-slate-400 mt-0.5 italic">
                                      Notes: &quot;{s.feedbackNotes}&quot;
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Rebook, Revert to Unpaid & Delete */}
                            <div className="shrink-0 flex items-center gap-2">
                              <button
                                onClick={() => handleScheduleSameTimeNextWeek(s, 1)}
                                className="py-1.5 px-3 rounded-xl bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                                title="Schedule next week (+7 days)"
                              >
                                <Repeat className="w-3.5 h-3.5" />
                                <span>+1 Wk</span>
                              </button>
                              <button
                                onClick={() => handleScheduleSameTimeNextWeek(s, 2)}
                                className="py-1.5 px-3 rounded-xl bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 border border-purple-200 dark:border-purple-800"
                                title="Schedule biweekly (+14 days)"
                              >
                                <Repeat className="w-3.5 h-3.5 text-purple-500" />
                                <span>+2 Wks</span>
                              </button>
                              <button
                                onClick={() => handleToggleTutorPaid(s)}
                                className="py-1.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                                title="Revert to Unpaid"
                              >
                                Mark as Unpaid
                              </button>
                              <button
                                onClick={() => handleOpenSessionAudit(s)}
                                className="p-1.5 rounded-xl text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors cursor-pointer"
                                title="View Lesson Audit History"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteSession(s.id, s.title)}
                                className="p-1.5 rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                title="Delete Lesson"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB 2: STUDENTS, ASSIGNED TUTORS & MAGIC LINKS */}
        {activeTab === "students" && (
          <div className="bg-white dark:bg-[#1e293b] rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="p-3.5 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                  <Users className="w-4 h-4 text-[#48A5EE]" />
                  <span>
                    Students &amp; PIN Directory ({filteredStudents.length}
                    {filteredStudents.length !== students.length ? ` of ${students.length}` : ""})
                  </span>
                  {flaggedStudentsCount > 0 && (
                    <span className="ml-1 px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 text-[11px] font-bold border border-rose-200 dark:border-rose-800 inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-rose-500" />
                      <span>
                        {flaggedStudentsCount} Flagged (90d+)
                      </span>
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage student accounts, view secret PINs, and copy direct magic links.
                </p>
              </div>

              <button
                onClick={() => {
                  setNewUserRole("TUTEE");
                  setIsNewUserOpen(true);
                }}
                className="py-2 px-3.5 sm:py-2.5 sm:px-4 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all cursor-pointer shrink-0 self-start sm:self-auto"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Student</span>
              </button>
            </div>

            {/* PIN Reset Success Toast / Message */}
            {pinResetSuccessMessage && (
              <div className="mx-3.5 sm:mx-5 mt-3 p-2.5 sm:p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600" />
                <span>{pinResetSuccessMessage}</span>
              </div>
            )}

            {/* Alert Banner for any Locked Students */}
            {(() => {
              const lockedList = students.filter(
                (s) => s.pinLockedUntil && new Date(s.pinLockedUntil).getTime() > currentTime
              );
              if (lockedList.length === 0) return null;
              return (
                <div className="mx-3.5 sm:mx-5 mt-3 p-2.5 sm:p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 animate-pulse" />
                    <div>
                      <p className="font-bold text-rose-800 dark:text-rose-200">
                        {lockedList.length} student{lockedList.length > 1 ? "s" : ""} locked out due to incorrect PIN guesses:
                      </p>
                      <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80">
                        {lockedList.map((s) => s.name).join(", ")}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {lockedList.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleResetPinLock(s)}
                        disabled={unlockingStudentId === s.id}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                        title={`Reset PIN lock for ${s.name}`}
                      >
                        {unlockingStudentId === s.id ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Unlocking...</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Unlock {s.name.split(" ")[0]}</span>
                          </>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Filter and Search Bar */}
            <div className="p-2.5 sm:p-3.5 bg-slate-50/60 dark:bg-slate-900/40 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
              {/* Search input */}
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentSearchTerm}
                  onChange={(e) => setStudentSearchTerm(e.target.value)}
                  placeholder="Search student, PIN, tutor..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-[#48A5EE] text-slate-800 dark:text-slate-100 placeholder-slate-400"
                />
                {studentSearchTerm && (
                  <button
                    onClick={() => setStudentSearchTerm("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Filter by Tutor */}
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={studentTutorFilter}
                  onChange={(e) => setStudentTutorFilter(e.target.value)}
                  aria-label="Filter students by tutor"
                  className="py-1.5 px-2.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#48A5EE] cursor-pointer"
                >
                  <option value="ALL">All Tutors ({tutors.length})</option>
                  <option value="UNASSIGNED">Unassigned Only</option>
                  {tutors.map((t) => (
                    <option key={t.id} value={t.id}>
                      Tutor: {formatTutorName(t.name)} ({t.assignedStudents?.length || 0})
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter by Account Status */}
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={studentStatusFilter}
                  onChange={(e) => setStudentStatusFilter(e.target.value as any)}
                  aria-label="Filter students by account status"
                  className="py-1.5 px-2.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#48A5EE] cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active ({activeStudents.length})</option>
                  <option value="INACTIVE">
                    On Break ({students.length - activeStudents.length})
                  </option>
                  <option value="PIN_LOCKED">
                    🔒 Locked ({lockedStudentsCount})
                  </option>
                  <option value="FLAGGED">
                    ⚠️ Flagged ({flaggedStudentsCount})
                  </option>
                </select>
              </div>

              {/* Filter by Lesson Status */}
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={studentLessonFilter}
                  onChange={(e) => setStudentLessonFilter(e.target.value as any)}
                  aria-label="Filter students by lesson status"
                  className="py-1.5 px-2.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#48A5EE] cursor-pointer"
                >
                  <option value="ALL">All Lessons</option>
                  <option value="HAS_UPCOMING">Has Upcoming</option>
                  <option value="NO_UPCOMING">No Upcoming</option>
                </select>
              </div>

              {/* Sort by */}
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={studentSortBy}
                  onChange={(e) => setStudentSortBy(e.target.value as any)}
                  aria-label="Sort students"
                  className="py-1.5 px-2.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#48A5EE] cursor-pointer"
                >
                  <option value="name_asc">Name (A-Z)</option>
                  <option value="name_desc">Name (Z-A)</option>
                  <option value="tutor">Tutor</option>
                  <option value="newest">Recent</option>
                </select>
              </div>

              {/* Reset button */}
              {(studentSearchTerm || studentTutorFilter !== "ALL" || studentStatusFilter !== "ALL" || studentLessonFilter !== "ALL" || studentSortBy !== "name_asc") && (
                <button
                  onClick={() => {
                    setStudentSearchTerm("");
                    setStudentTutorFilter("ALL");
                    setStudentStatusFilter("ALL");
                    setStudentLessonFilter("ALL");
                    setStudentSortBy("name_asc");
                  }}
                  className="text-xs font-semibold text-[#48A5EE] hover:underline flex items-center gap-1 shrink-0 cursor-pointer px-1"
                >
                  <X className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {/* UK GDPR & Privacy Policy Inactivity Deletion Notice */}
            {flaggedStudentsCount > 0 && (
              <div className="mx-3.5 sm:mx-5 my-2.5 p-2.5 sm:p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                  <div className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5 flex-wrap">
                    <span>{flaggedStudentsCount} Student{flaggedStudentsCount > 1 ? "s" : ""} Flagged for Retention Deletion (&ge; 90d without lessons)</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setStudentStatusFilter(studentStatusFilter === "FLAGGED" ? "ALL" : "FLAGGED")}
                    className="py-1 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-colors cursor-pointer"
                  >
                    {studentStatusFilter === "FLAGGED" ? "Show All" : "Filter Flagged"}
                  </button>
                </div>
              </div>
            )}

            {students.length === 0 ? (
              <div className="text-center py-10 px-4 space-y-1.5">
                <Users className="w-7 h-7 text-slate-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">No Students Yet</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click &quot;Add Student&quot; above to create students and assign them to a tutor.
                </p>
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="text-center py-10 px-4 space-y-2">
                <Search className="w-7 h-7 text-slate-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">No Students Found</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  No students match your search criteria. Try modifying your search or clearing filters.
                </p>
                <button
                  onClick={() => {
                    setStudentSearchTerm("");
                    setStudentTutorFilter("ALL");
                    setStudentLessonFilter("ALL");
                    setStudentSortBy("name_asc");
                  }}
                  className="py-1 px-2.5 rounded-lg bg-[#48A5EE]/10 text-[#48A5EE] font-bold text-xs hover:bg-[#48A5EE]/20 transition-colors cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="px-3 py-2">Student</th>
                      <th className="px-2.5 py-2">Assigned Tutor</th>
                      <th className="px-2.5 py-2">Fee / Pay</th>
                      <th className="px-2.5 py-2">Access &amp; PIN</th>
                      <th className="px-2 py-2 text-center">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredStudents.map((st) => {
                      const inactivity = getStudentInactivityInfo(st);
                      return (
                      <tr key={st.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                        {/* 1. Student Name & Live/Upcoming Badge */}
                        <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={st.active === false ? "text-slate-500 dark:text-slate-400" : ""}>
                                {st.name}
                              </span>
                              <OnlineBadge isOnline={isOnline(st.id)} label="Online" offlineLabel="Offline" size="xs" />
                              {st.pinLockedUntil && new Date(st.pinLockedUntil).getTime() > currentTime && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[10px] font-bold animate-pulse">
                                  <ShieldAlert className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                                  <span>Locked ({Math.max(1, Math.ceil((new Date(st.pinLockedUntil).getTime() - currentTime) / 60000))}m)</span>
                                </span>
                              )}
                              {sessions.some((s) => s.tuteeId === st.id && (s.status === "IN_PROGRESS" || (currentTime >= new Date(s.scheduledStartTime).getTime() && currentTime < new Date(s.scheduledEndTime).getTime() && s.status !== "COMPLETED" && s.status !== "CANCELLED"))) ? (
                                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 animate-pulse">
                                  ● Live
                                </span>
                              ) : sessions.some(
                                (s) =>
                                  s.tuteeId === st.id &&
                                  (s.status === "SCHEDULED" || s.status === "DELAYED") &&
                                  new Date(s.scheduledEndTime).getTime() > currentTime
                              ) ? (
                                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-[#48A5EE]/10 text-[#48A5EE]">
                                  Upcoming
                                </span>
                              ) : null}
                            </div>
                            {(() => {
                              const emailList = parseEmailList(st.parentEmail || st.email);
                              if (emailList.length === 0) return null;
                              if (emailList.length === 1) {
                                return (
                                  <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                                    <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEmailModal(st, emailList[0], false)}
                                      className="hover:text-[#48A5EE] hover:underline truncate max-w-[170px] text-left cursor-pointer"
                                      title={`Compose Email to Parent/Guardian: ${emailList[0]}`}
                                    >
                                      {emailList[0]}
                                    </button>
                                  </div>
                                );
                              }
                              return (
                                <div className="flex flex-col gap-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                                  <div className="flex items-center gap-1">
                                    <Mail className="w-3 h-3 text-[#48A5EE] shrink-0" />
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEmailModal(st, null, true)}
                                      className="text-[10px] font-semibold text-[#48A5EE] hover:underline cursor-pointer"
                                      title={`Compose Email to all ${emailList.length} addresses: ${emailList.join(", ")}`}
                                    >
                                      Email All ({emailList.length})
                                    </button>
                                  </div>
                                  <div className="flex flex-wrap gap-1">
                                    {emailList.map((em, idx) => (
                                      <button
                                        key={idx}
                                        type="button"
                                        onClick={() => handleOpenEmailModal(st, em, false)}
                                        className="hover:text-[#48A5EE] hover:underline text-[10px] text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-md truncate max-w-[140px] cursor-pointer"
                                        title={`Compose Email to: ${em}`}
                                      >
                                        {em}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })()}
                            {st.parentPhone && (
                              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                <a
                                  href={`tel:${st.parentPhone}`}
                                  className="hover:text-[#48A5EE] hover:underline truncate max-w-[170px]"
                                  title={`Contact Parent Phone: ${st.parentPhone}`}
                                >
                                  {st.parentPhone}
                                </a>
                              </div>
                            )}
                            {/* Inactivity Deletion Flag */}
                            {inactivity.isFlaggedForRetention && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-[10px] font-bold w-fit"
                                title={`Flagged for Deletion: No lessons conducted for ${inactivity.daysSinceLastLesson} days (Policy threshold: 90 days).`}
                              >
                                <AlertTriangle className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                                <span>Flagged ({inactivity.daysSinceLastLesson}d)</span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 2. Assigned Tutor */}
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {st.assignedTutor ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold text-xs border border-emerald-200/60 dark:border-emerald-800/60">
                                <GraduationCap className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>{formatTutorName(st.assignedTutor.name)}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 text-[10px] font-bold border border-amber-200/60 dark:border-amber-800/60">
                                Unassigned
                              </span>
                            )}
                            <button
                              onClick={() => {
                                setReassignModalStudent(st);
                                setNewAssignedTutorId(st.assignedTutorId || "");
                              }}
                              className="text-[10px] text-[#48A5EE] hover:underline font-semibold cursor-pointer"
                              title="Change assigned tutor"
                            >
                              (Change)
                            </button>
                          </div>
                        </td>

                        {/* 3. Combined Rates (Fee / Pay) */}
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          <div className="flex flex-col gap-0.5 text-[11px] font-mono leading-tight">
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] font-sans font-bold text-slate-400 uppercase tracking-tighter">Fee:</span>
                              <span className={`font-semibold ${st.studentPay != null ? "text-slate-800 dark:text-slate-200" : "text-slate-400 italic text-[10px]"}`}>
                                {formatCurrency(st.studentPay, "—")}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] font-sans font-bold text-slate-400 uppercase tracking-tighter">Pay:</span>
                              <span className={`font-semibold ${st.tutorPay != null ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400 italic text-[10px]"}`}>
                                {formatCurrency(st.tutorPay, "—")}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* 4. Access & PIN (Compressed) */}
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200 text-xs border border-slate-200 dark:border-slate-700">
                              {st.pin || "----"}
                            </span>
                            {st.pin && (
                              <button
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(st.pin);
                                    setCopiedKey(`pin-${st.id}`);
                                    setTimeout(() => setCopiedKey(null), 2000);
                                  } catch { }
                                }}
                                className="p-0.5 text-slate-400 hover:text-[#48A5EE] transition-colors cursor-pointer"
                                title="Copy PIN"
                              >
                                {copiedKey === `pin-${st.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )}
                            <span className="text-slate-300 dark:text-slate-700">|</span>
                            <button
                              onClick={() => copyMagicLink(st.magicKey)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#48A5EE] hover:underline cursor-pointer"
                              title={`Copy direct magic link: /student?key=${st.magicKey}`}
                            >
                              <span>Link</span>
                              {copiedKey === st.magicKey ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-2.5 h-2.5 text-slate-400" />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* 5. Status Toggle */}
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleUserActive(st.id, st.active !== false)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${st.active !== false
                                ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900/80"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700"
                              }`}
                            title={
                              st.active !== false
                                ? "Active: Click to set Inactive (pause for break or holiday)"
                                : "On Break: Click to restore to Active"
                            }
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${st.active !== false ? "bg-emerald-500" : "bg-slate-400"}`} />
                            <span>{st.active !== false ? "Active" : "On Break"}</span>
                          </button>
                        </td>

                        {/* 6. Streamlined Actions */}
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            {st.pinLockedUntil && new Date(st.pinLockedUntil).getTime() > currentTime && (
                              <button
                                onClick={() => handleResetPinLock(st)}
                                disabled={unlockingStudentId === st.id}
                                className="py-1 px-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] flex items-center gap-1 transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                                title={`Reset PIN lock for ${st.name}`}
                              >
                                {unlockingStudentId === st.id ? (
                                  <>
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                    <span>Unlocking...</span>
                                  </>
                                ) : (
                                  <>
                                    <Unlock className="w-3 h-3" />
                                    <span>Unlock PIN</span>
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setFindSlotInitialStudentId(st.id);
                                setIsFindSlotOpen(true);
                              }}
                              className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-950/50 dark:hover:bg-indigo-900 dark:text-indigo-400 transition-colors cursor-pointer"
                              title="Find Open Slot for this Student"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleOpenCalendar(st)}
                              className="p-1.5 rounded-lg bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] transition-colors cursor-pointer"
                              title="Open Weekly Timetable"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleOpenEditStudent(st)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#48A5EE] hover:bg-[#48A5EE]/10 transition-colors cursor-pointer"
                              title="Edit Student & Rates"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleCycleMagicLink(st.id, st.name)}
                              disabled={cyclingStudentId === st.id}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                              title="Cycle Magic Link (generate new link and invalidate old)"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${cyclingStudentId === st.id ? "animate-spin text-amber-500" : ""}`} />
                            </button>
                            <button
                              onClick={() => handleDeleteStudent(st.id, st.name, inactivity.isFlaggedForRetention, inactivity.daysSinceLastLesson)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                inactivity.isFlaggedForRetention
                                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900 border border-amber-300 dark:border-amber-700"
                                  : "text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              }`}
                              title={
                                inactivity.isFlaggedForRetention
                                  ? `Permanently Delete Student (Profile flagged for retention: no lessons for ${inactivity.daysSinceLastLesson}d)`
                                  : "Delete Student"
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: TUTORS */}
        {activeTab === "tutors" && (
          <div className="bg-white dark:bg-[#1e293b] rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="p-3.5 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#48A5EE]" />
                  <span>
                    Tutor Directory ({filteredTutors.length}
                    {filteredTutors.length !== tutors.length ? ` of ${tutors.length}` : ""})
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage tutor staff, view assignments, and configure credentials.
                </p>
              </div>

              <button
                onClick={() => {
                  setNewUserRole("TUTOR");
                  setIsNewUserOpen(true);
                }}
                className="py-2 px-3.5 sm:py-2.5 sm:px-4 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all cursor-pointer shrink-0 self-start sm:self-auto"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Tutor</span>
              </button>
            </div>

            {/* Filter and Search Bar */}
            <div className="p-2.5 sm:p-3.5 bg-slate-50/60 dark:bg-slate-900/40 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
              {/* Search input */}
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tutorSearchTerm}
                  onChange={(e) => setTutorSearchTerm(e.target.value)}
                  placeholder="Search tutor name, email, student..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-[#48A5EE] text-slate-800 dark:text-slate-100 placeholder-slate-400"
                />
                {tutorSearchTerm && (
                  <button
                    onClick={() => setTutorSearchTerm("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Filter by Student */}
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={tutorStudentFilter}
                  onChange={(e) => setTutorStudentFilter(e.target.value)}
                  aria-label="Filter tutors by student"
                  className="py-1.5 px-2.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#48A5EE] cursor-pointer"
                >
                  <option value="ALL">All Students</option>
                  <option value="HAS_STUDENTS">Has Students</option>
                  <option value="NO_STUDENTS">No Students</option>
                  <optgroup label="Specific Student">
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Filter by Role */}
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={tutorRoleFilter}
                  onChange={(e) => setTutorRoleFilter(e.target.value as any)}
                  aria-label="Filter tutors by role"
                  className="py-1.5 px-2.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#48A5EE] cursor-pointer"
                >
                  <option value="ALL">All Roles</option>
                  <option value="HEAD_TUTOR">Admin Only</option>
                  <option value="TUTOR">Tutors Only</option>
                </select>
              </div>

              {/* Sort by */}
              <div className="flex items-center gap-1 shrink-0">
                <select
                  value={tutorSortBy}
                  onChange={(e) => setTutorSortBy(e.target.value as any)}
                  aria-label="Sort tutors"
                  className="py-1.5 px-2.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#48A5EE] cursor-pointer"
                >
                  <option value="name_asc">Name (A-Z)</option>
                  <option value="name_desc">Name (Z-A)</option>
                  <option value="students_count">Most Students</option>
                  <option value="newest">Recent</option>
                </select>
              </div>

              {/* Reset button */}
              {(tutorSearchTerm || tutorStudentFilter !== "ALL" || tutorRoleFilter !== "ALL" || tutorSortBy !== "name_asc") && (
                <button
                  onClick={() => {
                    setTutorSearchTerm("");
                    setTutorStudentFilter("ALL");
                    setTutorRoleFilter("ALL");
                    setTutorSortBy("name_asc");
                  }}
                  className="text-xs font-semibold text-[#48A5EE] hover:underline flex items-center gap-1 shrink-0 cursor-pointer px-1"
                >
                  <X className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {tutors.length === 0 ? (
              <div className="text-center py-10 px-4 space-y-1.5">
                <Users className="w-7 h-7 text-slate-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">No Tutors Yet</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click &quot;Add Tutor&quot; above to create tutor accounts.
                </p>
              </div>
            ) : filteredTutors.length === 0 ? (
              <div className="text-center py-10 px-4 space-y-2">
                <Search className="w-7 h-7 text-slate-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">No Tutors Found</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  No tutors match your search criteria. Try modifying your search or clearing filters.
                </p>
                <button
                  onClick={() => {
                    setTutorSearchTerm("");
                    setTutorStudentFilter("ALL");
                    setTutorRoleFilter("ALL");
                    setTutorSortBy("name_asc");
                  }}
                  className="py-1 px-2.5 rounded-lg bg-[#48A5EE]/10 text-[#48A5EE] font-bold text-xs hover:bg-[#48A5EE]/20 transition-colors cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="px-3 py-2">Tutor &amp; Role</th>
                      <th className="px-3 py-2">Assigned Students</th>
                      <th className="px-2.5 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredTutors.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                        {/* 1. Tutor Name, Role & Email (Combined) */}
                        <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{formatTutorName(t.name)}</span>
                              <span
                                className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${t.role === "HEAD_TUTOR"
                                    ? "bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300"
                                    : "bg-[#48A5EE]/10 text-[#48A5EE]"
                                  }`}
                              >
                                {t.role === "HEAD_TUTOR" ? "Admin" : "Tutor"}
                              </span>
                              <OnlineBadge isOnline={isOnline(t.id)} label="Online" offlineLabel="Offline" size="xs" />
                            </div>
                            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono font-normal">
                              {t.email}
                            </span>
                          </div>
                        </td>

                        {/* 2. Assigned Students (Compact) */}
                        <td className="px-3 py-2">
                          <div className="flex flex-col gap-0.5 max-w-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                              {t.assignedStudents?.length || 0} student{t.assignedStudents?.length === 1 ? "" : "s"}
                            </span>
                            {t.assignedStudents && t.assignedStudents.length > 0 ? (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={t.assignedStudents.map((st: any) => st.name).join(", ")}>
                                {t.assignedStudents.map((st: any) => st.name).join(", ")}
                              </p>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">None assigned</span>
                            )}
                          </div>
                        </td>

                        {/* 3. Status */}
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          {t.role === "HEAD_TUTOR" || t.email === "luke@lbmathstuition.co.uk" ? (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-default"
                              title="Primary Administrator is always active"
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span>Active (Admin)</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleUserActive(t.id, t.active !== false)}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${t.active !== false
                                  ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900/80"
                                  : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-600"
                                }`}
                              title={`Click to set as ${t.active !== false ? "Inactive" : "Active"}`}
                            >
                              {t.active !== false ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  <span>Active</span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3 h-3 text-slate-400" />
                                  <span>Inactive</span>
                                </>
                              )}
                            </button>
                          )}
                        </td>

                        {/* 4. Actions */}
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenCalendar(t)}
                              className="p-1.5 rounded-lg bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] transition-colors cursor-pointer"
                              title="Open Weekly Timetable"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                            </button>

                            {t.role !== "HEAD_TUTOR" &&
                              t.id !== currentUser?.id &&
                              t.email !== "luke@lbmathstuition.co.uk" ? (
                              <>
                                <button
                                  onClick={() => {
                                    setPasswordModalUser(t);
                                    setAdminNewPassword("");
                                    setAdminConfirmPassword("");
                                    setPasswordModalError("");
                                    setPasswordModalSuccess("");
                                  }}
                                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#48A5EE]/10 hover:text-[#48A5EE] text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                  title="Set Password"
                                >
                                  <Key className="w-3.5 h-3.5 text-[#48A5EE]" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTutor(t.id, t.name)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                  title="Delete Tutor"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic ml-1">
                                (You)
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB: SHARED RESOURCES */}
        {activeTab === "resources" && currentUser && (
          <div className="animate-in fade-in">
            <SharedResourcesHub currentUser={currentUser} />
          </div>
        )}

        {/* TAB 4: AUDIT LOGS */}
        {activeTab === "audit" && (
          <div className="bg-white dark:bg-[#1e293b] rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm space-y-3">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <History className="w-4 h-4 text-[#48A5EE]" />
                  <span>Activity Logs ({auditLogs.length})</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Full security and action audit trail for scheduling, links, logins, and completions.
                </p>
              </div>

              {auditLogs.length > 0 && (
                <button
                  onClick={handleClearAuditLogs}
                  className="px-3.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 font-bold text-xs border border-red-200 dark:border-red-800 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All Logs</span>
                </button>
              )}
            </div>

            {isFetchingAuditLogs && !auditLogsLoaded ? (
              <div className="text-center py-10 text-xs text-slate-500">
                Loading activity audit logs...
              </div>
            ) : auditLogs.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                No activity logs recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="px-5 py-3.5">Time</th>
                      <th className="px-5 py-3.5">Action</th>
                      <th className="px-5 py-3.5">Actor</th>
                      <th className="px-5 py-3.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60">
                        <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                          {new Date(log.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                        <td className="px-5 py-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-slate-700 dark:text-slate-300 font-sans font-medium">
                          {log.actor?.name}
                        </td>
                        <td className="px-5 py-3 text-slate-600 dark:text-slate-400 font-sans">
                          {log.details || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: PLATFORM SETTINGS */}
        {activeTab === "settings" && (
          <div className="space-y-6 animate-in fade-in">
            <div className="bg-white dark:bg-[#1e293b] rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
              <div>
                <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Settings className="w-5 h-5 text-[#48A5EE]" />
                  <span>Platform Settings & Feature Controls</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Manage global system settings, accessibility features, and easter eggs across the platform.
                </p>
              </div>

              {settingsMessage && (
                <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-[#3292dc] dark:text-blue-300 text-xs flex items-center justify-between animate-in fade-in">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#48A5EE] shrink-0" />
                    <span>{settingsMessage}</span>
                  </span>
                  <button
                    onClick={() => setSettingsMessage("")}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold px-2 py-0.5 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Lesson Duration & Billing Calculation Control */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="p-1.5 rounded-lg bg-[#48A5EE]/10 text-[#48A5EE]">
                        <Clock className="w-4 h-4" />
                      </span>
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        Lesson Duration Billing &amp; Pay Scaling
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase bg-[#48A5EE]/10 text-[#48A5EE] border border-[#48A5EE]/20`}
                      >
                        {billingDurationMode === "ROUND_NEAREST_HOUR" ? "Nearest Hour" : "Proportional"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                      Determines how lesson fees charged to students and pay owed to tutors scale for lessons longer or shorter than 1 hour.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {/* Option 1: Nearest Hour */}
                  <button
                    type="button"
                    disabled={isUpdatingSettings}
                    onClick={() => handleToggleBillingDurationMode("ROUND_NEAREST_HOUR")}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                      billingDurationMode === "ROUND_NEAREST_HOUR"
                        ? "bg-white dark:bg-slate-800 border-[#48A5EE] shadow-sm ring-2 ring-[#48A5EE]/20"
                        : "bg-white/60 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600"
                    } ${isUpdatingSettings ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            billingDurationMode === "ROUND_NEAREST_HOUR"
                              ? "border-[#48A5EE] bg-[#48A5EE]"
                              : "border-slate-300 dark:border-slate-600"
                          }`}
                        >
                          {billingDurationMode === "ROUND_NEAREST_HOUR" && (
                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Nearest Hour Rounding (Default)
                        </span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                        System Standard
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Rounds to nearest whole hour (min 1 hr). Ideal for standard scheduled hourly blocks.
                    </p>

                    <div className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80 space-y-1">
                      <div>&bull; <strong>1 hr 25m</strong> &rarr; 1 hr (1.0× base rate)</div>
                      <div>&bull; <strong>1 hr 30m</strong> &rarr; 2 hrs (2.0× base rate)</div>
                      <div>&bull; <strong>2 hrs 00m</strong> &rarr; 2 hrs (2.0× base rate)</div>
                    </div>
                  </button>

                  {/* Option 2: Proportional */}
                  <button
                    type="button"
                    disabled={isUpdatingSettings}
                    onClick={() => handleToggleBillingDurationMode("PROPORTIONAL")}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                      billingDurationMode === "PROPORTIONAL"
                        ? "bg-white dark:bg-slate-800 border-[#48A5EE] shadow-sm ring-2 ring-[#48A5EE]/20"
                        : "bg-white/60 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600"
                    } ${isUpdatingSettings ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            billingDurationMode === "PROPORTIONAL"
                              ? "border-[#48A5EE] bg-[#48A5EE]"
                              : "border-slate-300 dark:border-slate-600"
                          }`}
                        >
                          {billingDurationMode === "PROPORTIONAL" && (
                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Exact Proportionality
                        </span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#48A5EE]">
                        Linear Time
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Costs scale directly with lesson minutes (e.g. half an hour = half cost).
                    </p>

                    <div className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80 space-y-1">
                      <div>&bull; <strong>30 mins</strong> &rarr; 0.5× cost (half fee &amp; pay)</div>
                      <div>&bull; <strong>1 hr 30m</strong> &rarr; 1.5× cost (1.50× rate)</div>
                      <div>&bull; <strong>2 hrs 00m</strong> &rarr; 2.0× cost (double rate)</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Unified Password Management Section */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-6">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Key className="w-4 h-4 text-[#48A5EE]" />
                    <span>Password &amp; Security Controls</span>
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Manage your own administrator password or set new credentials for any tutor account.
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {/* Subsection 1: Admin Own Password */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-4">
                    <div>
                      <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#48A5EE]" />
                        <span>Change Your Admin Password</span>
                      </h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Logged in as <strong>Luke ({currentUser?.email})</strong>.
                      </p>
                    </div>

                    {adminSelfPasswordError && (
                      <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{adminSelfPasswordError}</span>
                      </div>
                    )}

                    {adminSelfPasswordSuccess && (
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                        <span>{adminSelfPasswordSuccess}</span>
                      </div>
                    )}

                    <form onSubmit={handleAdminChangeOwnPassword} className="space-y-3 text-xs">
                      <div>
                        <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                          Current Admin Password *
                        </label>
                        <input
                          type="password"
                          required
                          value={adminSelfCurrentPassword}
                          onChange={(e) => setAdminSelfCurrentPassword(e.target.value)}
                          placeholder="Enter your current password"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-[#48A5EE]"
                        />
                      </div>

                      <div>
                        <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                          New Admin Password *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={5}
                          value={adminSelfNewPassword}
                          onChange={(e) => setAdminSelfNewPassword(e.target.value)}
                          placeholder="Minimum 5 characters"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-[#48A5EE]"
                        />
                      </div>

                      <div>
                        <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                          Confirm New Password *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={5}
                          value={adminSelfConfirmPassword}
                          onChange={(e) => setAdminSelfConfirmPassword(e.target.value)}
                          placeholder="Repeat new password"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-[#48A5EE]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmittingAdminSelfPassword}
                        className="py-2.5 px-4 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSubmittingAdminSelfPassword ? "Updating..." : "Save Admin Password"}</span>
                      </button>
                    </form>
                  </div>

                  {/* Subsection 2: Set Tutor Password */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-4">
                    <div>
                      <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#48A5EE]" />
                        <span>Set Tutor Passwords (Admin)</span>
                      </h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Tutor passwords cannot be viewed, but you can set and overwrite them here.
                      </p>
                    </div>

                    {settingsTutorPasswordError && (
                      <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{settingsTutorPasswordError}</span>
                      </div>
                    )}

                    {settingsTutorPasswordSuccess && (
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                        <span>{settingsTutorPasswordSuccess}</span>
                      </div>
                    )}

                    <form onSubmit={handleSettingsSetTutorPassword} className="space-y-3 text-xs">
                      <div>
                        <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                          Select Tutor Account *
                        </label>
                        <select
                          required
                          value={settingsSelectedTutorId}
                          onChange={(e) => setSettingsSelectedTutorId(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-[#48A5EE]"
                        >
                          <option value="">Choose tutor account...</option>
                          {tutors
                            .filter((t) => t.role !== "HEAD_TUTOR" && t.id !== currentUser?.id && t.email !== "luke@lbmathstuition.co.uk")
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {formatTutorName(t.name)} ({t.email})
                              </option>
                            ))}
                          {tutors.filter((t) => t.role !== "HEAD_TUTOR" && t.id !== currentUser?.id && t.email !== "luke@lbmathstuition.co.uk").length === 0 && (
                            <option value="" disabled>
                              No other tutors created yet
                            </option>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                          New Password *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={5}
                          value={settingsTutorNewPassword}
                          onChange={(e) => setSettingsTutorNewPassword(e.target.value)}
                          placeholder="Minimum 5 characters"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-[#48A5EE]"
                        />
                      </div>

                      <div>
                        <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                          Confirm New Password *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={5}
                          value={settingsTutorConfirmPassword}
                          onChange={(e) => setSettingsTutorConfirmPassword(e.target.value)}
                          placeholder="Repeat new password"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-[#48A5EE]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmittingSettingsTutorPassword}
                        className="py-2.5 px-4 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                      >
                        <Key className="w-3.5 h-3.5" />
                        <span>{isSubmittingSettingsTutorPassword ? "Updating..." : "Set Tutor Password"}</span>
                      </button>
                    </form>
                  </div>
                </div>
              </div>

              {/* Data Export & Calendar Feeds Section */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-6">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Download className="w-4 h-4 text-[#48A5EE]" />
                    <span>Data Export &amp; External Calendar Feeds</span>
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Download spreadsheet records and calendar sync files for external lesson tracking and offline records.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {/* Export All Lessons to CSV */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                          Export All Lessons (CSV)
                        </h5>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Download all {sessions.length} lesson records with dates, times, students, tutors, statuses, notes, and attendance confirmations for Excel or Google Sheets.
                      </p>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => exportSessionsToCSV(sessions, "lb-maths-all-lessons")}
                        className="py-2 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                      >
                        <Download className="w-3.5 h-3.5 text-[#48A5EE]" />
                        <span>Download Lessons CSV</span>
                      </button>
                    </div>
                  </div>

                  {/* Export Week Schedule (.ics) */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#48A5EE]" />
                        <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                          Export Current Week (.ics)
                        </h5>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Export all lessons for the current week into an iCalendar <code>.ics</code> file for Apple Calendar, Microsoft Outlook, or Google Calendar.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsCalendarSubOpen(true)}
                        className="py-2 px-4 rounded-xl bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                        title="Subscribe phone or computer to auto-syncing WebCal feed"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-purple-500" />
                        <span>Live Calendar Feed (WebCal)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportWeekSchedule}
                        className="py-2 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#48A5EE]" />
                        <span>Download Week (.ics)</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Homework File Storage & Rollover Capacity Card */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-[#48A5EE]" />
                      <span>Homework File Storage &amp; Rollover</span>
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Monitor Supabase cloud storage usage for student homework and lesson note attachments.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isCleaningStorage}
                      onClick={handleManualStorageCleanup}
                      className="py-2 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                      title="Purge expired files (>21 days) or verify headroom"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-[#48A5EE] ${isCleaningStorage ? "animate-spin" : ""}`} />
                      <span>{isCleaningStorage ? "Cleaning..." : "Clean Expired Files"}</span>
                    </button>
                  </div>
                </div>

                {storageCleanMessage && (
                  <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-[#3292dc] dark:text-blue-300 text-xs flex items-center justify-between animate-in fade-in">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#48A5EE] shrink-0" />
                      <span>{storageCleanMessage}</span>
                    </span>
                    <button
                      onClick={() => setStorageCleanMessage("")}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold px-2 py-0.5 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Storage Capacity Meter
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        ({storageUsage ? `${storageUsage.formattedUsed} of ${storageUsage.formattedMax} used` : "Calculating..."})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase flex items-center gap-1.5 ${
                          !storageUsage || storageUsage.usedPercent < 70
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                            : storageUsage.usedPercent < 85
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                            : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 animate-pulse"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            !storageUsage || storageUsage.usedPercent < 70
                              ? "bg-emerald-500"
                              : storageUsage.usedPercent < 85
                              ? "bg-amber-500"
                              : "bg-rose-500"
                          }`}
                        />
                        <span>
                          {!storageUsage || storageUsage.usedPercent < 70
                            ? "Storage Healthy"
                            : storageUsage.usedPercent < 85
                            ? "Storage Elevated"
                            : "Headroom Auto-Trimmer Active"}
                        </span>
                      </span>
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 font-mono">
                        {storageUsage ? `${storageUsage.usedPercent}%` : "0%"}
                      </span>
                    </div>
                  </div>

                  {/* Visual Storage Meter Bar */}
                  <div className="space-y-1.5">
                    <div className="relative h-4 w-full bg-slate-200 dark:bg-slate-700/80 rounded-full overflow-hidden p-0.5 border border-slate-300 dark:border-slate-600">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          !storageUsage || storageUsage.usedPercent < 70
                            ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                            : storageUsage.usedPercent < 85
                            ? "bg-gradient-to-r from-amber-500 to-orange-500"
                            : "bg-gradient-to-r from-rose-500 to-red-600"
                        }`}
                        style={{ width: `${Math.max(storageUsage ? storageUsage.usedPercent : 0, 1)}%` }}
                      />
                      {/* 850 MB Auto-Trim Threshold Line (83%) */}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-rose-500/80 z-10"
                        style={{ left: "83%" }}
                        title="850 MB Auto-Trimmer Headroom Threshold"
                      />
                    </div>

                    <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono">
                      <span>0 MB</span>
                      <span className="text-rose-500 dark:text-rose-400 font-semibold flex items-center gap-1">
                        <span>▲ 850 MB Headroom Threshold</span>
                      </span>
                      <span>1,024 MB (1.0 GB)</span>
                    </div>
                  </div>

                  {/* Metric Stat Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Active Attachments
                      </div>
                      <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100 mt-0.5">
                        {storageUsage?.fileCount ?? 0}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Current unexpired files
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Available Headroom
                      </div>
                      <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100 mt-0.5">
                        {storageUsage?.formattedAvailable ?? "1.0 GB"}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Remaining in free tier
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Safety Policies
                      </div>
                      <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100 mt-0.5 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>21-Day Rollover</span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Oldest-first FIFO auto-trim
                      </div>
                    </div>
                  </div>

                  {/* Policy & Protection Details */}
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-white/60 dark:bg-slate-900/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800/60 leading-relaxed flex items-start gap-2">
                    <Info className="w-4 h-4 text-[#48A5EE] shrink-0 mt-0.5" />
                    <div>
                      <strong>Automatic Headroom Protection:</strong> Homework files automatically expire and are purged after <strong>21 days (3 weeks)</strong>. If storage ever exceeds <strong>850 MB</strong> before the 21-day mark, the <strong>Emergency Headroom Auto-Trimmer</strong> automatically purges the oldest files first (FIFO) so uploads never fail or lock out tutors.
                    </div>
                  </div>
                </div>
              </div>

              {/* System Database Backup & Disaster Recovery Section */}
              <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-6">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#48A5EE]" />
                    <span>System Backup &amp; Disaster Recovery</span>
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Export a full JSON snapshot of all platform data (students, tutors, sessions, hourly blackouts, holidays, and settings) or safely restore from a previously exported backup file.
                  </p>
                </div>

                {backupStatusMessage && (
                  <div
                    className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center justify-between animate-in fade-in ${backupStatusMessage.type === "success"
                        ? "bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                        : "bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
                      }`}
                  >
                    <span className="flex items-center gap-2">
                      {backupStatusMessage.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                      <span>{backupStatusMessage.text}</span>
                    </span>
                    <button
                      onClick={() => setBackupStatusMessage(null)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold px-2 py-0.5 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {/* Subsection A: Export Backup */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between space-y-4">
                    <div className="space-y-1.5">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Download className="w-3.5 h-3.5 text-[#48A5EE]" />
                        <span>1. Download Full System Backup</span>
                      </h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Generates a comprehensive, timestamped <code>.json</code> database snapshot containing all users, lessons, calendar blackouts, and shared resources.
                      </p>
                      <div className="text-[10px] text-slate-400 pt-1">
                        Current records: {students.length + tutors.length} users, {sessions.length} sessions
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={handleExportBackup}
                        disabled={isExportingBackup}
                        className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                      >
                        <Database className="w-3.5 h-3.5" />
                        <span>{isExportingBackup ? "Generating Backup..." : "Download JSON Backup"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Subsection B: Upload & Restore Backup */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-4">
                    <div className="space-y-1.5">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <UploadCloud className="w-3.5 h-3.5 text-indigo-500" />
                        <span>2. Upload &amp; Restore Backup</span>
                      </h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Select an existing <code>.json</code> backup snapshot to inspect and restore into the platform. Missing items will be inserted and existing records will be updated.
                      </p>
                    </div>

                    {!backupValidationSummary ? (
                      <div className="relative border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#48A5EE] rounded-2xl p-4 text-center transition-colors bg-white dark:bg-slate-900">
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={handleBackupFileSelect}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          title="Choose backup JSON file"
                        />
                        <div className="flex flex-col items-center justify-center gap-1.5 pointer-events-none">
                          <FileJson className="w-6 h-6 text-[#48A5EE]" />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            Choose or drag &amp; drop JSON backup file
                          </span>
                          <span className="text-[10px] text-slate-400">
                            .json files exported from LB Maths Tuition
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>Valid Backup File Verified</span>
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Version {backupValidationSummary.version}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-white/60 dark:bg-slate-900/60 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
                          <div>Users: <strong>{backupValidationSummary.counts.users}</strong></div>
                          <div>Sessions: <strong>{backupValidationSummary.counts.sessions}</strong></div>
                          <div>Blackouts: <strong>{backupValidationSummary.counts.unavailabilities}</strong></div>
                          <div>Resources: <strong>{backupValidationSummary.counts.resources}</strong></div>
                        </div>

                        <div className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2 rounded-xl border border-amber-200 dark:border-amber-900/40">
                          ⚠️ Restoring will merge these records into the current database.
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setBackupPayloadToRestore(null);
                              setBackupValidationSummary(null);
                            }}
                            disabled={isRestoringBackup}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleExecuteRestore}
                            disabled={isRestoringBackup}
                            className="px-4 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                          >
                            <UploadCloud className="w-3.5 h-3.5" />
                            <span>{isRestoringBackup ? "Restoring System..." : "Confirm & Restore"}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Subway Surfers Mode Control */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xl" role="img" aria-label="skateboard">
                      🛹
                    </span>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Subway Surfers Focus Mode
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase ${subwaySurfersEnabled
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                        }`}
                    >
                      {subwaySurfersEnabled ? "Active" : "Disabled / Hidden"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl leading-relaxed">
                    Controls whether the secret Subway Surfers focus stream is available in the student and tutor accessibility menu. When toggled off, the feature disappears from the entire platform.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {subwaySurfersEnabled ? "Enabled" : "Hidden"}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    disabled={isUpdatingSettings}
                    aria-checked={subwaySurfersEnabled}
                    onClick={() => handleToggleSubwaySurfers(!subwaySurfersEnabled)}
                    className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${subwaySurfersEnabled ? "bg-[#48A5EE]" : "bg-slate-300 dark:bg-slate-700"
                      } ${isUpdatingSettings ? "opacity-60 cursor-not-allowed" : ""}`}
                    title={subwaySurfersEnabled ? "Click to hide Subway Surfers mode" : "Click to enable Subway Surfers mode"}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out ${subwaySurfersEnabled ? "translate-x-7" : "translate-x-0"
                        }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: BUSINESS & REVENUE ANALYTICS */}
        {activeTab === "analytics" && (
          <RevenueAnalyticsHub
            sessions={sessions}
            tutors={tutors}
            students={students}
            billingDurationMode={billingDurationMode}
          />
        )}

      </main>

      {/* SCHEDULE LESSON MODAL (NO LESSON TOPIC INPUT!) */}
      {isNewLessonOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Schedule Lesson</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select the student and tutor. The conflict engine checks availability in real time.
            </p>

            {conflictError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{conflictError}</span>
              </div>
            )}

            <form onSubmit={handleCreateLesson} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                    Select Student *
                  </label>
                  <StudentCombobox
                    required
                    students={activeStudents}
                    value={selectedStudentId}
                    onChange={(id, st, regTutorId) => handleStudentSelectInModal(id, st, regTutorId)}
                    tutors={tutors}
                    sessions={sessions}
                    preferredTutorId={selectedTutorId || currentUser?.id}
                    placeholder="Choose student..."
                  />
                </div>

                <div>
                  <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                    Assign Tutor *
                  </label>
                  <select
                    required
                    value={selectedTutorId}
                    onChange={(e) => setSelectedTutorId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                  >
                    <option value="">Choose tutor</option>
                    {activeTutors.map((t) => (
                      <option key={t.id} value={t.id}>
                        {formatTutorName(t.name)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Date & Start/End Times (strictly 5-minute intervals) */}
              <div className="space-y-2">
                <div>
                  <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                    Lesson Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={lessonDate}
                    onChange={(e) => setLessonDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs focus:outline-none focus:border-[#48A5EE]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                      Start Time *
                    </label>
                    <TimeSelect
                      value={lessonStartTime}
                      onChange={(newStart) => {
                        setLessonStartTime(newStart);
                        setLessonEndTime(addMinutesToTime(newStart, 60));
                      }}
                    />
                  </div>

                  <div>
                    <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                      End Time *
                    </label>
                    <TimeSelect
                      value={lessonEndTime}
                      onChange={(newEnd) => setLessonEndTime(newEnd)}
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-700 dark:text-slate-300 font-semibold">
                    Teams Meeting URL (Optional)
                  </label>
                  {selectedStudentPrevTeamsUrl && teamsUrl !== selectedStudentPrevTeamsUrl && (
                    <button
                      type="button"
                      onClick={() => setTeamsUrl(selectedStudentPrevTeamsUrl)}
                      className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                      title={`Use previous link: ${selectedStudentPrevTeamsUrl}`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Use previous lesson link</span>
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  placeholder="https://teams.microsoft.com/l/meetup-join/..."
                  value={teamsUrl}
                  onChange={(e) => setTeamsUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
              </div>

              {/* Show Teams Link Early Selector */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-slate-700 dark:text-slate-300 font-semibold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#48A5EE]" />
                    <span>Show Teams Link Early</span>
                  </label>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {newLessonUnlockMinutes} mins before start
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[5, 10, 15].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setNewLessonUnlockMinutes(mins)}
                      className={`py-2 px-3 rounded-xl font-bold text-xs border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${newLessonUnlockMinutes === mins
                          ? "bg-[#48A5EE] text-white border-[#48A5EE] shadow-xs shadow-[#48A5EE]/30"
                          : "bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                        }`}
                    >
                      <span>{mins} mins</span>
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                  How early the Teams button unlocks for the student before the scheduled start.
                </p>
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Instructions for student or tutor..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold flex items-center gap-1.5 mb-1">
                  <Bell className="w-3.5 h-3.5 text-[#48A5EE]" />
                  <span>Personal Admin Reminder (Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Bring test paper, check homework completion..."
                  value={newLessonAdminReminder}
                  onChange={(e) => setNewLessonAdminReminder(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
              </div>

              {/* Recurring Lesson Option (Weekly or Biweekly) */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-2">
                    <Repeat className="w-4 h-4 text-[#48A5EE]" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Repeat Lesson (Recurring Schedule)
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isRepeating}
                    onChange={(e) => setIsRepeating(e.target.checked)}
                    className="w-4 h-4 rounded text-[#48A5EE] focus:ring-[#48A5EE] cursor-pointer"
                  />
                </label>

                {isRepeating && (
                  <div className="space-y-2.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/60 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Frequency:</span>
                      <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => setRepeatIntervalWeeks(1)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${repeatIntervalWeeks === 1
                              ? "bg-[#48A5EE] text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                            }`}
                        >
                          Weekly
                        </button>
                        <button
                          type="button"
                          onClick={() => setRepeatIntervalWeeks(2)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${repeatIntervalWeeks === 2
                              ? "bg-[#48A5EE] text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                            }`}
                        >
                          Biweekly (Every 2 wks)
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Total sessions:</span>
                      <select
                        value={repeatWeeks}
                        onChange={(e) => setRepeatWeeks(Number(e.target.value))}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#48A5EE] cursor-pointer"
                      >
                        <option value={2}>2 Sessions</option>
                        <option value={3}>3 Sessions</option>
                        <option value={4}>4 Sessions {repeatIntervalWeeks === 2 ? "(8 Weeks)" : "(1 Month)"}</option>
                        <option value={6}>6 Sessions {repeatIntervalWeeks === 2 ? "(12 Weeks)" : "(Half Term)"}</option>
                        <option value={8}>8 Sessions {repeatIntervalWeeks === 2 ? "(16 Weeks)" : "(2 Months)"}</option>
                        <option value={10}>10 Sessions</option>
                        <option value={12}>12 Sessions {repeatIntervalWeeks === 1 ? "(Full Term)" : ""}</option>
                      </select>
                    </div>

                    <div className="text-[11px] text-[#48A5EE] font-medium bg-[#48A5EE]/10 px-2.5 py-1.5 rounded-xl">
                      Scheduling {repeatWeeks} sessions, {repeatIntervalWeeks === 2 ? "every two weeks" : "every week"} starting on {lessonDate ? new Date(`${lessonDate}T${lessonStartTime || "10:00"}:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : "the selected date"}.
                    </div>

                  </div>
                )}
              </div>

              {/* Real-time Conflict Alert Box in New Lesson Modal */}
              {newLessonConflict && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs space-y-2 animate-in fade-in">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Schedule Conflict Warning</span>
                  </div>
                  <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                    {newLessonConflict}
                  </p>
                  <label className="flex items-center gap-2 pt-1 font-semibold text-[11px] cursor-pointer text-amber-900 dark:text-amber-200 select-none">
                    <input
                      type="checkbox"
                      checked={allowLessonOverlap}
                      onChange={(e) => setAllowLessonOverlap(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                    />
                    <span>Allow overlap anyway (group lesson / override)</span>
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStudentId("");
                    setIsNewLessonOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingLesson}
                  className="px-4 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingLesson ? "Checking..." : "Schedule Lesson"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE USER MODAL (Student or Tutor) */}
      {isNewUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              {newUserRole === "TUTOR" ? "Add New Tutor" : "Add New Student"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {newUserRole === "TUTOR"
                ? "Create a login profile for an additional tutor."
                : "Students get an auto-generated 4-digit PIN and can be assigned to a tutor."}
            </p>

            {userError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs">
                {userError}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  {newUserRole === "TUTOR" ? "First Name *" : "Name *"}
                </label>
                <input
                  type="text"
                  required
                  placeholder={newUserRole === "TUTOR" ? "e.g. Dan" : "e.g. Samuel Green"}
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
              </div>

              {newUserRole === "TUTOR" ? (
                <>
                  <div>
                    <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                      Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={5}
                      placeholder="Minimum 5 characters"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                      Parent / Guardian Email(s) (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. mum@example.com, dad@example.com"
                      value={newUserParentEmail}
                      onChange={(e) => setNewUserParentEmail(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                    />
                    <span className="text-[10px] text-slate-400">Separate multiple emails with commas (e.g. both parents). Student logs in via PIN.</span>
                  </div>

                  <div>
                    <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                      Parent / Guardian Phone (Optional)
                    </label>
                    <input
                      type="tel"
                      placeholder="e.g. +44 7123 456789"
                      value={newUserParentPhone}
                      onChange={(e) => setNewUserParentPhone(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                    />
                    <span className="text-[10px] text-slate-400">For WhatsApp & SMS coordination.</span>
                  </div>

                  <div>
                    <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                      Assign Normal Tutor
                    </label>
                    <select
                      value={newUserAssignedTutorId}
                      onChange={(e) => setNewUserAssignedTutorId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                    >
                      <option value="">Unassigned</option>
                      {activeTutors.map((t) => (
                        <option key={t.id} value={t.id}>
                          {formatTutorName(t.name)} ({t.role === "HEAD_TUTOR" ? "Admin" : "Tutor"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                      Custom 4-Digit PIN (Leave blank to auto-generate)
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="e.g. 4821"
                      value={newUserPin}
                      onChange={(e) => setNewUserPin(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                    />
                  </div>

                  {/* Student Pay & Tutor Pay */}
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                        Student Fee (£)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="e.g. 25.00"
                        value={newUserStudentPay}
                        onChange={(e) => setNewUserStudentPay(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                      />
                      <span className="text-[10px] text-slate-400">Student pays / lesson</span>
                    </div>

                    <div>
                      <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                        Tutor Pay (£)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="e.g. 15.00"
                        value={newUserTutorPay}
                        onChange={(e) => setNewUserTutorPay(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                      />
                      <span className="text-[10px] text-slate-400">Tutor receives / lesson</span>
                    </div>

                    {newUserRole === "TUTEE" &&
                      Boolean(newUserStudentPay) &&
                      Boolean(newUserTutorPay) &&
                      parseFloat(newUserStudentPay) < parseFloat(newUserTutorPay) && (
                        <div className="col-span-2 p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-[11px] font-semibold flex items-center gap-2">
                          <Info className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                          <span>
                            {parseFloat(newUserStudentPay) === 0 ? "Free lesson" : "Subsidised lesson"}: Tutor pay (£{newUserTutorPay}) will be covered by the business.
                          </span>
                        </div>
                      )}
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewUserOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingUser}
                  className="px-4 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingUser ? "Creating..." : newUserRole === "TUTOR" ? "Add Tutor" : "Add Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PERMANENT REASSIGN TUTOR MODAL */}
      {reassignModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              Reassign Tutor for {reassignModalStudent.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Change this student&apos;s default assigned tutor permanently.
            </p>

            <form onSubmit={handleReassignTutor} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  Assigned Tutor
                </label>
                <select
                  value={newAssignedTutorId}
                  onChange={(e) => setNewAssignedTutorId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                >
                  <option value="">Unassigned</option>
                  {activeTutors.map((t) => (
                    <option key={t.id} value={t.id}>
                      {formatTutorName(t.name)} ({t.role === "HEAD_TUTOR" ? "Admin" : "Tutor"})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReassignModalStudent(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReassigning}
                  className="px-4 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isReassigning ? "Saving..." : "Save Assignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STUDENT MODAL */}
      {isEditStudentOpen && editStudentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#48A5EE]/10 text-[#48A5EE]">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                    Edit Student: {editStudentTarget.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Update student rates, assigned tutor, and login PIN.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditStudentOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editStudentError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs">
                {editStudentError}
              </div>
            )}

            <form onSubmit={handleSaveEditStudent} className="space-y-3.5 text-xs">
              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  Student Name *
                </label>
                <input
                  type="text"
                  required
                  value={editStudentName}
                  onChange={(e) => setEditStudentName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  Parent / Guardian Email(s)
                </label>
                <input
                  type="text"
                  placeholder="e.g. mum@example.com, dad@example.com"
                  value={editStudentParentEmail}
                  onChange={(e) => setEditStudentParentEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
                <span className="text-[10px] text-slate-400">Separate multiple emails with commas (e.g. for both parents).</span>
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  Parent / Guardian Phone
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +44 7123 456789"
                  value={editStudentParentPhone}
                  onChange={(e) => setEditStudentParentPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
                <span className="text-[10px] text-slate-400">For WhatsApp & SMS notifications.</span>
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  Assigned Tutor
                </label>
                <select
                  value={editStudentAssignedTutorId}
                  onChange={(e) => setEditStudentAssignedTutorId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                >
                  <option value="">Unassigned</option>
                  {tutors
                    .filter((t) => t.active !== false || t.id === editStudentAssignedTutorId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {formatTutorName(t.name)} ({t.role === "HEAD_TUTOR" ? "Admin" : "Tutor"}) {t.active === false ? "(Inactive)" : ""}
                      </option>
                    ))}
                </select>
              </div>

              {/* Pay Rates */}
              <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="text-slate-700 dark:text-slate-300 font-bold block mb-1">
                    Student Fee (£)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 25.00"
                    value={editStudentStudentPay}
                    onChange={(e) => setEditStudentStudentPay(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                  />
                  <span className="text-[10px] text-slate-400">Student pays / lesson</span>
                </div>

                <div>
                  <label className="text-slate-700 dark:text-slate-300 font-bold block mb-1">
                    Tutor Pay (£)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 15.00"
                    value={editStudentTutorPay}
                    onChange={(e) => setEditStudentTutorPay(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                  />
                  <span className="text-[10px] text-slate-400">Tutor receives / lesson</span>
                </div>

                {Boolean(editStudentStudentPay) &&
                  Boolean(editStudentTutorPay) &&
                  parseFloat(editStudentStudentPay) < parseFloat(editStudentTutorPay) && (
                    <div className="col-span-2 p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-[11px] font-semibold flex items-center gap-2">
                      <Info className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                      <span>
                        {parseFloat(editStudentStudentPay) === 0 ? "Free lesson" : "Subsidised lesson"}: Tutor pay (£{editStudentTutorPay}) will be covered by the business.
                      </span>
                    </div>
                  )}
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  4-Digit Login PIN
                </label>
                <input
                  type="text"
                  maxLength={4}
                  placeholder="e.g. 4821"
                  value={editStudentPin}
                  onChange={(e) => setEditStudentPin(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
              </div>

              {/* Magic Link Section */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Magic Link Access
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    /student?key={editStudentTarget.magicKey || "----"}
                  </span>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => copyMagicLink(editStudentTarget.magicKey)}
                    className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    {copiedKey === editStudentTarget.magicKey ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCycleMagicLink(editStudentTarget.id, editStudentTarget.name)}
                    disabled={cyclingStudentId === editStudentTarget.id}
                    className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-xs font-semibold transition-all cursor-pointer"
                    title="Generate a new Magic Link and invalidate the old one"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${cyclingStudentId === editStudentTarget.id ? "animate-spin" : ""}`} />
                    <span>Cycle Magic Link</span>
                  </button>
                </div>
              </div>

              {/* Active / Inactive Toggle (Break / Holiday) */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      Account Status
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {editStudentActive
                        ? "Active: student can access portal and take scheduled lessons."
                        : "Inactive: on temporary break (e.g. holiday or summer break)."}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditStudentActive(!editStudentActive)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${editStudentActive
                        ? "bg-emerald-500 text-white shadow-sm"
                        : "bg-slate-600 text-white shadow-sm"
                      }`}
                  >
                    {editStudentActive ? "Active" : "Inactive (On Break)"}
                  </button>
                </div>
                {!editStudentActive && (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Break / Hiatus:</strong> Setting status to Inactive indicates this student is temporarily taking a break (such as summer holidays). Profile and lesson history are preserved. A deletion flag will only appear if the student has conducted no lessons for a prolonged period in abidance with our data retention policy.
                    </span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditStudentOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEditStudent}
                  className="px-5 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingEditStudent ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* USER WEEKLY CALENDAR MODAL */}
      <UserWeeklyCalendarModal
        isOpen={isCalendarModalOpen}
        onClose={() => {
          setIsCalendarModalOpen(false);
          setCalendarModalUser(null);
        }}
        targetUser={calendarModalUser}
        allSessions={sessions}
        students={students}
        tutors={tutors}
        currentUserId={currentUser?.id}
        isAdmin={true}
        onSessionCreated={async () => {
          await refreshAllData();
        }}
        onUserSelect={(u) => setCalendarModalUser(u)}
      />


      {/* EDIT PERSONAL REMINDER MODAL */}
      {reminderModalSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                <Bell className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  Personal Lesson Reminder
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Private to you (Admin). Not visible to students or tutors.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              Lesson: <strong>{reminderModalSession.title}</strong> &bull; Student: <strong>{reminderModalSession.tutee?.name}</strong>
            </p>

            <form onSubmit={handleSaveReminder} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  Reminder Note
                </label>
                <textarea
                  rows={3}
                  value={editReminderText}
                  onChange={(e) => setEditReminderText(e.target.value)}
                  placeholder="e.g. Call parent about mock exam results, bring trigonometry worksheet, verify deposit..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE] resize-none"
                />
              </div>

              <div className="flex justify-between items-center pt-2">
                {reminderModalSession.adminReminder ? (
                  <button
                    type="button"
                    onClick={async () => {
                      setEditReminderText("");
                      setIsSavingReminder(true);
                      try {
                        const res = await fetch(`/api/sessions/${reminderModalSession.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ adminReminder: null }),
                        });
                        if (res.ok) {
                          setActionMessage("Reminder cleared.");
                          setReminderModalSession(null);
                          await refreshAllData();
                          setTimeout(() => setActionMessage(""), 3000);
                        }
                      } finally {
                        setIsSavingReminder(false);
                      }
                    }}
                    className="text-xs text-rose-500 hover:underline cursor-pointer"
                  >
                    Clear Reminder
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReminderModalSession(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingReminder}
                    className="px-4 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingReminder ? "Saving..." : "Save Reminder"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STUDENT & TUTOR NOTES MODAL */}
      {notesModalSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#48A5EE]">
                <FileText className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  Student &amp; Tutor Lesson Notes
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Visible to both the student and tutor in their lesson lobbies.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              Lesson: <strong>{notesModalSession.title}</strong> &bull; Student: <strong>{notesModalSession.tutee?.name}</strong> &bull; Tutor: <strong>{formatTutorName(notesModalSession.tutor?.name)}</strong>
            </p>

            <form onSubmit={handleSaveNotes} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  Notes / Instructions
                </label>
                <textarea
                  rows={3}
                  value={editNotesText}
                  onChange={(e) => setEditNotesText(e.target.value)}
                  placeholder="Instructions for student or tutor..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE] resize-none"
                />
              </div>

              <div className="flex justify-between items-center pt-2">
                {notesModalSession.notes ? (
                  <button
                    type="button"
                    onClick={async () => {
                      setEditNotesText("");
                      setIsSavingNotes(true);
                      try {
                        const res = await fetch(`/api/sessions/${notesModalSession.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ notes: null }),
                        });
                        if (res.ok) {
                          setActionMessage("Lesson notes cleared.");
                          setNotesModalSession(null);
                          await refreshAllData();
                          setTimeout(() => setActionMessage(""), 3000);
                        }
                      } finally {
                        setIsSavingNotes(false);
                      }
                    }}
                    className="text-xs text-rose-500 hover:underline cursor-pointer"
                  >
                    Clear Notes
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNotesModalSession(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingNotes}
                    className="px-4 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingNotes ? "Saving..." : "Save Notes"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMIN SET USER PASSWORD MODAL */}
      {passwordModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#1e293b] border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-[#48A5EE]/10 text-[#48A5EE]">
                <Key className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  Set Password
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Update password for {formatTutorName(passwordModalUser.name)}
                </p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <div className="text-slate-700 dark:text-slate-300">
                <strong>Account:</strong> {formatTutorName(passwordModalUser.name)}
              </div>
              <div className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                {passwordModalUser.email}
              </div>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 italic pt-1">
                Note: Passwords are encrypted and cannot be viewed, but as admin you can set a new one directly.
              </p>
            </div>

            {passwordModalError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold">
                {passwordModalError}
              </div>
            )}

            {passwordModalSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{passwordModalSuccess}</span>
              </div>
            )}

            <form onSubmit={handleAdminSetPassword} className="space-y-3.5 text-xs">
              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  New Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={5}
                  placeholder="Minimum 5 characters"
                  value={adminNewPassword}
                  onChange={(e) => setAdminNewPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
              </div>

              <div>
                <label className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                  Confirm Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={5}
                  placeholder="Repeat new password"
                  value={adminConfirmPassword}
                  onChange={(e) => setAdminConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#48A5EE]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPasswordModalUser(null);
                    setAdminNewPassword("");
                    setAdminConfirmPassword("");
                    setPasswordModalError("");
                    setPasswordModalSuccess("");
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdminPassword}
                  className="px-4 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingAdminPassword ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      {/* Maths Formula Sheet Modal */}
      <FormulaSheetModal
        isOpen={isFormulaSheetOpen}
        onClose={() => setIsFormulaSheetOpen(false)}
      />

      {/* Casio fx-83GTX Scientific Calculator Modal */}
      <CasioCalculatorModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        sessionId={activeLesson?.id}
        userId={currentUser?.id}
        userName={currentUser?.name || "Admin"}
        userRole="ADMIN"
        peerName={activeLesson?.tutee?.name || "Student"}
      />

      {/* Admin Complete & Review Lesson Feedback Modal */}
      {isCompleteModalOpen && completeTargetLesson && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
          onClick={handleCloseAdminCompleteModal}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#1e293b] rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 text-slate-800 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  <span>Complete Lesson &amp; Review</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {completeTargetLesson.title} ({completeTargetLesson.tutee?.name}) &bull;{" "}
                  {new Date(completeTargetLesson.scheduledStartTime).toLocaleDateString([], {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseAdminCompleteModal}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {new Date(completeTargetLesson.scheduledStartTime).getTime() > Date.now() && (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                <span>
                  <strong>Early Completion Notice:</strong> This lesson has not started yet according to the schedule.
                </span>
              </div>
            )}

            <div className="space-y-3.5 text-xs">
              {/* Star Rating */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Lesson Rating (Optional)
                  </label>
                  <span className="text-[11px] font-bold text-amber-500">
                    {completeRating} / 5 Stars
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setCompleteRating(star)}
                      className="p-1 rounded-lg hover:scale-110 transition-transform cursor-pointer"
                      title={`${star} Star${star > 1 ? "s" : ""}`}
                    >
                      <Star
                        className={`w-6 h-6 ${star <= completeRating
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-300 dark:text-slate-700"
                          }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Topics Covered */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Topics Covered &amp; How It Went (Optional)
                  </label>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700">
                    Shown to Admin
                  </span>
                </div>
                <textarea
                  value={completeCovered}
                  onChange={(e) => setCompleteCovered(e.target.value)}
                  placeholder="e.g. Quadratic equations, factorising, solving exam questions. Went well..."
                  rows={2}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:border-[#48A5EE]"
                />
              </div>

              {/* Notes & Feedback */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Extra Notes &amp; Homework (Optional)
                  </label>
                  <span className="text-[10px] font-semibold text-purple-700 dark:text-purple-300 bg-purple-100/70 dark:bg-purple-950/70 px-2 py-0.5 rounded-full border border-purple-200 dark:border-purple-800">
                    Shown to Students
                  </span>
                </div>
                <textarea
                  value={completeNotes}
                  onChange={(e) => setCompleteNotes(e.target.value)}
                  placeholder="e.g. Excellent focus today. Complete exercise 4B questions 1-5 for next week."
                  rows={2}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:border-[#48A5EE]"
                />
                <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1 font-medium bg-amber-50 dark:bg-amber-950/40 p-2 rounded-xl border border-amber-200/80 dark:border-amber-800/60">
                  <Info className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span><strong>Disclaimer:</strong> Notes and homework entered here are shown directly to the student in their lobby.</span>
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleSubmitComplete(true)}
                disabled={isSubmittingComplete}
                className="w-full sm:w-auto text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-semibold px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Skip Details &amp; Complete
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleCloseAdminCompleteModal}
                  className="px-3.5 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmitComplete(false)}
                  disabled={isSubmittingComplete}
                  className="px-4 py-2 rounded-xl text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-sm transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSubmittingComplete ? "Saving..." : "Save & Complete"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Lesson Modal */}
      <RescheduleModal
        isOpen={isRescheduleOpen}
        session={rescheduleTargetLesson}
        allSessions={sessions}
        onClose={() => {
          setIsRescheduleOpen(false);
          setRescheduleTargetLesson(null);
        }}
        onSuccess={() => {
          setActionMessage("Lesson rescheduled successfully!");
          refreshAllData();
          setTimeout(() => setActionMessage(""), 4000);
        }}
      />

      {/* Cancel Lesson Modal */}
      <CancelLessonModal
        isOpen={isCancelModalOpen}
        session={cancelTargetLesson}
        onClose={() => {
          setIsCancelModalOpen(false);
          setCancelTargetLesson(null);
        }}
        onSuccess={async () => {
          setActionMessage("Lesson marked as cancelled. You can reschedule it anytime.");
          await refreshAllData();
          setTimeout(() => setActionMessage(""), 4000);
        }}
      />

      {/* Delay Lesson with Reason Modal */}
      <DelayReasonModal
        isOpen={delayModal.isOpen}
        minutes={delayModal.minutes}
        studentName={delayModal.studentName}
        currentDelayMinutes={
          (delayModal.sessionId === activeLesson?.id
            ? activeLesson?.delayMinutes
            : sessions.find((s) => s.id === delayModal.sessionId)?.delayMinutes) || 0
        }
        onReset={() => {
          const s =
            delayModal.sessionId === activeLesson?.id
              ? activeLesson
              : sessions.find((s) => s.id === delayModal.sessionId);
          if (s) handleResetStartTime(s);
        }}
        onClose={() => setDelayModal((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleConfirmDelay}
        isSubmitting={isSubmittingDelay}
      />

      {/* Find Open Slot Modal */}
      <FindOpenSlotModal
        isOpen={isFindSlotOpen}
        onClose={() => setIsFindSlotOpen(false)}
        students={students}
        tutors={tutors}
        preselectedStudentId={findSlotInitialStudentId}
        onSelectSlot={handleSelectFoundSlot}
      />

      {/* Per-Session Audit Timeline Modal */}
      <SessionAuditModal
        isOpen={isSessionAuditOpen}
        session={sessionAuditTarget}
        auditLogs={sessionAuditLogs}
        isLoading={isLoadingSessionAudit}
        onClose={() => {
          setIsSessionAuditOpen(false);
          setSessionAuditTarget(null);
        }}
      />

      {/* Live Calendar Subscription Modal */}
      <CalendarSubscriptionModal
        isOpen={isCalendarSubOpen}
        onClose={() => setIsCalendarSubOpen(false)}
        title="Platform Master Calendar Feed"
        subtitle="Subscribe your phone or computer calendar to live syncing lessons across LB Maths Tuition."
      />

      {/* Email Template Modal */}
      <EmailTemplateModal
        isOpen={isEmailModalOpen}
        onClose={() => {
          setIsEmailModalOpen(false);
          setEmailModalStudent(null);
        }}
        student={emailModalStudent}
        initialSelectedEmail={emailModalInitialEmail}
        initialSelectAll={emailModalSelectAll}
        teamsMeetingUrl={emailModalTeamsUrl}
        tutorName={emailModalTutorName}
        tutorEmail={currentUser?.email || ""}
      />

      <Footer
        guideUrl="/docs/LB_Maths_Tuition_Admin_Usage_Guide.pdf"
        guideLabel="Admin Guide"
        guideTourId="admin-user-guide"
      />
    </div>
  );
}
