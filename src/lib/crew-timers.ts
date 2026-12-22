import type { createAdminSupabaseClient } from "@/lib/supabase/admin";

type AdminClient = NonNullable<ReturnType<typeof createAdminSupabaseClient>>;

export interface CategoryTimerState {
  category_id: string;
  name: string;
  distance_label: string;
  is_running: boolean;
  gun_started_at: string | null;
  accumulated_seconds: number;
}

export function computeElapsedSeconds(
  timer: {
    is_running: boolean;
    gun_started_at: string | null;
    accumulated_seconds: number;
  },
  nowMs: number
): number {
  const base = Math.max(0, Number(timer.accumulated_seconds) || 0);
  if (timer.is_running && timer.gun_started_at) {
    const startMs = Date.parse(timer.gun_started_at);
    if (Number.isFinite(startMs)) {
      return Math.max(0, Math.floor(base + Math.max(0, (nowMs - startMs) / 1000)));
    }
  }
  return Math.max(0, Math.floor(base));
}

export async function loadCategoryTimers(
  admin: AdminClient,
  eventId: string
): Promise<{ timers: CategoryTimerState[]; serverNow: string }> {
  const [{ data: categories }, { data: timerRows }] = await Promise.all([
    admin
      .from("race_categories")
      .select("id, name, distance_label, sort_order")
      .eq("event_id", eventId)
      .order("sort_order", { ascending: true }),
    admin
      .from("event_category_timers")
      .select("category_id, is_running, gun_started_at, accumulated_seconds")
      .eq("event_id", eventId)
  ]);

  const byCat = new Map(
    (timerRows ?? []).map((t) => [t.category_id as string, t])
  );

  const timers: CategoryTimerState[] = (categories ?? []).map((c) => {
    const row = byCat.get(c.id as string);
    return {
      category_id: c.id as string,
      name: (c.name as string) ?? "",
      distance_label: (c.distance_label as string) ?? "",
      is_running: Boolean(row?.is_running),
      gun_started_at: (row?.gun_started_at as string | null) ?? null,
      accumulated_seconds: Math.max(0, Number(row?.accumulated_seconds) || 0)
    };
  });

  return { timers, serverNow: new Date().toISOString() };
}
