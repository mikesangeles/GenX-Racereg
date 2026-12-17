import { RacePassRouteClient } from "@/components/RacePassRouteClient";
import { getRacePassByCode } from "@/lib/data-service";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface PassCodePageProps {
  params: Promise<{ slug: string; code: string }>;
}

export default async function RacePassCodePage({ params }: PassCodePageProps) {
  const { slug, code } = await params;
  const supabase = await createServerSupabaseClient();
  const pass = await getRacePassByCode(code, slug, supabase);

  return <RacePassRouteClient slug={slug} code={code} initialPass={pass} />;
}
