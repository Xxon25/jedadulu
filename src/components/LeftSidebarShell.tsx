"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  PanelLeftOpen,
  PanelLeftClose,
  Home,
  LogOut,
  Bell,
} from "lucide-react";

export interface LeftMenuItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ReactNode;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  badge?: string;
  unread?: number;
}

interface LeftSidebarShellProps {
  sectionLabel: string;
  userTitle?: string;
  userSubtitle?: string;
  unreadTotal?: number;
  menuItems: LeftMenuItem[];
  extraContent?: React.ReactNode;
  onLogout?: () => void;
  showHomeLink?: boolean;
  embedded?: boolean;
  children: React.ReactNode;
}

export function SelarasLogoMark({ dark = false }: { dark?: boolean }) {
  return (
    <div
      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
        dark
          ? "bg-white/10 border border-white/20 text-sky-300"
          : "bg-indigo-600 text-white shadow-indigo-600/20"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className="w-5 h-5 stroke-current"
        strokeWidth="2.3"
        strokeLinecap="round"
        fill="none"
      >
        <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
      </svg>
    </div>
  );
}

export default function LeftSidebarShell({
  sectionLabel,
  userTitle,
  userSubtitle,
  unreadTotal = 0,
  menuItems,
  extraContent,
  onLogout,
  showHomeLink = true,
  embedded = false,
  children,
}: LeftSidebarShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderMenuButton = (item: LeftMenuItem, compact: boolean) => {
    const isActive = Boolean(item.active);
    const shortText =
      item.shortLabel || item.label.split(" ")[0].replace(/[^a-zA-Z0-9]/g, "");

    const compactInner = (
      <div className="relative flex flex-col items-center justify-center gap-1 w-full">
        <span className="shrink-0">{item.icon}</span>
        <span className="text-[9.5px] font-bold leading-tight text-center truncate w-full px-0.5">
          {shortText}
        </span>
        {item.unread && item.unread > 0 ? (
          <span className="absolute -top-1 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center">
            {item.unread}
          </span>
        ) : item.badge ? (
          <span
            className={`w-1.5 h-1.5 rounded-full absolute top-0 right-1 ${
              isActive ? "bg-white" : "bg-indigo-500"
            }`}
          />
        ) : null}
      </div>
    );

    const expandedInner = (
      <>
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0">{item.icon}</span>
          <span className="truncate">{item.label}</span>
        </span>
        {item.unread && item.unread > 0 ? (
          <span className="text-[11px] px-2 py-0.5 rounded-full font-extrabold bg-rose-600 text-white shrink-0">
            {item.unread}
          </span>
        ) : item.badge ? (
          <span
            className={`text-[10.5px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
              isActive
                ? "bg-white/20 text-white"
                : "bg-indigo-50 text-indigo-700 border border-indigo-100"
            }`}
          >
            {item.badge}
          </span>
        ) : null}
      </>
    );

    const baseClass = compact
      ? `w-full py-2 px-1 rounded-xl transition flex items-center justify-center ${
          isActive
            ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        }`
      : `w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
          isActive
            ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        }`;

    if (item.href) {
      return (
        <Link
          key={item.id}
          href={item.href}
          onClick={() => {
            item.onClick?.();
            setMobileOpen(false);
          }}
          className={baseClass}
          title={item.label}
        >
          {compact ? compactInner : expandedInner}
        </Link>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          item.onClick?.();
          setMobileOpen(false);
        }}
        className={baseClass}
        title={item.label}
      >
        {compact ? compactInner : expandedInner}
      </button>
    );
  };

  // Mode Embedded (ketika dibuka di dalam tab Super Admin agar sub-menu tetap di kiri tanpa dobel shell penuh)
  if (embedded) {
    return (
      <div className="flex flex-row gap-3 sm:gap-6 items-start">
        <aside className="w-[62px] sm:w-56 shrink-0 bg-white border border-slate-200/90 rounded-2xl p-2 sm:p-3.5 shadow-sm sticky top-4 space-y-1.5 print:hidden">
          <div className="hidden sm:block px-2 pb-2 mb-1 border-b border-slate-100">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-600">
              {sectionLabel}
            </span>
          </div>
          <nav className="space-y-1 sm:hidden" aria-label={sectionLabel}>
            {menuItems.map((item) => renderMenuButton(item, true))}
          </nav>
          <nav className="hidden sm:block space-y-1" aria-label={sectionLabel}>
            {menuItems.map((item) => renderMenuButton(item, false))}
          </nav>
        </aside>
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-row bg-slate-50 text-slate-900">
      {/* 1. RAIL KIRI KOMPAK PERMANEN DI HP (< md) — Menu selalu berada di sebelah kiri! */}
      <aside
        aria-label={`Menu Kiri ${sectionLabel}`}
        className="flex md:hidden sticky top-0 h-screen w-[68px] shrink-0 bg-white border-r border-slate-200 flex-col items-center justify-between py-3 px-1.5 z-30 overflow-y-auto print:hidden"
      >
        <div className="w-full flex flex-col items-center gap-2">
          <Link href="/" className="flex flex-col items-center gap-0.5" title="selaras.id">
            <SelarasLogoMark />
            <span className="text-[9px] font-extrabold tracking-tight text-slate-900">
              selaras<span className="text-indigo-600">.id</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="w-full py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-600 flex items-center justify-center transition relative"
            title="Perlebar menu kiri"
            aria-label="Perlebar menu kiri"
          >
            <PanelLeftOpen className="w-4 h-4" />
            {unreadTotal > 0 && (
              <span className="absolute -top-1 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping" />
            )}
          </button>

          <div className="w-8 h-px bg-slate-200 my-0.5" />

          <nav className="w-full space-y-1">
            {menuItems.map((item) => renderMenuButton(item, true))}
          </nav>
        </div>

        <div className="w-full flex flex-col items-center gap-1.5 pt-3 border-t border-slate-100">
          {showHomeLink && (
            <Link
              href="/"
              className="w-full py-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 flex flex-col items-center gap-0.5"
              title="Beranda Utama"
            >
              <Home className="w-4 h-4" />
              <span className="text-[9px] font-bold">Beranda</span>
            </Link>
          )}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="w-full py-2 rounded-xl text-rose-600 hover:bg-rose-50 flex flex-col items-center gap-0.5"
              title="Keluar Sesi"
            >
              <LogOut className="w-4 h-4" />
              <span className="text-[9px] font-bold">Keluar</span>
            </button>
          )}
        </div>
      </aside>

      {/* 2. DRAWER KIRI SAAT DIPERLEBAR DI HP (< md) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden print:hidden">
          <aside className="w-72 max-w-[82vw] h-full bg-white border-r border-slate-200 shadow-2xl p-4 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <SelarasLogoMark />
                  <div>
                    <span className="text-base font-extrabold tracking-tight text-slate-900 block leading-none">
                      selaras<span className="text-indigo-600">.id</span>
                    </span>
                    <span className="text-[10.5px] font-semibold text-indigo-600">
                      {sectionLabel}
                    </span>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:text-slate-900"
                  aria-label="Kecilkan menu kiri"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>

              {userTitle && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <div className="text-xs font-extrabold text-slate-900 truncate">
                    {userTitle}
                  </div>
                  {userSubtitle && (
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {userSubtitle}
                    </div>
                  )}
                </div>
              )}

              <nav className="space-y-1">
                {menuItems.map((item) => renderMenuButton(item, false))}
              </nav>

              {extraContent && <div className="pt-2">{extraContent}</div>}
            </div>

            <div className="pt-4 mt-4 border-t border-slate-100 space-y-1.5">
              {showHomeLink && (
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  <Home className="w-4 h-4" />
                  <span>Beranda Utama</span>
                </Link>
              )}
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Keluar Sesi</span>
                </button>
              )}
            </div>
          </aside>
          <div
            className="flex-1 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* 3. SIDEBAR KIRI PENUH DI LAPTOP / TABLET (md+) */}
      <aside
        aria-label={`Sidebar Kiri ${sectionLabel}`}
        className="hidden md:flex sticky top-0 h-screen w-64 lg:w-72 shrink-0 bg-white border-r border-slate-200 flex-col justify-between p-5 overflow-y-auto z-30 print:hidden"
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <Link href="/" className="flex items-center gap-3 min-w-0">
              <SelarasLogoMark />
              <div className="min-w-0">
                <span className="text-lg font-extrabold tracking-tight text-slate-900 block leading-tight">
                  selaras<span className="text-indigo-600">.id</span>
                </span>
                <span className="text-[11px] font-bold text-indigo-600 block truncate">
                  {sectionLabel}
                </span>
              </div>
            </Link>
            {unreadTotal > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10.5px] font-extrabold shrink-0">
                <Bell className="w-3 h-3 animate-bounce" />
                {unreadTotal}
              </span>
            )}
          </div>

          {userTitle && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 block">
                Sesi Aktif
              </span>
              <div className="text-sm font-extrabold text-slate-900 truncate mt-0.5">
                {userTitle}
              </div>
              {userSubtitle && (
                <div className="text-xs text-slate-500 truncate mt-0.5">
                  {userSubtitle}
                </div>
              )}
            </div>
          )}

          <nav className="space-y-1.5">
            {menuItems.map((item) => renderMenuButton(item, false))}
          </nav>

          {extraContent && <div className="space-y-4 pt-1">{extraContent}</div>}
        </div>

        <div className="pt-4 mt-4 border-t border-slate-100 space-y-1.5">
          {showHomeLink && (
            <Link
              href="/"
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              <Home className="w-4 h-4" />
              <span>Beranda Utama</span>
            </Link>
          )}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar Sesi</span>
            </button>
          )}
        </div>
      </aside>

      {/* 4. KONTEN UTAMA DI SEBELAH KANAN */}
      <div className="flex-1 min-w-0 flex flex-col">{children}</div>
    </div>
  );
}
