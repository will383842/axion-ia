// @vitest-environment node
import { describe, expect, it } from "vitest";

import { CACHE_NON_VERSIONNE } from "@/lib/images/cache";
import { accentLibre, titreLibre, TITRE_LIBRE_PAR_DEFAUT } from "@/lib/images/titre-libre";

import { GET } from "@/app/api/og/route";

const PNG = [0x89, 0x50, 0x4e, 0x47];

describe("ancienne route /api/og?title=… : liens déjà indexés, rendu de la charte", () => {
  it("rend une image 200 (carte du système d'images), sans cache immuable", async () => {
    const r = await GET(new Request("https://x.test/api/og?title=Comprendre%20votre%20audit"));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/^image\/(png|jpeg)$/);
    expect(r.headers.get("cache-control")).toBe(CACHE_NON_VERSIONNE);
    const octets = new Uint8Array(await r.arrayBuffer());
    if (r.headers.get("content-type") === "image/png") expect([...octets.slice(0, 4)]).toEqual(PNG);
    expect(octets.byteLength).toBeLessThanOrEqual(300 * 1024);
  }, 30_000);

  it("titre absent, trop long, avec chiffre ou mot interdit : une image est toujours rendue", async () => {
    for (const q of [
      "",
      "?title=" + encodeURIComponent("mot ".repeat(60)),
      "?title=" + encodeURIComponent("Rapport 2026 : prix et tarifs"),
    ]) {
      const r = await GET(new Request(`https://x.test/api/og${q}`));
      expect(r.status, q).toBe(200);
    }
  }, 60_000);

  it("titreLibre borne à 8 mots et 80 signes ; accentLibre rend un mot qui finit le mot du titre", () => {
    expect(titreLibre(null)).toBe(TITRE_LIBRE_PAR_DEFAUT);
    expect(titreLibre("un deux trois quatre cinq six sept huit neuf dix").split(" ")).toHaveLength(
      8,
    );
    expect(titreLibre("x".repeat(300)).length).toBeLessThanOrEqual(80);
    expect(accentLibre("L'audit IA de votre entreprise")).toBe("entreprise");
    expect(accentLibre("Pourquoi, comment ?")).toBe("comment");
    const t = "Réussir son projet : le guide";
    const a = accentLibre(t)!;
    expect(t.split(/\s+/).some((m) => m.endsWith(a))).toBe(true);
  });

  it("le code de la route n'écrit plus l'ancien pied « Axion-IA · partout en France »", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/app/api/og/route.tsx", "utf8");
    expect(src).not.toMatch(/partout en France/);
    expect(src).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
