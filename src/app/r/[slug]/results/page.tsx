import type { Metadata } from "next";
import { ResultsClient } from "@/components/ResultsClient";
import { getEventBySlug } from "@/lib/data-service";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { EventWithConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

interface ResultsPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ResultsPageProps): Promise<Metadata> {
  try {
    const { slug } = await params;
    const supabase = await createServerSupabaseClient();
    const event = await getEventBySlug(slug, supabase);
    return { title: event ? `Results: ${event.title}` : "Race Results" };
  } catch {
    return { title: "Race Results | GenX-Racereg" };
  }
}

export default async function ResultsPage({ params }: ResultsPageProps) {
  const { slug } = await params;
  let event: EventWithConfig | null = null;
  try {
    const supabase = await createServerSupabaseClient();
    event = await getEventBySlug(slug, supabase);
  } catch (err) {
    console.error(
      "[GenX-Racereg] ResultsPage SSR fallback:",
      err instanceof Error ? err.message : "Unknown error"
    );
  }
  return <ResultsClient slug={slug} initialEvent={event} />;
}
