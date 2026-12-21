/** K5 (V2-3) : alertes des motifs quotidiens. */
import { describe, it, expect } from "vitest";
import {
  calculerAlertes,
  messageAlerte,
  tacheMotifsJour,
  alerteMotifsActive,
} from "../compte-jour";
import { alertesMotifs } from "../../ecran/tendances-indexation";
import { fauxPrisma, type LigneInventaire, type LigneMotif } from "./faux-prisma";

const SANS_ENTREE = { nombre: 0, exemples: [] as string[] };

describe("calculerAlertes (pur)", () => {
  it("nouveau motif : code absent des 28 jours précédents", () => {
    const a = calculerAlertes({
      aujourdhui: { indexe: 100, noindex: 4 },
      veille: { indexe: 100 },
      codesVus: new Set(["indexe"]),
      entrees: SANS_ENTREE,
    });
    expect(a.etatInitial).toBe(false);
    expect(a.nouveaux).toEqual([{ code: "noindex", nombre: 4 }]);
  });

  it("+20 % sous 5 adresses = silence ; au-dessus = alerte", () => {
    const petit = calculerAlertes({
      aujourdhui: { noindex: 8 },
      veille: { noindex: 5 },
      codesVus: new Set(["noindex"]),
      entrees: SANS_ENTREE,
    });
    expect(petit.hausses).toEqual([]);
    const grand = calculerAlertes({
      aujourdhui: { noindex: 40 },
      veille: { noindex: 20 },
      codesVus: new Set(["noindex"]),
      entrees: SANS_ENTREE,
    });
    expect(grand.hausses).toEqual([{ motif: "noindex", avant: 20, apres: 40 }]);
    expect(grand.hausses).toEqual(alertesMotifs({ noindex: 20 }, { noindex: 40 }));
  });

  it("adresse entrée en exclusion : reprise avec exemples", () => {
    const a = calculerAlertes({
      aujourdhui: { indexe: 10 },
      veille: { indexe: 10 },
      codesVus: new Set(["indexe"]),
      entrees: { nombre: 3, exemples: ["/fr/a", "/fr/b", "/fr/c"] },
    });
    expect(a.entrees.nombre).toBe(3);
    expect(messageAlerte(a)?.detail).toContain("/fr/a");
  });

  it("premier jour : UNE alerte « état initial », jamais un déluge", () => {
    const a = calculerAlertes({
      aujourdhui: { indexe: 10, noindex: 4, soft_404: 9 },
      veille: null,
      codesVus: new Set(),
      entrees: { nombre: 7, exemples: ["/fr/a"] },
    });
    expect(a.etatInitial).toBe(true);
    expect(a.nouveaux).toEqual([]);
    expect(a.hausses).toEqual([]);
    expect(a.entrees.nombre).toBe(0);
    expect(messageAlerte(a)?.titre).toContain("état initial");
  });

  it("rien à dire ⇒ pas de message", () => {
    const a = calculerAlertes({
      aujourdhui: { indexe: 10 },
      veille: { indexe: 10 },
      codesVus: new Set(["indexe"]),
      entrees: SANS_ENTREE,
    });
    expect(messageAlerte(a)).toBeNull();
  });

  it("5 exemples au plus dans le message", () => {
    const ex = ["/a", "/b", "/c", "/d", "/e", "/f", "/g"];
    const a = calculerAlertes({
      aujourdhui: { indexe: 1 },
      veille: { indexe: 1 },
      codesVus: new Set(["indexe"]),
      entrees: { nombre: 7, exemples: ex },
    });
    const d = messageAlerte(a)!.detail;
    expect(d).toContain("/e");
    expect(d).not.toContain("/f");
  });
});

describe("tacheMotifsJour : envoi", () => {
  const J = (s: string) => new Date(`${s}T00:00:00Z`);
  const veilleMotifs: LigneMotif[] = [
    { date: J("2026-12-09"), source: "inspection", motif: "indexe", famille: "", nombre: 100 },
  ];
  const inv = (code: string): LigneInventaire => ({
    adresse: "https://axion-ia.com/fr/x",
    chemin: "/fr/x",
    famille: "page",
    etatAttendu: "indexable",
    dernierCode: code,
    inspecteLe: new Date("2026-12-10T07:00:00Z"),
  });
  const env = (alerte: boolean) => ({
    SEO_MOTIFS_JOUR_ENABLED: "true",
    CONTENT_PILOTAGE_SEO: "true",
    ...(alerte ? { SEO_MOTIFS_ALERTE_ENABLED: "true" } : {}),
  });

  it("alerte éteinte ⇒ aucun envoi, même avec un nouveau motif", async () => {
    const p = fauxPrisma({ inventaire: [inv("noindex")], motifs: veilleMotifs });
    const envoyees: unknown[] = [];
    await tacheMotifsJour({
      prisma: p.prisma as never,
      env: env(false),
      maintenant: () => new Date("2026-12-10T08:32:00Z"),
      alerter: async (a) => (envoyees.push(a), true),
    });
    expect(envoyees).toHaveLength(0);
    expect(alerteMotifsActive(env(false))).toBe(false);
  });

  it("alerte allumée ⇒ UN envoi groupé, clé du jour", async () => {
    const p = fauxPrisma({ inventaire: [inv("noindex")], motifs: veilleMotifs });
    const envoyees: Array<{ cle: string }> = [];
    const r = await tacheMotifsJour({
      prisma: p.prisma as never,
      env: env(true),
      maintenant: () => new Date("2026-12-10T08:32:00Z"),
      alerter: async (a) => (envoyees.push(a), true),
    });
    expect(r.issue).toBe("fait");
    expect(envoyees).toHaveLength(1);
    expect(envoyees[0]!.cle).toBe("seo-motifs:2026-12-10");
  });

  it("la tendance hebdomadaire se tait quand les motifs quotidiens sont allumés", async () => {
    const { alertesTendanceEffectives } = await import("../../ecran/tendances-indexation");
    const avant = { noindex: 20 };
    const apres = { noindex: 40 };
    expect(alertesTendanceEffectives(avant, apres, {})).toHaveLength(1);
    expect(
      alertesTendanceEffectives(avant, apres, {
        SEO_MOTIFS_JOUR_ENABLED: "true",
        CONTENT_PILOTAGE_SEO: "true",
      }),
    ).toHaveLength(0);
  });
});
