/**
 * Corps d'un démenti destiné au CRM : contenu à l'octet, refus, classement des réponses, délai.
 */

import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  construireCorpsDementi,
  delaiDementiDepasse,
  lireReponseDementi,
  type EntreeDementi,
} from "../corps-dementi";

const APPORTEUR = "1a2b3c4d-0000-4000-8000-00000000abcd";
const PRESENTATION = "9f8e7d6c-1111-4111-9111-11111111ef01";
const LE = new Date("2026-12-23T12:00:00.987Z");

const ENTREE: EntreeDementi = {
  apporteurId: APPORTEUR,
  presentationId: PRESENTATION,
  dementiPar: "entreprise",
  emisLe: LE,
};

const TEXTE = `{"apporteur_ref":"site:apporteur:${APPORTEUR}","declaration_ref":"site:presentation:${PRESENTATION}","dementi_par":"entreprise","emis_le":"2026-12-23T12:00:00Z"}`;

function construit(entree: EntreeDementi) {
  const r = construireCorpsDementi(entree);
  if (!r.ok) throw new Error(r.raison);
  return r;
}

describe("construireCorpsDementi", () => {
  it("écrit les 4 champs attendus, dans l'ordre, sans millisecondes", () => {
    const r = construit(ENTREE);
    expect(r.texte).toBe(TEXTE);
    expect(Object.keys(r.corps)).toEqual([
      "apporteur_ref",
      "declaration_ref",
      "dementi_par",
      "emis_le",
    ]);
    expect(JSON.stringify(r.corps)).toBe(r.texte);
  });

  it("la clé porte la présentation et l'empreinte du texte exact", () => {
    const empreinte = createHash("sha256").update(TEXTE, "utf8").digest("hex").slice(0, 32);
    expect(construit(ENTREE).cle).toBe(`site-rdm:${PRESENTATION}:${empreinte}`);
  });

  it("deux appels rendent le même texte et la même clé", () => {
    const a = construit(ENTREE);
    const b = construit({ ...ENTREE, emisLe: new Date(LE) });
    expect(b.texte).toBe(a.texte);
    expect(b.cle).toBe(a.cle);
  });

  it("n'emporte aucun champ de l'entrée en trop", () => {
    const enTrop = { ...ENTREE, note: "texte libre", email: "a@exemple.fr" };
    expect(construit(enTrop).texte).toBe(TEXTE);
  });

  it("met les uuid en minuscules", () => {
    const r = construit({
      ...ENTREE,
      apporteurId: APPORTEUR.toUpperCase(),
      presentationId: PRESENTATION.toUpperCase(),
    });
    expect(r.texte).toBe(TEXTE);
    expect(r.cle).toBe(construit(ENTREE).cle);
  });

  it("un changement d'auteur change la clé", () => {
    const autre = construit({ ...ENTREE, dementiPar: "personne" });
    expect(autre.corps.dementi_par).toBe("personne");
    expect(autre.cle).not.toBe(construit(ENTREE).cle);
  });

  it.each([
    ["vide", ""],
    ["texte", "abc"],
    ["avec préfixe", `x${APPORTEUR}`],
    ["avec suffixe", `${APPORTEUR} `],
    ["sans tirets", APPORTEUR.replaceAll("-", "")],
    ["hors hexadécimal", APPORTEUR.replace("a", "g")],
    ["tableau", [APPORTEUR]],
    ["absent", undefined],
  ])("refuse un uuid invalide (%s)", (_nom, valeur) => {
    const v = valeur as string;
    expect(construireCorpsDementi({ ...ENTREE, apporteurId: v })).toEqual({
      ok: false,
      raison: "apporteur_invalide",
    });
    expect(construireCorpsDementi({ ...ENTREE, presentationId: v })).toEqual({
      ok: false,
      raison: "presentation_invalide",
    });
  });

  it.each(["", "apporteur", "Entreprise", undefined])("refuse l'auteur %s", (valeur) => {
    const entree = { ...ENTREE, dementiPar: valeur as EntreeDementi["dementiPar"] };
    expect(construireCorpsDementi(entree)).toEqual({ ok: false, raison: "auteur_invalide" });
  });

  it.each([
    ["illisible", new Date("pas une date")],
    ["année à 6 chiffres", new Date("+010000-01-01T00:00:00Z")],
    ["chaîne", "2026-12-23T12:00:00Z"],
  ])("refuse une date invalide (%s)", (_nom, valeur) => {
    expect(construireCorpsDementi({ ...ENTREE, emisLe: valeur as Date })).toEqual({
      ok: false,
      raison: "date_invalide",
    });
  });
});

describe("lireReponseDementi", () => {
  const json = (v: unknown) => JSON.stringify(v);

  it.each([
    [200, json({ ok: true, resultat: "presentation_dementie" }), "acquitte"],
    [200, json({ ok: true, resultat: "deja_dementie" }), "acquitte"],
    [200, json({ ok: true, resultat: "autre" }), "inattendu"],
    [200, json({ ok: true }), "inattendu"],
    [200, "null", "inattendu"],
    [200, "<html>", "inattendu"],
    [200, "", "inattendu"],
    [200, null, "inattendu"],
    [200, undefined, "inattendu"],
    [409, json({ erreur: "declaration_inconnue" }), "fige"],
    [409, null, "fige"],
    [422, json({ erreur: "declaration_inconnue" }), "attendre_24h"],
    [422, json({ erreur: "apporteur_inconnu" }), "attendre_24h"],
    [422, json({ erreur: "apporteur_inactif" }), "attendre_24h"],
    [409, json({ erreur: "apporteur_inactif" }), "fige"],
    [422, json({ erreur: "Declaration_Inconnue" }), "fige"],
    [422, json({ erreur: "APPORTEUR_INCONNU" }), "fige"],
    [422, json({ erreur: "Apporteur_Inactif" }), "fige"],
    [422, json({ error: "apporteur_inconnu" }), "fige"],
    [422, json({ error: "apporteur_inactif" }), "fige"],
    [422, json({}), "fige"],
    [422, json({ erreur: ["apporteur_inactif"] }), "fige"],
    [422, json({ erreur: "autre" }), "fige"],
    [422, json({ message: "declaration_inconnue" }), "fige"],
    [422, json({ error: "declaration_inconnue" }), "fige"],
    [422, "declaration_inconnue", "fige"],
    [422, "null", "fige"],
    [422, null, "fige"],
    [401, null, "arret_du_passage"],
    [404, json({ erreur: "declaration_inconnue" }), "arret_du_passage"],
    [429, null, "arret_du_passage"],
    [500, null, "arret_du_passage"],
    [503, json({ resultat: "deja_dementie" }), "arret_du_passage"],
    [201, json({ resultat: "presentation_dementie" }), "arret_du_passage"],
    [302, null, "arret_du_passage"],
    [400, null, "arret_du_passage"],
  ] as const)("%i %s → %s", (statut, corps, attendu) => {
    expect(lireReponseDementi(statut, corps)).toBe(attendu);
  });
});

describe("delaiDementiDepasse", () => {
  const apres = (ms: number) => new Date(LE.getTime() + ms);
  const QUATORZE_JOURS = 14 * 24 * 60 * 60 * 1000;

  it("faux jusqu'à 14 jours compris, vrai ensuite", () => {
    expect(delaiDementiDepasse(LE, LE)).toBe(false);
    expect(delaiDementiDepasse(LE, apres(QUATORZE_JOURS - 1))).toBe(false);
    expect(delaiDementiDepasse(LE, apres(QUATORZE_JOURS))).toBe(false);
    expect(delaiDementiDepasse(LE, apres(QUATORZE_JOURS + 1))).toBe(true);
  });
});
