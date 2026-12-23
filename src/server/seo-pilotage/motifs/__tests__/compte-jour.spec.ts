/** K5 (V2-3) : comptes quotidiens des motifs depuis l'inventaire. */
import { describe, it, expect } from "vitest";
import { tacheMotifsJour, motifsJourActif } from "../compte-jour";
import { fauxPrisma, type LigneInventaire } from "./faux-prisma";

const ENV = { SEO_MOTIFS_JOUR_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };
const MAINTENANT = new Date("2026-12-10T08:32:00Z");
const JOUR = new Date("2026-12-10T00:00:00Z");
const recent = new Date("2026-12-09T07:00:00Z");

const ligne = (n: number, o: Partial<LigneInventaire> = {}): LigneInventaire => ({
  adresse: `https://axion-ia.com/fr/p${n}`,
  chemin: `/fr/p${n}`,
  famille: "page",
  etatAttendu: "indexable",
  dernierCode: "indexe",
  inspecteLe: recent,
  ...o,
});

const alerter = async () => true;
const base = (p: ReturnType<typeof fauxPrisma>, env: Record<string, string> = ENV) => ({
  prisma: p.prisma as never,
  env,
  maintenant: () => MAINTENANT,
  alerter,
});

describe("motifsJourActif", () => {
  it("exige la valeur exacte « true » ET le pilotage SEO", () => {
    expect(motifsJourActif(ENV)).toBe(true);
    expect(motifsJourActif({ SEO_MOTIFS_JOUR_ENABLED: "true" })).toBe(false);
    expect(motifsJourActif({ SEO_MOTIFS_JOUR_ENABLED: "TRUE", CONTENT_PILOTAGE_SEO: "true" })).toBe(
      false,
    );
    expect(motifsJourActif({})).toBe(false);
  });
});

describe("tacheMotifsJour", () => {
  it("éteint ⇒ aucun appel Prisma", async () => {
    const p = fauxPrisma({ inventaire: [ligne(1)] });
    const r = await tacheMotifsJour(base(p, {}));
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(p.appels.total).toBe(0);
  });

  it("compte juste, par code et par famille, plus un total par code", async () => {
    const p = fauxPrisma({
      inventaire: [
        ligne(1),
        ligne(2),
        ligne(3, { dernierCode: "noindex", famille: "faq" }),
        ligne(4, { dernierCode: "noindex", famille: "page" }),
        ligne(5, { dernierCode: "noindex", famille: "page" }),
      ],
    });
    const r = await tacheMotifsJour(base(p));
    expect(r.issue).toBe("fait");
    const get = (m: string, f: string) =>
      p.motifs.find((x) => x.source === "inspection" && x.motif === m && x.famille === f)?.nombre;
    expect(get("indexe", "")).toBe(2);
    expect(get("noindex", "")).toBe(3);
    expect(get("noindex", "faq")).toBe(1);
    expect(get("noindex", "page")).toBe(2);
    expect(p.motifs.every((x) => x.date.getTime() === JOUR.getTime())).toBe(true);
  });

  it("idempotent : deux passages le même jour = mêmes lignes", async () => {
    const p = fauxPrisma({ inventaire: [ligne(1), ligne(2, { dernierCode: "noindex" })] });
    await tacheMotifsJour(base(p));
    const avant = JSON.stringify(p.motifs);
    await tacheMotifsJour(base(p));
    expect(JSON.stringify(p.motifs)).toBe(avant);
  });

  it("exclut les adresses inspectées il y a plus de 30 jours", async () => {
    const p = fauxPrisma({
      inventaire: [ligne(1), ligne(2, { inspecteLe: new Date("2026-10-01T00:00:00Z") })],
    });
    await tacheMotifsJour(base(p));
    expect(p.motifs.find((x) => x.motif === "indexe" && x.famille === "")?.nombre).toBe(1);
  });

  it("table absente ⇒ saute, sans lever", async () => {
    const p = fauxPrisma({ inventaire: [ligne(1)], erreur: { code: "P2021" } });
    const r = await tacheMotifsJour(base(p));
    expect(r).toEqual({ issue: "saute", motif: "table_absente" });
  });

  it("aucune adresse inspectée ⇒ saute (jamais « 0 » écrit)", async () => {
    const p = fauxPrisma({ inventaire: [] });
    const r = await tacheMotifsJour(base(p));
    expect(r).toEqual({ issue: "saute", motif: "aucune_inspection" });
    expect(p.motifs).toHaveLength(0);
  });

  it("build stub ⇒ aucun appel", async () => {
    const p = fauxPrisma({ inventaire: [ligne(1)] });
    const r = await tacheMotifsJour({
      ...base(p, { ...ENV, DATABASE_URL: "postgresql://x@stub.invalid:5432/x" }),
    });
    expect(r).toEqual({ issue: "saute", motif: "stub" });
    expect(p.appels.total).toBe(0);
  });
});
