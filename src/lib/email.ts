import nodemailer from "nodemailer";
import { formatEventDate, formatEventDateRange, formatPhp } from "./format";
import { sanitizeEnvValue } from "./supabase/client";
import type { RacePassRecord } from "./types";

export type EmailNotificationType = "submitted" | "approved" | "rejected";

export function getGmailConfig() {
  const user = sanitizeEnvValue(process.env.GMAIL_USER);
  const pass = sanitizeEnvValue(process.env.GMAIL_APP_PASSWORD).replace(
    /\s+/g,
    ""
  );
  const resendApiKey = sanitizeEnvValue(process.env.RESEND_API_KEY);
  const resendFromEmail =
    sanitizeEnvValue(process.env.RESEND_FROM_EMAIL) || "noreply@genxrunning.com";
  const replyToEmail =
    sanitizeEnvValue(process.env.EMAIL_REPLY_TO) || "hello@genxrunning.com";
  const fromName =
    sanitizeEnvValue(process.env.EMAIL_FROM_NAME) ||
    "GenX-Racereg by GEN-X RUNNING";
  const hasGmail = Boolean(user && pass);
  const hasResend = Boolean(resendApiKey);
  const provider: "resend" | "gmail" | "none" = hasResend
    ? "resend"
    : hasGmail
      ? "gmail"
      : "none";

  return {
    user,
    pass,
    resendApiKey,
    resendFromEmail,
    replyToEmail,
    fromName,
    provider,
    configured: hasResend || hasGmail
  };
}

async function sendEmailMessage(params: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<void> {
  const cfg = getGmailConfig();
  const safeFromName = cfg.fromName.replace(/"/g, "");

  if (cfg.resendApiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.resendApiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: `${safeFromName} <${cfg.resendFromEmail}>`,
          to: [params.to],
          reply_to: cfg.replyToEmail,
          subject: params.subject,
          html: params.html,
          ...(params.text ? { text: params.text } : {})
        })
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        throw new Error(`Resend API error (${res.status}): ${detail || res.statusText}`);
      }
      return;
    } catch (resendErr) {
      if (!cfg.user || !cfg.pass) {
        throw resendErr;
      }
      console.warn(
        "[GenX-Racereg] Resend send failed, falling back to Gmail SMTP:",
        resendErr instanceof Error ? resendErr.message : "Unknown error"
      );
    }
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: cfg.user,
      pass: cfg.pass
    }
  });

  await transporter.sendMail({
    from: `"${safeFromName}" <${cfg.user}>`,
    to: params.to,
    replyTo: cfg.replyToEmail,
    subject: params.subject,
    ...(params.text ? { text: params.text } : {}),
    html: params.html
  });
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getBaseSiteUrl(requestOrigin?: string): string {
  const cleanOrigin = (requestOrigin ?? "").trim().replace(/\/+$/, "");
  if (
    cleanOrigin.startsWith("http") &&
    !cleanOrigin.includes("localhost") &&
    !cleanOrigin.includes("127.0.0.1")
  ) {
    return cleanOrigin;
  }
  const configured = sanitizeEnvValue(process.env.NEXT_PUBLIC_SITE_URL);
  if (configured && configured.startsWith("http")) {
    return configured.replace(/\/+$/, "");
  }
  if (cleanOrigin.startsWith("http")) {
    return cleanOrigin;
  }
  return "https://reg.genxrunning.com";
}

function buildEmailContent(
  type: EmailNotificationType,
  pass: RacePassRecord,
  siteUrl: string
): { subject: string; html: string; text: string } {
  const passUrl = `${siteUrl}/r/${pass.event_slug}/pass/${pass.registration_code}`;
  const eventDateText = formatEventDate(pass.event_date);

  let subject = "";
  let badgeLabel = "";
  let badgeBg = "#FEF3C7";
  let badgeColor = "#92400E";
  let headline = "";
  let intro = "";
  let extraBlockHtml = "";
  let extraBlockText = "";

  if (type === "submitted") {
    subject = `[${pass.event_title}] Registration Received (${pass.registration_code})`;
    badgeLabel = "Pending GCash Verification";
    badgeBg = "#FEF3C7";
    badgeColor = "#92400E";
    headline = `We received your registration, ${pass.full_name}!`;
    intro = `Your slot and singlet (${pass.shirt_size_code}) are reserved while ${pass.organizer_name} verifies your GCash Ref # ${pass.gcash_ref_no}.`;
  } else if (type === "approved") {
    subject = `[${pass.event_title}] Confirmed! Bib # ${pass.bib_number || pass.registration_code}`;
    badgeLabel = "Payment Verified · Approved";
    badgeBg = "#DCFCE7";
    badgeColor = "#166534";
    headline = `You're officially in, ${pass.full_name}!`;
    intro = `Your GCash payment has been verified by ${pass.organizer_name}. Present your QR Race Pass at the Race-Kit Claiming booth.`;
    extraBlockHtml = `
      <div style="margin:16px 0;padding:14px 16px;border-radius:12px;background:#04151E;color:#FFFFFF;">
        <div style="font-size:12px;color:#7CEEF2;">Official Race Bib Number</div>
        <div style="font-size:26px;font-weight:800;letter-spacing:0.5px;margin-top:2px;">${escapeHtml(
          pass.bib_number || "Assigned at booth"
        )}</div>
      </div>
    `;
    extraBlockText = `Official Race Bib #: ${pass.bib_number || "Assigned at booth"}\n`;
  } else {
    subject = `[${pass.event_title}] Action Needed: GCash Payment Not Verified (${pass.registration_code})`;
    badgeLabel = "Payment Not Verified";
    badgeBg = "#FFE4E6";
    badgeColor = "#9F1239";
    headline = `Payment verification issue for ${pass.registration_code}`;
    intro = `The race organizer could not verify your GCash payment yet. Please review the note below and contact the organizer.`;
    const reason =
      pass.rejection_reason ||
      "GCash payment could not be verified. Please reach out with your receipt screenshot.";
    extraBlockHtml = `
      <div style="margin:16px 0;padding:14px 16px;border-radius:12px;background:#FFF1F2;border:1px solid #FECDD3;color:#881337;">
        <div style="font-size:12px;font-weight:700;">Organizer Note</div>
        <div style="font-size:14px;margin-top:4px;">${escapeHtml(reason)}</div>
      </div>
    `;
    extraBlockText = `Organizer Note: ${reason}\n`;
  }

  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#F5F8FA;padding:24px 12px;color:#0F172A;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #D5E2EA;border-radius:16px;overflow:hidden;">
      <div style="background:#04151E;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:13px;font-weight:700;color:#7CEEF2;">GenX-Racereg by GEN-X RUNNING</div>
        <div style="font-size:22px;font-weight:800;margin-top:4px;">${escapeHtml(
          pass.event_title
        )}</div>
        <div style="font-size:13px;color:#CBD5E1;margin-top:4px;">${escapeHtml(
          eventDateText
        )} · ${escapeHtml(pass.venue)}, ${escapeHtml(pass.city)}</div>
      </div>
      <div style="padding:24px;">
        <span style="display:inline-block;padding:5px 10px;border-radius:8px;background:${badgeBg};color:${badgeColor};font-size:12px;font-weight:700;">${escapeHtml(
    badgeLabel
  )}</span>
        <h1 style="font-size:20px;font-weight:800;margin:14px 0 8px;color:#04151E;">${escapeHtml(
          headline
        )}</h1>
        <p style="font-size:14px;line-height:1.5;color:#334155;margin:0 0 16px;">${escapeHtml(
          intro
        )}</p>
        ${extraBlockHtml}
        <table style="width:100%;border-collapse:collapse;font-size:14px;margin:12px 0 20px;">
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Registration Code</td>
            <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;color:#04151E;">${escapeHtml(
              pass.registration_code
            )}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Category</td>
            <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;color:#04151E;">${escapeHtml(
              pass.category_name
            )}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">Singlet Size</td>
            <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;color:#04151E;">${escapeHtml(
              pass.shirt_size_code
            )}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;color:#64748B;">GCash Ref #</td>
            <td style="padding:8px 0;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;color:#04151E;">${escapeHtml(
              pass.gcash_ref_no
            )}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#64748B;">Total Paid</td>
            <td style="padding:8px 0;font-weight:700;text-align:right;color:#04151E;">${escapeHtml(
              formatPhp(pass.total_fee_php)
            )}</td>
          </tr>
        </table>
        <div style="text-align:center;margin:22px 0 12px;">
          <a href="${escapeHtml(
            passUrl
          )}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#04151E;color:#4AE3E8;font-size:14px;font-weight:700;text-decoration:none;">Open QR Race Pass</a>
        </div>
        <p style="font-size:12px;color:#64748B;text-align:center;margin:14px 0 0;">
          Organizer: ${escapeHtml(pass.organizer_name)}${
    pass.organizer_contact ? ` · ${escapeHtml(pass.organizer_contact)}` : ""
  }
        </p>
      </div>
    </div>
  </div>`;

  const text = [
    `GenX-Racereg by GEN-X RUNNING`,
    `${pass.event_title} (${eventDateText})`,
    `${pass.venue}, ${pass.city}`,
    ``,
    `Status: ${badgeLabel}`,
    headline,
    intro,
    extraBlockText,
    `Registration Code: ${pass.registration_code}`,
    `Category: ${pass.category_name}`,
    `Singlet Size: ${pass.shirt_size_code}`,
    `GCash Ref #: ${pass.gcash_ref_no}`,
    `Total Paid: ${formatPhp(pass.total_fee_php)}`,
    ``,
    `View QR Race Pass: ${passUrl}`,
    `Organizer: ${pass.organizer_name}${
      pass.organizer_contact ? ` (${pass.organizer_contact})` : ""
    }`
  ].join("\n");

  return { subject, html, text };
}

export async function sendRegistrationEmail(
  type: EmailNotificationType,
  pass: RacePassRecord,
  fallbackOrigin?: string
): Promise<{ sent: boolean; skipped?: boolean; reason?: string }> {
  const cfg = getGmailConfig();
  if (!cfg.configured) {
    return {
      sent: false,
      skipped: true,
      reason: "RESEND_API_KEY or Gmail SMTP credentials not configured."
    };
  }

  const siteUrl = getBaseSiteUrl(fallbackOrigin);
  const { subject, html, text } = buildEmailContent(type, pass, siteUrl);

  await sendEmailMessage({
    to: pass.email,
    subject,
    text,
    html
  });

  return { sent: true };
}

export async function sendPasswordResetEmail(
  toEmail: string,
  tokenHash: string,
  requestOrigin?: string
): Promise<{ sent: boolean; skipped?: boolean; reason?: string }> {
  const cfg = getGmailConfig();
  if (!cfg.configured) {
    return {
      sent: false,
      skipped: true,
      reason: "RESEND_API_KEY or Gmail SMTP credentials not configured."
    };
  }

  const siteUrl = getBaseSiteUrl(requestOrigin);
  const resetUrl = `${siteUrl}/admin?token_hash=${encodeURIComponent(
    tokenHash
  )}&type=recovery`;

  const subject = "[GenX-Racereg] Reset Your Portal Password";
  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#F5F8FA;padding:24px 12px;color:#0F172A;">
    <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #D5E2EA;border-radius:16px;overflow:hidden;">
      <div style="background:#04151E;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:13px;font-weight:700;color:#7CEEF2;">GenX-Racereg by GEN-X RUNNING</div>
        <div style="font-size:20px;font-weight:800;margin-top:4px;">Reset Your Admin / Organizer Password</div>
      </div>
      <div style="padding:24px;">
        <p style="font-size:14px;line-height:1.5;color:#334155;margin:0 0 18px;">
          We received a request to reset the portal password for <strong>${escapeHtml(
            toEmail
          )}</strong>. Click the button below to choose a new password.
        </p>
        <div style="text-align:center;margin:22px 0;">
          <a href="${escapeHtml(
            resetUrl
          )}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#04151E;color:#4AE3E8;font-size:14px;font-weight:700;text-decoration:none;">Reset Portal Password</a>
        </div>
        <p style="font-size:12px;color:#64748B;line-height:1.5;margin:14px 0 0;">
          If the button does not work, copy and paste this link into your browser:<br/>
          <span style="word-break:break-all;color:#0F172A;">${escapeHtml(
            resetUrl
          )}</span>
        </p>
      </div>
    </div>
  </div>`;

  const text = [
    "GenX-Racereg by GEN-X RUNNING",
    "",
    `Reset your portal password for ${toEmail}:`,
    resetUrl,
    "",
    "If you did not request this, you can safely ignore this email."
  ].join("\n");

  await sendEmailMessage({
    to: toEmail,
    subject,
    text,
    html
  });

  return { sent: true };
}

export async function sendOnboardingNotificationEmails(params: {
  organizerName: string;
  organizerEmail: string;
  organizerContact: string;
  organizerMessengerUrl?: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
  city: string;
  requestPromoKit: boolean;
  notes: string;
  agreementAcceptedAt?: string;
  requestOrigin?: string;
}): Promise<{ sent: boolean }> {
  const cfg = getGmailConfig();
  if (!cfg.configured) {
    return { sent: false };
  }

  const siteUrl = getBaseSiteUrl(params.requestOrigin);
  const adminUrl = `${siteUrl}/admin`;
  const superAdminEmail =
    sanitizeEnvValue(process.env.SUPER_ADMIN_EMAIL) ||
    cfg.user ||
    "hello@genxrunning.com";

  const adminSubject = `[GenX-Racereg] New Organizer Onboarding: ${params.eventTitle}`;
  const adminHtml = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#F5F8FA;padding:24px 12px;color:#0F172A;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #D5E2EA;border-radius:16px;overflow:hidden;">
      <div style="background:#04151E;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:13px;font-weight:700;color:#7CEEF2;">GenX-Racereg Onboarding Alert</div>
        <div style="font-size:20px;font-weight:800;margin-top:4px;">${escapeHtml(
          params.eventTitle
        )}</div>
      </div>
      <div style="padding:24px;font-size:14px;line-height:1.5;color:#334155;">
        <p style="margin:0 0 12px;">A new race organizer submitted their details and assets. A <strong>Draft Event</strong> has been created automatically in your Super Admin portal.</p>
        <p style="margin:4px 0;"><strong>Organizer:</strong> ${escapeHtml(
          params.organizerName
        )}</p>
        <p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(
          params.organizerEmail
        )}</p>
        <p style="margin:4px 0;"><strong>Mobile:</strong> ${escapeHtml(
          params.organizerContact || "N/A"
        )}</p>
        ${
          params.organizerMessengerUrl
            ? `<p style="margin:4px 0;"><strong>Messenger / FB:</strong> <a href="${escapeHtml(
                params.organizerMessengerUrl
              )}">${escapeHtml(params.organizerMessengerUrl)}</a></p>`
            : ""
        }
        <p style="margin:4px 0;"><strong>Date:</strong> ${escapeHtml(
          formatEventDate(params.eventDate)
        )}</p>
        <p style="margin:4px 0;"><strong>Venue:</strong> ${escapeHtml(
          `${params.venue}, ${params.city}`
        )}</p>
        <p style="margin:4px 0;"><strong>Free Poster + 15s Video Teaser Requested:</strong> ${
          params.requestPromoKit ? "YES" : "No"
        }</p>
        <p style="margin:4px 0;"><strong>Agreement Accepted:</strong> ${
          params.agreementAcceptedAt
            ? escapeHtml(params.agreementAcceptedAt)
            : "Yes"
        }</p>
        ${
          params.notes
            ? `<p style="margin:10px 0 0;"><strong>Notes:</strong> ${escapeHtml(
                params.notes
              )}</p>`
            : ""
        }
        <div style="margin-top:20px;">
          <a href="${escapeHtml(
            adminUrl
          )}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#04151E;color:#4AE3E8;font-size:14px;font-weight:700;text-decoration:none;">Review Draft in /admin</a>
        </div>
      </div>
    </div>
  </div>`;

  const orgSubject = `We received your race setup request: ${params.eventTitle}`;
  const orgHtml = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#F5F8FA;padding:24px 12px;color:#0F172A;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #D5E2EA;border-radius:16px;overflow:hidden;">
      <div style="background:#04151E;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:13px;font-weight:700;color:#7CEEF2;">GenX-Racereg by GEN-X RUNNING</div>
        <div style="font-size:20px;font-weight:800;margin-top:4px;">Onboarding Request Received</div>
      </div>
      <div style="padding:24px;font-size:14px;line-height:1.5;color:#334155;">
        <p style="margin:0 0 12px;">Hi <strong>${escapeHtml(
          params.organizerName
        )}</strong>,</p>
        <p style="margin:0 0 12px;">We have received your race details and uploaded assets for <strong>${escapeHtml(
          params.eventTitle
        )}</strong>. Our team is reviewing your draft page and will send your live registration link and organizer login shortly.</p>
        ${
          params.requestPromoKit
            ? `<p style="margin:0 0 12px;">Because you requested our <strong>Free Onboarding Bonus</strong>, we will also prepare your custom Event Poster (with embedded QR code) and 15-second video teaser.</p>`
            : ""
        }
        <p style="margin:0;color:#64748B;font-size:12px;">Need to send extra files? Reply to this email or message <a href="https://www.facebook.com/GenXRunning/" style="color:#0B3544;">GenX-Racereg Support</a> on Facebook.</p>
      </div>
    </div>
  </div>`;

  await Promise.allSettled([
    sendEmailMessage({
      to: superAdminEmail,
      subject: adminSubject,
      html: adminHtml
    }),
    sendEmailMessage({
      to: params.organizerEmail,
      subject: orgSubject,
      html: orgHtml
    })
  ]);

  return { sent: true };
}

export async function sendDraftReviewNotificationEmail(params: {
  action: "approve" | "request_changes";
  eventTitle: string;
  eventSlug: string;
  organizerEmail: string;
  notes?: string;
  requestOrigin?: string;
}): Promise<{ sent: boolean }> {
  const cfg = getGmailConfig();
  if (!cfg.configured) {
    return { sent: false };
  }

  const siteUrl = getBaseSiteUrl(params.requestOrigin);
  const eventUrl = `${siteUrl}/r/${params.eventSlug}`;
  const adminUrl = `${siteUrl}/admin`;
  const superAdminEmail =
    sanitizeEnvValue(process.env.SUPER_ADMIN_EMAIL) ||
    cfg.user ||
    "hello@genxrunning.com";

  const isApprove = params.action === "approve";
  const subject = isApprove
    ? `[GenX-Racereg] Draft Approved & Published: ${params.eventTitle}`
    : `[GenX-Racereg] Draft Change Request: ${params.eventTitle}`;

  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#F5F8FA;padding:24px 12px;color:#0F172A;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #D5E2EA;border-radius:16px;overflow:hidden;">
      <div style="background:#04151E;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:13px;font-weight:700;color:#7CEEF2;">GenX-Racereg Draft Review</div>
        <div style="font-size:20px;font-weight:800;margin-top:4px;">${escapeHtml(
          params.eventTitle
        )}</div>
      </div>
      <div style="padding:24px;font-size:14px;line-height:1.5;color:#334155;">
        <p style="margin:0 0 12px;">
          ${
            isApprove
              ? `<strong>${escapeHtml(
                  params.organizerEmail
                )}</strong> reviewed the draft and <strong>approved it for live publishing</strong>.`
              : `<strong>${escapeHtml(
                  params.organizerEmail
                )}</strong> reviewed the draft and <strong>requested changes</strong> before publishing.`
          }
        </p>
        ${
          params.notes
            ? `<div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:12px;margin:12px 0;color:#92400E;">
                <strong>Requested Changes:</strong><br/>${escapeHtml(
                  params.notes
                )}
               </div>`
            : ""
        }
        <div style="margin-top:18px;">
          <a href="${escapeHtml(
            isApprove ? eventUrl : adminUrl
          )}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#04151E;color:#4AE3E8;font-size:14px;font-weight:700;text-decoration:none;">
            ${isApprove ? "View Live Race Page" : "Edit Draft in /admin"}
          </a>
        </div>
      </div>
    </div>
  </div>`;

  await sendEmailMessage({
    to: superAdminEmail,
    subject,
    html
  });

  return { sent: true };
}

export async function sendVirtualFreeConfirmationEmail(params: {
  toEmail: string;
  fullName: string;
  eventSlug: string;
  eventTitle: string;
  organizerName: string;
  eventDate: string;
  challengeStartDate?: string | null;
  challengeEndDate?: string | null;
  submissionGraceDays?: number | null;
  registrationCode: string;
  bibNumber: string;
  categoryName: string;
  distanceLabel: string;
  requestOrigin?: string;
}): Promise<{ sent: boolean; skipped?: boolean; reason?: string }> {
  const cfg = getGmailConfig();
  if (!cfg.configured) {
    return {
      sent: false,
      skipped: true,
      reason: "RESEND_API_KEY or Gmail SMTP credentials not configured."
    };
  }

  const siteUrl = getBaseSiteUrl(params.requestOrigin);
  const passUrl = `${siteUrl}/pass?code=${encodeURIComponent(
    params.registrationCode
  )}`;
  const leaderboardUrl = `${siteUrl}/r/${params.eventSlug}/leaderboard`;
  const dateRange = formatEventDateRange({
    event_type: "virtual",
    event_date: params.eventDate,
    challenge_start_date: params.challengeStartDate,
    challenge_end_date: params.challengeEndDate
  });
  const graceDays = params.submissionGraceDays ?? 3;
  const runWindowText = `${dateRange} (+${graceDays} grace ${
    graceDays === 1 ? "day" : "days"
  } to submit final run proofs)`;

  const subject = `You're in! ${params.eventTitle} — E-Bib ${params.bibNumber}`;

  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#F5F8FA;padding:24px 12px;color:#0F172A;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #D5E2EA;border-radius:16px;overflow:hidden;">
      <div style="background:#04151E;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#7CEEF2;">Virtual Run Confirmed · FREE Digital Entry</div>
        <div style="font-size:22px;font-weight:800;margin-top:6px;">${escapeHtml(
          params.eventTitle
        )}</div>
        <div style="font-size:13px;color:#CBD5E1;margin-top:4px;">${escapeHtml(
          runWindowText
        )}</div>
      </div>
      <div style="padding:24px;">
        <p style="font-size:15px;line-height:1.5;margin:0 0 14px;">
          Hi <strong>${escapeHtml(params.fullName)}</strong>,
        </p>
        <p style="font-size:14px;line-height:1.6;color:#334155;margin:0 0 18px;">
          You&apos;re officially registered for <strong>${escapeHtml(
            params.eventTitle
          )}</strong>! Your Free Digital entry is auto-approved — no GCash payment is required.
        </p>
        <div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:12px;padding:16px;margin:0 0 18px;">
          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <tr>
              <td style="padding:4px 0;color:#475569;">E-Bib Number</td>
              <td style="padding:4px 0;text-align:right;font-weight:800;color:#065F46;font-family:monospace;">${escapeHtml(
                params.bibNumber
              )}</td>
            </tr>
            <tr>
              <td style="padding:4px 0;color:#475569;">Registration Code</td>
              <td style="padding:4px 0;text-align:right;font-weight:800;color:#0F172A;font-family:monospace;">${escapeHtml(
                params.registrationCode
              )}</td>
            </tr>
            <tr>
              <td style="padding:4px 0;color:#475569;">Category</td>
              <td style="padding:4px 0;text-align:right;font-weight:700;color:#0F172A;">${escapeHtml(
                params.categoryName
              )} (${escapeHtml(params.distanceLabel)})</td>
            </tr>
            <tr>
              <td style="padding:4px 0;color:#475569;">Run Window</td>
              <td style="padding:4px 0;text-align:right;font-weight:600;color:#0F172A;">${escapeHtml(
                runWindowText
              )}</td>
            </tr>
            <tr>
              <td style="padding:4px 0;color:#475569;">Amount Paid</td>
              <td style="padding:4px 0;text-align:right;font-weight:800;color:#065F46;">FREE (₱0)</td>
            </tr>
          </table>
        </div>
        <p style="font-size:13px;line-height:1.5;color:#334155;margin:0 0 16px;">
          Run or walk anywhere using <strong>Strava, Garmin, Nike Run Club, Apple Health, or treadmill</strong>. Use your Registration Code (<strong>${escapeHtml(
            params.registrationCode
          )}</strong>) on your Race Pass portal to upload proof screenshots, track your verified KM, and unlock your Digital Finisher Badge &amp; E-Certificate.
        </p>
        <div style="text-align:center;margin:20px 0 12px;">
          <a href="${escapeHtml(
            passUrl
          )}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#04151E;color:#4AE3E8;font-size:14px;font-weight:700;text-decoration:none;">Open My Race Pass &amp; Upload Runs</a>
        </div>
        <div style="text-align:center;margin:0 0 18px;">
          <a href="${escapeHtml(
            leaderboardUrl
          )}" style="font-size:13px;font-weight:700;color:#4338CA;text-decoration:underline;">View Public Leaderboard →</a>
        </div>
        <p style="font-size:12px;color:#64748B;line-height:1.5;margin:14px 0 0;border-top:1px solid #E2E8F0;padding-top:12px;">
          Good luck &amp; run safe! — ${escapeHtml(params.organizerName)}<br/>
          Questions? Email <a href="mailto:hello@genxrunning.com" style="color:#0F172A;">hello@genxrunning.com</a>
        </p>
      </div>
    </div>
  </div>`;

  const text = [
    `You're in! ${params.eventTitle} — E-Bib ${params.bibNumber}`,
    "",
    `Hi ${params.fullName},`,
    "",
    `Your Free Digital entry for ${params.eventTitle} is auto-approved!`,
    "",
    `E-Bib Number: ${params.bibNumber}`,
    `Registration Code: ${params.registrationCode}`,
    `Category: ${params.categoryName} (${params.distanceLabel})`,
    `Run Window: ${runWindowText}`,
    `Amount Paid: FREE (₱0)`,
    "",
    `Upload your Strava / Garmin / NRC / Apple Health / treadmill proof screenshots in /pass:`,
    passUrl,
    "",
    `Public Leaderboard:`,
    leaderboardUrl,
    "",
    `Good luck & run safe! — ${params.organizerName}`,
    `Support: hello@genxrunning.com`
  ].join("\n");

  await sendEmailMessage({
    to: params.toEmail,
    subject,
    text,
    html
  });

  return { sent: true };
}


