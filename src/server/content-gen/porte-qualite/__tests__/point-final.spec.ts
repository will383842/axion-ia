import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  CLE_COUPE_CIRCUIT,
  DRAPEAU_POINT_FINAL,
  appliquerPointFinal,
  controlerTexteHorsArticle,
  evaluerB17,
  lireCoupeCircuit,
  pointFinalActif,
  type LigneVerdictPointFinal,
} from "../point-final";
import type { ContextePorte } from "../types";
import { contexteValide, corpsValide, LIENS_SAINS, REPONSE_DIRECTE } from "./fixtures";

// Sortie réaliste du générateur : le corps n'a pas de <h1> (le gabarit le rend), et la
// méta-description sert de chapô sous le H1 (B11c : 20 mots au moins).
const sortie = {
  title: "Démarrer avec l'IA dans une PME : les 4 premières étapes",
  metaTitle: "Démarrer avec l'IA dans une PME en 4 étapes",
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
  it("écrit un verdict « reel » et retient quand des sources réelles sont indisponibles (B05, B06, B13)", async () => {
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
        sortie: { ...sortie, bodyHtml: `${corpsValide()}<p>Nous sommes certifiés Qualiopi.</p>` },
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
    corpsHtml: "<p>Nous sommes certifiés Qualiopi.</p>",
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
  /** Sortie vérifiée : au moins une affirmation extraite (sinon « rien vérifié »). */
  const verifiee = {
    ...sortie,
    ...PREUVE,
    bodyHtml: `${sortie.bodyHtml}<p>Le coût moyen est de 40 % en 2025.</p>`,
  };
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

  it("sans validation humaine : publie aussi (les six jamais écrits ne bloquent plus), sans trace de dérogation", async () => {
    const dd = d();
    const r = await appliquerPointFinal({ ...entree, sortie: verifiee }, dd, ON);
    expect(r.action).toBe("publier");
    const ligne = dd.ecrireVerdict.mock.calls[0]![0] as unknown as Record<string, unknown>;
    expect(ligne.decidePar).toBeUndefined();
  });

  it("validé par un humain, les six jamais écrits seuls : le verdict est publiable, aucune dérogation à tracer", async () => {
    const dd = d();
    const r = await appliquerPointFinal({ ...humain, sortie: { ...sortie, ...PREUVE } }, dd, ON);
    expect(r.action).toBe("publier");
    if (r.action !== "publier") throw new Error("inattendu");
    expect(r.verdict.verdict).toBe("publiable");
    const ligne = dd.ecrireVerdict.mock.calls[0]![0] as unknown as Record<string, unknown>;
    expect(ligne.decidePar).toBeUndefined();
    expect(JSON.stringify(ligne.criteres)).toContain("pas encore branché");
  });

  it("un contenu validé par un humain garde son comportement : publié sans preuve des faits", async () => {
    const r = await appliquerPointFinal({ ...humain }, d(), ON);
    expect(r.action).toBe("publier");
  });

  // Relecture c6, point 1 : SANS humain, la preuve des faits est exigée par la porte elle-même,
  // même quand la vérification des faits est éteinte pour le type (aucun marqueur dans la sortie).
  it("SANS humain et SANS preuve des faits (vérification éteinte ou absente) : retenu, motif lisible", async () => {
    const dd = d();
    const r = await appliquerPointFinal({ ...entree }, dd, ON);
    expect(r.action).toBe("retenir");
    if (r.action !== "retenir") throw new Error("inattendu");
    expect(r.code).toBe("porte_faits_non_verifies");
    expect(r.raison).toMatch(/vérification des faits/i);
    expect(r.raison).toMatch(/relecture humaine/i);
  });
  it("SANS humain, preuve des faits présente mais fausse (non vrai exact) : retenu", async () => {
    for (const v of ["true", 1, null]) {
      const r = await appliquerPointFinal(
        { ...entree, sortie: { ...sortie, factCheckClaudePasse: v } },
        d(),
        ON,
      );
      expect(r).toMatchObject({ action: "retenir", code: "porte_faits_non_verifies" });
    }
  });
  it("SANS humain, marqueur présent mais texte tronqué au plafond de l'extracteur (sans couverture par lots) : retenu ; couvert : pas retenu pour ce motif (L3)", async () => {
    const trop = Array.from({ length: 40 }, (_, i) => `Le coût est de ${i + 10} % en 2025.`).join(
      " ",
    );
    const tronque = { ...verifiee, bodyHtml: `${sortie.bodyHtml}<p>${trop}</p>` };
    const r = await appliquerPointFinal({ ...entree, sortie: tronque }, d(), ON);
    expect(r).toMatchObject({ action: "retenir", code: "porte_faits_non_verifies" });
    const couvert = { ...tronque, factCheckAffirmationsVerifiees: 1000 };
    const r2 = await appliquerPointFinal({ ...entree, sortie: couvert }, d(), ON);
    expect(r2).not.toMatchObject({ code: "porte_faits_non_verifies" });
  });
  it("validePar vide ou blanc = pas d'humain : la preuve des faits est exigée", async () => {
    for (const validePar of ["", "   ", null, undefined]) {
      const r = await appliquerPointFinal({ ...entree, validePar }, d(), ON);
      expect(r).toMatchObject({ action: "retenir", code: "porte_faits_non_verifies" });
    }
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

  it("C50 : sources indisponibles (B05, B06, B13 non évalués) : noté, jamais bloquant", async () => {
    // Sans enrichissement : B05, B06 et B13 sont écrits mais non évalués (panne de source, pas un défaut du texte).
    const r = await appliquerPointFinal(
      { ...humain, sortie: { ...sortie, ...PREUVE } },
      deps(),
      ON,
    );
    expect(r.action).toBe("publier");
    if (r.action === "publier") expect(r.notesForme?.join(" ")).toMatch(/B05/);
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

  it("le worker transmet reviewedBy au point final", () => {
    const s = readFileSync("src/server/queue/workers/content-publish-worker.ts", "utf8");
    expect(s).toMatch(
      /appliquerPointFinalPorte\(\s*cgJob\.id,\s*cgJob\.contentType,\s*sortiePorte,\s*review\.reviewedBy,?\s*\)/,
    );
  });
});

// ── AUD-L6 (P0-4, P0-5) : retenue sur le chemin sans relecture humaine ───────────────
describe("sans humain : doublon non contrôlé ou sujet déjà couvert = retenu", () => {
  const verifiee = { ...sortie, factCheckClaudePasse: true };
  const d = (surcharge: Partial<ContextePorte> = {}) =>
    deps(
      {},
      {
        enrichirContexte: async (base: ContextePorte): Promise<ContextePorte> => ({
          ...base,
          intention: contexteValide().intention,
          voisinsSemantiques: { etat: "ok", valeur: [] },
          pageProprietaire: { etat: "ok", valeur: null },
          etatLiens: LIENS_SAINS,
          ...surcharge,
        }),
      },
    );
  const intention = (etat: string, reserveePourCeContenu = false): Partial<ContextePorte> => ({
    intention: {
      etat: "ok",
      valeur: {
        requeteNormalisee: "demarrer ia pme",
        etat,
        pageProprietaire: null,
        reserveePourCeContenu,
      },
    },
  });
  const auto = (s: Partial<ContextePorte> = {}) =>
    appliquerPointFinal({ ...entree, sortie: verifiee }, d(s), ON);
  const humain = (s: Partial<ContextePorte>) =>
    appliquerPointFinal({ ...entree, sortie: verifiee, validePar: "admin-1" }, d(s), ON);
  const panne: Partial<ContextePorte> = {
    voisinsSemantiques: { etat: "indisponible", raison: "1 article(s) publié(s) sans vecteur" },
  };

  it("cas normal : contrôle passé, sujet libre ou réservé par ce contenu : publié", async () => {
    expect((await auto()).action).toBe("publier");
    expect((await auto(intention("reservee", true))).action).toBe("publier");
  });
  it("contrôle de ressemblance en panne : retenu avec la cause ; l'humain publie", async () => {
    const r = await auto(panne);
    expect(r).toMatchObject({ action: "retenir", code: "porte_doublon_non_controle" });
    if (r.action === "retenir") expect(r.raison).toContain("sans vecteur");
    expect((await humain(panne)).action).toBe("publier");
  });
  it("source des intentions en panne seule : ne retient pas pour « sujet déjà couvert »", async () => {
    const r = await auto({ intention: { etat: "indisponible", raison: "x" } });
    expect(r.action).toBe("publier");
  });
  it("état de sujet inconnu : ne retient pas pour « sujet déjà couvert »", async () => {
    expect((await auto(intention("etat_inconnu"))).action).toBe("publier");
  });
  it("sujet déjà couvert : retenu avec le motif ; l'humain publie", async () => {
    for (const etat of ["couverte", "reservee", "a_fusionner"]) {
      const r = await auto(intention(etat));
      expect(r, etat).toMatchObject({ action: "retenir", code: "porte_sujet_deja_couvert" });
      expect((await humain(intention(etat))).action, etat).toBe("publier");
    }
  });
});

// ── AUD-L6-SUITES-DOUBLON : le contrôle non effectué est rejoué une fois (titres, sans appel payant) ──
describe("sans humain : doublon non contrôlé, rejeu puis alerte", () => {
  const verifiee = { ...sortie, factCheckClaudePasse: true };
  const panne: Partial<ContextePorte> = {
    voisinsSemantiques: { etat: "indisponible", raison: "1 article(s) publié(s) sans vecteur" },
  };
  const monter = (
    rejouer: () => Promise<{ detail: string } | null>,
    surcharge: Partial<ContextePorte> = panne,
  ) => {
    const rejouerDoublon = vi.fn(rejouer);
    const alerterDoublonEnPanne = vi.fn(async () => undefined);
    const alerterComparaisonSensEnPanne = vi.fn(async () => undefined);
    const d = deps(
      {},
      {
        rejouerDoublon,
        alerterDoublonEnPanne,
        alerterComparaisonSensEnPanne,
        enrichirContexte: async (base: ContextePorte): Promise<ContextePorte> => ({
          ...base,
          intention: contexteValide().intention,
          voisinsSemantiques: { etat: "ok", valeur: [] },
          pageProprietaire: { etat: "ok", valeur: null },
          etatLiens: LIENS_SAINS,
          ...surcharge,
        }),
      },
    );
    return { d, rejouerDoublon, alerterDoublonEnPanne, alerterComparaisonSensEnPanne };
  };
  const lancer = (d: ReturnType<typeof deps>, extra: Record<string, unknown> = {}) =>
    appliquerPointFinal({ ...entree, sortie: verifiee, ...extra }, d, ON);
  const aucun = async () => null;
  const enPanne = async (): Promise<never> => {
    throw new Error("base coupée");
  };

  it("le rejeu répond « aucun doublon » : publié, alerte « sens en panne » demandée une fois", async () => {
    const m = monter(aucun);
    expect((await lancer(m.d)).action).toBe("publier");
    expect(m.rejouerDoublon).toHaveBeenCalledTimes(1);
    expect(m.rejouerDoublon).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "j1", titre: sortie.title }),
    );
    expect(m.alerterDoublonEnPanne).not.toHaveBeenCalled();
    expect(m.alerterComparaisonSensEnPanne).toHaveBeenCalledTimes(1);
  });
  it("le rejeu trouve un doublon : retenu avec le motif doublon, alerte « sens en panne »", async () => {
    const m = monter(async () => ({ detail: "titre proche de « X »" }));
    const r = await lancer(m.d);
    expect(r).toMatchObject({ action: "retenir", code: "porte_doublon_sujet" });
    if (r.action === "retenir") expect(r.raison).toContain("titre proche de « X »");
    expect(m.alerterDoublonEnPanne).not.toHaveBeenCalled();
    expect(m.alerterComparaisonSensEnPanne).toHaveBeenCalledTimes(1);
  });
  it("l'alerte « sens en panne » qui échoue ne change pas la décision", async () => {
    const libre = monter(aucun);
    libre.alerterComparaisonSensEnPanne.mockRejectedValueOnce(new Error("redis"));
    expect((await lancer(libre.d)).action).toBe("publier");
    const doublon = monter(async () => ({ detail: "titre proche" }));
    doublon.alerterComparaisonSensEnPanne.mockRejectedValueOnce(new Error("redis"));
    expect(await lancer(doublon.d)).toMatchObject({ code: "porte_doublon_sujet" });
  });
  it("sans rejeu branché : retenu comme avant, aucune alerte", async () => {
    const m = monter(aucun);
    const d = { ...m.d, rejouerDoublon: undefined };
    expect(await lancer(d)).toMatchObject({
      action: "retenir",
      code: "porte_doublon_non_controle",
    });
    expect(m.alerterDoublonEnPanne).not.toHaveBeenCalled();
    expect(m.alerterComparaisonSensEnPanne).not.toHaveBeenCalled();
  });
  it("le rejeu échoue : retenu comme avant, alerte demandée ; alerte en panne sans effet", async () => {
    const m = monter(enPanne);
    expect(await lancer(m.d)).toMatchObject({
      action: "retenir",
      code: "porte_doublon_non_controle",
    });
    expect(m.alerterDoublonEnPanne).toHaveBeenCalledTimes(1);
    expect(m.alerterComparaisonSensEnPanne).not.toHaveBeenCalled();
    m.alerterDoublonEnPanne.mockRejectedValueOnce(new Error("redis"));
    expect(await lancer(m.d)).toMatchObject({
      action: "retenir",
      code: "porte_doublon_non_controle",
    });
  });
  it("jamais publié si une autre raison retient : sujet déjà couvert, faits non vérifiés", async () => {
    const couverte = monter(aucun, {
      ...panne,
      intention: {
        etat: "ok",
        valeur: {
          requeteNormalisee: "demarrer ia pme",
          etat: "couverte",
          pageProprietaire: null,
          reserveePourCeContenu: false,
        },
      },
    });
    expect(await lancer(couverte.d)).toMatchObject({ code: "porte_sujet_deja_couvert" });
    const faits = monter(aucun);
    expect(await lancer(faits.d, { sortie })).toMatchObject({ code: "porte_faits_non_verifies" });
    expect(faits.rejouerDoublon).not.toHaveBeenCalled();
  });
  it("aucun rejeu : contrôle par le sens passé, humain, ou cosinus illisible (reste retenu)", async () => {
    const ok = monter(aucun, {});
    expect((await lancer(ok.d)).action).toBe("publier");
    expect(ok.rejouerDoublon).not.toHaveBeenCalled();
    expect(ok.alerterDoublonEnPanne).not.toHaveBeenCalled();
    expect(ok.alerterComparaisonSensEnPanne).not.toHaveBeenCalled();
    const humain = monter(aucun);
    await lancer(humain.d, { validePar: "admin-1" });
    expect(humain.rejouerDoublon).not.toHaveBeenCalled();
    const illisible = monter(aucun, {
      voisinsSemantiques: {
        etat: "ok",
        valeur: [{ id: "a", type: "article", url: null, etat: "publie", cosinus: Number.NaN }],
      },
    });
    expect(await lancer(illisible.d)).toMatchObject({ code: "porte_doublon_non_controle" });
    expect(illisible.rejouerDoublon).not.toHaveBeenCalled();
  });
});
