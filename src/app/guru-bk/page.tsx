"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { CheckCircle2, ArrowLeft, Bell } from "lucide-react";
import {
  PlatformState,
  StaffAccount,
  ChatMessage,
  loadPlatformState,
  getActiveStaffSession,
  syncFromSupabaseCloud,
  playNotificationSound,
} from "@/lib/store";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import CounselorDashboard from "@/components/CounselorDashboard";

export default function GuruBkRoutePage() {
  const [state, setState] = useState<PlatformState>(() => loadPlatformState());
  const [activeStaff, setActiveStaff] = useState<StaffAccount | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 4500);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const refreshData = useCallback(() => {
    const current = loadPlatformState();
    setState(current);
    const staff = getActiveStaffSession();
    setActiveStaff(staff);

    // Deteksi pesan baru dari siswa (baik dari realtime broadcast maupun polling cloud)
    if (!initializedRef.current) {
      current.chatMessages.forEach((m) => seenChatIdsRef.current.add(m.id));
      initializedRef.current = true;
    } else {
      const incomingStudentMsgs = current.chatMessages.filter(
        (m) => !seenChatIdsRef.current.has(m.id) && m.senderRole === "siswa"
      );
      current.chatMessages.forEach((m) => seenChatIdsRef.current.add(m.id));

      if (incomingStudentMsgs.length > 0 && staff) {
        const last = incomingStudentMsgs[incomingStudentMsgs.length - 1];
        playNotificationSound();
        showToast(
          `💬 Chat baru dari ${last.studentNick} (Kelas ${last.studentClass}): "${last.message.slice(0, 60)}"`
        );
      }
    }
  }, [showToast]);

  useEffect(() => {
    refreshData();
    syncFromSupabaseCloud();

    const handleSync = () => refreshData();
    window.addEventListener("jedadulu-sync", handleSync);
    window.addEventListener("storage", handleSync);

    // Polling ringan setiap 4 detik agar pesan lintas HP/laptop dijamin selalu masuk walau koneksi WebSocket tidak stabil
    const pollInterval = setInterval(() => {
      syncFromSupabaseCloud();
    }, 4000);

    let channel: ReturnType<NonNullable<typeof supabase>["channel"]> | null =
      null;
    if (isSupabaseConfigured && supabase) {
      channel = supabase
        .channel("jedadulu-realtime-guru")
        .on("broadcast", { event: "state_updated" }, () => {
          syncFromSupabaseCloud();
        })
        .on(
          "broadcast",
          { event: "new_chat_message" },
          (payload: { payload?: { chat?: ChatMessage } }) => {
            const chat = payload?.payload?.chat;
            if (chat && chat.senderRole === "siswa") {
              if (!seenChatIdsRef.current.has(chat.id)) {
                seenChatIdsRef.current.add(chat.id);
                playNotificationSound();
                showToast(
                  `💬 Chat baru dari ${chat.studentNick} (Kelas ${chat.studentClass}): "${chat.message.slice(0, 60)}"`
                );
              }
            }
            syncFromSupabaseCloud();
          }
        )
        .subscribe();
    }

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener("jedadulu-sync", handleSync);
      window.removeEventListener("storage", handleSync);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [refreshData, showToast]);

  const unreadCount = state.chatMessages.filter(
    (m) => m.senderRole === "siswa" && !m.readByGuru
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-950 flex items-center justify-center text-white shadow-sm">
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 stroke-sky-300"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              >
                <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
              </svg>
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                jedadulu<span className="text-indigo-600">.id</span>
              </span>
              <span className="ml-2.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Workspace Guru BK
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-4">
            {activeStaff && unreadCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold shadow-sm">
                <Bell className="w-3.5 h-3.5 animate-bounce" />
                {unreadCount} Chat Baru
              </span>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Beranda Utama
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <CounselorDashboard
          state={state}
          activeStaff={activeStaff}
          onRefresh={refreshData}
          showToast={showToast}
        />
      </main>

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-md px-4 py-3.5 rounded-2xl bg-slate-900 text-white font-semibold text-sm shadow-2xl border border-slate-700 flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
