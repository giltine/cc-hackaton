/**
 * Picks a readable foreground color for a Forgejo-style label whose background
 * is an arbitrary hex color. Uses relative luminance (per WCAG) with a
 * ~0.6 threshold so that pale labels (yellow, cyan, light green) get dark text
 * instead of the unreadable white-on-white default.
 *
 * Accepts hex with or without a leading "#", in 3- or 6-digit form.
 * Falls back to white if the input can't be parsed.
 */
export function labelTextColor(hex: string): "white" | "black" {
  const normalized = hex.trim().replace(/^#/, "");

  const expanded =
    normalized.length === 3
      ? normalized
          .split("")
          .map((c) => c + c)
          .join("")
      : normalized;

  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return "white";
  }

  const r = parseInt(expanded.slice(0, 2), 16) / 255;
  const g = parseInt(expanded.slice(2, 4), 16) / 255;
  const b = parseInt(expanded.slice(4, 6), 16) / 255;

  // sRGB -> linear, then WCAG relative luminance.
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

  return luminance > 0.6 ? "black" : "white";
}
