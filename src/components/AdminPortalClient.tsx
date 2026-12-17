"use client";

import {
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  RotateCcw,
  Shield,
  X
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getCurrentAdminProfile,
  listAllEventsForAdmin,
  listOrganizers
} from "@/lib/data-service";
import { resetDemoData } from "@/lib/demo-store";
import {
  createBrowserSupabaseClient,
  isSupabaseConfigured
} from "@/lib/supabase/client";
import type {
  EventWithConfig,
  OrganizerAccount,
  UserProfile
} from "@/lib/types";
import { OrganizerWorkspace } from "./OrganizerWorkspace";
import { SuperAdminWorkspace } from "./SuperAdminWorkspace";

export function AdminPortalClient() {
  const configured = isSupabaseConfigured();

  const [loading, setLoading] = useState(configured);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const profileRef = useRef<UserProfile | null>(null);
  const [events, setEvents] = useState<EventWithConfig[]>([]);

  const [demoRole, setDemoRole] = useState<"super_admin" | "organizer">(
    "super_admin"
  );
  const [demoOrganizers, setDemoOrganizers] = useState<OrganizerAccount[]>([]);
  const [selectedDemoOrgId, setSelectedDemoOrgId] = useState("");
  const [demoEpoch, setDemoEpoch] = useState(0);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetNotice, setResetNotice] = useState("");
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [isFirstLoginPrompt, setIsFirstLoginPrompt] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const promptedFirstLoginRef = useRef(false);

  const loadSupabaseSession = useCallback(async (silent = false) => {
    if (!silent && !profileRef.current) {
      setLoading(true);
    }
    setAuthError("");
    try {
      const p = await getCurrentAdminProfile();
      profileRef.current = p;
      setProfile(p);
      if (p?.must_change_password && !promptedFirstLoginRef.current) {
        promptedFirstLoginRef.current = true;
        setIsFirstLoginPrompt(true);
        setPasswordError("");
        setPasswordSuccess("");
        setPasswordModalOpen(true);
      }
      if (p) {
        const allEvents = await listAllEventsForAdmin();
        setEvents(
          p.role === "super_admin"
            ? allEvents
            : allEvents.filter((ev) => p.assigned_event_ids.includes(ev.id))
        );
      } else {
        setEvents([]);
      }
    } catch (err) {
      if (!silent) {
        setAuthError(
          err instanceof Error ? err.message : "Could not load portal profile."
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDemoData = useCallback(async () => {
    const [evList, orgList] = await Promise.all([
      listAllEventsForAdmin(),
      listOrganizers()
    ]);
    setEvents(evList);
    setDemoOrganizers(orgList);
    if (
      !selectedDemoOrgId ||
      !orgList.some((o) => o.id === selectedDemoOrgId)
    ) {
      setSelectedDemoOrgId(orgList[0]?.id || "");
    }
  }, [selectedDemoOrgId]);

  useEffect(() => {
    if (!configured) {
      loadDemoData();
      return;
    }

    let active = true;
    const supabase = createBrowserSupabaseClient();

    const syncSession = async (silent = false) => {
      if (!active) return;
      await loadSupabaseSession(silent);
    };

    const handleInitialAuth = async () => {
      if (!supabase || typeof window === "undefined") {
        await syncSession(false);
        return;
      }

      const url = new URL(window.location.href);
      const tokenHash = url.searchParams.get("token_hash");
      const typeParam = url.searchParams.get("type");
      const codeParam = url.searchParams.get("code");
      const isRecoveryFlag =
        url.searchParams.get("recovery") === "1" || typeParam === "recovery";
      const hashParams = new URLSearchParams(
        window.location.hash.replace(/^#/, "")
      );
      const errorDesc =
        url.searchParams.get("error_description") ||
        hashParams.get("error_description");

      if (errorDesc) {
        setAuthError(errorDesc);
        window.history.replaceState(null, "", "/admin");
        await syncSession(false);
        return;
      }

      if (tokenHash && typeParam === "recovery") {
        const { error: verifyErr } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: "recovery"
        });
        window.history.replaceState(null, "", "/admin");
        if (!active) return;
        if (verifyErr) {
          setAuthError(
            `Reset link is invalid or expired (${verifyErr.message}). Please request a new reset link.`
          );
          await syncSession(false);
          return;
        }
        await syncSession(false);
        if (!active) return;
        setIsFirstLoginPrompt(false);
        setNewPassword("");
        setConfirmPassword("");
        setPasswordError("");
        setPasswordSuccess("");
        setPasswordModalOpen(true);
        return;
      }

      if (codeParam) {
        const { error: exErr } =
          await supabase.auth.exchangeCodeForSession(codeParam);
        window.history.replaceState(null, "", "/admin");
        if (!active) return;
        if (exErr) {
          setAuthError(
            `Reset link could not be verified (${exErr.message}). Please request a new reset link.`
          );
          await syncSession(false);
          return;
        }
        await syncSession(false);
        if (!active) return;
        if (isRecoveryFlag) {
          setIsFirstLoginPrompt(false);
          setNewPassword("");
          setConfirmPassword("");
          setPasswordError("");
          setPasswordSuccess("");
          setPasswordModalOpen(true);
        }
        return;
      }

      await syncSession(false);
    };

    handleInitialAuth();

    if (!supabase) {
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "TOKEN_REFRESHED") {
        // Token refresh happens automatically in supabase-js; no UI reload needed.
        return;
      }
      if (event === "PASSWORD_RECOVERY") {
        syncSession(Boolean(profileRef.current)).then(() => {
          setIsFirstLoginPrompt(false);
          setNewPassword("");
          setConfirmPassword("");
          setPasswordError("");
          setPasswordSuccess("");
          setPasswordModalOpen(true);
        });
        return;
      }
      if (event === "INITIAL_SESSION" || event === "SIGNED_IN") {
        if (
          profileRef.current &&
          session?.user?.id === profileRef.current.id
        ) {
          // Same user regained tab focus; keep active tab, scanner, and modals intact.
          return;
        }
        syncSession(Boolean(profileRef.current));
      } else if (event === "SIGNED_OUT") {
        profileRef.current = null;
        setProfile(null);
        setEvents([]);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [configured, loadSupabaseSession, loadDemoData, demoEpoch]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;
    setAuthError("");
    setResetNotice("");
    setSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (error) {
        setAuthError(error.message);
        return;
      }
      await loadSupabaseSession();
    } finally {
      setSigningIn(false);
    }
  };

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError("Enter your email address first.");
      return;
    }
    setAuthError("");
    setResetNotice("");
    setSendingReset(true);
    try {
      const apiRes = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail })
      });
      const apiJson = (await apiRes.json().catch(() => ({}))) as {
        sent?: boolean;
        fallback?: boolean;
        error?: string;
      };

      if (!apiRes.ok) {
        setAuthError(apiJson.error || "Could not send password reset email.");
        return;
      }

      if (apiJson.sent) {
        setResetNotice(
          `Password reset link sent to ${cleanEmail}. Check your inbox (and Spam) and click the link to set a new password.`
        );
        return;
      }

      const redirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/admin?recovery=1`
          : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(
        cleanEmail,
        redirectTo ? { redirectTo } : undefined
      );
      if (error) {
        setAuthError(error.message);
        return;
      }
      setResetNotice(
        `Password reset link sent to ${cleanEmail}. Check your inbox (and Spam) and click the link to set a new password.`
      );
    } finally {
      setSendingReset(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setEvents([]);
  };

  const handleResetDemo = () => {
    resetDemoData();
    setDemoEpoch((n) => n + 1);
  };

  if (!configured) {
    const activeDemoOrg =
      demoOrganizers.find((o) => o.id === selectedDemoOrgId) ??
      demoOrganizers[0];
    const orgEvents = activeDemoOrg
      ? events.filter((ev) => activeDemoOrg.event_ids.includes(ev.id))
      : events;

    return (
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="rounded-2xl bg-abyss text-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-white">
              GenX-Racereg Two-Tier Portal
            </h1>
            <p className="text-sm text-track-300">
              Demo Mode active (Supabase env vars not set yet). Changes persist locally in your browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Demo tier switcher"
              className="inline-flex p-1 rounded-xl bg-petroleum-900 border border-petroleum-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={demoRole === "super_admin"}
                onClick={() => setDemoRole("super_admin")}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors duration-150 ${
                  demoRole === "super_admin"
                    ? "bg-track-400 text-abyss"
                    : "text-slate-200 hover:text-white"
                }`}
              >
                Super Admin (GEN-X RUNNING)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={demoRole === "organizer"}
                onClick={() => setDemoRole("organizer")}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors duration-150 ${
                  demoRole === "organizer"
                    ? "bg-track-400 text-abyss"
                    : "text-slate-200 hover:text-white"
                }`}
              >
                Race Organizer View
              </button>
            </div>

            {demoRole === "organizer" && demoOrganizers.length > 0 && (
              <select
                value={activeDemoOrg?.id || ""}
                onChange={(e) => setSelectedDemoOrgId(e.target.value)}
                aria-label="Select demo organizer account"
                className="px-3 py-2 rounded-xl bg-petroleum-900 border border-petroleum-700 text-white text-xs sm:text-sm"
              >
                {demoOrganizers.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.full_name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 text-slate-200 text-xs font-semibold transition-colors duration-150"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Demo
            </button>
          </div>
        </div>

        {demoRole === "super_admin" ? (
          <SuperAdminWorkspace key={`sa-${demoEpoch}`} isDemoMode />
        ) : (
          <OrganizerWorkspace
            key={`org-${activeDemoOrg?.id}-${demoEpoch}`}
            events={orgEvents}
            staffUserId={activeDemoOrg?.id}
            onDataChanged={() => loadDemoData()}
          />
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto w-full px-4 py-16 text-center text-slate-600">
        Checking portal session...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-md w-full mx-auto px-4 py-14">
        <form
          onSubmit={forgotMode ? handleSendResetEmail : handleSignIn}
          className="rounded-2xl bg-white border border-paper-200 p-6 sm:p-8 shadow-sm space-y-5"
        >
          <div className="flex items-center gap-3">
            <img
              src="/brand/genx-running-logo.jpg"
              alt="GEN-X RUNNING"
              className="w-10 h-10 rounded-full object-cover"
            />
            <div>
              <h1 className="font-display font-bold text-3xl text-slate-900">
                {forgotMode ? "Reset Password" : "Organizer & Admin Sign In"}
              </h1>
              <p className="text-xs text-slate-500">
                GenX-Racereg by GEN-X RUNNING
              </p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="organizer@email.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          {!forgotMode && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(true);
                    setAuthError("");
                    setResetNotice("");
                  }}
                  className="text-xs font-semibold text-track-700 hover:text-abyss"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          {authError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-900">
              {authError}
            </div>
          )}

          {resetNotice && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-900">
              {resetNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={forgotMode ? sendingReset : signingIn}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold transition-colors duration-150 disabled:opacity-60"
          >
            {forgotMode ? (
              <>
                <KeyRound className="w-4 h-4" />
                {sendingReset ? "Sending reset link..." : "Send Password Reset Link"}
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                {signingIn ? "Signing in..." : "Sign in to portal"}
              </>
            )}
          </button>

          {forgotMode && (
            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setAuthError("");
                setResetNotice("");
              }}
              className="w-full text-center text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Back to Sign In
            </button>
          )}
        </form>
      </div>
    );
  }

  const openPasswordModal = (firstLogin = false) => {
    setIsFirstLoginPrompt(firstLogin);
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError("");
    setPasswordSuccess("");
    setPasswordModalOpen(true);
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }
    const supabase = createBrowserSupabaseClient();
    if (!supabase) return;

    setPasswordSaving(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
        data: { must_change_password: false }
      });
      if (updateErr) {
        setPasswordError(updateErr.message);
        return;
      }
      if (profileRef.current) {
        profileRef.current = {
          ...profileRef.current,
          must_change_password: false
        };
        setProfile(profileRef.current);
      }
      setIsFirstLoginPrompt(false);
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Password updated successfully.");
      setTimeout(() => {
        setPasswordModalOpen(false);
        setPasswordSuccess("");
      }, 1200);
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="rounded-2xl bg-abyss text-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-petroleum-800 text-track-300 flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display font-bold text-3xl text-white">
              {profile.role === "super_admin"
                ? "GEN-X RUNNING Super Admin"
                : "Race Organizer Dashboard"}
            </h1>
            <p className="text-xs text-slate-300">
              Signed in as {profile.full_name} ({profile.email})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openPasswordModal(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-petroleum-900 hover:bg-petroleum-800 border border-petroleum-700 text-track-300 text-sm font-semibold transition-colors duration-150"
          >
            <KeyRound className="w-4 h-4" />
            Change Password
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 text-white text-sm font-semibold transition-colors duration-150"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </div>

      {profile.role === "super_admin" ? (
        <SuperAdminWorkspace isDemoMode={false} staffUserId={profile.id} />
      ) : (
        <OrganizerWorkspace
          events={events}
          staffUserId={profile.id}
          onDataChanged={() => loadSupabaseSession(true)}
        />
      )}

      {passwordModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-abyss/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPasswordModalOpen(false)}
        >
          <form
            onSubmit={handleUpdatePassword}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-paper-200 p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-track-50 text-track-700 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-xl text-slate-900">
                    {isFirstLoginPrompt
                      ? "Set Your New Password"
                      : "Change Password"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isFirstLoginPrompt
                      ? "Welcome! Replace your temporary password with a personal one."
                      : `Updating password for ${profile.email}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                aria-label="Close password modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-paper-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                New Password (8+ characters)
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={
                    showNewPassword ? "Hide new password" : "Show new password"
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
                >
                  {showNewPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Confirm New Password
              </label>
              <input
                type={showNewPassword ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            {passwordError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-900">
                {passwordError}
              </div>
            )}

            {passwordSuccess && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-900 font-medium">
                {passwordSuccess}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-paper-50"
              >
                {isFirstLoginPrompt ? "Skip for now" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={passwordSaving}
                className="px-5 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold transition-colors duration-150 disabled:opacity-50"
              >
                {passwordSaving ? "Saving..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
