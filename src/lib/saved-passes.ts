export interface SavedRacePass {
  code: string;
  eventTitle: string;
  categoryName: string;
  savedAt: string;
}

const STORAGE_KEY = "genx_saved_race_passes_v1";
const MAX_SAVED = 6;

export function getSavedPasses(): SavedRacePass[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedRacePass =>
        Boolean(
          item &&
            typeof item.code === "string" &&
            item.code.trim().length > 0 &&
            typeof item.eventTitle === "string"
        )
    );
  } catch {
    return [];
  }
}

/**
 * Stores minimal non-sensitive metadata ({code, eventTitle, categoryName})
 * ONLY when a runner has just registered or opened an UNMASKED pass.
 * Never stores masked lookups or PII (email, phone, address, GCash ref).
 */
export function saveRacePass(pass: {
  registration_code?: string | null;
  event_title?: string | null;
  category_name?: string | null;
  is_masked?: boolean;
}): SavedRacePass[] {
  if (typeof window === "undefined" || pass.is_masked) return [];
  const code = String(pass.registration_code || "").trim().toUpperCase();
  if (!code || code.includes("••")) return getSavedPasses();

  const nextEntry: SavedRacePass = {
    code,
    eventTitle: String(pass.event_title || "GenX-Racereg Event").trim(),
    categoryName: String(pass.category_name || "").trim(),
    savedAt: new Date().toISOString()
  };

  try {
    const existing = getSavedPasses().filter(
      (p) => p.code.toUpperCase() !== code
    );
    const updated = [nextEntry, ...existing].slice(0, MAX_SAVED);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export function clearSavedPasses(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
