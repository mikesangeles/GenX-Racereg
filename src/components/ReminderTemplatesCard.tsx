"use client";

import { Check, Copy, MessageCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { formatEventDateRange } from "@/lib/format";
import type { EventWithConfig, RegistrationRecord } from "@/lib/types";

interface ReminderTemplatesCardProps {
  event: EventWithConfig;
  registrations: RegistrationRecord[];
}

export function ReminderTemplatesCard({
  event,
  registrations
}: ReminderTemplatesCardProps) {
  const [copiedId, setCopiedId] = useState<string>("");

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://reg.genxrunning.com";

  const unclaimedCount = useMemo(
    () =>
      registrations.filter((r) => r.status === "approved" && !r.kit_claimed)
        .length,
    [registrations]
  );

  const templates = useMemo(() => {
    const dateText = formatEventDateRange(event);
    const eventUrl = `${origin}/r/${event.slug}`;
    const passUrl = `${origin}/pass`;
    const resultsUrl = `${origin}/r/${event.slug}/results`;
    const leaderboardUrl = `${origin}/r/${event.slug}/leaderboard`;

    if (event.event_type === "virtual") {
      return [
        {
          id: "kickoff",
          title: "Challenge Window Kickoff",
          body: `It's go time for ${event.title}! (${dateText})\n\nRun or walk anywhere at your own pace using Strava, Garmin, NRC, Apple Health, or treadmill.\n\nLog your runs & track progress in /pass:\n${passUrl}\n\nLive leaderboard:\n${leaderboardUrl}\n\nGood luck & run safe! — ${event.organizer_name}`
        },
        {
          id: "proof-reminder",
          title: "Run Proof Submission Reminder",
          body: `Quick reminder for ${event.title} (${dateText})!\n\nDon't forget to upload your run screenshots inside your Race Pass portal so we can verify your kilometers and unlock your Digital Finisher Badge & E-Certificate.\n\nSubmit proof here:\n${passUrl}\n\nEvent page:\n${eventUrl}\n\nKeep moving! — ${event.organizer_name}`
        },
        {
          id: "wrapup",
          title: "Challenge Wrap-Up & E-Certificate",
          body: `Congratulations to all finishers of ${event.title}!\n\nCheck the final leaderboard and download your Digital Finisher Badge / E-Certificate inside your Race Pass:\n${passUrl}\n\nLeaderboard:\n${leaderboardUrl}\n\nThank you for joining us! — ${event.organizer_name}`
        }
      ];
    }

    return [
      {
        id: "unclaimed",
        title: `Unclaimed Kits Reminder (${unclaimedCount} remaining)`,
        body: `Hi runners! Reminder for ${event.title} (${dateText}, ${event.venue}, ${event.city}).\n\nPlease claim your race kit at our booth and bring your QR Race Pass for faster releasing.\n\nLook up your QR Race Pass here:\n${passUrl}\n\nSee you there! — ${event.organizer_name}`
      },
      {
        id: "briefing",
        title: "Race-Day Briefing",
        body: `Race Day is almost here! ${event.title}\nDate: ${dateText}\nVenue: ${event.venue}, ${event.city}\n${event.gun_start_note ? `Gun Start: ${event.gun_start_note}\n` : ""}\nReminders:\n• Arrive 30-45 mins early\n• Save your QR Race Pass screenshot: ${passUrl}\n• Event details: ${eventUrl}\n\nGood luck & run safe! — ${event.organizer_name}`
      },
      {
        id: "postrace",
        title: "Post-Race Results & Photos",
        body: `Thank you for running ${event.title}!\n\nCheck your official finish time and download your shareable Finisher Card here:\n${resultsUrl}\n\nEvent photos and updates:\n${eventUrl}\n\nSee you at the next run! — ${event.organizer_name}`
      }
    ];
  }, [event, origin, unclaimedCount]);

  const copy = async (id: string, body: string) => {
    try {
      await navigator.clipboard.writeText(body);
      setCopiedId(id);
      setTimeout(() => setCopiedId(""), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-3">
      <div className="flex items-start gap-2.5">
        <MessageCircle className="w-5 h-5 text-track-700 mt-0.5 shrink-0" />
        <div>
          <h3 className="font-display font-bold text-lg text-slate-900">
            1-Click Messenger / SMS Templates
          </h3>
          <p className="text-xs text-slate-500">
            Ready-to-paste announcements for your Facebook group, Messenger GC,
            or SMS blasts.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            className="rounded-xl bg-paper-50 border border-paper-200 p-3 flex flex-col justify-between gap-2.5"
          >
            <div>
              <p className="text-xs font-bold text-slate-900">{tpl.title}</p>
              <p className="text-[11px] text-slate-600 line-clamp-3 mt-1 whitespace-pre-line">
                {tpl.body}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copy(tpl.id, tpl.body)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white hover:bg-paper-100 border border-paper-200 text-xs font-bold text-slate-800 transition-colors duration-150"
            >
              {copiedId === tpl.id ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedId === tpl.id ? "Copied!" : "Copy message"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
