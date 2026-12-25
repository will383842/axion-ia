import { describe, expect, it } from "vitest";

import { CODES_MOTIF } from "../../motifs/codes";
import { CODES_CONFORMES, estConforme, estEcart, estEnAttente } from "../conformite";
import { ETATS_ATTENDUS } from "../familles";

describe("conformité d'une adresse de l'inventaire", () => {
  it("chaque état attendu a une entrée (aucun trou si un état est ajouté)", () => {
    expect(Object.keys(CODES_CONFORMES).sort()).toEqual([...ETATS_ATTENDUS].sort());
  });

  it("écart : Google contredit ce qu'on attend", () => {
    expect(estEcart("indexable", "noindex")).toBe(true);
    expect(estEcart("noindex_voulu", "indexe")).toBe(true);
    expect(estEcart("redirection", "introuvable_404")).toBe(true);
  });

  it("indexée malgré robots.txt : un écart, pas une conformité", () => {
    expect(estConforme("indexable", "indexe_bloque_robots")).toBe(false);
    expect(estEcart("indexable", "indexe_bloque_robots")).toBe(true);
  });

  it("jamais inspectée ou à classer : ni conforme ni écart (on ne sait pas)", () => {
    expect(estEcart("indexable", null)).toBe(false);
    expect(estEcart("a_classer", "indexe")).toBe(false);
    expect(estConforme("indexable", null)).toBe(false);
  });

  it("conforme : jamais en écart", () => {
    for (const [etat, codes] of Object.entries(CODES_CONFORMES)) {
      for (const code of codes) {
        expect(estConforme(etat, code)).toBe(true);
        expect(estEcart(etat, code)).toBe(false);
      }
    }
  });

  it("à indexer : pas encore choisie ou lue = attente ; tout autre refus = écart", () => {
    for (const code of ["explore_non_indexe", "detecte_non_indexe", "inconnue_google"]) {
      expect(estEnAttente("indexable", code), code).toBe(true);
      expect(estEcart("indexable", code), code).toBe(false);
    }
    for (const code of [
      "noindex",
      "introuvable_404",
      "soft_404",
      "redirection",
      "robots_txt",
      "erreur_5xx",
      "doublon_canonique_google",
      "indexe_bloque_robots",
      "autre:x",
    ]) {
      expect(estEnAttente("indexable", code), code).toBe(false);
      expect(estEcart("indexable", code), code).toBe(true);
    }
  });

  it("téléchargement : inconnu de Google = voulu ; indexé malgré le blocage, ou exploré = écart", () => {
    expect(estConforme("bloquee_voulue", "inconnue_google")).toBe(true);
    for (const code of ["indexe_bloque_robots", "indexe", "explore_non_indexe"])
      expect(estEcart("bloquee_voulue", code), code).toBe(true);
  });

  it("adresse fermée ou redirigée : Google a lu un contenu (« explorée ») = écart, jamais lue = attente", () => {
    for (const etat of ["redirection", "noindex_voulu", "introuvable_voulue"]) {
      expect(estEcart(etat, "explore_non_indexe"), etat).toBe(true);
      expect(estEnAttente(etat, "inconnue_google"), etat).toBe(true);
    }
  });

  it("Markdown d'une page fermée : 404, ou l'ancien noindex ; l'exception ne vaut que pour sa famille", () => {
    const etat = "introuvable_voulue";
    expect(estEcart(etat, "introuvable_404", "markdown_ferme")).toBe(false);
    expect(estEcart(etat, "noindex", "markdown_ferme")).toBe(false);
    expect(estEcart(etat, "indexe", "markdown_ferme")).toBe(true);
    expect(estEcart(etat, "noindex", "galerie_inconnue")).toBe(true);
    // Markdown d'une page À INDEXER : il doit répondre, une 404 est une panne.
    expect(estEcart("noindex_voulu", "introuvable_404", "markdown")).toBe(true);
  });

  it("page privée : noindex, connexion ou 404 ; page fermée : noindex ou robots.txt ; indexées = écart", () => {
    const n = "noindex_voulu";
    for (const code of ["noindex", "redirection", "introuvable_404", "robots_txt"])
      expect(estEcart(n, code, "page_privee"), code).toBe(false);
    expect(estEcart(n, "robots_txt", "page_fermee")).toBe(false);
    expect(estEcart(n, "introuvable_404", "page_fermee")).toBe(true);
    for (const f of ["page_privee", "page_fermee"])
      for (const code of ["indexe", "indexe_bloque_robots", "erreur_5xx"])
        expect(estEcart(n, code, f), `${f} ${code}`).toBe(true);
  });

  it("rien ne disparaît : chaque réponse de Google est conforme, en attente ou en écart, une seule fois", () => {
    for (const etat of ETATS_ATTENDUS.filter((e) => e !== "a_classer"))
      for (const code of [...CODES_MOTIF, "autre:inconnu"])
        for (const famille of ["markdown_ferme", "page_fermee", "page_privee", "telecharger"]) {
          const vrais = [estConforme, estEnAttente, estEcart].filter((f) => f(etat, code, famille));
          expect(vrais, `${etat} / ${code} / ${famille}`).toHaveLength(1);
        }
  });

  it("état inconnu : pas d'écart inventé", () => {
    expect(estEcart("inconnu", "indexe")).toBe(false);
  });
});
