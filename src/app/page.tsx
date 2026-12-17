import { HomeEventsClient } from "@/components/HomeEventsClient";
import { listPublishedEvents } from "@/lib/data-service";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createServerSupabaseClient();
  const events = await listPublishedEvents(supabase);

  return <HomeEventsClient initialEvents={events} />;
}
