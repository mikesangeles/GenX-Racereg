import { HomeEventsClient } from "@/components/HomeEventsClient";
import { listPublishedEvents } from "@/lib/data-service";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { EventWithConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let events: EventWithConfig[] = [];
  try {
    const supabase = await createServerSupabaseClient();
    events = await listPublishedEvents(supabase);
  } catch (err) {
    console.error(
      "[GenX-Racereg] HomePage SSR fallback:",
      err instanceof Error ? err.message : "Unknown error"
    );
  }

  return <HomeEventsClient initialEvents={events} />;
}
