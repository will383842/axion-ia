/** C27bis : synonymes d'intention, valeurs admises citées dans chaque consigne, une correction JSON. */
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  CompteurCout,
  PLAFOND_ROLE_USD,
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
  normaliserSousIntention,
} from "./strateg-brief";
import { GABARITS, TYPES_SECTION } from "./structure-hn";
import { ORIGINES_QUESTION } from "../../equipe/brief";
import {
  INTENTIONS_BESOIN,
  PROFILS_BESOIN,
  SOURCES_BESOIN,
  SYSTEM_CHERCHEUR,
} from "./chercheur-besoins";
import { CONFIANCES_FAIT, SYSTEM_COLLECTEUR } from "./collecteur-faits";
import { SECTIONS_SPECIALES, SYSTEM_EXPERT, VERDICTS_EXPERT } from "./expert-critique";
import {
  SECTIONS_SPECIALES_VERIF,
  SYSTEM_VERIFICATEUR,
  VERDICTS_AFFIRMATION,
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
    ["commerciale", "commercial_investigation"],
    ["commercial investigation", "commercial_investigation"],
    ["commercial-investigation", "commercial_investigation"],
    ["commercial_investigation", "commercial_investigation"],
    ["informational", "informational"],
  ])("%s → %s", (entree, attendu) => {
    expect(normaliserIntention(entree)).toBe(attendu);
  });
  it("laisse une valeur inconnue telle quelle (donc refusée) et les non-chaînes", () => {
    expect(normaliserIntention("fantaisiste")).toBe("fantaisiste");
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
    );
    expect(r).toEqual({ ok: true, valeur: { a: 1 } });
    expect(appel).not.toHaveBeenCalled();
  });

  it("correction réussie au 2e appel : ok, coût compté, sans outil", async () => {
    const appel = vi.fn<AppelModele>(async () => ({ texte: '{"a":2}', coutUsd: 0.05 }));
    const compteur = new CompteurCout();
    const r = await lireJsonAvecUneCorrection(appel, compteur, "redacteur", repFautive, schema);
    expect(r).toEqual({ ok: true, valeur: { a: 2 } });
    expect(appel).toHaveBeenCalledTimes(1);
    const req = appel.mock.calls[0]![0];
    expect(req.role).toBe("redacteur");
    expect(req.outils).toBeUndefined();
    expect(req.maxRecherches).toBeUndefined();
    expect(req.user).toContain("JSON hors schéma");
    expect(req.user).toContain('{"a":"x"}');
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
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.raison).toMatch(/^JSON hors schéma/);
    expect(appel).toHaveBeenCalledTimes(1);
  });

  it("plafond atteint : aucun appel de correction, même abandon", async () => {
    const appel = vi.fn<AppelModele>(async () => ({ texte: '{"a":2}', coutUsd: 0 }));
    const compteur = new CompteurCout();
    compteur.ajouter("redacteur", PLAFOND_ROLE_USD.redacteur - 0.001);
    const r = await lireJsonAvecUneCorrection(appel, compteur, "redacteur", repFautive, schema);
    expect(r.ok).toBe(false);
    expect(appel).not.toHaveBeenCalled();
  });
});
