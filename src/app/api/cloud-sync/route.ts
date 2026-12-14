import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeLandingConfig } from "@/lib/store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const serviceRoleKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

const BUCKET_NAME = "jedadulu_db";
const STATE_FILE = "platform_state_v1.json";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function getAdminClient() {
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function readCloudState(sb: ReturnType<typeof getAdminClient>) {
  if (!sb) return null;
  const { data, error } = await sb.storage
    .from(BUCKET_NAME)
    .download(STATE_FILE);
  if (error || !data) return null;
  const text = await data.text();
  return JSON.parse(text);
}

interface SyncEntity {
  id: string;
  studentId?: string;
  createdAt?: string;
  [key: string]: unknown;
}

function mergeById(
  cloudArr: SyncEntity[] = [],
  incomingArr: SyncEntity[] = [],
  deletedIds: string[] = []
): SyncEntity[] {
  const map = new Map<string, SyncEntity>();
  for (const item of cloudArr) {
    if (!deletedIds.includes(item.id)) {
      map.set(item.id, item);
    }
  }
  for (const item of incomingArr) {
    if (!deletedIds.includes(item.id)) {
      const existing = map.get(item.id);
      map.set(item.id, existing ? { ...existing, ...item } : item);
    }
  }
  return Array.from(map.values());
}

export async function GET() {
  try {
    const sb = getAdminClient();
    if (!sb) {
      return NextResponse.json(
        { ok: false, error: "Supabase belum dikonfigurasi." },
        { status: 200, headers: NO_CACHE_HEADERS }
      );
    }

    const parsed = await readCloudState(sb);
    if (parsed && typeof parsed === "object") {
      parsed.landingConfig = normalizeLandingConfig(parsed.landingConfig);
    }
    return NextResponse.json(
      { ok: true, state: parsed },
      { status: 200, headers: NO_CACHE_HEADERS }
    );
  } catch (err) {
    console.error("[API Cloud Sync GET] Error:", err);
    return NextResponse.json(
      { ok: false, error: "Gagal mengambil state dari Supabase Cloud." },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  try {
    const sb = getAdminClient();
    if (!sb) {
      return NextResponse.json(
        { ok: false, error: "Supabase belum dikonfigurasi." },
        { status: 200, headers: NO_CACHE_HEADERS }
      );
    }

    const body = await req.json();
    if (!body || !body.state) {
      return NextResponse.json(
        { ok: false, error: "Payload state tidak valid." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const incoming = body.state;
    const forceReplace = Boolean(body.forceReplace);
    const deletedStudentIds: string[] = Array.isArray(body.deletedStudentIds)
      ? body.deletedStudentIds
      : [];

    let finalState = incoming;

    // Smart merge agar pesan chat atau siswa baru dari HP/browser lain tidak saling menimpa
    if (!forceReplace) {
      try {
        const existingCloud = await readCloudState(sb);
        if (existingCloud) {
          const mergedStudents = mergeById(
            existingCloud.students,
            incoming.students,
            deletedStudentIds
          ).sort(
            (a, b) =>
              new Date(b.createdAt || 0).getTime() -
              new Date(a.createdAt || 0).getTime()
          );

          const mergedConsults = mergeById(
            existingCloud.consultations,
            incoming.consultations
          )
            .filter((c) => !deletedStudentIds.includes(c.studentId || ""))
            .sort(
              (a, b) =>
                new Date(b.createdAt || 0).getTime() -
                new Date(a.createdAt || 0).getTime()
            );

          const mergedChats = mergeById(
            existingCloud.chatMessages,
            incoming.chatMessages
          )
            .filter((m) => !deletedStudentIds.includes(m.studentId || ""))
            .sort(
              (a, b) =>
                new Date(a.createdAt || 0).getTime() -
                new Date(b.createdAt || 0).getTime()
            );

          const mergedStaff = mergeById(
            existingCloud.staffUsers,
            incoming.staffUsers
          );

          finalState = {
            ...existingCloud,
            ...incoming,
            landingConfig: normalizeLandingConfig(
              incoming.landingConfig || existingCloud.landingConfig
            ),
            students: mergedStudents,
            consultations: mergedConsults,
            chatMessages: mergedChats,
            staffUsers: mergedStaff,
          };
        }
      } catch (mergeErr) {
        console.warn("[API Cloud Sync] Fallback ke incoming state:", mergeErr);
      }
    }

    const jsonString = JSON.stringify(finalState);
    const { error } = await sb.storage
      .from(BUCKET_NAME)
      .upload(STATE_FILE, jsonString, {
        contentType: "application/json",
        cacheControl: "0",
        upsert: true,
      });

    if (error) {
      console.error("[API Cloud Sync POST] Upload error:", error.message);
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, state: finalState },
      { status: 200, headers: NO_CACHE_HEADERS }
    );
  } catch (err) {
    console.error("[API Cloud Sync POST] Error:", err);
    return NextResponse.json(
      { ok: false, error: "Gagal menyimpan state ke Supabase Cloud." },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
