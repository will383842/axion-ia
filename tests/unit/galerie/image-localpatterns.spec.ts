import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { imageVersionFor, withImageVersion } from "@/server/image-bank/utils/paths";
import { hasLocalMatch } from "next/dist/shared/lib/match-local-pattern";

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
  ])("autorise %s", (u) => expect(hasLocalMatch(p, u)).toBe(true));
  it("autorise l'adresse réellement produite par withImageVersion", () => {
    const url = withImageVersion(
      "/images/x.webp",
      imageVersionFor({ fileHash: "ABCDEF0123456789" }),
    );
    expect(url).toContain("?v=");
    expect(hasLocalMatch(p, url)).toBe(true);
  });
  it("plafonne le cache disque de l'optimiseur d'images", () => {
    expect(readFileSync(resolve(process.cwd(), "next.config.ts"), "utf8")).toMatch(
      /maximumDiskCacheSize:\s*[\d_]+/,
    );
  });
  it.each(["/autre/x.webp?v=0123456789ab", "/illustrations/x.webp?v=abc"])("refuse %s", (u) =>
    expect(hasLocalMatch(p, u)).toBe(false),
  );
  it.each(["/illustrations/a.webp", "/logos/a.png", "/auteurs/a.jpg", "/qualiopi/a.png"])(
    "garde le chemin nu %s",
    (u) => expect(hasLocalMatch(p, u)).toBe(true),
  );
});
