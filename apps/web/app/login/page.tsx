"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Factory, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { ForgeTraceLogo } from "@/components/ui-primitives";
import { apiFetch, setStoredAuth } from "@/lib/api";
import { useWorkspace } from "@/components/workspace-provider";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();
  const { refreshUser, launchDemoSession, notify } = useWorkspace();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
      const body =
        mode === "login"
          ? { email, password }
          : { email, full_name: fullName, password, organization_name: organizationName };

      const res = await apiFetch<{ access_token: string; default_organization_id?: string }>(
        endpoint,
        {
          method: "POST",
          body: JSON.stringify(body),
          skipOrgHeader: true,
        }
      );
      setStoredAuth(res.access_token, res.default_organization_id);
      await refreshUser();
      notify(mode === "login" ? "Signed in to ForgeTrace" : "Account & organization created", "success");
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemo() {
    setError(null);
    setDemoLoading(true);
    try {
      await launchDemoSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to initialize synthetic demo workspace");
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <main className="industrial-grid flex min-h-screen items-center justify-center bg-[var(--bg)] p-6">
      <div className="grid w-full max-w-5xl gap-8 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Left: Industrial Platform Overview */}
        <section className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8">
          <div>
            <div className="flex items-center gap-3">
              <ForgeTraceLogo size={38} />
              <div className="inline-flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 font-mono text-[11px] font-medium text-amber-300">
                FORGETRACE — MACHINE MEMORY OS
              </div>
            </div>
            <h1 className="mt-6 text-3xl font-semibold tracking-tight text-slate-100">
              Permanent operational memory for industrial machines.
            </h1>
            <p className="mt-4 text-sm leading-6 text-[var(--muted)]">
              Give every PLC, vision cell, robot, and automated line a structured Machine Passport
              connecting I/O mappings, engineering documents, revision diffs, and verified incident
              resolutions.
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                {
                  title: "Evidence-Grounded AI",
                  desc: "Every answer cites verified documents, I/O tags, or past resolutions—never invented.",
                },
                {
                  title: "Permanent Memory",
                  desc: "Confirmed root causes and corrective actions stay tied to the machine forever.",
                },
                {
                  title: "Read-Only OT Safety",
                  desc: "Zero PLC or robot write paths. Strict isolation between IT analysis and shop-floor hardware.",
                },
                {
                  title: "Multi-Tenant Security",
                  desc: "Organization-scoped RBAC, content-hashed documents, and prompt-injection defense.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4"
                >
                  <div className="text-xs font-semibold text-slate-200">{item.title}</div>
                  <div className="mt-1 text-xs leading-5 text-[var(--muted)]">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
                  <Factory className="h-4 w-4 text-amber-400" />
                  Synthetic Automated Packing Line (APL-01)
                </div>
                <p className="mt-1 text-xs text-amber-100/70">
                  Instant isolated workspace seeded with Mitsubishi iQ-R, Keyence IV3, Cognex
                  In-Sight, Epson SCARA, I/O revisions, and Scenarios A–E.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDemo}
                disabled={demoLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {demoLoading ? "Seeding APL-01..." : "Launch Demo Workspace"}
              </button>
            </div>
          </div>
        </section>

        {/* Right: Auth Card */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8">
          <div className="mb-6 flex rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`flex-1 rounded-lg py-2 text-xs font-medium transition ${
                mode === "login" ? "bg-[var(--surface-3)] text-white" : "text-[var(--muted)]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`flex-1 rounded-lg py-2 text-xs font-medium transition ${
                mode === "register" ? "bg-[var(--surface-3)] text-white" : "text-[var(--muted)]"
              }`}
            >
              Create Account & Org
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-slate-300">Full Name</span>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="A. Deshmukh"
                    className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-400"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-300">Organization Name</span>
                  <input
                    required
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="Apex Automation Integrators"
                    className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-400"
                  />
                </label>
              </>
            )}

            <label className="block">
              <span className="text-xs font-medium text-slate-300">Engineering Email</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="engineer@company.com"
                className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-400"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-300">Password</span>
              <input
                required
                minLength={10}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 10 characters"
                className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-400"
              />
            </label>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {submitting
                ? "Authenticating..."
                : mode === "login"
                ? "Sign In to Workspace"
                : "Create Workspace"}
            </button>
          </form>

          <div className="mt-6 flex items-center gap-2 border-t border-[var(--border)] pt-4 text-[11px] text-[var(--muted)]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            Customer engineering documents are isolated per organization and never used for model
            training.
          </div>
        </section>
      </div>
    </main>
  );
}
