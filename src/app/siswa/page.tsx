"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { CheckCircle2 } from "lucide-react";
import {
  PlatformState,
  StudentRecord,
  ChatMessage,
  loadPlatformState,
  getActiveStudentId,
  syncFromSupabaseCloud,
  playNotificationSound,
} from "@/lib/store";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import StudentPortal from "@/components/StudentPortal";

export default function SiswaRoutePage() {
  const [state, setState] = useState<PlatformState>(() => loadPlatformState());
  const [activeStudent, setActiveStudent] = useState<StudentRecord | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const seenReplyIdsRef = useRef<Set<string>>(new Set());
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
    const stuId = getActiveStudentId();
    const found = stuId
      ? current.students.find((s) => s.id === stuId) || null
      : null;
    setActiveStudent(found);

    if (!initializedRef.current) {
      current.chatMessages.forEach((m) => seenReplyIdsRef.current.add(m.id));
      initializedRef.current = true;
    } else if (stuId) {
      const incomingStaffReplies = current.chatMessages.filter(
        (m) =>
          !seenReplyIdsRef.current.has(m.id) &&
          m.studentId === stuId &&
          (m.senderRole === "guru_bk" || m.senderRole === "admin")
      );
      current.chatMessages.forEach((m) => seenReplyIdsRef.current.add(m.id));

      if (incomingStaffReplies.length > 0) {
        const last = incomingStaffReplies[incomingStaffReplies.length - 1];
        playNotificationSound();
        showToast(
          `💬 Balasan baru dari ${last.senderName}: "${last.message.slice(0, 60)}"`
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
        .channel("jedadulu-realtime-siswa")
        .on("broadcast", { event: "state_updated" }, () => {
          syncFromSupabaseCloud();
        })
        .on(
          "broadcast",
          { event: "new_chat_message" },
          (payload: { payload?: { chat?: ChatMessage } }) => {
            const chat = payload?.payload?.chat;
            const myId = getActiveStudentId();
            if (
              chat &&
              myId &&
              chat.studentId === myId &&
              (chat.senderRole === "guru_bk" || chat.senderRole === "admin")
            ) {
              if (!seenReplyIdsRef.current.has(chat.id)) {
                seenReplyIdsRef.current.add(chat.id);
                playNotificationSound();
                showToast(
                  `💬 Balasan baru dari ${chat.senderName}: "${chat.message.slice(0, 60)}"`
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
      <StudentPortal
        state={state}
        activeStudent={activeStudent}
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
