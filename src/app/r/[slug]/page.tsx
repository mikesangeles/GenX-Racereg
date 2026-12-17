import type { Metadata } from "next";
import { EventRegistrationClient } from "@/components/EventRegistrationClient";
import { getEventAvailability, getEventBySlug } from "@/lib/data-service";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { EventAvailability, EventWithConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

interface EventPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params
}: EventPageProps): Promise<Metadata> {
  try {
    const { slug } = await params;
    const supabase = await createServerSupabaseClient();
    const event = await getEventBySlug(slug, supabase);
    if (!event) {
      return { title: "Race Event Not Found" };
    }
    return {
      title: event.title,
      description: `${event.subtitle || event.description} | Register online via GCash with instant QR Race Pass.`,
      openGraph: {
        title: `${event.title} | GenX-Racereg`,
        description: `${event.venue}, ${event.city}`,
        images: event.poster_url ? [event.poster_url] : []
      }
    };
  } catch {
    return { title: "Race Registration | GenX-Racereg" };
  }
}

export default async function EventPage({ params }: EventPageProps) {
  const { slug } = await params;
  let event: EventWithConfig | null = null;
  let availability: EventAvailability | null = null;

  try {
    const supabase = await createServerSupabaseClient();
    event = await getEventBySlug(slug, supabase);
    availability = event
      ? await getEventAvailability(event.id, supabase)
      : null;
  } catch (err) {
    console.error(
      "[GenX-Racereg] EventPage SSR fallback:",
      err instanceof Error ? err.message : "Unknown error"
    );
  }

  return (
    <EventRegistrationClient
      slug={slug}
      initialEvent={event}
      initialAvailability={availability}
    />
  );
}
