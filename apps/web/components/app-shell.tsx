"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Bot,
  Building2,
  CheckCircle2,
  ClipboardList,
  Cpu,
  Factory,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";
import { CommandPalette } from "@/components/command-palette";
import { ForgeTraceLogo, SkeletonBlock } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";

const CORE_NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/machines", label: "Machines", icon: Cpu },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/intelligence", label: "Engineering Intelligence", icon: Bot },
  { href: "/troubleshooting", label: "Troubleshooting", icon: Stethoscope },
  { href: "/incidents", label: "Incidents", icon: AlertTriangle },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/reports", label: "Reports & Changes", icon: ClipboardList },
];

const PLATFORM_NAV_ITEMS = [
  { href: "/connectivity", label: "Industrial Connectivity", icon: Radio },
  { href: "/factory", label: "Factory Intelligence", icon: Factory },
  { href: "/enterprise", label: "Enterprise & Agents", icon: Building2 },
  { href: "/settings", label: "Settings", icon: Settings },
];

const NAV_ITEMS = [...CORE_NAV_ITEMS, ...PLATFORM_NAV_ITEMS];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, activeOrg, isGuestSession, loading, logout, toasts, dismissToast } = useWorkspace();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (loading || !user) {
    return (
      <div className="industrial-grid flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="flex items-center gap-3">
            <ForgeTraceLogo />
            <div>
              <div className="text-sm font-semibold text-slate-100">ForgeTrace</div>
              <div className="text-xs text-[var(--muted)]">Verifying organization session...</div>
            </div>
          </div>
          <SkeletonBlock className="h-3 w-3/4" />
          <SkeletonBlock className="h-3 w-1/2" />
        </div>
      </div>
    );
  }

  return (
    <div className="industrial-grid flex min-h-screen bg-[var(--bg)]">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-68 flex-col border-r border-[var(--border)] bg-[#060a11f5] backdrop-blur-xl lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-[var(--border)] px-5">
          <Link href="/" className="flex items-center gap-3">
            <ForgeTraceLogo size={34} />
            <div>
              <div className="text-sm font-semibold tracking-wide text-slate-100">ForgeTrace</div>
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--muted)]">
                Machine Memory OS
              </div>
            </div>
          </Link>
        </div>

        <Link
          href="/settings"
          className="border-b border-[var(--border)] px-4 py-3 transition hover:bg-white/[0.02]"
        >
          <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--muted)]">
            Active Organization
          </div>
          <div className="mt-1 truncate text-xs font-medium text-slate-200">
            {activeOrg?.name || "No Organization"}
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="rounded border border-sky-500/20 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-sky-300">
              {activeOrg?.role || "member"}
            </span>
            <span className="truncate font-mono text-[10px] text-[var(--muted)]">
              {activeOrg?.slug}
            </span>
          </div>
        </Link>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          <div className="space-y-1">
            <div className="px-3 pb-1 font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Core Engineering
            </div>
            {CORE_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                    active
                      ? "border border-amber-500/30 bg-amber-500/10 font-medium text-amber-300 shadow-sm"
                      : "border border-transparent text-slate-300 hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-amber-400" : "text-slate-400"}`} />
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="space-y-1 border-t border-[var(--border)] pt-3">
            <div className="px-3 pb-1 font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Connected Factory & Enterprise
            </div>
            {PLATFORM_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                    active
                      ? "border border-sky-500/30 bg-sky-500/10 font-medium text-sky-300 shadow-sm"
                      : "border border-transparent text-slate-300 hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-sky-400" : "text-slate-400"}`} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="space-y-3 border-t border-[var(--border)] p-3">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Read-Only OT Boundary
            </div>
            <p className="mt-1 text-[11px] leading-4 text-emerald-100/70">
              Zero PLC/robot write paths. All insights grounded in uploaded evidence.
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-slate-200">
                {isGuestSession ? "Guest Workspace" : user.full_name}
              </div>
              <div className="truncate text-[11px] text-[var(--muted)]">
                {isGuestSession ? "Login optional" : user.email}
              </div>
            </div>
            {isGuestSession ? (
              <Link
                href="/login"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/20"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </Link>
            ) : (
              <button
                onClick={logout}
                title="Sign out"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-red-300"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex w-72 flex-col border-r border-[var(--border)] bg-[#070b12] p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ForgeTraceLogo size={26} />
                <span className="font-semibold text-slate-100">ForgeTrace</span>
              </div>
              <button onClick={() => setMobileOpen(false)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-300 hover:bg-white/5"
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-68 print:pl-0">
        <header className="no-print sticky top-0 z-20 border-b border-[var(--border)] bg-[#05080fe8] px-6 py-3.5 backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-[var(--border)] p-2 text-slate-300 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-slate-100">{title}</h1>
                {subtitle && <p className="text-xs text-[var(--muted)]">{subtitle}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => setCmdOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--muted)] transition hover:border-sky-500/40 hover:text-slate-200"
              >
                <Search className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">Search tags, machines, alarms...</span>
                <kbd className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px]">
                  ⌘K
                </kbd>
              </button>
              {actions}
              <span className="hidden items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-3 py-1 font-mono text-[11px] text-sky-300 xl:inline-flex">
                <Activity className="h-3 w-3" />
                TENANT ISOLATED
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 print:p-0">{children}</main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />

      {/* Optimistic Toast Rack */}
      <div className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur-xl ${
              t.tone === "success"
                ? "border-emerald-500/40 bg-emerald-950/90 text-emerald-200"
                : t.tone === "error"
                ? "border-red-500/40 bg-red-950/90 text-red-200"
                : "border-sky-500/40 bg-slate-900/95 text-sky-200"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{t.message}</span>
            <button onClick={() => dismissToast(t.id)} className="ml-2 opacity-70 hover:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
