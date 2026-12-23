import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hasLocalMatch } from "next/dist/shared/lib/match-local-pattern";
import { VERSION_PHOTOS_VILLES } from "@/content/villes/hero-images-map";

// Lit le littéral localPatterns sans importer next.config.ts (Sentry, next-intl).
function lirePatterns(): Array<{ pathname?: string; search?: string }> {
  const src = readFileSync(resolve(process.cwd(), "next.config.ts"), "utf8");
  const m = /localPatterns:\s*(\[[\s\S]*?\n\s{4}\]),/.exec(src);
  if (!m) return [{ pathname: "**", search: "" }]; // défaut de Next sans correctif
  const sansCommentaires = (m[1] ?? "").replace(/\/\/[^\n]*/g, "");
  return new Function(`return ${sansCommentaires}`)();
}

describe("images.localPatterns (adresses versionnées ?v=)", () => {
  const p = lirePatterns();
  it.each([
    "/image-bank/abc/image-lg.webp?v=0123456789ab",
    "/image-bank/abc/image-md.avif?v=0123456789ab",
    "/images/photo.webp?v=lx3k9",
    `/villes-hero/metz.avif?v=${VERSION_PHOTOS_VILLES}`,
    "/villes-hero/metz.avif?v=3",
    // Transition : les pages encore en cache demandent l'ancienne version.
    "/villes-hero/metz.avif?v=2",
  ])("autorise %s", (u) => expect(hasLocalMatch(p, u)).toBe(true));
  it("plafonne le cache disque de l'optimiseur d'images", () => {
    expect(readFileSync(resolve(process.cwd(), "next.config.ts"), "utf8")).toMatch(
      /maximumDiskCacheSize:\s*[\d_]+/,
    );
  });
  it.each([
    "/autre/x.webp?v=0123456789ab",
    "/illustrations/x.webp?v=abc",
    "/villes-hero/metz.avif?v=1",
    "/villes-hero/metz.avif?v=4",
  ])("refuse %s", (u) => expect(hasLocalMatch(p, u)).toBe(false));
  it.each(["/illustrations/a.webp", "/logos/a.png", "/auteurs/a.jpg", "/qualiopi/a.png"])(
    "garde le chemin nu %s",
    (u) => expect(hasLocalMatch(p, u)).toBe(true),
  );
});
