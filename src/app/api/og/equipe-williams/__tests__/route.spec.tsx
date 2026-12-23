/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { FOUNDER } from "@/lib/brand";
import { GET } from "../route";
import {
  imageFondateur,
  OG_FONDATEUR_ALT,
  OG_FONDATEUR_CACHET,
  OG_FONDATEUR_PASTILLE,
  OG_FONDATEUR_PHRASE,
} from "../gabarit";

const textes = (n: unknown): string[] => {
  if (typeof n === "string") return [n];
  if (Array.isArray(n)) return n.flatMap(textes);
  if (n && typeof n === "object" && "props" in n) {
    const p = (n as { props: { children?: unknown } }).props;
    return textes(p.children);
  }
  return [];
};
const config = textes(imageFondateur({ portraitSrc: "p", logoSrc: "l" })).join(" ");
const sources = ["route.tsx", "gabarit.tsx"]
  .map((f) => readFileSync(join(process.cwd(), "src/app/api/og/equipe-williams", f), "utf8"))
  .join("\n");

describe("image de partage du fondateur", () => {
  it("répond 200 image/png en 1200 × 630", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const buf = Buffer.from(await res.arrayBuffer());
    const meta = await sharp(buf).metadata();
    expect([meta.width, meta.height]).toEqual([1200, 630]);
    // Borne de poids : 300 Ko au plus ; le type annoncé suit le format réel (PNG ou JPEG).
    expect(buf.length).toBeLessThanOrEqual(300 * 1024);
    expect(res.headers.get("content-type")).toBe(`image/${meta.format}`);
    expect(res.headers.get("cache-control")).toContain("max-age");
  });

  it("porte le nom, la pastille et la phrase attendus", () => {
    expect(FOUNDER.fullName).toBe("Williams Jullin");
    expect(config).toContain("Williams");
    expect(config).toContain("Jullin");
    expect(config).toContain("Fondateur d'Axion-IA.com");
    expect(config).toContain("Transformer profondément votre entreprise par l'IA");
    expect(OG_FONDATEUR_PASTILLE).toBe("Fondateur d'Axion-IA.com");
    expect(OG_FONDATEUR_PHRASE).toContain("Transformer profondément");
    expect(OG_FONDATEUR_CACHET).toContain("partout en France");
    expect(OG_FONDATEUR_ALT).toBe("Portrait de Williams Jullin, fondateur d'Axion-IA.com");
  });

  it("utilise FOUNDER.fullName, sans nom écrit en dur", () => {
    expect(sources).toContain("FOUNDER.fullName");
    expect(sources).not.toMatch(/["'`]Williams Jullin["'`]/);
  });

  it("n'emploie aucun mot interdit", () => {
    const tout = `${config} ${OG_FONDATEUR_ALT}`;
    expect(tout).not.toMatch(
      /\bCEO\b|apporteur|indépendant|independant|réseau|reseau|commercial|freelance|depuis 20\d\d/i,
    );
    expect(tout.replace(/Axion-IA\.com/g, "")).not.toContain("Axion-IA");
  });
});
