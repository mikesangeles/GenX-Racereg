"use client";

import { Check, Copy, KeyRound, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import {
  createOrganizerAccount,
  deleteOrganizerAccount,
  resetOrganizerPassword,
  updateOrganizerAssignments
} from "@/lib/data-service";
import type { EventWithConfig, OrganizerAccount } from "@/lib/types";

interface OrganizerManagerProps {
  events: EventWithConfig[];
  organizers: OrganizerAccount[];
  isDemoMode: boolean;
  onChanged: () => Promise<void> | void;
}

function makeTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let out = "GenX";
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${out}!`;
}

export function OrganizerManager({
  events,
  organizers,
  isDemoMode,
  onChanged
}: OrganizerManagerProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState(() => makeTempPassword());
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>(
    events[0] ? [events[0].id] : []
  );
  const [mustChangePassword, setMustChangePassword] = useState(true);

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [lastCredentials, setLastCredentials] = useState("");
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [savingAssignmentId, setSavingAssignmentId] = useState("");
  const [savedAssignmentId, setSavedAssignmentId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [resettingId, setResettingId] = useState("");
  const [resetCredsByUser, setResetCredsByUser] = useState<
    Record<string, string>
  >({});
  const [copiedResetId, setCopiedResetId] = useState("");
  const [assignmentError, setAssignmentError] = useState("");
  const [draftAssignments, setDraftAssignments] = useState<
    Record<string, string[]>
  >({});

  const toggleCreateEvent = (eventId: string) => {
    setSelectedEventIds((prev) =>
      prev.includes(eventId)
        ? prev.filter((id) => id !== eventId)
        : [...prev, eventId]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setCreating(true);
    try {
      const created = await createOrganizerAccount({
        full_name: fullName,
        email,
        password,
        event_ids: selectedEventIds,
        must_change_password: mustChangePassword
      });
      const portalUrl =
        typeof window !== "undefined" ? `${window.location.origin}/admin` : "/admin";
      const assignedTitles = events
        .filter((ev) => created.event_ids.includes(ev.id))
        .map((ev) => ev.title)
        .join(", ");
      setLastCredentials(
        [
          `GenX-Racereg Organizer Portal Access`,
          `Login URL: ${portalUrl}`,
          `Email: ${created.email}`,
          `Password: ${password}`,
          `Assigned Events: ${assignedTitles || "None yet"}`
        ].join("\n")
      );
      setFullName("");
      setEmail("");
      setPassword(makeTempPassword());
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create organizer."
      );
    } finally {
      setCreating(false);
    }
  };

  const copyCredentials = async () => {
    if (!lastCredentials) return;
    try {
      await navigator.clipboard.writeText(lastCredentials);
      setCopiedCreds(true);
      setTimeout(() => setCopiedCreds(false), 2200);
    } catch {
      // Ignore
    }
  };

  const getCurrentIds = (org: OrganizerAccount): string[] =>
    draftAssignments[org.id] ?? org.event_ids;

  const toggleExistingEvent = (org: OrganizerAccount, eventId: string) => {
    const current = getCurrentIds(org);
    const next = current.includes(eventId)
      ? current.filter((id) => id !== eventId)
      : [...current, eventId];
    setDraftAssignments((prev) => ({ ...prev, [org.id]: next }));
  };

  const saveAssignments = async (org: OrganizerAccount) => {
    setAssignmentError("");
    setSavedAssignmentId("");
    setSavingAssignmentId(org.id);
    try {
      await updateOrganizerAssignments(org.id, getCurrentIds(org));
      setDraftAssignments((prev) => {
        const next = { ...prev };
        delete next[org.id];
        return next;
      });
      await onChanged();
      setSavedAssignmentId(org.id);
      setTimeout(() => {
        setSavedAssignmentId((curr) => (curr === org.id ? "" : curr));
      }, 2500);
    } catch (err) {
      setAssignmentError(
        err instanceof Error ? err.message : "Could not update assignments."
      );
    } finally {
      setSavingAssignmentId("");
    }
  };

  const handleDeleteOrganizer = async (org: OrganizerAccount) => {
    setAssignmentError("");
    setDeletingId(org.id);
    try {
      await deleteOrganizerAccount(org.id);
      setConfirmDeleteId("");
      await onChanged();
    } catch (err) {
      setAssignmentError(
        err instanceof Error ? err.message : "Could not remove organizer."
      );
    } finally {
      setDeletingId("");
    }
  };

  const handleResetPassword = async (org: OrganizerAccount) => {
    setAssignmentError("");
    setResettingId(org.id);
    try {
      const nextTemp = makeTempPassword();
      await resetOrganizerPassword(org.id, nextTemp, true);
      const portalUrl =
        typeof window !== "undefined" ? `${window.location.origin}/admin` : "/admin";
      setResetCredsByUser((prev) => ({
        ...prev,
        [org.id]: [
          `GenX-Racereg Password Reset`,
          `Login URL: ${portalUrl}`,
          `Email: ${org.email}`,
          `New Temporary Password: ${nextTemp}`
        ].join("\n")
      }));
    } catch (err) {
      setAssignmentError(
        err instanceof Error ? err.message : "Could not reset password."
      );
    } finally {
      setResettingId("");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-6 items-start">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-track-700" />
          <h3 className="font-display font-bold text-2xl text-slate-900">
            Create Organizer Login
          </h3>
        </div>

        <p className="text-sm text-slate-600">
          {isDemoMode
            ? "Demo Mode stores new organizer logins locally so you can preview multi-event assignment."
            : "Creates a confirmed Supabase Auth account scoped strictly to assigned race events."}
        </p>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Organizer / Team Name *
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Tagaytay Runners Club"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Login Email *
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="organizer@club.ph"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Temporary Password *
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
            />
            <button
              type="button"
              onClick={() => setPassword(makeTempPassword())}
              className="px-3 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold shrink-0"
            >
              Generate
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700">
            Assign Race Events
          </p>
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {events.map((ev) => (
              <label
                key={ev.id}
                className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-paper-50 cursor-pointer text-sm"
              >
                <input
                  type="checkbox"
                  checked={selectedEventIds.includes(ev.id)}
                  onChange={() => toggleCreateEvent(ev.id)}
                  className="h-4 w-4 rounded border-slate-300 text-track-700"
                />
                <span className="text-slate-800 font-medium">{ev.title}</span>
              </label>
            ))}
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-paper-50 border border-paper-200 cursor-pointer text-xs text-slate-700">
          <input
            type="checkbox"
            checked={mustChangePassword}
            onChange={(e) => setMustChangePassword(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-track-700"
          />
          <span>
            Prompt organizer to set a new password on first login (uncheck if sharing one login across booth devices)
          </span>
        </label>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-900">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={creating}
          className="w-full py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold transition-colors duration-150 disabled:opacity-60"
        >
          {creating ? "Creating login..." : "Create organizer account"}
        </button>

        {lastCredentials && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2.5">
            <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4" />
              Ready to send to organizer on Messenger
            </p>
            <pre className="text-xs text-emerald-950 whitespace-pre-wrap font-sans bg-white/80 p-2.5 rounded-lg border border-emerald-200">
              {lastCredentials}
            </pre>
            <button
              type="button"
              onClick={copyCredentials}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors duration-150"
            >
              {copiedCreds ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedCreds ? "Copied credentials" : "Copy login message"}
            </button>
          </div>
        )}
      </form>

      <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-4">
        <h3 className="font-display font-bold text-2xl text-slate-900">
          Assigned Race Organizers ({organizers.length})
        </h3>

        {assignmentError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-900">
            {assignmentError}
          </div>
        )}

        {organizers.length === 0 ? (
          <p className="text-sm text-slate-600">
            No organizer logins created yet. Use the form to create one in seconds.
          </p>
        ) : (
          <div className="space-y-3">
            {organizers.map((org) => {
              const currentIds = getCurrentIds(org);
              const isSaving = savingAssignmentId === org.id;
              const isSaved = savedAssignmentId === org.id;
              const isConfirmingDelete = confirmDeleteId === org.id;
              const isDeleting = deletingId === org.id;
              const isResetting = resettingId === org.id;
              const resetText = resetCredsByUser[org.id];
              return (
                <div
                  key={org.id}
                  className="rounded-xl border border-paper-200 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-slate-900">
                        {org.full_name}
                      </p>
                      <p className="text-sm text-slate-600">{org.email}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSaving || isDeleting || isResetting}
                        onClick={() => saveAssignments(org)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold transition-colors duration-150 disabled:opacity-50 ${
                          isSaved
                            ? "bg-emerald-700 hover:bg-emerald-800"
                            : "bg-abyss hover:bg-petroleum-800"
                        }`}
                      >
                        {isSaved && <Check className="w-3.5 h-3.5" />}
                        {isSaving
                          ? "Saving..."
                          : isSaved
                          ? "Saved"
                          : "Save access"}
                      </button>

                      <button
                        type="button"
                        disabled={isSaving || isDeleting || isResetting}
                        onClick={() => handleResetPassword(org)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-paper-50 text-slate-700 text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {isResetting ? "Resetting..." : "Reset Password"}
                      </button>

                      {isConfirmingDelete ? (
                        <>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDeleteOrganizer(org)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                          >
                            {isDeleting ? "Removing..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId("")}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-paper-50 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isSaving || isDeleting || isResetting}
                          onClick={() => setConfirmDeleteId(org.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {resetText && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-2">
                      <pre className="text-xs text-emerald-950 whitespace-pre-wrap font-sans bg-white/80 p-2 rounded-lg border border-emerald-200">
                        {resetText}
                      </pre>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(resetText);
                            setCopiedResetId(org.id);
                            setTimeout(() => setCopiedResetId(""), 2200);
                          } catch {
                            // Ignore
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                      >
                        {copiedResetId === org.id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedResetId === org.id
                          ? "Copied new password"
                          : "Copy new password"}
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {events.map((ev) => {
                      const assigned = currentIds.includes(ev.id);
                      return (
                        <label
                          key={ev.id}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors duration-150 ${
                            assigned
                              ? "bg-track-300/20 border-track-600 text-slate-900"
                              : "bg-paper-50 border-paper-200 text-slate-600"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={assigned}
                            onChange={() => toggleExistingEvent(org, ev.id)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-track-700"
                          />
                          {ev.title}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
