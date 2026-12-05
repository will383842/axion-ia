import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  CLE_COUPE_CIRCUIT,
  DRAPEAU_POINT_FINAL,
  appliquerPointFinal,
  controlerTexteHorsArticle,
  evaluerB17,
  evaluerDerogationHumaine,
  lireCoupeCircuit,
  pointFinalActif,
  type LigneVerdictPointFinal,
} from "../point-final";
import type { ContextePorte } from "../types";
import { contexteValide, corpsValide, LIENS_SAINS, REPONSE_DIRECTE } from "./fixtures";

// Sortie réaliste du générateur : le corps n'a pas de <h1> (le gabarit le rend), et la
// méta-description sert de chapô sous le H1 (B11c : 20 mots au moins).
const sortie = {
  title: "Comment démarrer avec l'IA dans une PME",
  metaDescription:
    "Les premières étapes concrètes pour un dirigeant de PME qui veut démarrer avec l'IA sans se tromper, choisir un premier usage utile et mesurer le gain.",
  bodyHtml: corpsValide().replace(/<h1>.*?<\/h1>\s*/, ""),
  directAnswer: REPONSE_DIRECTE,
  keyTakeaway: "Commencez par une seule tâche répétitive.",
};
const ON = { [DRAPEAU_POINT_FINAL]: "true" };
const entree = { jobId: "j1", contentType: "blog_article", sortie };

function deps(config: Record<string, unknown> = {}, surcharge: Record<string, unknown> = {}) {
  return {
    lireConfig: vi.fn(async (cle: string) => config[cle] ?? null),
    ecrireVerdict: vi.fn(async (_l: LigneVerdictPointFinal) => undefined),
    maintenant: () => new Date("2026-11-28T10:00:00Z"),
    journal: vi.fn(),
    ...surcharge,
  };
}

describe("drapeau CONTENT_PORTE_QUALITE", () => {
  it("est éteint par défaut et n'accepte que « true » exact", () => {
    expect(DRAPEAU_POINT_FINAL).toBe("CONTENT_PORTE_QUALITE");
    expect(pointFinalActif({})).toBe(false);
    for (const v of ["TRUE", "1", "yes", "false", " true", ""]) {
      expect(pointFinalActif({ [DRAPEAU_POINT_FINAL]: v })).toBe(false);
    }
    expect(pointFinalActif(ON)).toBe(true);
  });

  it("ÉTEINT : comportement strictement identique (inerte, aucune lecture, aucune écriture)", async () => {
    const d = deps();
    for (const env of [{}, { [DRAPEAU_POINT_FINAL]: "false" }]) {
      expect(await appliquerPointFinal(entree, d, env)).toEqual({ action: "inerte" });
    }
    expect(d.lireConfig).not.toHaveBeenCalled();
    expect(d.ecrireVerdict).not.toHaveBeenCalled();
    expect(d.journal).not.toHaveBeenCalled();
  });
});

describe("B17 : un report, jamais un refus", () => {
  it("lit l'état du coupe-circuit ; illisible = indisponible", () => {
    expect(lireCoupeCircuit(null)).toEqual({ etat: "ok", valeur: false });
    expect(lireCoupeCircuit({ actif: true })).toEqual({ etat: "ok", valeur: true });
    expect(lireCoupeCircuit({ actif: "oui" }).etat).toBe("indisponible");
    expect(lireCoupeCircuit("x").etat).toBe("indisponible");
  });
  it("coupe-circuit actif ou illisible : report", () => {
    const ok = { etat: "ok", valeur: false } as const;
    expect(
      evaluerB17({ coupeCircuit: ok, publieAujourdhui: null, plafondSecurite: null }).statut,
    ).toBe("ok");
    expect(
      evaluerB17({
        coupeCircuit: { etat: "ok", valeur: true },
        publieAujourdhui: null,
        plafondSecurite: null,
      }).statut,
    ).toBe("reporte");
    expect(
      evaluerB17({
        coupeCircuit: { etat: "indisponible", raison: "x" },
        publieAujourdhui: null,
        plafondSecurite: null,
      }).statut,
    ).toBe("reporte");
  });
  it("plafond de sécurité atteint ou compte illisible : report ; sous le plafond : ok", () => {
    const ok = { etat: "ok", valeur: false } as const;
    const n = (valeur: number) => ({ etat: "ok", valeur }) as const;
    expect(
      evaluerB17({ coupeCircuit: ok, publieAujourdhui: n(2), plafondSecurite: 3 }).statut,
    ).toBe("ok");
    expect(
      evaluerB17({ coupeCircuit: ok, publieAujourdhui: n(3), plafondSecurite: 3 }).statut,
    ).toBe("reporte");
    expect(
      evaluerB17({ coupeCircuit: ok, publieAujourdhui: null, plafondSecurite: 3 }).statut,
    ).toBe("reporte");
  });
  it("coupe-circuit actif : reporte, sans verdict écrit", async () => {
    const d = deps({ [CLE_COUPE_CIRCUIT]: { actif: true } });
    const r = await appliquerPointFinal(entree, d, ON);
    expect(r.action).toBe("reporter");
    expect(d.ecrireVerdict).not.toHaveBeenCalled();
  });
  it("lecture du coupe-circuit en panne : report", async () => {
    const d = deps({}, { lireConfig: vi.fn(async () => Promise.reject(new Error("redis"))) });
    expect((await appliquerPointFinal(entree, d, ON)).action).toBe("reporter");
  });
});

describe("allumé : échec fermé", () => {
  it("écrit un verdict « reel » et retient tant que le registre est incomplet", async () => {
    const d = deps();
    const r = await appliquerPointFinal(entree, d, ON);
    expect(r.action).toBe("retenir");
    expect(d.ecrireVerdict).toHaveBeenCalledTimes(1);
    const ligne = (
      d.ecrireVerdict.mock.calls[0] as unknown as [{ mode: string; jobId: string }]
    )[0];
    expect(ligne.mode).toBe("reel");
    expect(ligne.jobId).toBe("j1");
  });
  it("table absente (P2021) : refuse de publier", async () => {
    const d = deps({}, { ecrireVerdict: vi.fn(async () => Promise.reject({ code: "P2021" })) });
    const r = await appliquerPointFinal(entree, d, ON);
    expect(r).toMatchObject({ action: "retenir", code: "porte_table_absente" });
  });
  it("écriture en erreur : refuse de publier", async () => {
    const d = deps({}, { ecrireVerdict: vi.fn(async () => Promise.reject(new Error("boom"))) });
    expect(await appliquerPointFinal(entree, d, ON)).toMatchObject({
      code: "porte_ecriture_impossible",
    });
  });
  it("sortie inexploitable : refuse", async () => {
    const d = deps();
    const r = await appliquerPointFinal({ ...entree, sortie: null }, d, ON);
    expect(r).toMatchObject({ action: "retenir", code: "porte_sortie_inexploitable" });
  });
  it("un contenu avec une faute de doctrine est retenu avec B01 dans le motif", async () => {
    const d = deps();
    const r = await appliquerPointFinal(
      {
        ...entree,
        sortie: { ...sortie, bodyHtml: `${corpsValide()}<p>Nous venons de Grenoble.</p>` },
      },
      d,
      ON,
    );
    expect(r.action).toBe("retenir");
    expect(r.action === "retenir" && r.code).toContain("B01");
  });
});

describe("chemins 5 et 6 : B01 et B03 hors articles", () => {
  const faute = {
    contentType: "faq",
    titre: "Q",
    corpsHtml: "<p>Notre équipe est à Grenoble.</p>",
  };
  it("éteint : ne refuse rien", () => {
    expect(controlerTexteHorsArticle(faute, {}).refuse).toBe(false);
  });
  it("allumé : refuse une faute de doctrine", () => {
    const r = controlerTexteHorsArticle(faute, ON);
    expect(r.refuse).toBe(true);
    expect(r.codes).toContain("B01");
  });
  it("allumé : « partout en France » n'est jamais refusée", () => {
    const r = controlerTexteHorsArticle(
      {
        contentType: "faq",
        titre: "Où ?",
        corpsHtml: "<p>Nous intervenons dans vos locaux, partout en France.</p>",
      },
      ON,
    );
    expect(r.refuse).toBe(false);
  });
});

describe("chemins de contournement : câblage dans les workers", () => {
  const lire = (p: string) => readFileSync(p, "utf8");
  it("le worker de publication appelle le point final avant l'insertion de l'article", () => {
    const s = lire("src/server/queue/workers/content-publish-worker.ts");
    const i = s.indexOf("appliquerPointFinalPorte(");
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(s.indexOf("tx.article.create"));
  });
  it("l'extraction de FAQ et la réécriture du fact-check passent par le contrôle", () => {
    expect(lire("src/server/queue/workers/content-qa-extract-worker.ts")).toContain(
      "controlerTexteHorsArticle(",
    );
    expect(lire("src/server/queue/workers/content-fact-check-worker.ts")).toContain(
      "controlerTexteHorsArticle(",
    );
  });
});

// ── Dérogation pour un contenu validé par un humain (décision du 2026-12-05) ───────────────
describe("dérogation humaine : seuls les critères JAMAIS ÉCRITS sont tolérés", () => {
  const PREUVE = { factCheckClaudePasse: true };
  /** Sources réelles « ok » : seuls les critères absents du registre restent en motif. */
  /** Sources réelles « ok » : seuls les critères absents du registre restent en motif. */
  const sourcesOk = async (base: ContextePorte): Promise<ContextePorte> => ({
    ...base,
    intention: contexteValide().intention,
    voisinsSemantiques: { etat: "ok", valeur: [] },
    pageProprietaire: { etat: "ok", valeur: null },
    etatLiens: LIENS_SAINS,
  });
  const d = (surcharge: Record<string, unknown> = {}) =>
    deps({}, { enrichirContexte: sourcesOk, ...surcharge });
  const humain = { ...entree, validePar: "admin-1" };

  it("sans validation humaine : retenu comme avant (même avec la preuve des faits)", async () => {
    const dd = d();
    const r = await appliquerPointFinal({ ...entree, sortie: { ...sortie, ...PREUVE } }, dd, ON);
    expect(r.action).toBe("retenir");
    for (const vide of [undefined, null, "", "   "]) {
      const r2 = await appliquerPointFinal(
        { ...entree, sortie: { ...sortie, ...PREUVE }, validePar: vide },
        d(),
        ON,
      );
      expect(r2.action).toBe("retenir");
    }
    const ligne = dd.ecrireVerdict.mock.calls[0]![0] as unknown as Record<string, unknown>;
    expect(ligne.decidePar).toBeUndefined();
  });

  it("validé par un humain + faits vérifiés + seulement des critères absents : publie, dérogation tracée", async () => {
    const dd = d();
    const r = await appliquerPointFinal({ ...humain, sortie: { ...sortie, ...PREUVE } }, dd, ON);
    expect(r.action).toBe("publier");
    if (r.action !== "publier") throw new Error("inattendu");
    expect(r.verdict.verdict).not.toBe("publiable");
    expect(r.derogation?.par).toBe("admin-1");
    expect(r.derogation?.criteresTolerees).toEqual(r.verdict.criteresAbsents);
    const ligne = dd.ecrireVerdict.mock.calls[0]![0] as unknown as Record<string, unknown>;
    expect(ligne.decidePar).toBe("admin-1");
    expect(String(ligne.motifDerogation)).toContain("Validé par un humain");
    expect(ligne.verdict).toBe(r.verdict.verdict);
  });

  it("REFUS : vérification des faits absente", async () => {
    const r = await appliquerPointFinal({ ...humain }, d(), ON);
    expect(r.action).toBe("retenir");
    const r2 = await appliquerPointFinal(
      { ...humain, sortie: { ...sortie, factCheckClaudePasse: false } },
      d(),
      ON,
    );
    expect(r2.action).toBe("retenir");
  });

  it("REFUS : un critère en échec (B01 : doctrine)", async () => {
    const r = await appliquerPointFinal(
      {
        ...humain,
        sortie: {
          ...sortie,
          ...PREUVE,
          bodyHtml: `${corpsValide()}<p>Formation 100 % financée par l'État.</p>`,
        },
      },
      d(),
      ON,
    );
    expect(r.action).toBe("retenir");
    if (r.action === "retenir") expect(r.code).toContain("B01");
  });

  it("REFUS : un critère ÉCRIT mais non évalué (B05, B06, B13 source indisponible)", async () => {
    // Sans enrichissement : B05, B06 et B13 sont écrits mais non évalués.
    const r = await appliquerPointFinal(
      { ...humain, sortie: { ...sortie, ...PREUVE } },
      deps(),
      ON,
    );
    expect(r.action).toBe("retenir");
    if (r.action === "retenir") expect(r.code).toContain("B05");
  });

  it("REFUS : verdict non enregistrable", async () => {
    const r = await appliquerPointFinal(
      { ...humain, sortie: { ...sortie, ...PREUVE } },
      d({
        ecrireVerdict: vi.fn(async () => {
          throw new Error("x");
        }),
      }),
      ON,
    );
    expect(r.action).toBe("retenir");
  });

  it("REFUS : réglages illisibles (lecture en erreur, ou valeur hors schéma)", async () => {
    const lecteurs = [
      vi.fn(async (cle: string) => {
        if (cle === "porte_qualite") throw new Error("lecture");
        return null;
      }),
      vi.fn(async (cle: string) => (cle === "porte_qualite" ? { seuilBloque: "abc" } : null)),
    ];
    for (const lireConfig of lecteurs) {
      const r = await appliquerPointFinal(
        { ...humain, sortie: { ...sortie, ...PREUVE } },
        d({ lireConfig }),
        ON,
      );
      expect(r.action).toBe("retenir");
    }
  });

  it("REFUS : le coupe-circuit s'applique comme avant (report)", async () => {
    const r = await appliquerPointFinal(
      { ...humain, sortie: { ...sortie, ...PREUVE } },
      deps({ [CLE_COUPE_CIRCUIT]: { actif: true } }, { enrichirContexte: sourcesOk }),
      ON,
    );
    expect(r.action).toBe("reporter");
  });

  it("évaluerDerogationHumaine : refus unitaires (échec, écrit non évalué, REGLAGES, note)", () => {
    const base = {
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
    expect(evaluerDerogationHumaine(base, PREUVE).accordee).toBe(true);
    expect(evaluerDerogationHumaine(base, {}).accordee).toBe(false);
    const echec = { ...base, criteres: [{ ...base.criteres[0]!, statut: "echec" as const }] };
    expect(evaluerDerogationHumaine(echec, PREUVE).accordee).toBe(false);
    const ecritNonEvalue = {
      ...base,
      criteres: [{ ...base.criteres[0]!, id: "B05", statut: "non_evalue" as const }],
      motifs: [
        { id: "B05", classe: "derogeable" as const, statut: "non_evalue" as const, raison: "x" },
      ],
      criteresAbsents: [],
    };
    expect(evaluerDerogationHumaine(ecritNonEvalue, PREUVE).accordee).toBe(false);
    const reglages = {
      ...base,
      criteres: [],
      motifs: [
        { id: "REGLAGES", classe: "dur" as const, statut: "non_evalue" as const, raison: "x" },
      ],
    };
    expect(evaluerDerogationHumaine(reglages, PREUVE).accordee).toBe(false);
    expect(evaluerDerogationHumaine({ ...base, note: 59 }, PREUVE).accordee).toBe(false);
    expect(evaluerDerogationHumaine({ ...base, note: 60 }, PREUVE).accordee).toBe(true);
    expect(evaluerDerogationHumaine({ ...base, verdict: "publiable" }, PREUVE).accordee).toBe(
      false,
    );
  });

  it("le worker transmet reviewedBy au point final", () => {
    const s = readFileSync("src/server/queue/workers/content-publish-worker.ts", "utf8");
    expect(s).toMatch(
      /appliquerPointFinalPorte\(\s*cgJob\.id,\s*cgJob\.contentType,\s*output,\s*review\.reviewedBy,?\s*\)/,
    );
  });
});
