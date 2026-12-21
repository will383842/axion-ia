import { describe, expect, it, vi } from "vitest";
import {
  appliquerPointFinal,
  DRAPEAU_POINT_FINAL,
  evaluerDerogationHumaine,
  CLE_COUPE_CIRCUIT,
  type LigneVerdictPointFinal,
} from "../point-final";
import { demanderDerogation } from "../../fact-check/derogation-reserves";
import type { ContextePorte } from "../types";
import { contexteValide, corpsValide, LIENS_SAINS, REPONSE_DIRECTE } from "./fixtures";

const ON = { [DRAPEAU_POINT_FINAL]: "true" };
const NOW = new Date("2026-12-06T10:00:00Z");
const MOTIF =
  "Relu à la main : les deux phrases non vérifiées sont des constats internes, sources vues.";

const base = {
  title: "Démarrer avec l'IA dans une PME : les 4 premières étapes",
  metaTitle: "Démarrer avec l'IA dans une PME en 4 étapes",
  metaDescription:
    "Les premières étapes concrètes pour un dirigeant de PME qui veut démarrer avec l'IA sans se tromper, choisir un premier usage utile et mesurer le gain.",
  bodyHtml: corpsValide().replace(/<h1>.*?<\/h1>\s*/, ""),
  directAnswer: REPONSE_DIRECTE,
  keyTakeaway: "Commencez par une seule tâche répétitive.",
  barrieresRelecture: [
    {
      code: "fact-check-claude",
      libelle: "x",
      detail: {
        contredites: 0,
        non_verifiees: 1,
        constats: [{ statut: "non-verifiee", affirmation: "Le coût moyen est de 40 % en 2025." }],
      },
    },
  ],
};
function avecMarqueur(sortie: Record<string, unknown>, userId = "u-1") {
  const r = demanderDerogation({
    sortie,
    role: "super_admin",
    userId,
    email: "will@axion-ia.com",
    motif: MOTIF,
    maintenant: NOW,
  });
  if (!r.ok) throw new Error(r.raison);
  return r.sortie as Record<string, unknown>;
}
const sourcesOk = async (b: ContextePorte): Promise<ContextePorte> => ({
  ...b,
  intention: contexteValide().intention,
  voisinsSemantiques: { etat: "ok", valeur: [] },
  pageProprietaire: { etat: "ok", valeur: null },
  etatLiens: LIENS_SAINS,
});
function deps(config: Record<string, unknown> = {}) {
  return {
    lireConfig: vi.fn(async (cle: string) => config[cle] ?? null),
    ecrireVerdict: vi.fn(async (_l: LigneVerdictPointFinal) => undefined),
    maintenant: () => NOW,
    journal: vi.fn(),
    enrichirContexte: sourcesOk,
  };
}
const verdictBloque = {
  versionPorte: "v",
  verdict: "bloque" as const,
  note: 90,
  criteres: [
    { id: "B01", classe: "dur" as const, statut: "ok" as const, raison: null, preuves: [] },
  ],
  motifs: [{ id: "B02", classe: "dur" as const, statut: "non_evalue" as const, raison: "x" }],
  criteresAbsents: ["B02"],
  seuilsFiges: { seuilBloque: 60, seuilPublication: 80 } as never,
};

describe("point final : dérogation « malgré les réserves »", () => {
  it("cas nominal : le marqueur remplace la preuve des faits, motif consigné, preuve toujours fausse", () => {
    const s = avecMarqueur(base);
    expect(evaluerDerogationHumaine(verdictBloque, base, "u-1").accordee).toBe(false);
    const r = evaluerDerogationHumaine(verdictBloque, s, "u-1");
    expect(r.accordee).toBe(true);
    if (r.accordee) expect(r.motif).toMatch(/malgré les réserves/i);
    expect((s as Record<string, unknown>).factCheckClaudePasse).toBeUndefined();
  });
  it("marqueur posé par une autre personne que l'approbateur : refus", () => {
    expect(evaluerDerogationHumaine(verdictBloque, avecMarqueur(base), "u-2").accordee).toBe(false);
  });
  it("garde échouée : critère en échec, note sous le seuil, motif écrit non dérogeable : refus", () => {
    const s = avecMarqueur(base);
    const echec = {
      ...verdictBloque,
      criteres: [
        { id: "B01", classe: "dur" as const, statut: "echec" as const, raison: "x", preuves: [] },
      ],
    };
    expect(evaluerDerogationHumaine(echec, s, "u-1").accordee).toBe(false);
    expect(evaluerDerogationHumaine({ ...verdictBloque, note: 59 }, s, "u-1").accordee).toBe(false);
    const ecritNonEvalue = {
      ...verdictBloque,
      criteres: [
        { id: "B02", classe: "dur" as const, statut: "ok" as const, raison: null, preuves: [] },
      ],
    };
    expect(evaluerDerogationHumaine(ecritNonEvalue, s, "u-1").accordee).toBe(false);
  });
  it("de bout en bout : verdict consigné avec le motif et la personne", async () => {
    const dd = deps();
    const r = await appliquerPointFinal(
      { jobId: "j1", contentType: "blog_article", sortie: avecMarqueur(base), validePar: "u-1" },
      dd,
      ON,
    );
    expect(r.action).toBe("publier");
    const ligne = dd.ecrireVerdict.mock.calls[0]![0] as LigneVerdictPointFinal;
    expect(ligne.decidePar).toBe("u-1");
    expect(ligne.motifDerogation).toMatch(/malgré les réserves/i);
    expect(ligne.motifDerogation).toContain("Relu à la main");
  });
  it("sans marqueur : la ligne ne porte aucune mention de réserves", async () => {
    const dd = deps();
    await appliquerPointFinal(
      { jobId: "j1", contentType: "blog_article", sortie: base, validePar: "u-1" },
      dd,
      ON,
    );
    const ligne = dd.ecrireVerdict.mock.calls[0]![0] as LigneVerdictPointFinal;
    expect(ligne.motifDerogation).toBeUndefined();
  });
  it("coupe-circuit actif : report, malgré le marqueur", async () => {
    const dd = deps({ [CLE_COUPE_CIRCUIT]: { actif: true } });
    const r = await appliquerPointFinal(
      { jobId: "j1", contentType: "blog_article", sortie: avecMarqueur(base), validePar: "u-1" },
      dd,
      ON,
    );
    expect(r.action).toBe("reporter");
    expect(dd.ecrireVerdict).not.toHaveBeenCalled();
  });
  it("plafond du jour atteint : report, malgré le marqueur", async () => {
    const dd = {
      ...deps(),
      plafond: { plafondSecurite: async () => 3, compterPublies: async () => 3 },
    };
    const r = await appliquerPointFinal(
      { jobId: "j1", contentType: "blog_article", sortie: avecMarqueur(base), validePar: "u-1" },
      dd,
      ON,
    );
    expect(r.action).toBe("reporter");
  });
  it("réglages illisibles : retenu, malgré le marqueur", async () => {
    const dd = deps({ porte_qualite: { seuilBloque: "abc" } });
    const r = await appliquerPointFinal(
      { jobId: "j1", contentType: "blog_article", sortie: avecMarqueur(base), validePar: "u-1" },
      dd,
      ON,
    );
    expect(r.action).toBe("retenir");
  });
});
