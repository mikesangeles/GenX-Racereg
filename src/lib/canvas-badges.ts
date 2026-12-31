import {
  OVERACHIEVER_BADGE_IDS,
  sortBadgesByPrestige,
  type TrophyBadge
} from "@/lib/virtual";

/**
 * Loads a same-origin badge emblem WebP (/assets/genx-2027/badges/*.webp) safely for HTML5 <canvas>.
 * Never rejects and never taints canvas (same-origin); returns null on any error
 * so exports are never blocked if a badge asset fails to load.
 */
export function loadBadgeImageSafe(
  src: string
): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined" || !src) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const done = (img: HTMLImageElement | null) => {
      if (!settled) {
        settled = true;
        resolve(img);
      }
    };
    const timer = window.setTimeout(() => done(null), 4000);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      window.clearTimeout(timer);
      done(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    img.src = src;
  });
}

export interface LoadedBadge {
  badge: TrophyBadge;
  img: HTMLImageElement;
}

export async function preloadEarnedBadgeImages(
  badges: TrophyBadge[]
): Promise<LoadedBadge[]> {
  const earned = sortBadgesByPrestige(badges);
  if (earned.length === 0) return [];
  const results = await Promise.all(
    earned.map(async (badge) => {
      const img = await loadBadgeImageSafe(badge.image);
      return img ? { badge, img } : null;
    })
  );
  return results.filter((item): item is LoadedBadge => Boolean(item));
}

/**
 * Draws a compact translucent pill/strip containing up to maxVisible (default 4)
 * earned badge emblems plus a "+N" chip if more are earned.
 * Positioned by its bottom-right anchor (rightX, bottomY).
 */
export function drawBadgeCornerStrip(
  ctx: CanvasRenderingContext2D,
  loaded: LoadedBadge[],
  opts: {
    rightX: number;
    bottomY: number;
    iconSize?: number;
    gap?: number;
    maxVisible?: number;
  }
) {
  if (loaded.length === 0) return;
  const maxVisible = opts.maxVisible ?? 4;
  const iconSize = opts.iconSize ?? 64;
  const gap = opts.gap ?? 10;
  const padX = 18;
  const padY = 12;

  const visible = loaded.slice(0, maxVisible);
  const overflow = Math.max(0, loaded.length - maxVisible);
  const chipW = overflow > 0 ? Math.round(iconSize * 0.92) : 0;

  const contentW =
    visible.length * iconSize +
    (visible.length - 1) * gap +
    (overflow > 0 ? gap + chipW : 0);
  const pillW = contentW + padX * 2;
  const pillH = iconSize + padY * 2;
  const x = opts.rightX - pillW;
  const y = opts.bottomY - pillH;

  ctx.save();
  ctx.fillStyle = "rgba(4, 21, 30, 0.72)";
  ctx.strokeStyle = "rgba(74, 227, 232, 0.42)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.stroke();

  let cursorX = x + padX;
  for (const { img } of visible) {
    ctx.drawImage(img, cursorX, y + padY, iconSize, iconSize);
    cursorX += iconSize + gap;
  }

  if (overflow > 0) {
    const chipY = y + padY;
    ctx.fillStyle = "rgba(74, 227, 232, 0.22)";
    ctx.strokeStyle = "rgba(74, 227, 232, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cursorX, chipY, chipW, iconSize, iconSize / 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.round(iconSize * 0.36)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(`+${overflow}`, cursorX + chipW / 2, chipY + iconSize / 2 + 1);
  }
  ctx.restore();
}

/**
 * Draws all earned badges (up to 9) centered in one clean horizontal mini-row.
 * Highlights the highest earned Overachiever badge slightly larger as lead emblem.
 */
export function drawBadgeFooterRow(
  ctx: CanvasRenderingContext2D,
  loaded: LoadedBadge[],
  opts: {
    centerX: number;
    centerY: number;
    baseSize?: number;
    leadScale?: number;
    gap?: number;
    maxWidth?: number;
  }
) {
  if (loaded.length === 0) return;
  const items = loaded.slice(0, 9);
  const gap = opts.gap ?? 12;
  const leadScale = opts.leadScale ?? 1.24;

  // Identify highest-prestige Overachiever badge (if any) to highlight as lead
  const leadIndex = items.findIndex((item) =>
    OVERACHIEVER_BADGE_IDS.has(item.badge.id)
  );
  const ordered =
    leadIndex > 0
      ? [items[leadIndex], ...items.filter((_, idx) => idx !== leadIndex)]
      : items;
  const hasLead = leadIndex !== -1;

  let baseSize = opts.baseSize ?? 48;
  const computeTotalWidth = (size: number) =>
    ordered.reduce(
      (sum, _, idx) => sum + (hasLead && idx === 0 ? size * leadScale : size),
      0
    ) +
    gap * Math.max(0, ordered.length - 1);

  if (opts.maxWidth) {
    while (baseSize > 26 && computeTotalWidth(baseSize) > opts.maxWidth) {
      baseSize -= 2;
    }
  }

  const totalW = computeTotalWidth(baseSize);
  let cursorX = opts.centerX - totalW / 2;

  ctx.save();
  for (let i = 0; i < ordered.length; i += 1) {
    const { badge, img } = ordered[i];
    const isLead = hasLead && i === 0;
    const size = isLead ? baseSize * leadScale : baseSize;
    const drawY = opts.centerY - size / 2;

    if (isLead) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cursorX + size / 2, opts.centerY, size / 2 + 4, 0, Math.PI * 2);
      ctx.fillStyle =
        badge.tone === "gold"
          ? "rgba(245, 158, 11, 0.22)"
          : "rgba(74, 227, 232, 0.22)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle =
        badge.tone === "gold"
          ? "rgba(251, 191, 36, 0.78)"
          : "rgba(74, 227, 232, 0.78)";
      ctx.stroke();
      ctx.restore();
    }

    ctx.drawImage(img, cursorX, drawY, size, size);
    cursorX += size + gap;
  }
  ctx.restore();
}
