"use client";

import { LogIn, LogOut, RotateCcw, Shield } from "lucide-react";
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
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  const loadSupabaseSession = useCallback(async (silent = false) => {
    if (!silent && !profileRef.current) {
      setLoading(true);
    }
    setAuthError("");
    try {
      const p = await getCurrentAdminProfile();
      profileRef.current = p;
      setProfile(p);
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

    syncSession(false);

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
          onSubmit={handleSignIn}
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
                Organizer &amp; Admin Sign In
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

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          {authError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-900">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={signingIn}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold transition-colors duration-150 disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            {signingIn ? "Signing in..." : "Sign in to portal"}
          </button>
        </form>
      </div>
    );
  }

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

        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 text-white text-sm font-semibold transition-colors duration-150"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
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
    </div>
  );
}
