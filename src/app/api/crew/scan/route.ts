import { NextRequest, NextResponse } from "next/server";
import {
  computeElapsedSeconds,
  loadCategoryTimers
} from "@/lib/crew-timers";
import { formatFinishSeconds } from "@/lib/results";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

async function loadStats(
  admin: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  eventId: string
) {
  const [{ data: regs }, { data: shirts }] = await Promise.all([
    admin
      .from("registrations")
      .select("status, kit_claimed, shirt_size_id")
      .eq("event_id", eventId)
      .eq("status", "approved"),
    admin
      .from("shirt_sizes")
      .select("id, size_code, size_label, sort_order")
      .eq("event_id", eventId)
      .order("sort_order", { ascending: true })
  ]);

  const approvedRows = regs ?? [];
  return {
    approved: approvedRows.length,
    claimed: approvedRows.filter((r) => r.kit_claimed).length,
    byShirtSize: (shirts ?? []).map((s) => {
      const matching = approvedRows.filter((r) => r.shirt_size_id === s.id);
      return {
        code: s.size_code,
        label: s.size_label,
        approved: matching.length,
        claimed: matching.filter((r) => r.kit_claimed).length
      };
    })
  };
}

export async function POST(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Crew Scanner requires live Supabase configuration." },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    eventSlug?: string;
    pin?: string;
    action?: "lookup" | "claim" | "record_finish" | "get_timers" | "timer_control";
    query?: string;
    registrationId?: string;
    categoryId?: string;
    timerAction?: "start" | "pause" | "reset";
  } | null;

  const eventSlug = (body?.eventSlug ?? "").trim().toLowerCase();
  const pin = (body?.pin ?? "").trim();
  const action = body?.action;

  if (!eventSlug || !/^[0-9]{4,6}$/.test(pin) || !action) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const { data: event } = await admin
    .from("events")
    .select("id")
    .eq("slug", eventSlug)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const { data: pinRow } = await admin
    .from("event_crew_pins")
    .select("pin_code")
    .eq("event_id", event.id)
    .maybeSingle();

  if (!pinRow || pinRow.pin_code !== pin) {
    return NextResponse.json(
      { error: "Invalid or expired Crew PIN." },
      { status: 401 }
    );
  }

  if (action === "get_timers") {
    const bundle = await loadCategoryTimers(admin, event.id);
    return NextResponse.json({ ok: true, ...bundle });
  }

  if (action === "timer_control") {
    const categoryId = (body?.categoryId ?? "").trim();
    const timerAction = body?.timerAction;
    if (
      !categoryId ||
      !timerAction ||
      !["start", "pause", "reset"].includes(timerAction)
    ) {
      return NextResponse.json(
        { error: "Valid categoryId and timerAction are required." },
        { status: 400 }
      );
    }

    // Confirm category belongs to this event
    const { data: catRow } = await admin
      .from("race_categories")
      .select("id")
      .eq("id", categoryId)
      .eq("event_id", event.id)
      .maybeSingle();

    if (!catRow) {
      return NextResponse.json(
        { error: "Category not found for this event." },
        { status: 404 }
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (timerAction === "reset") {
      await admin.from("event_category_timers").upsert(
        {
          event_id: event.id,
          category_id: categoryId,
          is_running: false,
          gun_started_at: null,
          accumulated_seconds: 0,
          updated_at: nowIso
        },
        { onConflict: "event_id,category_id" }
      );
    } else {
      const { data: existing } = await admin
        .from("event_category_timers")
        .select("is_running, gun_started_at, accumulated_seconds")
        .eq("event_id", event.id)
        .eq("category_id", categoryId)
        .maybeSingle();

      if (timerAction === "start") {
        if (!existing?.is_running) {
          await admin.from("event_category_timers").upsert(
            {
              event_id: event.id,
              category_id: categoryId,
              is_running: true,
              gun_started_at: nowIso,
              accumulated_seconds: Math.max(
                0,
                Number(existing?.accumulated_seconds) || 0
              ),
              updated_at: nowIso
            },
            { onConflict: "event_id,category_id" }
          );
        }
      } else if (timerAction === "pause") {
        if (existing?.is_running) {
          const elapsed = computeElapsedSeconds(
            {
              is_running: Boolean(existing.is_running),
              gun_started_at: (existing.gun_started_at as string | null) ?? null,
              accumulated_seconds: Number(existing.accumulated_seconds) || 0
            },
            nowMs
          );
          await admin.from("event_category_timers").upsert(
            {
              event_id: event.id,
              category_id: categoryId,
              is_running: false,
              gun_started_at: null,
              accumulated_seconds: elapsed,
              updated_at: nowIso
            },
            { onConflict: "event_id,category_id" }
          );
        }
      }
    }

    const bundle = await loadCategoryTimers(admin, event.id);
    return NextResponse.json({ ok: true, ...bundle });
  }

  const [{ data: categories }, { data: shirts }] = await Promise.all([
    admin.from("race_categories").select("id, name").eq("event_id", event.id),
    admin.from("shirt_sizes").select("id, size_code").eq("event_id", event.id)
  ]);

  const catMap = new Map((categories ?? []).map((c) => [c.id, c.name]));
  const shirtMap = new Map((shirts ?? []).map((s) => [s.id, s.size_code]));

  const toSafeRunner = (row: {
    id: string;
    full_name: string;
    registration_code: string;
    bib_number: string | null;
    category_id: string;
    shirt_size_id: string;
    finisher_shirt_size?: string | null;
    status: string;
    kit_claimed: boolean;
    kit_claimed_at: string | null;
  }) => ({
    id: row.id,
    full_name: row.full_name,
    registration_code: row.registration_code,
    bib_number: row.bib_number,
    category_name: catMap.get(row.category_id) ?? "",
    shirt_size_code: shirtMap.get(row.shirt_size_id) ?? "",
    finisher_shirt_size: (row.finisher_shirt_size ?? "").trim(),
    status: row.status,
    kit_claimed: row.kit_claimed,
    kit_claimed_at: row.kit_claimed_at
  });

  if (action === "record_finish") {
    const rawQuery = (body?.query ?? "").trim();
    if (!rawQuery) {
      return NextResponse.json(
        { error: "Scan a runner QR code or type a bib number." },
        { status: 400 }
      );
    }

    const normalizedCode = rawQuery.toUpperCase();
    const { data: found } = await admin
      .from("registrations")
      .select(
        "id, full_name, registration_code, bib_number, category_id, gender, status"
      )
      .eq("event_id", event.id)
      .or(
        `registration_code.eq.${normalizedCode},bib_number.eq.${normalizedCode}`
      )
      .limit(1)
      .maybeSingle();

    if (!found) {
      return NextResponse.json(
        { error: `No runner found for "${rawQuery}".` },
        { status: 404 }
      );
    }

    const bibValue = (found.bib_number || found.registration_code).trim();
    const categoryName = catMap.get(found.category_id) ?? "";

    // Check if runner already has a recorded finish
    const { data: existingRows } = await admin
      .from("event_results")
      .select("id, finish_time, overall_rank, category_rank")
      .eq("event_id", event.id)
      .eq("bib", bibValue)
      .limit(1);

    if (existingRows && existingRows.length > 0) {
      return NextResponse.json({
        ok: true,
        alreadyRecorded: true,
        finisher: {
          bib: bibValue,
          runner_name: found.full_name,
          category: categoryName,
          finish_time: existingRows[0].finish_time,
          overall_rank: existingRows[0].overall_rank,
          category_rank: existingRows[0].category_rank
        }
      });
    }

    // Read the server-synced timer for THIS runner's category
    const { data: catTimer } = await admin
      .from("event_category_timers")
      .select("is_running, gun_started_at, accumulated_seconds")
      .eq("event_id", event.id)
      .eq("category_id", found.category_id)
      .maybeSingle();

    const secs = catTimer
      ? computeElapsedSeconds(
          {
            is_running: Boolean(catTimer.is_running),
            gun_started_at: (catTimer.gun_started_at as string | null) ?? null,
            accumulated_seconds: Number(catTimer.accumulated_seconds) || 0
          },
          Date.now()
        )
      : 0;

    if (secs <= 0) {
      return NextResponse.json(
        {
          error: `The gun start timer for "${categoryName || "this category"}" has not been started yet.`
        },
        { status: 409 }
      );
    }

    const { data: allRows } = await admin
      .from("event_results")
      .select("id, category, finish_seconds")
      .eq("event_id", event.id);

    const prior = allRows ?? [];
    const fasterOverall = prior.filter((r) => r.finish_seconds <= secs).length;
    const fasterCategory = prior.filter(
      (r) =>
        r.category.toLowerCase() === categoryName.toLowerCase() &&
        r.finish_seconds <= secs
    ).length;

    const finishTime = formatFinishSeconds(secs);
    const overallRank = fasterOverall + 1;
    const categoryRank = fasterCategory + 1;

    const { error: insertErr } = await admin.from("event_results").insert({
      event_id: event.id,
      bib: bibValue,
      runner_name: found.full_name,
      category: categoryName,
      gender: found.gender ?? "",
      finish_time: finishTime,
      finish_seconds: secs,
      overall_rank: overallRank,
      category_rank: categoryRank
    });

    if (insertErr) {
      return NextResponse.json(
        { error: insertErr.message || "Could not record finish time." },
        { status: 500 }
      );
    }

    // Recompute ranks for any slower entries already saved
    const slowerOverall = prior.filter((r) => r.finish_seconds > secs);
    for (const row of slowerOverall) {
      const nextOverall =
        prior.filter((p) => p.finish_seconds < row.finish_seconds).length + 2;
      const nextCat =
        prior.filter(
          (p) =>
            p.category.toLowerCase() === row.category.toLowerCase() &&
            p.finish_seconds < row.finish_seconds
        ).length +
        (row.category.toLowerCase() === categoryName.toLowerCase() ? 2 : 1);
      await admin
        .from("event_results")
        .update({ overall_rank: nextOverall, category_rank: nextCat })
        .eq("id", row.id);
    }

    return NextResponse.json({
      ok: true,
      alreadyRecorded: false,
      finisher: {
        bib: bibValue,
        runner_name: found.full_name,
        category: categoryName,
        finish_time: finishTime,
        overall_rank: overallRank,
        category_rank: categoryRank
      }
    });
  }

  if (action === "claim") {
    const registrationId = (body?.registrationId ?? "").trim();
    if (!registrationId) {
      return NextResponse.json(
        { error: "registrationId is required." },
        { status: 400 }
      );
    }

    const { data: existing } = await admin
      .from("registrations")
      .select(
        "id, full_name, registration_code, bib_number, category_id, shirt_size_id, finisher_shirt_size, status, kit_claimed, kit_claimed_at"
      )
      .eq("id", registrationId)
      .eq("event_id", event.id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Runner not found for this event." },
        { status: 404 }
      );
    }

    if (existing.status !== "approved") {
      return NextResponse.json(
        { error: "Only approved runners can claim a race kit." },
        { status: 409 }
      );
    }

    if (existing.kit_claimed) {
      const stats = await loadStats(admin, event.id);
      return NextResponse.json({
        ok: true,
        alreadyClaimed: true,
        runner: toSafeRunner(existing),
        stats
      });
    }

    const claimedAt = new Date().toISOString();
    const { data: updated, error: updateErr } = await admin
      .from("registrations")
      .update({ kit_claimed: true, kit_claimed_at: claimedAt })
      .eq("id", registrationId)
      .eq("event_id", event.id)
      .select(
        "id, full_name, registration_code, bib_number, category_id, shirt_size_id, finisher_shirt_size, status, kit_claimed, kit_claimed_at"
      )
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message || "Could not mark kit claimed." },
        { status: 500 }
      );
    }

    const stats = await loadStats(admin, event.id);
    return NextResponse.json({
      ok: true,
      alreadyClaimed: false,
      runner: toSafeRunner(updated),
      stats
    });
  }

  // lookup
  const rawQuery = (body?.query ?? "").trim();
  if (!rawQuery) {
    return NextResponse.json(
      { error: "Enter a QR code, bib number, or runner name." },
      { status: 400 }
    );
  }

  const normalizedCode = rawQuery.toUpperCase();
  const { data: exactRows } = await admin
    .from("registrations")
    .select(
      "id, full_name, registration_code, bib_number, category_id, shirt_size_id, finisher_shirt_size, status, kit_claimed, kit_claimed_at"
    )
    .eq("event_id", event.id)
    .or(
      `registration_code.eq.${normalizedCode},bib_number.eq.${normalizedCode}`
    )
    .limit(5);

  if (exactRows && exactRows.length > 0) {
    const stats = await loadStats(admin, event.id);
    return NextResponse.json({
      ok: true,
      matches: exactRows.map(toSafeRunner),
      stats
    });
  }

  const safePattern = `%${rawQuery.replace(/[%_,]/g, "")}%`;
  const { data: nameRows } = await admin
    .from("registrations")
    .select(
      "id, full_name, registration_code, bib_number, category_id, shirt_size_id, finisher_shirt_size, status, kit_claimed, kit_claimed_at"
    )
    .eq("event_id", event.id)
    .ilike("full_name", safePattern)
    .limit(10);

  const stats = await loadStats(admin, event.id);
  return NextResponse.json({
    ok: true,
    matches: (nameRows ?? []).map(toSafeRunner),
    stats
  });
}
