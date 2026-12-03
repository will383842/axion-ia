import { describe, expect, it } from "vitest";

import { lire, sourcesExigeesSous } from "../ci/sources-du-circuit-visio";

/**
 * ⛔ SEUL `src/server/epingles/reception.ts` ÉCRIT `EpingleSurPage` (lot S-2) : toutes les règles
 * du contrat (rejeu, verrou, désactivation de l'ancien asset après l'écriture du nouveau,
 * retrait) vivent dans la réception.
 */
const RECEPTION = "src/server/epingles/reception.ts";
/** Lot S-7 : seul autre écrivain, et il ne fait que `deleteMany` (lignes retirées avant l'asset). */
const ORPHELINS = "src/server/epingles/orphelins.ts";
const DOSSIERS = ["src", "scripts", "prisma"] as const;

const MOTIFS: ReadonlyArray<RegExp> = [
  /\.epingleSurPage\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\s*\(/,
  /(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+"?epingles_sur_page"?[\s(]/i,
];
const ecrit = (source: string): boolean => MOTIFS.some((m) => m.test(source));

describe("⛔ aucun écrivain d'EpingleSurPage hors de la réception", () => {
  const ecrivains = sourcesExigeesSous(DOSSIERS)
    .filter((f) => ecrit(lire(f)))
    .sort();

  it("le balayage trouve la réception elle-même — sinon il ne garde rien", () => {
    expect(ecrivains).toContain(RECEPTION);
  });
  it("aucun autre fichier n'écrit une épingle", () => {
    expect(
      ecrivains.filter((f) => f !== RECEPTION && f !== ORPHELINS),
      "ces fichiers écrivent EpingleSurPage sans passer par src/server/epingles/reception.ts",
    ).toEqual([]);
  });
  it("le retrait des orphelins (S-7) ne fait que supprimer des lignes, jamais créer ni modifier", () => {
    const src = lire(ORPHELINS);
    expect(src).toMatch(/\.epingleSurPage\.deleteMany\(/);
    expect(src).not.toMatch(/\.epingleSurPage\.(create|createMany|update|updateMany|upsert)\(/);
  });
  it("le motif détecte bien un écrivain (témoin)", () => {
    expect(ecrit("await tx.epingleSurPage.upsert({ where, create, update })")).toBe(true);
    expect(ecrit("await prisma.epingleSurPage.update({ where, data })")).toBe(true);
    expect(ecrit('DELETE FROM "epingles_sur_page" WHERE 1=1')).toBe(true);
    expect(ecrit("await prisma.epingleSurPage.findMany()")).toBe(false);
    expect(ecrit("await tx.epingleReception.create({ data })")).toBe(false);
  });
});
