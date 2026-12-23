import { describe, expect, it } from "vitest";
import { normaliserAdresse } from "../adresse";
import { REGLES, classerAdresse, type ContexteFamilles } from "../familles";

const CTX: ContexteFamilles = {
  cheminsDuPlan: new Set([
    "/fr",
    "/fr/a-propos",
    "/fr/faq/formation-ia-grenoble",
    "/fr/carrieres/assistant-ia",
  ]),
  routesIndexables: new Set(["/fr/contact"]),
};
const classer = (brut: string, ctx = CTX) => {
  const n = normaliserAdresse(brut);
  if (!n) throw new Error(`adresse refusée : ${brut}`);
  return classerAdresse(n, ctx);
};

// Un exemple RÉEL par famille (rapport C).
const EXEMPLES: ReadonlyArray<[string, string, string]> = [
  ["https://axion-ia.com/fr/blog/%E9t%E9", "mal_codee", "introuvable_voulue"],
  ["http://axion-ia.com/fr/a-propos", "http_www", "redirection"],
  ["https://www.axion-ia.com/fr", "http_www", "redirection"],
  ["https://axion-ia.com/api/markdown/faq/x", "markdown", "noindex_voulu"],
  ["https://axion-ia.com/api/presse/kit", "api", "bloquee_voulue"],
  ["https://axion-ia.com/en/about", "en", "redirection"],
  ["https://axion-ia.com/fr/galerie/x/telecharger", "telecharger", "bloquee_voulue"],
  ["https://axion-ia.com/fr/appel/reserver?debut=2026-12-10", "appel_reserver", "bloquee_voulue"],
  ["https://axion-ia.com/robots.txt", "fichier_technique", "a_classer"],
  ["https://axion-ia.com/blog/un-article", "sans_fr", "redirection"],
  ["https://axion-ia.com/fr/appel?depuis=entete", "parametre_suivi", "canonique_ailleurs"],
  ["https://axion-ia.com/fr/contact?x=1", "parametre_suivi", "canonique_ailleurs"],
  ["https://axion-ia.com/fr/a-propos", "au_plan", "indexable"],
  ["https://axion-ia.com/fr/faq/formation-ia-grenoble", "au_plan", "indexable"],
  ["https://axion-ia.com/fr/contact", "siteroute_indexable", "indexable"],
  [
    "https://axion-ia.com/fr/faq/formation-ia-bois-colombes-etude-cas-x",
    "faq_track_b",
    "noindex_voulu",
  ],
  ["https://axion-ia.com/fr/implantations/bretagne/quimper", "ville_hors_liste", "noindex_voulu"],
  [
    "https://axion-ia.com/fr/implantations/nouvelle-aquitaine/departement/23",
    "departement_sans_contenu",
    "noindex_voulu",
  ],
  ["https://axion-ia.com/fr/audit/par-ville/quimper", "service_ville", "noindex_voulu"],
  ["https://axion-ia.com/fr/carrieres/charge-subventions", "offre_close", "redirection"],
  ["https://axion-ia.com/fr/galerie/fiche-inconnue", "galerie_inconnue", "introuvable_voulue"],
  [
    "https://axion-ia.com/fr/galerie?module=audits&theme=inconnu",
    "galerie_inconnue",
    "introuvable_voulue",
  ],
  ["https://axion-ia.com/fr/zzz-inconnue", "a_classer", "a_classer"],
];

describe("familles d'adresses", () => {
  it.each(EXEMPLES)("%s → %s / %s", (brut, famille, etat) => {
    expect(classer(brut)).toEqual({ famille, etatAttendu: etat });
  });

  it("l'ordre des règles est figé", () => {
    expect(REGLES.map((r) => r.famille)).toEqual([
      "mal_codee",
      "http_www",
      "markdown",
      "api",
      "en",
      "telecharger",
      "appel_reserver",
      "fichier_technique",
      "sans_fr",
      "parametre_suivi",
      "au_plan",
      "departement_sans_contenu",
      "siteroute_indexable",
      "faq_track_b",
      "ville_hors_liste",
      "service_ville",
      "offre_close",
      "galerie_inconnue",
    ]);
  });

  it("une page du plan reste indexable même si une règle hors plan la décrirait", () => {
    // Une offre au plan n'est PAS « offre_close » ; une FAQ du plan n'est PAS « faq_track_b ».
    expect(classer("https://axion-ia.com/fr/carrieres/assistant-ia").famille).toBe("au_plan");
  });

  it("un contexte vide ne classe jamais une page en indexable", () => {
    const vide: ContexteFamilles = { cheminsDuPlan: new Set(), routesIndexables: new Set() };
    expect(classer("https://axion-ia.com/fr/a-propos", vide).etatAttendu).toBe("a_classer");
  });
});
