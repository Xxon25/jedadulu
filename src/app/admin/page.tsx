"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { CheckCircle2 } from "lucide-react";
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
import AdminDashboard from "@/components/AdminDashboard";

export default function AdminRoutePage() {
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

    if (!initializedRef.current) {
      current.chatMessages.forEach((m) => seenChatIdsRef.current.add(m.id));
      initializedRef.current = true;
    } else {
      const incomingStudentMsgs = current.chatMessages.filter(
        (m) => !seenChatIdsRef.current.has(m.id) && m.senderRole === "siswa"
      );
      current.chatMessages.forEach((m) => seenChatIdsRef.current.add(m.id));

      if (incomingStudentMsgs.length > 0 && staff?.role === "admin") {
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

    const pollInterval = setInterval(() => {
      syncFromSupabaseCloud();
    }, 4000);

    let channel: ReturnType<NonNullable<typeof supabase>["channel"]> | null =
      null;
    if (isSupabaseConfigured && supabase) {
      channel = supabase
        .channel("jedadulu-realtime-admin")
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

  return (
    <>
      <AdminDashboard
        state={state}
        activeStaff={activeStaff}
        onRefresh={refreshData}
        showToast={showToast}
      />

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
    </>
  );
}
