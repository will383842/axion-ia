/**
 * Hiérarchie des titres de /formations/secteurs et /formations/metiers, et
 * textes alternatifs du portrait du fondateur.
 *
 * 1. Les deux pages partagent FormationCategorieListing : un seul h1, et les
 *    cartes (h3) ne doivent pas suivre directement le h1 (saut h1 → h3).
 * 2. Les alt du portrait ne répètent plus la formule « Pilote personnellement »
 *    et restent uniques, sobres et signés du nom complet.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";

const listing = readFileSync(
  join(process.cwd(), "src/components/formations/FormationCategorieListing.tsx"),
  "utf8",
);

describe("listing formations par secteur / métier : titres", () => {
  it("porte un seul h1", () => {
    expect(listing.match(/titleAs="h1"/g)?.length).toBe(1);
    expect(listing.match(/<h1[\s>]/g)).toBeNull();
  });

  it("place un h2 (même masqué) entre le h1 et la grille de cartes h3", () => {
    const iH1 = listing.indexOf('titleAs="h1"');
    const iGrille = listing.indexOf("<FormationFormatCard");
    const entre = listing.slice(iH1, iGrille);
    expect(entre).toMatch(/<h2[\s>]/);
  });
});

const FONDATEUR = "/illustrations/axion-ia-williams-jullin-fondateur-portrait.avif";
const tous = PAGE_IMAGES_MANIFEST.flatMap((m) =>
  m.images.filter((i) => i.src === FONDATEUR).map((i) => ({ path: m.path, alt: i.altFr })),
);
// Pages dont l'alt commençait par « Pilote personnellement » : réécrites ici.
const REECRITES = [
  "/cas-concrets",
  ...[
    "agents",
    "ia-custom",
    "processus",
    "structuration",
    "integrations",
    "documents",
    "crm-erp",
    "chatbot",
  ].map((s) => `/implementation/${s}`),
];
const alts = tous.filter((a) => REECRITES.includes(a.path));
const INTERDITS = [
  /pilote personnellement/i,
  /lui-même/i,
  /williams seul/i,
  /son équipe/i,
  /grenoble/i,
  /\d\s?(€|euros?)/i,
  /\bgarantit\b/i,
  /générative/i,
];

describe("alt du portrait du fondateur", () => {
  it("couvre le cas concret et les huit pages d'implémentation", () => {
    expect(alts.length).toBe(9);
  });
  it("aucun alt du site ne garde la formule « Pilote personnellement »", () => {
    expect(tous.filter((a) => /pilote personnellement/i.test(a.alt)).map((a) => a.path)).toEqual(
      [],
    );
  });
  it.each(INTERDITS.map((r) => [String(r), r] as const))("aucun alt ne contient %s", (_n, re) => {
    expect(alts.filter((a) => re.test(a.alt)).map((a) => a.path)).toEqual([]);
  });
  it("nomme Williams Jullin", () => {
    expect(alts.filter((a) => !a.alt.includes("Williams Jullin")).map((a) => a.path)).toEqual([]);
  });
  it("sont uniques", () => {
    const vus = alts.map((a) => a.alt);
    expect(new Set(vus).size).toBe(vus.length);
  });
});
