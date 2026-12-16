"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  Mic,
  MicOff,
  Volume2,
  CheckCircle2,
  AlertTriangle,
  Play,
  Square,
  RotateCcw,
  Sparkles,
} from "lucide-react";

interface AudioMicCheckModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPassed?: () => void;
  onSkip?: () => void;
  showUnlockCta?: boolean;
}

export default function AudioMicCheckModal({
  isOpen,
  onClose,
  onPassed,
  onSkip,
  showUnlockCta = false,
}: AudioMicCheckModalProps) {
  // Speaker check state
  const [speakerTested, setSpeakerTested] = useState(false);
  const [speakerPassed, setSpeakerPassed] = useState(false);
  const [showSpeakerHelp, setShowSpeakerHelp] = useState(false);

  // Mic check state
  const [micActive, setMicActive] = useState(false);
  const [micPassed, setMicPassed] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");

  // Optional 3s record & playback
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<NodeJS.Timeout | null>(null);

  const stopMicResources = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recordTimerRef.current) {
      clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    recorderRef.current = null;
    setIsRecording(false);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setMicActive(false);
    setMicLevel(0);
  }, []);

  const playTestChime = () => {
    setSpeakerTested(true);
    setShowSpeakerHelp(false);
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 pleasant triad
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.38);
      });

      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 900);
    } catch {
      setShowSpeakerHelp(true);
    }
  };

  const startMicTest = useCallback(async (deviceId?: string) => {
    stopMicResources();
    setMicError(null);

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setMicError(
        "Microphone testing requires HTTPS or localhost. Open this page via http://localhost:3000 or https://, or skip to join Teams."
      );
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError("Your browser does not support microphone testing here. You can still skip and join Teams.");
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: deviceId ? { deviceId: { exact: deviceId } } : true,
        video: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      // Enumerate available mics after permission is granted
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const inputs = devices.filter((d) => d.kind === "audioinput");
        setAudioInputs(inputs);
        if (!deviceId && inputs.length > 0) {
          const activeTrack = stream.getAudioTracks()[0];
          const activeId = activeTrack?.getSettings()?.deviceId || inputs[0].deviceId;
          setSelectedDeviceId(activeId);
        }
      } catch {}

      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;
      setMicActive(true);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(dataArray);
        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const normalized = (dataArray[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);
        const pct = Math.min(100, Math.round(rms * 380));
        setMicLevel(pct);
        if (pct >= 12) {
          setMicPassed(true);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err: any) {
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setMicError(
          "Microphone access was blocked. Click the lock/tune icon in your browser address bar, allow Microphone, and try again."
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setMicError("No microphone was detected. Please plug in a headset or check your device settings.");
      } else {
        setMicError(err?.message || "Could not access microphone.");
      }
    }
  }, [stopMicResources]);

  // Auto-request mic permission when the modal opens (and release on close)
  useEffect(() => {
    if (isOpen) {
      startMicTest();
    } else {
      stopMicResources();
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }
    }
    return () => {
      stopMicResources();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleRecordSample = () => {
    if (!streamRef.current || isRecording) return;
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    try {
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(streamRef.current);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        if (blob.size > 0) {
          setRecordedUrl(URL.createObjectURL(blob));
          setMicPassed(true);
        }
        setIsRecording(false);
      };

      recorder.start();
      setIsRecording(true);
      recordTimerRef.current = setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, 3000);
    } catch {
      setIsRecording(false);
    }
  };

  const handleFinish = () => {
    stopMicResources();
    onPassed?.();
    onClose();
  };

  const handleSkipClick = () => {
    stopMicResources();
    onSkip?.();
    onClose();
  };

  const handleClose = () => {
    stopMicResources();
    onClose();
  };

  if (!isOpen) return null;

  const bothPassed = speakerPassed && micPassed;

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 space-y-5 relative max-h-[92vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          title="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="space-y-1 pr-8">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#48A5EE]/15 text-[#48A5EE] flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5" />
              <span>Pre-Lesson Check</span>
            </span>
            {bothPassed && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> All Ready
              </span>
            )}
          </div>
          <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
            Test Your Speakers &amp; Microphone
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Quick 5-second check before joining Teams. Your mic is released automatically when you close this window.
          </p>
        </div>

        {/* Step 1: Speaker / Audio Output */}
        <div
          className={`p-4 rounded-2xl border space-y-3 transition-colors ${
            speakerPassed
              ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
              : "bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#48A5EE]/15 text-[#48A5EE] flex items-center justify-center shrink-0">
                <Volume2 className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  1. Speaker / Headphones Test
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Play a chime to make sure you can hear your tutor.
                </p>
              </div>
            </div>
            {speakerPassed && (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={playTestChime}
              className="px-3.5 py-2 rounded-xl bg-[#48A5EE] hover:bg-[#3292dc] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Test Sound</span>
            </button>

            {speakerTested && !speakerPassed && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSpeakerPassed(true);
                    setShowSpeakerHelp(false);
                  }}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Yes, I heard it</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSpeakerHelp(true)}
                  className="px-3 py-2 rounded-xl bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  No sound?
                </button>
              </>
            )}
          </div>

          {showSpeakerHelp && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-2.5">
              Check that your device isn&apos;t muted, the browser tab isn&apos;t muted, and the right headphones/speakers are selected in your system sound settings.
            </p>
          )}
        </div>

        {/* Step 2: Microphone Test */}
        <div
          className={`p-4 rounded-2xl border space-y-3 transition-colors ${
            micPassed
              ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
              : "bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  micActive
                    ? "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400"
                    : "bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400"
                }`}
              >
                {micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  2. Microphone Test
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Speak normally and watch the bar move to verify your mic.
                </p>
              </div>
            </div>
            {micPassed && (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            )}
          </div>

          {audioInputs.length > 1 && micActive && (
            <select
              value={selectedDeviceId}
              onChange={(e) => {
                setSelectedDeviceId(e.target.value);
                startMicTest(e.target.value);
              }}
              className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#48A5EE]"
            >
              {audioInputs.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Microphone ${idx + 1}`}
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!micActive ? (
              <button
                type="button"
                onClick={() => startMicTest(selectedDeviceId || undefined)}
                className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Start Mic Test</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={stopMicResources}
                  className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop Mic</span>
                </button>

                <button
                  type="button"
                  onClick={handleRecordSample}
                  disabled={isRecording}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 cursor-pointer"
                >
                  <RotateCcw className={`w-3 h-3 ${isRecording ? "animate-spin text-rose-500" : ""}`} />
                  <span>{isRecording ? "Recording (3s)..." : "Record 3s Playback"}</span>
                </button>
              </>
            )}
          </div>

          {/* Live Volume Meter */}
          {micActive && (
            <div className="space-y-1">
              <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    micLevel >= 12 ? "bg-emerald-500" : "bg-[#48A5EE]"
                  }`}
                  style={{ width: `${Math.max(4, micLevel)}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {micPassed
                  ? "Voice detected — your microphone is working!"
                  : "Say \"Testing 1, 2, 3\" to see the bar light up."}
              </p>
            </div>
          )}

          {recordedUrl && (
            <div className="pt-1">
              <audio controls src={recordedUrl} className="w-full h-9" />
            </div>
          )}

          {micError && (
            <div className="flex items-start gap-2 text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <span>{micError}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {showUnlockCta && onSkip ? (
            <button
              type="button"
              onClick={handleSkipClick}
              className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 underline cursor-pointer text-center sm:text-left"
            >
              Skip check &amp; unlock join buttons
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">
              You can re-test anytime before or during a lesson.
            </span>
          )}

          <button
            type="button"
            onClick={handleFinish}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer ${
              bothPassed
                ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                : "bg-[#48A5EE] hover:bg-[#3292dc] text-white"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {showUnlockCta
                ? bothPassed
                  ? "All Good — Unlock Join Buttons"
                  : "Continue & Unlock"
                : "Done"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
