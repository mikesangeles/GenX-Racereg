import type { Metadata } from "next";
import { EventRegistrationClient } from "@/components/EventRegistrationClient";
import { getEventAvailability, getEventBySlug } from "@/lib/data-service";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface EventPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params
}: EventPageProps): Promise<Metadata> {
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
}

export default async function EventPage({ params }: EventPageProps) {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const event = await getEventBySlug(slug, supabase);
  const availability = event
    ? await getEventAvailability(event.id, supabase)
    : null;

  return (
    <EventRegistrationClient
      slug={slug}
      initialEvent={event}
      initialAvailability={availability}
    />
  );
}
