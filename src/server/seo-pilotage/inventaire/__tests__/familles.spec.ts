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
  routesIndexables: new Set(["/fr/contact", "/fr/actualites/passee-en-actu"]),
  horsIndex: new Map([
    ["/fr/simulateur", "page_fermee"],
    ["/fr/portail/mon-espace", "page_privee"],
    ["/fr/carrieres/widget", "page_fermee"],
    ["/fr/galerie/audits", "page_redirigee"],
    ["/fr/galerie/jumelle", "page_canonique_ailleurs"],
    ["/fr/galerie/trop-courte", "page_fermee"],
    ["/fr/presse/jamais-publie", "page_eteinte"],
    ["/maintenance", "page_fermee"],
    // Fermée, mais encore annoncée par le plan : contradiction du site, à montrer.
    ["/fr/a-propos", "page_fermee"],
  ]),
  estRedirigee: (p) => ["/fr/galerie/ancien-slug", "/fr"].includes(p),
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
  // La page HTML est au plan : sa version Markdown doit répondre.
  ["https://axion-ia.com/api/markdown/faq/formation-ia-grenoble", "markdown", "noindex_voulu"],
  // L'article a changé de rubrique : sa page est à indexer, sa version Markdown aussi doit répondre.
  ["https://axion-ia.com/api/markdown/blog/passee-en-actu", "markdown", "noindex_voulu"],
  ["https://axion-ia.com/api/markdown/type-inconnu/x", "markdown", "noindex_voulu"],
  ["https://axion-ia.com/api/markdown/faq/x", "markdown_ferme", "introuvable_voulue"],
  ["https://axion-ia.com/fr/simulateur", "page_fermee", "noindex_voulu"],
  ["https://axion-ia.com/fr/carrieres/widget", "page_fermee", "noindex_voulu"],
  ["https://axion-ia.com/maintenance", "page_fermee", "noindex_voulu"],
  ["https://axion-ia.com/fr/portail/mon-espace", "page_privee", "noindex_voulu"],
  ["https://axion-ia.com/fr/galerie/trop-courte", "page_fermee", "noindex_voulu"],
  ["https://axion-ia.com/fr/galerie/audits", "page_redirigee", "redirection"],
  ["https://axion-ia.com/fr/galerie/ancien-slug", "page_redirigee", "redirection"],
  ["https://axion-ia.com/fr/galerie/jumelle", "page_canonique_ailleurs", "canonique_ailleurs"],
  ["https://axion-ia.com/fr/presse/jamais-publie", "page_eteinte", "introuvable_voulue"],
  ["https://axion-ia.com/fr", "au_plan", "indexable"],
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
      "markdown_ferme",
      "markdown",
      "api",
      "en",
      "telecharger",
      "appel_reserver",
      "lien_personnel",
      "fichier_technique",
      "sans_fr",
      "parametre_suivi",
      "au_plan",
      "page_redirigee",
      "page_canonique_ailleurs",
      "page_privee",
      "page_fermee",
      "page_eteinte",
      "espace_ou_service",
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

describe("familles ajoutées : espaces privés et pages de service (adresses inventées)", () => {
  const classer = (url: string) => classerAdresse(normaliserAdresse(url)!, CTX);

  it("noindex voulu, plus « à classer » ni « redirection »", () => {
    for (const [chemin, famille] of [
      ["/fr/espace-client/dossier-invente", "espace_ou_service"],
      ["/fr/portail", "espace_ou_service"],
      ["/fr/desabonnement", "espace_ou_service"],
      ["/questionnaire/jeton-invente", "lien_personnel"],
      ["/apporteur/dossier/x/y", "lien_personnel"],
    ]) {
      expect(classer(`https://axion-ia.com${chemin}`)).toEqual({
        famille,
        etatAttendu: "noindex_voulu",
      });
    }
  });

  it("une adresse voisine hors de ces familles ne bouge pas", () => {
    expect(classer("https://axion-ia.com/fr/portail-invente").famille).toBe("a_classer");
    expect(classer("https://axion-ia.com/apporteur/page-inventee").famille).toBe("sans_fr");
  });
});
