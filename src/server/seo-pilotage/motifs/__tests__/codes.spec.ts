import { describe, expect, it } from "vitest";
import { CODES_MOTIF, LIBELLES_MOTIF, codeMotif, libelleMotif } from "../codes";

// Le libellé ANGLAIS de l'API (`coverageState`) et le libellé FRANÇAIS du CSV donnent le même code.
const PAIRES: ReadonlyArray<[string, string, (typeof CODES_MOTIF)[number]]> = [
  ["Submitted and indexed", "Envoyée et indexée", "indexe"],
  ["Indexed, not submitted in sitemap", "Indexée, mais non envoyée dans le sitemap", "indexe"],
  ["Crawled - currently not indexed", "Explorée, actuellement non indexée", "explore_non_indexe"],
  [
    "Discovered - currently not indexed",
    "Détectée, actuellement non indexée",
    "detecte_non_indexe",
  ],
  ["Excluded by 'noindex' tag", 'Exclue par la balise "noindex"', "noindex"],
  ["Not found (404)", "Introuvable (404)", "introuvable_404"],
  ["Soft 404", "Soft 404", "soft_404"],
  ["Page with redirect", "Page avec redirection", "redirection"],
  ["Blocked by robots.txt", "Bloquée par le fichier robots.txt", "robots_txt"],
  [
    "Alternate page with proper canonical tag",
    "Autre page avec balise canonique correcte",
    "canonique_ok",
  ],
  [
    "Duplicate without user-selected canonical",
    "Doublon : l'utilisateur n'a pas sélectionné de page canonique",
    "doublon_sans_canonique",
  ],
  [
    "Duplicate, Google chose different canonical than user",
    "Doublon : Google a choisi une URL canonique différente de celle de l'utilisateur",
    "doublon_canonique_google",
  ],
  ["Server error (5xx)", "Erreur de serveur (5xx)", "erreur_5xx"],
  ["Blocked due to other 4xx issue", "Bloquée en raison d'un autre problème 4xx", "erreur_4xx"],
  [
    "Blocked due to access forbidden (403)",
    "Bloquée en raison d'une interdiction d'accès (403)",
    "acces_interdit_403",
  ],
  [
    "Blocked due to unauthorized request (401)",
    "Bloquée en raison d'une requête non autorisée (401)",
    "non_autorisee_401",
  ],
  ["URL is unknown to Google", "L'URL est inconnue de Google", "inconnue_google"],
];

describe("codes de motifs", () => {
  it.each(PAIRES)("%s = %s", (en, fr, code) => {
    expect(codeMotif(en)).toBe(code);
    expect(codeMotif(fr)).toBe(code);
  });

  it("couvre les 16 codes du plan", () => {
    expect(new Set(PAIRES.map((p) => p[2]))).toEqual(new Set(CODES_MOTIF));
    expect(CODES_MOTIF).toHaveLength(16);
  });

  it("tolère la casse, les accents et la ponctuation", () => {
    expect(codeMotif("  EXPLOREE – actuellement NON indexee ")).toBe("explore_non_indexe");
  });

  it("un motif inconnu devient autre:<brut tronqué à 100>", () => {
    expect(codeMotif("Un motif que Google invente")).toBe("autre:Un motif que Google invente");
    expect(codeMotif("x".repeat(300))).toBe(`autre:${"x".repeat(100)}`);
  });

  it("libellés : connu → français ; autre → texte brut", () => {
    expect(libelleMotif("introuvable_404")).toBe(LIBELLES_MOTIF.introuvable_404);
    expect(libelleMotif("autre:Truc")).toBe("Truc");
  });
});
