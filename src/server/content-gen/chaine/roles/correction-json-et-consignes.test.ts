/** C27bis : synonymes d'intention, valeurs admises citées dans chaque consigne, une correction JSON. */
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  CompteurCout,
  PLAFOND_ROLE_USD,
  formeNormalisee,
  listeFermee,
  normaliserSection,
  normaliserSurListe,
  lireJsonAvecUneCorrection,
  type AppelModele,
} from "./commun";
import {
  APPELS_ACTION,
  BESOINS_SOUS_INTENTION,
  INTENTIONS_RECHERCHE,
  SYSTEM_STRATEG,
  TYPES_APPORT,
  normaliserIntention,
  schemaSortieStrateg,
  normaliserSousIntention,
} from "./strateg-brief";
import { GABARITS, TYPES_SECTION } from "./structure-hn";
import { ORIGINES_QUESTION } from "../../equipe/brief";
import {
  INTENTIONS_BESOIN,
  PROFILS_BESOIN,
  SOURCES_BESOIN,
  SYSTEM_CHERCHEUR,
  schemaSortieChercheur,
} from "./chercheur-besoins";
import { CONFIANCES_FAIT, SYSTEM_COLLECTEUR, schemaSortieCollecteur } from "./collecteur-faits";
import {
  SECTIONS_SPECIALES,
  SYSTEM_EXPERT,
  VERDICTS_EXPERT,
  schemaSortieExpert,
} from "./expert-critique";
import {
  SECTIONS_SPECIALES_VERIF,
  SYSTEM_VERIFICATEUR,
  VERDICTS_AFFIRMATION,
  schemaSortieVerificateur,
} from "./verificateur-faits";

describe("normaliserIntention (fonction pure)", () => {
  it.each([
    ["informationnelle", "informational"],
    ["Informationnelle", "informational"],
    ["informationnel", "informational"],
    ["information", "informational"],
    ["transactionnelle", "transactional"],
    ["transactionnel", "transactional"],
    ["navigationnelle", "navigational"],
    ["navigationnel", "navigational"],
    ["locale", "local"],
    ["local", "local"],
    ["investigation commerciale", "commercial_investigation"],
    ["Investigation-Commerciale", "commercial_investigation"],
    ["commercial investigation", "commercial_investigation"],
    ["commercial-investigation", "commercial_investigation"],
    ["commercial_investigation", "commercial_investigation"],
    ["informational", "informational"],
  ])("%s → %s", (entree, attendu) => {
    expect(normaliserIntention(entree)).toBe(attendu);
  });
  it("laisse une valeur inconnue telle quelle (donc refusée) et les non-chaînes", () => {
    expect(normaliserIntention("fantaisiste")).toBe("fantaisiste");
    expect(normaliserIntention("commerciale")).toBe("commerciale");
    expect(normaliserIntention("Commercial")).toBe("Commercial");
    expect(normaliserIntention(3)).toBe(3);
    expect(normaliserSousIntention("Décision")).toBe("decision");
    expect(normaliserSousIntention("autre")).toBe("autre");
  });
});

describe("consignes : chaque valeur admise est citée", () => {
  const cite = (systeme: string, valeurs: ReadonlyArray<string>) => {
    for (const v of valeurs) expect(systeme, `valeur manquante : ${v}`).toContain(v);
  };
  it("strateg", () => {
    cite(SYSTEM_STRATEG, [
      ...INTENTIONS_RECHERCHE,
      ...BESOINS_SOUS_INTENTION,
      ...GABARITS,
      ...PROFILS_BESOIN,
      ...ORIGINES_QUESTION,
      ...TYPES_SECTION,
      ...TYPES_APPORT,
      ...APPELS_ACTION,
    ]);
  });
  it("chercheur-besoins", () => {
    cite(SYSTEM_CHERCHEUR, [...SOURCES_BESOIN, ...INTENTIONS_BESOIN, ...PROFILS_BESOIN]);
  });
  it("collecteur-faits", () => cite(SYSTEM_COLLECTEUR, CONFIANCES_FAIT));
  it("expert-critique", () => cite(SYSTEM_EXPERT, [...VERDICTS_EXPERT, ...SECTIONS_SPECIALES]));
  it("verificateur-faits", () =>
    cite(SYSTEM_VERIFICATEUR, [...VERDICTS_AFFIRMATION, ...SECTIONS_SPECIALES_VERIF]));
  // redacteur, editeur-forme, texte-alternatif : aucune liste fermée (z.enum) dans leur schéma.
});

describe("lireJsonAvecUneCorrection", () => {
  const schema = z.object({ a: z.number() }).strict();
  const repFautive = { texte: '{"a":"x"}', coutUsd: 0.1 };

  it("sortie valide : aucun appel de correction", async () => {
    const appel: AppelModele = vi.fn(async () => ({ texte: "", coutUsd: 0 }));
    const r = await lireJsonAvecUneCorrection(
      appel,
      new CompteurCout(),
      "redacteur",
      { texte: '{"a":1}', coutUsd: 0 },
      schema,
      9000,
    );
    expect(r).toEqual({ ok: true, valeur: { a: 1 } });
    expect(appel).not.toHaveBeenCalled();
  });

  it("correction réussie au 2e appel : ok, coût compté, sans outil", async () => {
    const appel = vi.fn<AppelModele>(async () => ({ texte: '{"a":2}', coutUsd: 0.05 }));
    const compteur = new CompteurCout();
    const r = await lireJsonAvecUneCorrection(
      appel,
      compteur,
      "redacteur",
      repFautive,
      schema,
      9000,
    );
    expect(r).toMatchObject({ ok: true, valeur: { a: 2 } });
    expect(appel).toHaveBeenCalledTimes(1);
    const req = appel.mock.calls[0]![0];
    expect(req.role).toBe("redacteur");
    expect(req.outils).toBeUndefined();
    expect(req.maxRecherches).toBeUndefined();
    expect(req.user).toContain("JSON hors schéma");
    expect(req.user).toContain('{"a":"x"}');
    expect(req.maxTokens).toBe(9000);
    expect(compteur.parRole.redacteur).toBeCloseTo(0.05);
  });

  it("correction en échec : même raison d'abandon, un seul appel de plus", async () => {
    const appel = vi.fn<AppelModele>(async () => ({ texte: "toujours pas", coutUsd: 0.05 }));
    const r = await lireJsonAvecUneCorrection(
      appel,
      new CompteurCout(),
      "redacteur",
      repFautive,
      schema,
      9000,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.raison).toMatch(/^JSON hors schéma/);
    expect(appel).toHaveBeenCalledTimes(1);
  });

  it("plafond atteint : aucun appel de correction, même abandon", async () => {
    const appel = vi.fn<AppelModele>(async () => ({ texte: '{"a":2}', coutUsd: 0 }));
    const compteur = new CompteurCout();
    compteur.ajouter("redacteur", PLAFOND_ROLE_USD.redacteur - 0.001);
    const r = await lireJsonAvecUneCorrection(
      appel,
      compteur,
      "redacteur",
      repFautive,
      schema,
      9000,
    );
    expect(r.ok).toBe(false);
    expect(appel).not.toHaveBeenCalled();
  });

  it("erreur API pendant la correction : la lecture d'origine est rendue", async () => {
    const appel: AppelModele = vi.fn(async () => {
      throw new Error("529 overloaded");
    });
    const r = await lireJsonAvecUneCorrection(
      appel,
      new CompteurCout(),
      "redacteur",
      repFautive,
      schema,
      9000,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.raison).toMatch(/^JSON hors schéma/);
    expect(appel).toHaveBeenCalledTimes(1);
  });

  it("annulation du job pendant la correction : relancée telle quelle", async () => {
    const annulation = Object.assign(new Error("annulé"), { name: "JobAnnuleError" });
    const appel: AppelModele = vi.fn(async () => {
      throw annulation;
    });
    await expect(
      lireJsonAvecUneCorrection(appel, new CompteurCout(), "redacteur", repFautive, schema, 9000),
    ).rejects.toBe(annulation);
  });

  it("réponse sans objet JSON : aucune correction payée", async () => {
    const appel = vi.fn<AppelModele>(async () => ({ texte: '{"a":2}', coutUsd: 0.05 }));
    const r = await lireJsonAvecUneCorrection(
      appel,
      new CompteurCout(),
      "redacteur",
      { texte: "", coutUsd: 0.1 },
      schema,
      9000,
    );
    expect(r.ok).toBe(false);
    expect(appel).not.toHaveBeenCalled();
  });

  it("la raison transmise liste jusqu'à 30 erreurs, bornée à 1 500 caractères", async () => {
    const large = z.object(
      Object.fromEntries(Array.from({ length: 34 }, (_, i) => [`c${i}`, z.number()])),
    );
    const appel = vi.fn<AppelModele>(async () => ({ texte: "x", coutUsd: 0 }));
    await lireJsonAvecUneCorrection(
      appel,
      new CompteurCout(),
      "redacteur",
      { texte: "{}", coutUsd: 0 },
      large,
      9000,
    );
    const user = appel.mock.calls[0]![0].user;
    expect(user).toContain("c29 ");
    expect(user).not.toContain("c30 ");
    const raison = /source="erreur">\n([\s\S]*?)\n<\/donnees/.exec(user)![1]!;
    expect(raison.length).toBeLessThanOrEqual(1500);
  });
});

describe("normalisation des listes fermées", () => {
  it("formeNormalisee et normaliserSurListe", () => {
    expect(formeNormalisee("À_Retirer")).toBe("a retirer");
    expect(normaliserSurListe("Réécrire", ["reecrire"])).toBe("reecrire");
    expect(normaliserSurListe("inconnu", ["reecrire"])).toBe("inconnu");
    expect(normaliserSurListe(4, ["reecrire"])).toBe(4);
    expect(listeFermee(["a_b"] as const).safeParse("A-B").success).toBe(true);
    expect(listeFermee(["a_b"] as const).safeParse("zz").success).toBe(false);
  });
  it("normaliserSection : « 2 » devient 2, spéciales normalisées", () => {
    expect(normaliserSection("2", SECTIONS_SPECIALES)).toBe(2);
    expect(normaliserSection("Direct Answer", SECTIONS_SPECIALES)).toBe("directAnswer");
    expect(normaliserSection("autre", SECTIONS_SPECIALES)).toBe("autre");
  });
});

const variante = (v: string) => v.toUpperCase().replace(/E/g, "É").replace(/_/g, "-");

function accepteChaque(
  parse: (valeur: string) => unknown,
  valeurs: ReadonlyArray<string>,
  lire: (r: unknown) => unknown,
) {
  for (const v of valeurs) {
    expect(lire(parse(v)), v).toBe(v);
    expect(lire(parse(variante(v))), variante(v)).toBe(v);
  }
  expect(() => parse("valeur-inconnue")).toThrow();
}

describe("schémas réels : valeurs admises, variantes normalisées, inconnues refusées", () => {
  it("chercheur : source, intention, profil", () => {
    const besoin = (o: Record<string, unknown>) =>
      schemaSortieChercheur.parse({
        besoins: [
          {
            question: "q",
            source: "manuel",
            sourceRef: "r",
            intention: "decision",
            profil: "tpe",
            force: 3,
            ...o,
          },
        ],
      }).besoins[0]!;
    accepteChaque(
      (v) => besoin({ source: v }),
      SOURCES_BESOIN,
      (r) => (r as { source: string }).source,
    );
    accepteChaque(
      (v) => besoin({ intention: v }),
      INTENTIONS_BESOIN,
      (r) => (r as { intention: string }).intention,
    );
    accepteChaque(
      (v) => besoin({ profil: v }),
      PROFILS_BESOIN,
      (r) => (r as { profil: string }).profil,
    );
    expect(besoin({ intention: "Décision" }).intention).toBe("decision");
  });
  it("collecteur : confiance", () => {
    const fait = (confiance: string) =>
      schemaSortieCollecteur.parse({
        faits: [{ enonce: "e", extrait: "x", url: "https://a.fr", confiance }],
      }).faits[0]!;
    accepteChaque(fait, CONFIANCES_FAIT, (r) => (r as { confiance: string }).confiance);
    expect(fait("HAUTE").confiance).toBe("haute");
  });
  it("expert : verdict et section", () => {
    const sortie = (verdict: string, section: unknown = 0) =>
      schemaSortieExpert.parse({
        verdict,
        notes: { q1: 3, q2: 3, q3: 3, q4: 3, q5: 3, q6: 3 },
        corrections: [{ section, probleme: "p", attendu: "a" }],
      });
    accepteChaque(
      (v) => sortie(v),
      VERDICTS_EXPERT,
      (r) => (r as { verdict: string }).verdict,
    );
    expect(sortie("Réécrire").verdict).toBe("reecrire");
    expect(sortie("ok", "2").corrections[0]!.section).toBe(2);
    expect(sortie("ok", "Direct-Answer").corrections[0]!.section).toBe("directAnswer");
    expect(() => sortie("ok", "inconnue")).toThrow();
  });
  it("vérificateur : verdict et section", () => {
    const sortie = (verdict: string, section: unknown = 0) =>
      schemaSortieVerificateur.parse({ affirmations: [{ affirmation: "a", section, verdict }] })
        .affirmations[0]!;
    accepteChaque(
      (v) => sortie(v),
      VERDICTS_AFFIRMATION,
      (r) => (r as { verdict: string }).verdict,
    );
    expect(sortie("À_retirer").verdict).toBe("a_retirer");
    expect(sortie("À nuancer").verdict).toBe("a_nuancer");
    expect(sortie("confirme", "2").section).toBe(2);
    expect(sortie("confirme", "FAQ").section).toBe("faq");
    expect(() => sortie("confirme", "inconnue")).toThrow();
  });
  it("strateg : listes fermées et null sur les champs facultatifs", () => {
    const base = { verdict: "brief" };
    const lire = (o: Record<string, unknown>) => schemaSortieStrateg.parse({ ...base, ...o });
    accepteChaque(
      (v) => lire({ gabaritCible: v }),
      GABARITS,
      (r) => (r as { gabaritCible: string }).gabaritCible,
    );
    accepteChaque(
      (v) => lire({ appelAction: v }),
      APPELS_ACTION,
      (r) => (r as { appelAction: string }).appelAction,
    );
    accepteChaque(
      (v) => lire({ lecteur: { profil: v, metier: "m" } }),
      PROFILS_BESOIN,
      (r) => (r as { lecteur: { profil: string } }).lecteur.profil,
    );
    accepteChaque(
      (v) => lire({ questions: [{ question: "q", origine: v, reference: "r" }] }),
      ORIGINES_QUESTION,
      (r) => (r as { questions: { origine: string }[] }).questions[0]!.origine,
    );
    accepteChaque(
      (v) => lire({ planHn: [{ type: v, intitule: "i", question: null, blocAttendu: null }] }),
      TYPES_SECTION,
      (r) => (r as { planHn: { type: string }[] }).planHn[0]!.type,
    );
    accepteChaque(
      (v) => lire({ apportsReserves: [{ type: v, description: "d" }] }),
      TYPES_APPORT,
      (r) => (r as { apportsReserves: { type: string }[] }).apportsReserves[0]!.type,
    );
    accepteChaque(
      (v) => lire({ intention: v }),
      INTENTIONS_RECHERCHE,
      (r) => (r as { intention: string }).intention,
    );
    accepteChaque(
      (v) => lire({ sousIntention: v }),
      BESOINS_SOUS_INTENTION,
      (r) => (r as { sousIntention: string }).sousIntention,
    );
    expect(lire({ intention: "informationnelle" }).intention).toBe("informational");
    expect(() => lire({ intention: "commerciale" })).toThrow();
    expect(() => lire({ intention: "commercial" })).toThrow();
    expect(lire({ intention: "investigation commerciale" }).intention).toBe(
      "commercial_investigation",
    );
    const avecNull = lire({
      raison: null,
      intention: null,
      h1: null,
      appelAction: null,
      questions: null,
      lecteur: null,
    });
    expect(avecNull.raison).toBeUndefined();
    expect(avecNull.intention).toBeUndefined();
    expect(avecNull.questions).toBeUndefined();
  });
});
