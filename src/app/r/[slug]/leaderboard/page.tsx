import type { Metadata } from "next";
import { VirtualLeaderboardClient } from "@/components/VirtualLeaderboardClient";
import { getEventBySlug } from "@/lib/data-service";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { EventWithConfig, VirtualLeaderboardRow } from "@/lib/types";

export const dynamic = "force-dynamic";

interface LeaderboardPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params
}: LeaderboardPageProps): Promise<Metadata> {
  try {
    const { slug } = await params;
    const supabase = await createServerSupabaseClient();
    const event = await getEventBySlug(slug, supabase);
    return {
      title: event ? `Leaderboard: ${event.title}` : "Virtual Leaderboard"
    };
  } catch {
    return { title: "Virtual Leaderboard | GenX-Racereg" };
  }
}

export default async function VirtualLeaderboardPage({
  params
}: LeaderboardPageProps) {
  const { slug } = await params;
  let event: EventWithConfig | null = null;
  let rows: VirtualLeaderboardRow[] = [];

  try {
    const supabase = await createServerSupabaseClient();
    event = await getEventBySlug(slug, supabase);
    if (supabase) {
      const { data } = await supabase.rpc("get_virtual_leaderboard", {
        p_event_slug: slug
      });
      if (Array.isArray(data)) {
        rows = data as VirtualLeaderboardRow[];
      }
    }
  } catch (err) {
    console.error(
      "[GenX-Racereg] VirtualLeaderboardPage error:",
      err instanceof Error ? err.message : "Unknown error"
    );
  }

  return <VirtualLeaderboardClient slug={slug} event={event} rows={rows} />;
}
