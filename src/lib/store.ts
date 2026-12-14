// src/lib/store.ts
// Layanan Data Terpadu (Supabase Cloud + LocalStorage Sinkronisasi Otomatis & Realtime)
// Mematuhi standar: Fail-Fast validation, try-catch dengan error logging informatif, & kode etik privasi BK.

import { supabase, isSupabaseConfigured } from "./supabase";
import {
  DEFAULT_QUESTIONS,
  DEFAULT_SITUATIONS,
  DECISION_OUTCOMES,
  DecisionQuestion,
  evaluateDecisionOutcome,
} from "./bk-data";

export interface SchoolCode {
  id: string;
  code: string;
  schoolName: string;
  note: string;
  isActive: boolean;
  createdAt: string;
}

export interface StaffAccount {
  id: string;
  email: string;
  password?: string; // hanya dipakai pada mode simulasi/lokal
  fullName: string;
  role: "guru_bk" | "admin";
  nip: string;
  schoolName: string;
  isActive: boolean;
}

export interface StudentRecord {
  id: string;
  nickname: string;
  classLevel: "X" | "XI" | "XII";
  schoolCode: string;
  consentAgreed: boolean;
  situationIdx: number;
  answers: number[];
  resultCode: "A" | "B" | "C" | null;
  journal: {
    seen: string;
    felt: string;
    unseen: string;
    sharedWithCounselor: boolean;
    saved: boolean;
    updatedAt?: string;
  };
  createdAt: string;
}

export interface ConsultationRecord {
  id: string;
  studentId: string;
  studentNick: string;
  studentClass: "X" | "XI" | "XII";
  topic: string;
  note: string;
  status: "Baru" | "Dijadwalkan" | "Selesai";
  counselorNote: string;
  scheduledDate?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  studentId: string;
  studentNick: string;
  studentClass: "X" | "XI" | "XII";
  senderRole: "siswa" | "guru_bk" | "admin" | "system";
  senderName: string;
  message: string;
  createdAt: string;
  readByGuru?: boolean;
  readByAdmin?: boolean;
  readByStudent?: boolean;
}

export interface LandingPageConfig {
  configVersion?: number;
  badgeText: string;
  heroTitleMain: string;
  heroTitleHighlight: string;
  heroDescription: string;
  ctaPrimaryText: string;
  ctaSecondaryText: string;
  featureSectionTitle: string;
  featureSectionSubtitle: string;
  feature1Title: string;
  feature1Desc: string;
  feature2Title: string;
  feature2Desc: string;
  feature3Title: string;
  feature3Desc: string;
  authorName: string;
  authorNpm: string;
  lecturerName: string;
  universityName: string;
}

export interface PlatformState {
  schoolCodes: SchoolCode[];
  staffUsers: StaffAccount[];
  students: StudentRecord[];
  consultations: ConsultationRecord[];
  chatMessages: ChatMessage[];
  customSituations: string[];
  customQuestions: DecisionQuestion[];
  landingConfig: LandingPageConfig;
}

export const DEFAULT_LANDING_CONFIG: LandingPageConfig = {
  configVersion: 2,
  badgeText: "Media Layanan BK Interaktif untuk Siswa SMA/MA",
  heroTitleMain: "Jeda dulu,",
  heroTitleHighlight: "supaya selaras",
  heroDescription:
    "selaras.id adalah platform layanan Bimbingan dan Konseling (BK) interaktif untuk siswa SMA/MA yang membantumu mengambil jeda sejenak di tengah derasnya tren media sosial dan dorongan FOMO. Melalui alur refleksi Decision Tree 4 langkah, Jurnal Pribadi, serta ruang konsultasi langsung bersama Guru BK, web ini membantumu mengenali apakah suatu keinginan benar-benar selaras dengan kebutuhan, nilai diri, waktu, dan prioritasmu.",
  ctaPrimaryText: "Coba Decision Tree Sekarang",
  ctaSecondaryText: "Masuk Ruang Layanan",
  featureSectionTitle: "Dirancang untuk Menemani Siswa Berpikir Jernih",
  featureSectionSubtitle:
    "Menghubungkan refleksi mandiri saat dorongan muncul dengan pendampingan konselor profesional di sekolah.",
  feature1Title: '1. Decision Tree "Jeda dulu, supaya selaras"',
  feature1Desc:
    "Alur 4 pertanyaan reflektif berjenjang yang menghasilkan tiga jenis rekomendasi non-diagnostik: Lanjutkan secara Sadar (Hasil A), Tunda atau Sesuaikan (Hasil B), atau Ambil Jeda Refleksi (Hasil C).",
  feature2Title: '2. Jurnal "My Life, Their Highlight"',
  feature2Desc:
    "Sarana menulis refleksi perbandingan sosial untuk membedakan apa yang tampak di layar dengan kenyataan. Tersimpan aman dan dapat dibagikan kepada Guru BK.",
  feature3Title: "3. Konsultasi & Live Chat Guru BK",
  feature3Desc:
    "Pintu masuk awal menuju layanan responsif. Siswa yang segan datang langsung dapat mengirim pengajuan jadwal konsultasi atau berdiskusi secara privat dengan Guru BK melalui Live Chat.",
  authorName: "Larasati Adi Ningrum",
  authorNpm: "2411080031",
  lecturerName: "Mega Aria Monica, M.Pd",
  universityName:
    "Program Studi BK Pendidikan Islam · Fakultas Tarbiyah dan Keguruan · UIN Raden Intan Lampung (2026)",
};

export function normalizeLandingConfig(
  raw?: Partial<LandingPageConfig> | null
): LandingPageConfig {
  if (!raw) return { ...DEFAULT_LANDING_CONFIG };
  const isLegacyV1 =
    !raw.configVersion ||
    raw.configVersion < 2 ||
    /fomo atau/i.test(raw.heroTitleMain || "") ||
    /emang aku mau/i.test(raw.heroTitleHighlight || "");

  if (isLegacyV1) {
    return {
      ...DEFAULT_LANDING_CONFIG,
      ...raw,
      configVersion: 2,
      heroTitleMain: DEFAULT_LANDING_CONFIG.heroTitleMain,
      heroTitleHighlight: DEFAULT_LANDING_CONFIG.heroTitleHighlight,
      heroDescription: DEFAULT_LANDING_CONFIG.heroDescription,
      feature1Title: DEFAULT_LANDING_CONFIG.feature1Title,
    };
  }
  return {
    ...DEFAULT_LANDING_CONFIG,
    ...raw,
    configVersion: 2,
  };
}

const STORAGE_KEY = "jedadulu_platform_v3";
const ACTIVE_STUDENT_KEY = "jedadulu_active_student_id";
const ACTIVE_STAFF_KEY = "jedadulu_active_staff_session";

const INITIAL_STATE: PlatformState = {
  schoolCodes: [
    {
      id: "sc-1",
      code: "JEDA-01",
      schoolName: "SMA Negeri 1 Contoh",
      note: "Kelas X–XII · Layanan BK Preventif",
      isActive: true,
      createdAt: "2026-11-20T08:00:00.000Z",
    },
    {
      id: "sc-2",
      code: "JEDA-02",
      schoolName: "MA Negeri 1 Bandar Lampung",
      note: "Kelas X–XI · Semester Ganjil",
      isActive: true,
      createdAt: "2026-11-21T08:00:00.000Z",
    },
  ],
  staffUsers: [
    {
      id: "st-1",
      email: "gurubk@sekolah.sch.id",
      password: "BK246",
      fullName: "Contoh BK",
      role: "guru_bk",
      nip: "198804122015032004",
      schoolName: "SMA Negeri 1 Contoh",
      isActive: true,
    },
    {
      id: "st-2",
      email: "admin@sekolah.sch.id",
      password: "admin12345",
      fullName: "Larasati Adi Ningrum",
      role: "admin",
      nip: "2411080031",
      schoolName: "SMA Negeri 1 Contoh",
      isActive: true,
    },
  ],
  students: [
    {
      id: "stu-d1",
      nickname: "Dinda",
      classLevel: "XI",
      schoolCode: "JEDA-01",
      consentAgreed: true,
      situationIdx: 2,
      answers: [2, 2, 1, 1],
      resultCode: "C",
      journal: {
        seen: "Teman-teman mengunggah foto nonton konser musik di akhir pekan.",
        felt: "Sedih, cemas, dan merasa ketinggalan momen seru bersama mereka.",
        unseen: "Mungkin mereka juga capek antre berjam-jam dan tabungannya habis banyak.",
        sharedWithCounselor: true,
        saved: true,
        updatedAt: "2026-11-21T14:20:00.000Z",
      },
      createdAt: "2026-11-21T14:10:00.000Z",
    },
    {
      id: "stu-d2",
      nickname: "Raka",
      classLevel: "X",
      schoolCode: "JEDA-01",
      consentAgreed: true,
      situationIdx: 1,
      answers: [1, 1, 1, 1],
      resultCode: "B",
      journal: {
        seen: "",
        felt: "",
        unseen: "",
        sharedWithCounselor: false,
        saved: false,
      },
      createdAt: "2026-11-21T15:00:00.000Z",
    },
    {
      id: "stu-d3",
      nickname: "Salsa",
      classLevel: "XI",
      schoolCode: "JEDA-01",
      consentAgreed: true,
      situationIdx: 1,
      answers: [0, 0, 0, 0],
      resultCode: "A",
      journal: {
        seen: "Teman mengunggah sepatu lari baru yang sedang viral di TikTok.",
        felt: "Biasa saja, karena sepatuku sekarang masih nyaman dan bagus.",
        unseen: "Mungkin mereka harus menabung berbulan-bulan untuk membelinya.",
        sharedWithCounselor: true,
        saved: true,
        updatedAt: "2026-11-21T16:05:00.000Z",
      },
      createdAt: "2026-11-21T16:00:00.000Z",
    },
    {
      id: "stu-d4",
      nickname: "Bima",
      classLevel: "XII",
      schoolCode: "JEDA-01",
      consentAgreed: true,
      situationIdx: 3,
      answers: [1, 2, 2, 2],
      resultCode: "C",
      journal: {
        seen: "Story teman-teman yang sedang nongkrong malam minggu.",
        felt: "Takut tidak dianggap bagian dari circle lagi.",
        unseen: "Padahal besok ada ujian dan mereka mungkin belum belajar.",
        sharedWithCounselor: false,
        saved: true,
      },
      createdAt: "2026-11-21T17:10:00.000Z",
    },
    {
      id: "stu-d5",
      nickname: "Nayla",
      classLevel: "X",
      schoolCode: "JEDA-01",
      consentAgreed: true,
      situationIdx: -1,
      answers: [-1, -1, -1, -1],
      resultCode: null,
      journal: {
        seen: "",
        felt: "",
        unseen: "",
        sharedWithCounselor: false,
        saved: false,
      },
      createdAt: "2026-11-21T18:00:00.000Z",
    },
    {
      id: "stu-d6",
      nickname: "Fajar",
      classLevel: "XII",
      schoolCode: "JEDA-01",
      consentAgreed: true,
      situationIdx: 0,
      answers: [0, 0, 0, 0],
      resultCode: "A",
      journal: {
        seen: "",
        felt: "",
        unseen: "",
        sharedWithCounselor: false,
        saved: false,
      },
      createdAt: "2026-11-21T18:30:00.000Z",
    },
    {
      id: "stu-d7",
      nickname: "Putri",
      classLevel: "XI",
      schoolCode: "JEDA-01",
      consentAgreed: true,
      situationIdx: 0,
      answers: [1, 1, 1, 0],
      resultCode: "B",
      journal: {
        seen: "Banyak teman yang ikut tren tantangan video di media sosial.",
        felt: "Pengin ikut supaya ramai, tapi ragu apakah cocok denganku.",
        unseen: "Mungkin tidak semua nyaman tampil di kamera, hanya terlihat senang di layar.",
        sharedWithCounselor: true,
        saved: true,
        updatedAt: "2026-11-21T19:15:00.000Z",
      },
      createdAt: "2026-11-21T19:00:00.000Z",
    },
    {
      id: "stu-d8",
      nickname: "Yoga",
      classLevel: "X",
      schoolCode: "JEDA-01",
      consentAgreed: true,
      situationIdx: 1,
      answers: [1, 0, 1, 1],
      resultCode: "B",
      journal: {
        seen: "",
        felt: "",
        unseen: "",
        sharedWithCounselor: false,
        saved: false,
      },
      createdAt: "2026-11-21T20:00:00.000Z",
    },
  ],
  consultations: [
    {
      id: "req-1",
      studentId: "stu-d1",
      studentNick: "Dinda",
      studentClass: "XI",
      topic: "Merasa tertinggal dari pergaulan teman (FOMO)",
      note: "Bu, aku sering kepikiran dan susah fokus belajar kalau melihat unggahan teman jalan-jalan.",
      status: "Baru",
      counselorNote: "",
      createdAt: "2026-11-21T14:25:00.000Z",
    },
    {
      id: "req-2",
      studentId: "stu-d8",
      studentNick: "Yoga",
      studentClass: "X",
      topic: "Kesulitan mengatur waktu belajar dan uang saku",
      note: "Sering tergoda checkout barang viral sampai uang saku habis sebelum akhir minggu.",
      status: "Dijadwalkan",
      counselorNote: "Sesi tatap muka ruang BK hari Selasa jam istirahat ke-2.",
      scheduledDate: "Selasa, 10:15 WIB",
      createdAt: "2026-11-21T20:10:00.000Z",
    },
  ],
  chatMessages: [
    {
      id: "msg-1",
      studentId: "stu-d1",
      studentNick: "Dinda",
      studentClass: "XI",
      senderRole: "siswa",
      senderName: "Dinda",
      message: "Assalamualaikum, saya Dinda kelas XI. Tadi saya coba Decision Tree dan dapat Hasil C (Ambil Jeda).",
      createdAt: "2026-11-21T14:26:00.000Z",
      readByGuru: true,
      readByAdmin: true,
      readByStudent: true,
    },
    {
      id: "msg-2",
      studentId: "stu-d1",
      studentNick: "Dinda",
      studentClass: "XI",
      senderRole: "guru_bk",
      senderName: "Contoh BK",
      message: "Waalaikumsalam Dinda. Terima kasih sudah berani berefleksi di selaras.id ya. Saya juga sudah baca jurnal yang Dinda bagikan. Apa yang paling membuat Dinda cemas saat melihat story konser teman?",
      createdAt: "2026-11-21T14:28:00.000Z",
      readByGuru: true,
      readByAdmin: true,
      readByStudent: true,
    },
    {
      id: "msg-3",
      studentId: "stu-d1",
      studentNick: "Dinda",
      studentClass: "XI",
      senderRole: "siswa",
      senderName: "Dinda",
      message: "Saya takut besok di sekolah tidak nyambung waktu mereka ngobrolin konser itu...",
      createdAt: "2026-11-21T14:30:00.000Z",
      readByGuru: false,
      readByAdmin: false,
      readByStudent: true,
    },
    {
      id: "msg-4",
      studentId: "stu-d8",
      studentNick: "Yoga",
      studentClass: "X",
      senderRole: "siswa",
      senderName: "Yoga",
      message: "Selamat siang, saya Yoga kelas X. Mau tanya jadwal konsultasi saya jadi hari apa ya?",
      createdAt: "2026-11-21T20:12:00.000Z",
      readByGuru: true,
      readByAdmin: true,
      readByStudent: true,
    },
    {
      id: "msg-5",
      studentId: "stu-d8",
      studentNick: "Yoga",
      studentClass: "X",
      senderRole: "guru_bk",
      senderName: "Contoh BK",
      message: "Siang Yoga! Sudah dijadwalkan untuk Selasa jam istirahat kedua (10:15) di Ruang BK ya. Kita bahas bareng tips mengatur uang sakunya.",
      createdAt: "2026-11-21T20:15:00.000Z",
      readByGuru: true,
      readByAdmin: true,
      readByStudent: true,
    },
  ],
  customSituations: DEFAULT_SITUATIONS,
  customQuestions: DEFAULT_QUESTIONS,
  landingConfig: DEFAULT_LANDING_CONFIG,
};

export function loadPlatformState(): PlatformState {
  if (typeof window === "undefined") return INITIAL_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_STATE));
      return INITIAL_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<PlatformState>;
    return {
      schoolCodes: parsed.schoolCodes || INITIAL_STATE.schoolCodes,
      staffUsers: parsed.staffUsers || INITIAL_STATE.staffUsers,
      students: parsed.students || INITIAL_STATE.students,
      consultations: parsed.consultations || INITIAL_STATE.consultations,
      chatMessages: parsed.chatMessages || INITIAL_STATE.chatMessages,
      customSituations: parsed.customSituations || INITIAL_STATE.customSituations,
      customQuestions: parsed.customQuestions || INITIAL_STATE.customQuestions,
      landingConfig: normalizeLandingConfig(parsed.landingConfig),
    };
  } catch (error) {
    console.error("[Store] Gagal memuat state lokal:", error);
    return INITIAL_STATE;
  }
}

let sharedChannel: ReturnType<NonNullable<typeof supabase>["channel"]> | null =
  null;

function broadcastRealtimeEvent(
  eventName: string,
  payload: Record<string, unknown>
): void {
  if (typeof window === "undefined" || !isSupabaseConfigured || !supabase) {
    return;
  }
  try {
    if (!sharedChannel) {
      sharedChannel = supabase.channel("jedadulu-realtime", {
        config: { broadcast: { self: false } },
      });
      sharedChannel.subscribe();
    }
    sharedChannel.send({
      type: "broadcast",
      event: eventName,
      payload,
    });
  } catch (err) {
    console.warn("[Realtime] Gagal mengirim broadcast:", err);
  }
}

export function playNotificationSound(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // abaikan jika autoplay audio dibatasi browser
  }
}

export function savePlatformState(
  state: PlatformState,
  options?: { forceReplace?: boolean; deletedStudentIds?: string[] }
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent("jedadulu-sync"));

    // Sinkronisasi ke Supabase Cloud Storage (dengan Smart Merge) & Realtime Broadcast
    fetch(`/api/cloud-sync?t=${Date.now()}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        state,
        forceReplace: options?.forceReplace,
        deletedStudentIds: options?.deletedStudentIds,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data && data.ok && data.state) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(data.state));
          window.dispatchEvent(new CustomEvent("jedadulu-sync"));
        }
        broadcastRealtimeEvent("state_updated", { updatedAt: Date.now() });
      })
      .catch((err) => {
        console.warn("[Cloud Sync] Gagal sinkronisasi background:", err);
      });
  } catch (error) {
    console.error("[Store] Gagal menyimpan state lokal:", error);
  }
}

export async function syncFromSupabaseCloud(): Promise<PlatformState | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch(`/api/cloud-sync?t=${Date.now()}`, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.ok && data.state) {
      const normalizedState: PlatformState = {
        ...(data.state as PlatformState),
        landingConfig: normalizeLandingConfig(data.state.landingConfig),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedState));
      window.dispatchEvent(new CustomEvent("jedadulu-sync"));
      return normalizedState;
    }
    return null;
  } catch (error) {
    console.warn("[Cloud Sync] Gagal menarik state dari Supabase Cloud:", error);
    return null;
  }
}

export function resetDemoState(): PlatformState {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_STATE));
    localStorage.removeItem(ACTIVE_STUDENT_KEY);
    localStorage.removeItem(ACTIVE_STAFF_KEY);
    savePlatformState(INITIAL_STATE, { forceReplace: true });
  }
  return INITIAL_STATE;
}

export function getActiveStudentId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACTIVE_STUDENT_KEY);
}

export function setActiveStudentId(id: string | null): void {
  if (typeof window === "undefined") return;
  if (id) localStorage.setItem(ACTIVE_STUDENT_KEY, id);
  else localStorage.removeItem(ACTIVE_STUDENT_KEY);
}

export function getActiveStaffSession(): StaffAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACTIVE_STAFF_KEY);
    return raw ? (JSON.parse(raw) as StaffAccount) : null;
  } catch {
    return null;
  }
}

export function setActiveStaffSession(staff: StaffAccount | null): void {
  if (typeof window === "undefined") return;
  if (staff) localStorage.setItem(ACTIVE_STAFF_KEY, JSON.stringify(staff));
  else localStorage.removeItem(ACTIVE_STAFF_KEY);
}

// ── OPERASI SUPABASE & SINKRONISASI (DENGAN TRY-CATCH FAIL-FAST) ─────────────

export async function registerOrLoginStudent(
  nickname: string,
  classLevel: "X" | "XI" | "XII",
  schoolCode: string,
  consentAgreed: boolean
): Promise<{ ok: boolean; error?: string; student?: StudentRecord }> {
  // Fail-Fast validation
  const cleanNick = nickname.trim();
  const cleanCode = (schoolCode || "JEDA-01").trim().toUpperCase();
  if (!cleanNick) return { ok: false, error: "Nama panggilan wajib diisi." };
  if (!["X", "XI", "XII"].includes(classLevel)) {
    return { ok: false, error: "Pilih kelas X, XI, atau XII terlebih dahulu." };
  }
  if (!consentAgreed) {
    return { ok: false, error: "Kamu wajib menyetujui ketentuan privasi sebelum memulai." };
  }

  const state = loadPlatformState();
  let existing = state.students.find(
    (s) =>
      s.nickname.toLowerCase() === cleanNick.toLowerCase() &&
      s.classLevel === classLevel
  );

  if (!existing) {
    existing = {
      id: `stu-${Date.now()}`,
      nickname: cleanNick,
      classLevel,
      schoolCode: cleanCode,
      consentAgreed: true,
      situationIdx: -1,
      answers: [-1, -1, -1, -1],
      resultCode: null,
      journal: {
        seen: "",
        felt: "",
        unseen: "",
        sharedWithCounselor: false,
        saved: false,
      },
      createdAt: new Date().toISOString(),
    };
    state.students.unshift(existing);
    savePlatformState(state);
  }

  // Sinkronisasi ke Supabase jika dikonfigurasi
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from("students").insert({
        nickname: cleanNick,
        class_level: classLevel,
        school_code: cleanCode,
        consent_agreed: true,
      });
      if (error) {
        console.warn("[Supabase] Sinkronisasi profil siswa ke cloud:", error.message);
      }
    } catch (err) {
      console.error("[Supabase] Error saat menyimpan profil siswa:", err);
    }
  }

  setActiveStudentId(existing.id);
  return { ok: true, student: existing };
}

export async function submitDecisionTreeResult(
  studentId: string,
  situationIdx: number,
  answers: number[]
): Promise<{ ok: boolean; error?: string; resultCode?: "A" | "B" | "C" }> {
  // Fail-Fast validation
  if (!studentId) return { ok: false, error: "Sesi siswa tidak ditemukan." };
  if (situationIdx < 0) return { ok: false, error: "Pilih situasi yang sedang kamu hadapi." };
  if (!Array.isArray(answers) || answers.length !== 4 || answers.some((a) => a < 0)) {
    return { ok: false, error: "Lengkapi keempat pertanyaan reflektif terlebih dahulu." };
  }

  const resultCode = evaluateDecisionOutcome(answers);
  const state = loadPlatformState();
  const idx = state.students.findIndex((s) => s.id === studentId);
  if (idx === -1) return { ok: false, error: "Data siswa tidak ditemukan." };

  state.students[idx].situationIdx = situationIdx;
  state.students[idx].answers = [...answers];
  state.students[idx].resultCode = resultCode;
  savePlatformState(state);

  if (isSupabaseConfigured && supabase) {
    try {
      const sitLabel = state.customSituations[situationIdx] || "Situasi Media Sosial";
      const { error } = await supabase.from("decision_results").insert({
        student_id: studentId,
        situation_idx: situationIdx,
        situation_label: sitLabel,
        answers,
        result_code: resultCode,
        result_title: DECISION_OUTCOMES[resultCode].title,
      });
      if (error) {
        console.warn("[Supabase] Sinkronisasi hasil decision tree:", error.message);
      }
    } catch (err) {
      console.error("[Supabase] Error saat menyimpan decision tree:", err);
    }
  }

  return { ok: true, resultCode };
}

export async function saveStudentJournal(
  studentId: string,
  seen: string,
  felt: string,
  unseen: string,
  sharedWithCounselor: boolean
): Promise<{ ok: boolean; error?: string }> {
  // Fail-Fast validation
  if (!studentId) return { ok: false, error: "Sesi siswa tidak ditemukan." };
  if (!(seen + felt + unseen).trim()) {
    return { ok: false, error: "Tuliskan minimal satu bagian refleksi sebelum menyimpan." };
  }

  const state = loadPlatformState();
  const idx = state.students.findIndex((s) => s.id === studentId);
  if (idx === -1) return { ok: false, error: "Data siswa tidak ditemukan." };

  state.students[idx].journal = {
    seen: seen.trim(),
    felt: felt.trim(),
    unseen: unseen.trim(),
    sharedWithCounselor,
    saved: true,
    updatedAt: new Date().toISOString(),
  };
  savePlatformState(state);

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from("journals").insert({
        student_id: studentId,
        prompt_seen: seen.trim(),
        prompt_felt: felt.trim(),
        prompt_unseen: unseen.trim(),
        shared_with_counselor: sharedWithCounselor,
      });
      if (error) {
        console.warn("[Supabase] Sinkronisasi jurnal:", error.message);
      }
    } catch (err) {
      console.error("[Supabase] Error saat menyimpan jurnal:", err);
    }
  }

  return { ok: true };
}

export async function deleteStudentJournal(studentId: string): Promise<{ ok: boolean }> {
  if (!studentId) return { ok: false };
  const state = loadPlatformState();
  const idx = state.students.findIndex((s) => s.id === studentId);
  if (idx !== -1) {
    state.students[idx].journal = {
      seen: "",
      felt: "",
      unseen: "",
      sharedWithCounselor: false,
      saved: false,
    };
    savePlatformState(state);
  }
  return { ok: true };
}

export async function createConsultationRequest(
  studentId: string,
  topic: string,
  note: string,
  consentAgreed: boolean
): Promise<{ ok: boolean; error?: string; request?: ConsultationRecord }> {
  // Fail-Fast validation
  if (!studentId) return { ok: false, error: "Sesi siswa tidak ditemukan." };
  if (!topic.trim()) return { ok: false, error: "Pilih topik yang ingin dibicarakan." };
  if (!consentAgreed) {
    return { ok: false, error: "Centang persetujuan pengiriman permintaan konsultasi." };
  }

  const state = loadPlatformState();
  const student = state.students.find((s) => s.id === studentId);
  if (!student) return { ok: false, error: "Profil siswa tidak ditemukan." };

  const newReq: ConsultationRecord = {
    id: `req-${Date.now()}`,
    studentId: student.id,
    studentNick: student.nickname,
    studentClass: student.classLevel,
    topic,
    note: note.trim(),
    status: "Baru",
    counselorNote: "",
    createdAt: new Date().toISOString(),
  };

  state.consultations.unshift(newReq);
  savePlatformState(state);

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from("consultations").insert({
        student_id: student.id,
        topic,
        note: note.trim(),
        status: "Baru",
        consent_agreed: true,
      });
      if (error) {
        console.warn("[Supabase] Sinkronisasi permintaan konsultasi:", error.message);
      }
    } catch (err) {
      console.error("[Supabase] Error saat mengirim konsultasi:", err);
    }
  }

  return { ok: true, request: newReq };
}

export function markStudentChatsAsRead(
  studentId: string,
  viewerRole: "guru_bk" | "admin" | "siswa"
): void {
  if (!studentId || typeof window === "undefined") return;
  const state = loadPlatformState();
  let changed = false;

  state.chatMessages = state.chatMessages.map((msg) => {
    if (msg.studentId !== studentId) return msg;
    if (viewerRole === "guru_bk" && msg.senderRole === "siswa" && !msg.readByGuru) {
      changed = true;
      return { ...msg, readByGuru: true };
    }
    if (viewerRole === "admin" && msg.senderRole === "siswa" && !msg.readByAdmin) {
      changed = true;
      return { ...msg, readByAdmin: true };
    }
    if (
      viewerRole === "siswa" &&
      (msg.senderRole === "guru_bk" || msg.senderRole === "admin") &&
      !msg.readByStudent
    ) {
      changed = true;
      return { ...msg, readByStudent: true };
    }
    return msg;
  });

  if (changed) {
    savePlatformState(state);
  }
}

export async function sendLiveChatMessage(
  studentId: string,
  senderRole: "siswa" | "guru_bk" | "admin",
  senderName: string,
  message: string
): Promise<{ ok: boolean; error?: string; chat?: ChatMessage }> {
  // Fail-Fast validation
  if (!studentId) return { ok: false, error: "Pilih siswa tujuan chat terlebih dahulu." };
  const cleanMsg = message.trim();
  if (!cleanMsg) return { ok: false, error: "Pesan tidak boleh kosong." };

  // Tarik state terbaru dari Cloud terlebih dahulu agar daftar siswa/pesan selalu mutakhir
  await syncFromSupabaseCloud();

  const state = loadPlatformState();
  const student = state.students.find((s) => s.id === studentId);
  if (!student) return { ok: false, error: "Data siswa tidak ditemukan." };

  const newChat: ChatMessage = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    studentId: student.id,
    studentNick: student.nickname,
    studentClass: student.classLevel,
    senderRole,
    senderName,
    message: cleanMsg,
    createdAt: new Date().toISOString(),
    readByStudent: senderRole === "siswa",
    readByGuru: senderRole === "guru_bk",
    readByAdmin: senderRole === "admin",
  };

  state.chatMessages.push(newChat);
  savePlatformState(state);

  // Kirim sinyal realtime khusus chat baru supaya Guru BK & Admin langsung dapat pop-up notifikasi
  broadcastRealtimeEvent("new_chat_message", { chat: newChat });

  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from("chat_messages").insert({
        student_id: student.id,
        sender_role: senderRole === "admin" ? "guru_bk" : senderRole,
        sender_name: senderName,
        message: cleanMsg,
      });
      if (error) {
        console.warn("[Supabase] Sinkronisasi live chat:", error.message);
      }
    } catch (err) {
      console.error("[Supabase] Error saat mengirim live chat:", err);
    }
  }

  return { ok: true, chat: newChat };
}

export async function authenticateStaff(
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string; staff?: StaffAccount }> {
  // Fail-Fast validation
  const cleanEmail = email.trim().toLowerCase();
  const cleanPw = password.trim();
  if (!cleanEmail || !cleanPw) {
    return { ok: false, error: "Email dan kata sandi wajib diisi." };
  }

  // 1. Cek di daftar akun staf (mendukung sandi singkat seperti BK246 maupun akun baru yang dibuat Admin)
  const state = loadPlatformState();
  const account = state.staffUsers.find(
    (u) =>
      u.email.toLowerCase() === cleanEmail &&
      (u.password === cleanPw || u.password?.toLowerCase() === cleanPw.toLowerCase())
  );

  if (account) {
    if (!account.isActive) {
      return { ok: false, error: "Akun ini sedang dinonaktifkan oleh Administrator." };
    }
    setActiveStaffSession(account);
    return { ok: true, staff: account };
  }

  // 2. Fallback: Cek ke Supabase Auth jika akun didaftarkan lewat dashboard Supabase langsung
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: cleanPw,
      });
      if (!error && data.user) {
        const found = state.staffUsers.find((u) => u.email.toLowerCase() === cleanEmail);
        const staffAccount: StaffAccount = found || {
          id: data.user.id,
          email: cleanEmail,
          fullName:
            (data.user.user_metadata?.full_name as string) ||
            (cleanEmail.includes("admin") ? "Admin BK" : "Contoh BK"),
          role: cleanEmail.includes("admin") ? "admin" : "guru_bk",
          nip: (data.user.user_metadata?.nip as string) || "-",
          schoolName: "SMA Negeri 1 Contoh",
          isActive: true,
        };
        setActiveStaffSession(staffAccount);
        return { ok: true, staff: staffAccount };
      }
    } catch (err) {
      console.error("[Supabase] Error saat autentikasi staff:", err);
    }
  }

  return { ok: false, error: "Email atau kata sandi salah." };
}
