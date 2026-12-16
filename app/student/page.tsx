"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import CountdownTimer from "@/components/countdown-timer";
import TeamsLauncher from "@/components/teams-launcher";
import AddToCalendar from "@/components/add-to-calendar";
import { parseEmailList } from "@/lib/email-utils";
import {
  Calendar,
  ArrowLeft,
  AlertCircle,
  FileText,
  UserCheck,
  CheckCircle2,
  Calculator,
  Mail,
  Copy,
  Check,
  X,
  XCircle,
  Info,
  BookOpen,
  Send,
  RefreshCw,
  Clock,
  Sparkles,
  HelpCircle,
  Edit3,
  Paperclip,
  Loader2,
  ListChecks,
  FolderOpen,
  Mic,
} from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { formatTutorName } from "@/lib/format";
import ExamCountdownModal from "@/components/exam-countdown-modal";
import CalendarSubscriptionModal from "@/components/calendar-subscription-modal";
import NotesHistoryModal from "@/components/notes-history-modal";
import CurriculumChecklistModal from "@/components/curriculum-checklist-modal";
import AudioMicCheckModal from "@/components/audio-mic-check-modal";
import HomeworkAttachments from "@/components/homework-attachments";
import PushNotificationToggle from "@/components/push-notification-toggle";
import { resolveActiveSession } from "@/lib/session-utils";

// Dynamically split heavy secondary modals to optimize initial page bundle and mobile performance
const FormulaSheetModal = dynamic(() => import("@/components/formula-sheet-modal"), { ssr: false });
const CasioCalculatorModal = dynamic(() => import("@/components/casio-calculator-modal"), { ssr: false });
const SharedResourcesModal = dynamic(() => import("@/components/shared-resources-modal"), { ssr: false });

function StudentLobbyContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const magicKey = searchParams.get("key");

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeSession, setActiveSession] = useState<any>(null);
  const [upcomingSessions, setUpcomingSessions] = useState<any[]>([]);
  const [cancelledSessions, setCancelledSessions] = useState<any[]>([]);
  const [dismissedCancelledIds, setDismissedCancelledIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  // Formula Sheet, Casio Calculator, Exam Countdown & Shared Resources modal state
  const [isFormulaSheetOpen, setIsFormulaSheetOpen] = useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [calculatorSessionId, setCalculatorSessionId] = useState<string | null>(null);
  const [isExamCountdownOpen, setIsExamCountdownOpen] = useState(false);
  const [isResourcesOpen, setIsResourcesOpen] = useState(false);
  const [isCalendarSubOpen, setIsCalendarSubOpen] = useState(false);
  const [isNotesHistoryOpen, setIsNotesHistoryOpen] = useState(false);
  const [isCurriculumOpen, setIsCurriculumOpen] = useState(false);
  const [isAudioCheckOpen, setIsAudioCheckOpen] = useState(false);
  const [showCurriculumToStudent, setShowCurriculumToStudent] = useState(false);
  const [copiedTutorEmail, setCopiedTutorEmail] = useState(false);

  // Student topic for lesson
  const [topicInput, setTopicInput] = useState("");
  const [topicSaved, setTopicSaved] = useState(false);
  const [topicError, setTopicError] = useState(false);
  const [isSavingTopic, setIsSavingTopic] = useState(false);
  const [isFiveMinTopicWindow, setIsFiveMinTopicWindow] = useState(false);

  // Parent / Guardian contact email state
  const [parentEmailInput, setParentEmailInput] = useState("");
  const [isSavingParentEmail, setIsSavingParentEmail] = useState(false);
  const [parentEmailSaved, setParentEmailSaved] = useState(false);
  const [parentEmailError, setParentEmailError] = useState("");
  const [isEditingParentEmail, setIsEditingParentEmail] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setParentEmailInput(currentUser.parentEmail || currentUser.email || "");
    }
  }, [currentUser?.parentEmail, currentUser?.email]);

  const handleSaveParentEmail = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingParentEmail(true);
    setParentEmailError("");
    try {
      const res = await fetch("/api/student/parent-email", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentEmail: parentEmailInput.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setParentEmailError(data.error || "Failed to update parent contact email.");
        return;
      }
      setCurrentUser((prev: any) => ({
        ...prev,
        parentEmail: data.parentEmail,
      }));
      setParentEmailSaved(true);
      setIsEditingParentEmail(false);
      setTimeout(() => setParentEmailSaved(false), 3000);
    } catch {
      setParentEmailError("Network error. Please try again.");
    } finally {
      setIsSavingParentEmail(false);
    }
  };

  const handleSaveTopic = async () => {
    if (!activeSession) return;
    setIsSavingTopic(true);
    setTopicSaved(false);
    setTopicError(false);
    try {
      const res = await fetch(`/api/sessions/${activeSession.id}/topic`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentTopic: topicInput.trim() || null }),
      });
      if (res.ok) {
        setTopicSaved(true);
        setTimeout(() => setTopicSaved(false), 2500);
      } else {
        setTopicError(true);
        setTimeout(() => setTopicError(false), 3000);
      }
    } catch {
      setTopicError(true);
      setTimeout(() => setTopicError(false), 3000);
    }
    setIsSavingTopic(false);
  };

  const getTutorEmail = (tutorName?: string | null) => {
    const cleanName = (tutorName || "tutor").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    return `${cleanName}@lbmathstuition.co.uk`;
  };

  // Check if tutor has enabled Topic Progress visibility for this student
  useEffect(() => {
    if (!currentUser?.id) return;
    fetch("/api/curriculum")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && !data.hidden && data.student?.showCurriculumToStudent) {
          setShowCurriculumToStudent(true);
        } else {
          setShowCurriculumToStudent(false);
        }
      })
      .catch(() => { });
  }, [currentUser?.id]);

  useEffect(() => {
    async function init() {
      setLoading(true);

      // 1. If key is present in query, authenticate with magic key
      if (magicKey) {
        try {
          const res = await fetch("/api/auth/student-key", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key: magicKey }),
          });
          const data = await res.json();
          if (!res.ok) {
            setAuthError(data.error || "Invalid magic key");
            setLoading(false);
            return;
          }
          setCurrentUser({
            ...data.student,
            role: "TUTEE",
          });
          await loadStudentSessions(data.student.id);
          setLoading(false);
          return;
        } catch {
          setAuthError("Failed to authenticate with magic link.");
          setLoading(false);
          return;
        }
      }

      // 2. Otherwise, check existing auth session
      try {
        const meRes = await fetch("/api/auth/me");
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData.user) {
            setCurrentUser(meData.user);
            await loadStudentSessions(meData.user.id);
            setLoading(false);
            return;
          }
        }
      } catch { }

      // If neither magicKey nor auth session exists, redirect to home for PIN entry
      router.push("/");
      setLoading(false);
    }

    init();
  }, [magicKey, router]);

  const isLoadingSessionsRef = useRef(false);
  const lastLoadedTimeRef = useRef(0);

  const loadStudentSessions = useCallback(async (tuteeId: string) => {
    if (isLoadingSessionsRef.current) return;
    const now = Date.now();
    // Throttle duplicate loads within 2 seconds
    if (now - lastLoadedTimeRef.current < 2000) return;
    isLoadingSessionsRef.current = true;
    lastLoadedTimeRef.current = now;

    try {
      const res = await fetch(`/api/sessions?tuteeId=${tuteeId}&active=true`);
      if (res.status === 304) return;
      if (!res.ok) return;
      const data = await res.json();
      const sessions: any[] = data.sessions || [];

      const live = resolveActiveSession(sessions, Date.now());
      setActiveSession(live || null);
      // Pre-fill topic input with whatever the student previously saved
      if (live?.studentTopic) setTopicInput(live.studentTopic);
      setUpcomingSessions(
        sessions.filter(
          (s) =>
            s.id !== live?.id &&
            s.status !== "COMPLETED" &&
            s.status !== "CANCELLED" &&
            new Date(s.scheduledEndTime).getTime() > Date.now()
        )
      );

      // Cancelled lessons (within the past 7 days or scheduled in the future)
      const cancelled = sessions.filter(
        (s) =>
          s.status === "CANCELLED" &&
          new Date(s.scheduledEndTime).getTime() > Date.now() - 7 * 24 * 3600 * 1000
      );
      setCancelledSessions(cancelled);
    } catch { } finally {
      isLoadingSessionsRef.current = false;
    }
  }, []);

  const isSseConnectedRef = useRef(false);

  // Active session ref for zero-latency SSE callback isolation
  const activeSessionRef = useRef<any>(null);
  activeSessionRef.current = activeSession;

  // Real-time Server-Sent Events (SSE) listener: instant session and topic synchronization
  useEffect(() => {
    if (!currentUser?.id || typeof window === "undefined" || !("EventSource" in window)) return;

    let es: EventSource | null = null;
    let retryTimeout: NodeJS.Timeout | null = null;

    const connectSSE = () => {
      try {
        es = new EventSource("/api/events");
        es.onopen = () => {
          isSseConnectedRef.current = true;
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
          } catch { }
          loadStudentSessions(currentUser.id);
        });
        es.addEventListener("calculator-sync", (e: any) => {
          try {
            const data = JSON.parse(e.data);
            if (!data) return;
            if (typeof window !== "undefined") {
              (window as any).__last_calculator_sync = data;
            }
            if (data?.actionType === "SYNC_TOGGLE" && data?.isSynced) {
              if (data?.sessionId) {
                setCalculatorSessionId(data.sessionId);
              }
              setIsCalculatorOpen(true);
            }
            window.dispatchEvent(new CustomEvent("th_calculator_sync", { detail: data }));
          } catch { }
        });
        es.onerror = () => {
          isSseConnectedRef.current = false;
          if (typeof window !== "undefined") {
            (window as any).__th_sse_active = false;
          }
          es?.close();
          es = null;
          retryTimeout = setTimeout(connectSSE, 10000);
        };
      } catch {
        isSseConnectedRef.current = false;
        if (typeof window !== "undefined") {
          (window as any).__th_sse_active = false;
        }
      }
    };

    connectSSE();

    return () => {
      isSseConnectedRef.current = false;
      if (typeof window !== "undefined") {
        (window as any).__th_sse_active = false;
      }
      if (retryTimeout) clearTimeout(retryTimeout);
      if (es) es.close();
    };
  }, [currentUser?.id]);

  // Background fallback sync (SSE pushes real-time changes; polling acts as low-frequency safety net)
  useEffect(() => {
    if (!currentUser?.id) return;

    let timer: NodeJS.Timeout | null = null;

    const scheduleNextPoll = () => {
      if (timer) clearTimeout(timer);

      // Stop polling when tab is minimized or in the background to save CPU and battery
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      const now = Date.now();
      const isStartingSoonOrLive =
        activeSession &&
        (activeSession.status === "IN_PROGRESS" ||
          new Date(activeSession.scheduledStartTime).getTime() - now < 5 * 60 * 1000);

      // If SSE is connected, relax polling to 180s (live) / 300s (idle) to save serverless HTTP request quotas.
      // If disconnected from SSE, fall back to faster 30s / 60s polling.
      const isSse = isSseConnectedRef.current;
      const delay = isSse
        ? (isStartingSoonOrLive ? 180000 : 300000)
        : (isStartingSoonOrLive ? 30000 : 60000);

      timer = setTimeout(async () => {
        await loadStudentSessions(currentUser.id);
        scheduleNextPoll();
      }, delay);
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        // Immediate sync upon returning to tab
        loadStudentSessions(currentUser.id);
        scheduleNextPoll();
      } else if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    window.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    scheduleNextPoll();

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
    };
  }, [currentUser?.id, activeSession?.status, activeSession?.scheduledStartTime]);

  useEffect(() => {
    if (!activeSession || activeSession.status === "COMPLETED" || activeSession.status === "CANCELLED") {
      setIsFiveMinTopicWindow(false);
      return;
    }
    const fiveMinBefore = new Date(activeSession.scheduledStartTime).getTime() - 5 * 60 * 1000;
    const now = Date.now();
    if (now >= fiveMinBefore || activeSession.status === "IN_PROGRESS") {
      setIsFiveMinTopicWindow(true);
      return;
    }
    setIsFiveMinTopicWindow(false);
    const timer = setTimeout(() => setIsFiveMinTopicWindow(true), fiveMinBefore - now + 100);
    return () => clearTimeout(timer);
  }, [activeSession?.id, activeSession?.status, activeSession?.scheduledStartTime]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0b1120] transition-colors duration-200">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 border-3 border-[#48A5EE] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400">Loading maths lesson lobby...</p>
          </div>
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0b1120] transition-colors duration-200">
        <Navbar />
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-sm transition-colors">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Authentication Failed</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{authError}</p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white text-xs font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const unlockEarlyMinutes = activeSession?.unlockEarlyMinutes ?? 5;
  const unlockThresholdTime = activeSession
    ? new Date(activeSession.scheduledStartTime).getTime() - unlockEarlyMinutes * 60 * 1000
    : 0;

  const isMeetingUnlocked =
    activeSession?.status === "IN_PROGRESS" ||
    (activeSession && Date.now() >= unlockThresholdTime && activeSession.status !== "COMPLETED");

  const shouldHighlightTopicBox = Boolean(
    activeSession &&
      isFiveMinTopicWindow &&
      !activeSession.studentTopic?.trim() &&
      (activeSession.status === "SCHEDULED" ||
        activeSession.status === "DELAYED" ||
        activeSession.status === "IN_PROGRESS")
  );

  const renderParentEmailCard = () => (
    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5 transition-colors">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-[#48A5EE]/10 text-[#48A5EE] flex items-center justify-center shrink-0">
            <Mail className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block truncate">
              Parent / Guardian Contact Emails
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
              Tutors use this to share lesson updates &amp; notes. Separate multiple emails with commas.
            </span>
          </div>
        </div>
        {!isEditingParentEmail && (
          <button
            type="button"
            onClick={() => {
              setParentEmailInput(currentUser?.parentEmail || currentUser?.email || "");
              setIsEditingParentEmail(true);
              setParentEmailError("");
            }}
            className="text-xs px-2.5 py-1 rounded-lg text-[#48A5EE] hover:bg-[#48A5EE]/10 font-semibold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            <Edit3 className="w-3 h-3" />
            <span>{currentUser?.parentEmail || currentUser?.email ? "Change" : "Add"}</span>
          </button>
        )}
      </div>

      {parentEmailSaved && (
        <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5 animate-in fade-in">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>Parent contact email(s) saved successfully!</span>
        </div>
      )}

      {parentEmailError && (
        <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-semibold flex items-center gap-1.5 animate-in fade-in">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{parentEmailError}</span>
        </div>
      )}

      {isEditingParentEmail ? (
        <form onSubmit={handleSaveParentEmail} className="space-y-2 pt-1">
          <div className="flex gap-2">
            <input
              type="text"
              value={parentEmailInput}
              onChange={(e) => setParentEmailInput(e.target.value)}
              placeholder="e.g. mum@example.com, dad@example.com"
              autoFocus
              className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 text-xs focus:outline-none focus:border-[#48A5EE] transition-colors"
            />
            <button
              type="submit"
              disabled={isSavingParentEmail}
              className="px-3 py-1.5 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white font-bold text-xs flex items-center gap-1 shadow-sm transition-all disabled:opacity-50 cursor-pointer shrink-0"
            >
              {isSavingParentEmail ? (
                <span>Saving...</span>
              ) : (
                <>
                  <Check className="w-3 h-3" />
                  <span>Save</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsEditingParentEmail(false);
                setParentEmailError("");
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>
          <p className="text-[10px] text-slate-400 dark:text-slate-500">
            You can add several emails separated by commas (e.g. both parents).
          </p>
        </form>
      ) : (
        <div className="flex items-center justify-between text-xs pt-0.5">
          {(() => {
            const list = parseEmailList(currentUser?.parentEmail || currentUser?.email);
            if (list.length === 0) {
              return <span className="italic text-slate-400 font-normal">No parent email registered yet</span>;
            }
            return (
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {list.map((em, idx) => (
                  <span
                    key={idx}
                    className="font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-lg text-xs"
                  >
                    {em}
                  </span>
                ))}
              </div>
            );
          })()}
          {(currentUser?.parentEmail || currentUser?.email) && (
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 shrink-0 ml-2">
              Registered
            </span>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0b1120] transition-colors duration-200">
      <Navbar user={currentUser} />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 space-y-4">
        {/* Welcome Header */}
        <div data-tour="student-header" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 px-5 py-3.5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-800 dark:text-slate-100">
                Welcome, {currentUser?.name || "Student"}!
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                <UserCheck className="w-3 h-3" />
                <span>Verified</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your live maths lesson lobby. Meeting room &amp; countdown update in real time.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            <PushNotificationToggle userRole="TUTEE" compact />
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("open-tutorial"))}
              className="text-xs px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-[#48A5EE] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-blue-200/60 dark:border-blue-800/40"
              title="Open platform walkthrough guide"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Hub Guide</span>
            </button>
            <Link
              href="/"
              className="text-xs px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Switch Student</span>
            </Link>
          </div>
        </div>

        {/* Cancelled Lessons Notice Banner (if any) */}
        {cancelledSessions.filter((s) => !dismissedCancelledIds.includes(s.id)).length > 0 && (
          <div className="space-y-2">
            {cancelledSessions
              .filter((s) => !dismissedCancelledIds.includes(s.id))
              .map((session) => (
                <div
                  key={session.id}
                  className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 shadow-sm flex items-start justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-xl bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 font-bold">
                      <XCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-rose-800 dark:text-rose-300">
                          Lesson Cancelled by Tutor: {session.title || "Maths Lesson"}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {new Date(session.scheduledStartTime).toLocaleDateString([], {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}{" "}
                          at{" "}
                          {new Date(session.scheduledStartTime).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      {session.notes && (
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                          Reason: {session.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDismissedCancelledIds((prev) => [...prev, session.id])}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors cursor-pointer shrink-0"
                    title="Dismiss cancellation notice"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
          </div>
        )}

        {/* Live Lesson Section */}
        {activeSession ? (
          <div className="space-y-3">
            {/* Top Toolbar: Study tabs with full unobstructed horizontal width */}
            <div className="px-1 min-w-0">
              <div className="flex flex-wrap items-center justify-center gap-2 py-1">
                <button
                  type="button"
                  data-tour="student-exams"
                  onClick={() => setIsExamCountdownOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                  title="Open Official GCSE & A-Level Maths Exam Countdown & Timetables"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Exam Countdown</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsNotesHistoryOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200 dark:border-purple-800 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                  title="View past lesson notes & homework history"
                >
                  <BookOpen className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>Notes</span>
                </button>
                {showCurriculumToStudent && (
                  <button
                    type="button"
                    onClick={() => setIsCurriculumOpen(true)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                    title="View your topic progress checklist"
                  >
                    <ListChecks className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Topic Progress</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsResourcesOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200 dark:border-purple-800 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                  title="Open Shared Resources & Revision Library"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>Resources</span>
                </button>
                <button
                  type="button"
                  data-tour="student-formulas"
                  onClick={() => setIsFormulaSheetOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                  title="Open GCSE & A-Level Maths Formula Sheet"
                >
                  <FileText className="w-3.5 h-3.5 text-[#48A5EE]" />
                  <span>Formula Sheet</span>
                </button>
                <button
                  type="button"
                  data-tour="student-calculator"
                  onClick={() => setIsCalculatorOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                  title="Open Casio fx-83GTX Scientific Calculator"
                >
                  <Calculator className="w-3.5 h-3.5 text-[#48A5EE]" />
                  <span>Casio fx-83GTX</span>
                </button>
                <div data-tour="student-calendar" className="shrink-0">
                  <AddToCalendar
                    session={activeSession}
                    studentMagicKey={magicKey || currentUser?.magicKey}
                    userRole="TUTEE"
                    label="Add to Calendar"
                  />
                </div>
              </div>
            </div>

            {/* 2-Column Responsive Dashboard Grid (Fits comfortably without scrolling!) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              {/* Left Column (7 cols): Live Countdown Timer & InPrivate Teams Meeting Room */}
              <div data-tour="student-teams-card" className="lg:col-span-7 space-y-3.5">
                <CountdownTimer
                  initialSession={activeSession}
                  onStatusChange={(updated) => {
                    setActiveSession(updated);
                  }}
                />

                <TeamsLauncher
                  meetingUrl={activeSession.teamsMeetingUrl}
                  isUnlocked={isMeetingUnlocked}
                  sessionTitle={activeSession.title}
                  tutorName={formatTutorName(activeSession.tutor?.name || "Tutor")}
                  unlockEarlyMinutes={unlockEarlyMinutes}
                />

                {/* Status if Lesson Completed */}
                {activeSession.status === "COMPLETED" && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 shadow-sm space-y-1.5 transition-colors">
                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Lesson Completed</span>
                    </span>
                    {activeSession.feedbackCovered && (
                      <p className="text-xs text-slate-700 dark:text-slate-200">
                        <strong>Covered:</strong> {activeSession.feedbackCovered}
                      </p>
                    )}
                    {activeSession.feedbackNotes && (
                      <div className="space-y-1">
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          <strong>Tutor Notes:</strong> {activeSession.feedbackNotes}
                        </p>
                        <button
                          type="button"
                          onClick={() => setIsNotesHistoryOpen(true)}
                          className="text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                          <span>View Full Notes &amp; Homework History &rarr;</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column (5 cols): What to Cover Today, Tutor Contact, & Upcoming Lessons */}
              <div className="lg:col-span-5 space-y-3.5">
                {/* Topic for Today's Lesson */}
                {(activeSession.status === "SCHEDULED" ||
                  activeSession.status === "DELAYED" ||
                  activeSession.status === "IN_PROGRESS") && (
                    <div
                      data-tour="student-topic-box"
                      className={`p-4 rounded-2xl border shadow-sm space-y-2.5 transition-all ${
                        shouldHighlightTopicBox
                          ? "bg-[#48A5EE]/10 dark:bg-[#48A5EE]/15 border-[#48A5EE] ring-2 ring-[#48A5EE]/60 shadow-[0_0_20px_rgba(72,165,238,0.35)]"
                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                              shouldHighlightTopicBox
                                ? "bg-[#48A5EE]/20 text-[#48A5EE] animate-pulse"
                                : "bg-[#48A5EE]/10 text-[#48A5EE]"
                            }`}
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <p
                              className={`text-xs transition-colors ${
                                shouldHighlightTopicBox
                                  ? "font-extrabold text-slate-900 dark:text-white"
                                  : "font-bold text-slate-800 dark:text-slate-100"
                              }`}
                            >
                              What would you like to cover today?
                            </p>
                            <p
                              className={`text-[11px] ${
                                shouldHighlightTopicBox
                                  ? "font-semibold text-[#237ec4] dark:text-[#7cc4f8]"
                                  : "text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              Share a topic, question, or homework you&apos;re stuck on.
                            </p>
                          </div>
                        </div>
                        {shouldHighlightTopicBox && (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#48A5EE] text-white text-[10px] font-bold animate-pulse shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                            <span>Starting soon</span>
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <input
                          id="student-topic-input"
                          type="text"
                          value={topicInput}
                          onChange={(e) => setTopicInput(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSaveTopic()}
                          placeholder="e.g. Quadratics, Past paper Q5..."
                          maxLength={300}
                          className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 text-xs focus:outline-none focus:border-[#48A5EE] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={handleSaveTopic}
                          disabled={isSavingTopic}
                          className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1 shadow-sm transition-all disabled:opacity-50 cursor-pointer shrink-0 ${topicError
                              ? "bg-rose-600 hover:bg-rose-700 text-white"
                              : topicSaved
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                : "bg-[#48A5EE] hover:bg-[#3292dc] text-white"
                            }`}
                        >
                          {isSavingTopic ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                              <span>...</span>
                            </>
                          ) : topicError ? (
                            <>
                              <AlertCircle className="w-3 h-3 shrink-0" />
                              <span>Failed to save</span>
                            </>
                          ) : topicSaved ? (
                            <>
                              <Check className="w-3 h-3 shrink-0" />
                              <span>Saved!</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-3 h-3 shrink-0" />
                              <span>Save</span>
                            </>
                          )}
                        </button>
                      </div>
                      {activeSession.studentTopic && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-0.5">
                          Current:{" "}
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {activeSession.studentTopic}
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                {/* Tutor Contact Info & Email */}
                {activeSession.tutor && (
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3 transition-colors">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#48A5EE]/10 text-[#48A5EE] flex items-center justify-center font-bold shrink-0">
                        <Mail className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          Tutor: {formatTutorName(activeSession.tutor.name)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {getTutorEmail(activeSession.tutor.name)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`mailto:${getTutorEmail(activeSession.tutor.name)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 text-[#48A5EE] font-bold text-xs transition-colors"
                        title="Email tutor"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(getTutorEmail(activeSession.tutor?.name));
                          setCopiedTutorEmail(true);
                          setTimeout(() => setCopiedTutorEmail(false), 2000);
                        }}
                        className="p-1 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title="Copy email"
                      >
                        {copiedTutorEmail ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Lesson Notes & Reschedule Reason (if present) */}
                {activeSession.notes && (
                  <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/50 space-y-1 shadow-sm transition-colors text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-blue-900 dark:text-blue-300">
                      <Info className="w-3.5 h-3.5 text-[#48A5EE]" />
                      <span>Note from Tutor:</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200 leading-snug pl-5">
                      {activeSession.notes}
                    </p>
                  </div>
                )}

                {/* Worksheets & Homework Attachments (if present on active session) */}
                {Boolean(activeSession.attachments && activeSession.attachments !== "[]") && (
                  <div className="p-3.5 rounded-2xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200/80 dark:border-purple-900/50 space-y-2 shadow-sm transition-colors text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-bold text-purple-900 dark:text-purple-300">
                        <Paperclip className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                        <span>Worksheets &amp; Homework Files</span>
                      </div>
                      <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.2 rounded-full border border-amber-200/70 dark:border-amber-900/60">
                        21-Day Rollover
                      </span>
                    </div>
                    <HomeworkAttachments
                      sessionId={activeSession.id}
                      attachments={activeSession.attachments}
                      studentMagicKey={magicKey || currentUser?.magicKey}
                      compact
                    />
                  </div>
                )}

                {/* Parent / Guardian Contact Email Card */}
                {renderParentEmailCard()}

                {/* Other Upcoming Lessons in Right Column */}
                {upcomingSessions.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#48A5EE]" />
                        <span>Upcoming Lessons ({upcomingSessions.length})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsCalendarSubOpen(true)}
                        className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-2.5 h-2.5" />
                        <span>Sync</span>
                      </button>
                    </div>

                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {upcomingSessions.map((session) => (
                        <div
                          key={session.id}
                          className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                              {session.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {new Date(session.scheduledStartTime).toLocaleDateString([], {
                                weekday: "short",
                                month: "short",
                                day: "numeric",
                              })}{" "}
                              &bull;{" "}
                              {new Date(session.scheduledStartTime).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                          </div>
                          <AddToCalendar
                            session={session}
                            studentMagicKey={magicKey || currentUser?.magicKey}
                            userRole="TUTEE"
                            compact
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 sm:p-10 text-center space-y-4 shadow-sm transition-colors">
            <div className="w-14 h-14 rounded-3xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto">
              <Calendar className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                No Lesson Scheduled Right Now
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                When your tutor books your next maths session, the countdown and meeting room will appear here automatically.
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2 max-w-3xl mx-auto">
              <button
                type="button"
                onClick={() => setIsExamCountdownOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 shadow-2xs transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Exam Countdown</span>
              </button>
              <button
                type="button"
                onClick={() => setIsNotesHistoryOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200 dark:border-purple-800 shadow-2xs transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>Notes</span>
              </button>
              {showCurriculumToStudent && (
                <button
                  type="button"
                  onClick={() => setIsCurriculumOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 shadow-2xs transition-colors cursor-pointer"
                >
                  <ListChecks className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Topic Progress</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsResourcesOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200 dark:border-purple-800 shadow-2xs transition-colors cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>Resources</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFormulaSheetOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 shadow-2xs transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#48A5EE]" />
                <span>Formula Sheet</span>
              </button>
              <button
                type="button"
                onClick={() => setIsAudioCheckOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 shadow-2xs transition-colors cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5 text-[#48A5EE]" />
                <span>Test Mic &amp; Audio</span>
              </button>
              <button
                type="button"
                onClick={() => setIsCalculatorOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 shadow-2xs transition-colors cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5 text-[#48A5EE]" />
                <span>Casio fx-83GTX</span>
              </button>
              <button
                type="button"
                onClick={() => setIsCalendarSubOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#48A5EE] bg-[#48A5EE]/10 hover:bg-[#48A5EE]/20 border border-[#48A5EE]/30 shadow-2xs transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync to Calendar</span>
              </button>
            </div>

            {/* Parent / Guardian Contact Email Card & Push Notifications Card */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 max-w-md mx-auto text-left space-y-3">
              <PushNotificationToggle userRole="TUTEE" />
              {renderParentEmailCard()}
            </div>

            {/* Upcoming sessions if any */}
            {upcomingSessions.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-left space-y-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                  Future Scheduled Lessons ({upcomingSessions.length})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {upcomingSessions.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-800 dark:text-slate-100">{s.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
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
                        </p>
                      </div>
                      <AddToCalendar
                        session={s}
                        compact
                        studentMagicKey={magicKey || currentUser?.magicKey}
                        userRole="TUTEE"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Official Maths Exam Countdown Modal */}
      <ExamCountdownModal
        isOpen={isExamCountdownOpen}
        onClose={() => setIsExamCountdownOpen(false)}
        studentName={currentUser?.name}
        onOpenCalculator={() => {
          if (activeSession?.id) setCalculatorSessionId(activeSession.id);
          setIsCalculatorOpen(true);
        }}
        onOpenFormulaSheet={() => setIsFormulaSheetOpen(true)}
        onOpenResources={() => setIsResourcesOpen(true)}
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
        sessionId={calculatorSessionId || activeSession?.id}
        userId={currentUser?.id}
        userName={currentUser?.name || "Student"}
        userRole="TUTEE"
        peerName={formatTutorName(activeSession?.tutor?.name) || "Tutor"}
      />

      {/* Live Calendar Subscription Modal */}
      <CalendarSubscriptionModal
        isOpen={isCalendarSubOpen}
        onClose={() => setIsCalendarSubOpen(false)}
        title="My Maths Lessons Calendar"
        subtitle="Subscribe your phone, tablet, or computer to your maths lessons. Any timetable changes or rescheduled lessons update automatically."
        magicKey={magicKey || currentUser?.magicKey}
      />

      {/* Shared Resources & Revision Library Modal */}
      <SharedResourcesModal
        isOpen={isResourcesOpen}
        onClose={() => setIsResourcesOpen(false)}
        currentUser={{
          id: currentUser?.id || "",
          name: currentUser?.name || "Student",
          role: "TUTEE",
          magicKey: magicKey || currentUser?.magicKey,
        }}
      />

      {/* Notes & Homework History Modal */}
      <NotesHistoryModal
        isOpen={isNotesHistoryOpen}
        onClose={() => setIsNotesHistoryOpen(false)}
        student={currentUser ? { id: currentUser.id, name: currentUser.name } : null}
      />

      {/* Topic Progress Checklist Modal (if enabled for student) */}
      <CurriculumChecklistModal
        isOpen={isCurriculumOpen}
        onClose={() => setIsCurriculumOpen(false)}
        student={currentUser ? { id: currentUser.id, name: currentUser.name } : null}
        readOnly
        allowStatusUpdate
      />

      {/* Standalone Mic & Audio Check Modal (when no lesson is active) */}
      <AudioMicCheckModal
        isOpen={isAudioCheckOpen}
        onClose={() => setIsAudioCheckOpen(false)}
      />

      <Footer />
    </div>
  );
}

export default function StudentPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b1120] text-slate-500 text-xs">
          Loading student room...
        </div>
      }
    >
      <StudentLobbyContent />
    </Suspense>
  );
}
