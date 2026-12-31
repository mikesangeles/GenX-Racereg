const PRODUCTION_ORIGIN = "https://reg.genxrunning.com";

/**
 * Exact Supabase public URLs for static flagship event assets mapped to
 * optimized same-origin files served from /public/assets/genx-2027/ (Vercel CDN).
 *
 * Keeps Supabase Storage objects untouched as fallback and requires zero DB changes.
 * Only static public event assets are mapped; private buckets (race-receipts,
 * virtual-proofs, spotlight-cards) are never touched.
 */
const LOCAL_STATIC_ASSET_MAP: Record<string, string> = {
  "https://lbhlfgjlaqebxbmhdtmm.supabase.co/storage/v1/object/public/event-assets/posters/4c372a40-f3f2-411a-9407-8ffbfc0c5f9f.webp":
    "/assets/genx-2027/poster.webp",
  "https://lbhlfgjlaqebxbmhdtmm.supabase.co/storage/v1/object/public/event-assets/entitlements/a9a8f02b-eaf6-4aec-9cf5-eda9ae670636.jpg":
    "/assets/genx-2027/medal.webp",
  "https://lbhlfgjlaqebxbmhdtmm.supabase.co/storage/v1/object/public/event-assets/entitlements/baa908d7-0356-4c10-bbf7-946c30a5214b.jpg":
    "/assets/genx-2027/shirt.webp",
  "https://lbhlfgjlaqebxbmhdtmm.supabase.co/storage/v1/object/public/event-assets/ebibs/dcc06b5d-ddf6-4a97-bb3e-c9388055ae1a/1798278379526.jpg":
    "/assets/genx-2027/ebib-template.webp",
  "https://lbhlfgjlaqebxbmhdtmm.supabase.co/storage/v1/object/public/event-assets/certificates/dcc06b5d-ddf6-4a97-bb3e-c9388055ae1a/1798430802604.jpg":
    "/assets/genx-2027/certificate-template.webp"
};

/**
 * OG/Twitter link previews (Facebook/Messenger) prefer absolute JPEG/PNG URLs.
 */
const OG_IMAGE_OVERRIDES: Record<string, string> = {
  "https://lbhlfgjlaqebxbmhdtmm.supabase.co/storage/v1/object/public/event-assets/posters/4c372a40-f3f2-411a-9407-8ffbfc0c5f9f.webp":
    `${PRODUCTION_ORIGIN}/assets/genx-2027/poster-og.jpg`,
  "/assets/genx-2027/poster.webp":
    `${PRODUCTION_ORIGIN}/assets/genx-2027/poster-og.jpg`
};

export function resolveStaticAssetUrl(url?: string | null): string {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return "";
  return LOCAL_STATIC_ASSET_MAP[trimmed] ?? trimmed;
}

export function resolveOgImageUrl(url?: string | null): string {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return "";
  if (OG_IMAGE_OVERRIDES[trimmed]) {
    return OG_IMAGE_OVERRIDES[trimmed];
  }
  const mapped = resolveStaticAssetUrl(trimmed);
  if (OG_IMAGE_OVERRIDES[mapped]) {
    return OG_IMAGE_OVERRIDES[mapped];
  }
  if (mapped.startsWith("/")) {
    return `${PRODUCTION_ORIGIN}${mapped}`;
  }
  return mapped;
}
