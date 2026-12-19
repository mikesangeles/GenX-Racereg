import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export interface EventResultRow {
  id?: string;
  event_id: string;
  bib: string;
  runner_name: string;
  category: string;
  gender: string;
  finish_time: string;
  finish_seconds: number;
  overall_rank: number;
  category_rank: number;
}

export interface ParsedResults {
  rows: Omit<EventResultRow, "event_id">[];
  skipped: number;
  error?: string;
}

const DEMO_KEY = "genx-racereg-demo-results-";

export function parseFinishTime(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const parts = cleaned.split(":").map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  const [h, m, s] = parts.length === 3 ? nums : [0, nums[0], nums[1]];
  const total = Math.round(h * 3600 + m * 60 + s);
  return total > 0 ? total : null;
}

export function formatFinishSeconds(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function findColumn(headers: string[], names: string[]): number {
  return headers.findIndex((h) => names.includes(h));
}

export const RESULTS_CSV_TEMPLATE =
  "bib,name,category,gender,time\n101,Juan Dela Cruz,10K,Male,00:48:32\n102,Maria Santos,10K,Female,00:55:10\n";

export function parseResultsCsv(text: string): ParsedResults {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (lines.length < 2) {
    return { rows: [], skipped: 0, error: "The CSV needs a header row and at least one runner." };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const nameIdx = findColumn(headers, ["name", "runner", "runner name", "full name", "full_name"]);
  const timeIdx = findColumn(headers, ["time", "finish time", "finish_time", "chip time", "gun time"]);
  const bibIdx = findColumn(headers, ["bib", "bib no", "bib number", "bib_number", "code"]);
  const catIdx = findColumn(headers, ["category", "distance", "race"]);
  const genderIdx = findColumn(headers, ["gender", "sex"]);

  if (nameIdx < 0 || timeIdx < 0) {
    return {
      rows: [],
      skipped: 0,
      error: "Missing columns. The CSV needs at least: name and time (bib, category and gender are optional)."
    };
  }

  const draft: { bib: string; runner_name: string; category: string; gender: string; secs: number }[] = [];
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const secs = parseFinishTime(cells[timeIdx] ?? "");
    const name = (cells[nameIdx] ?? "").trim();
    if (!name || secs === null) {
      skipped++;
      continue;
    }
    draft.push({
      bib: bibIdx >= 0 ? (cells[bibIdx] ?? "").trim() : "",
      runner_name: name,
      category: catIdx >= 0 ? (cells[catIdx] ?? "").trim() : "",
      gender: genderIdx >= 0 ? (cells[genderIdx] ?? "").trim() : "",
      secs
    });
  }

  if (draft.length === 0) {
    return { rows: [], skipped, error: "No valid rows found. Check that times look like 00:48:32." };
  }

  draft.sort((a, b) => a.secs - b.secs);
  const catCounts = new Map<string, number>();
  const rows = draft.map((d, idx) => {
    const key = d.category.toLowerCase();
    const catRank = (catCounts.get(key) ?? 0) + 1;
    catCounts.set(key, catRank);
    return {
      bib: d.bib,
      runner_name: d.runner_name,
      category: d.category,
      gender: d.gender,
      finish_time: formatFinishSeconds(d.secs),
      finish_seconds: d.secs,
      overall_rank: idx + 1,
      category_rank: catRank
    };
  });

  return { rows, skipped };
}

export async function listEventResults(eventId: string): Promise<EventResultRow[]> {
  const client = typeof window === "undefined" ? null : createBrowserSupabaseClient();
  if (!client) {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(window.localStorage.getItem(DEMO_KEY + eventId) ?? "[]") as EventResultRow[];
    } catch {
      return [];
    }
  }
  const { data, error } = await client
    .from("event_results")
    .select("*")
    .eq("event_id", eventId)
    .order("overall_rank", { ascending: true })
    .limit(5000);
  if (error) {
    throw new Error(error.message || "Could not load results.");
  }
  return (data ?? []) as EventResultRow[];
}

export async function replaceEventResults(
  eventId: string,
  rows: Omit<EventResultRow, "event_id">[]
): Promise<void> {
  const full = rows.map((r) => ({ ...r, event_id: eventId }));
  const client = typeof window === "undefined" ? null : createBrowserSupabaseClient();
  if (!client) {
    window.localStorage.setItem(DEMO_KEY + eventId, JSON.stringify(full));
    return;
  }
  const { error: delError } = await client.from("event_results").delete().eq("event_id", eventId);
  if (delError) throw new Error(delError.message || "Could not clear old results.");
  if (full.length === 0) return;
  for (let i = 0; i < full.length; i += 500) {
    const { error } = await client.from("event_results").insert(full.slice(i, i + 500));
    if (error) throw new Error(error.message || "Could not save results.");
  }
}
