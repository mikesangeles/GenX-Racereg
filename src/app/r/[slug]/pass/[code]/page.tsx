import { RacePassRouteClient } from "@/components/RacePassRouteClient";
import { getRacePassByCode } from "@/lib/data-service";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { RacePassRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

interface PassCodePageProps {
  params: Promise<{ slug: string; code: string }>;
}

export default async function RacePassCodePage({ params }: PassCodePageProps) {
  const { slug, code } = await params;
  let pass: RacePassRecord | null = null;

  try {
    const supabase = await createServerSupabaseClient();
    pass = await getRacePassByCode(code, slug, supabase);
  } catch (err) {
    console.error(
      "[GenX-Racereg] RacePassCodePage SSR fallback:",
      err instanceof Error ? err.message : "Unknown error"
    );
  }

  return <RacePassRouteClient slug={slug} code={code} initialPass={pass} />;
}
