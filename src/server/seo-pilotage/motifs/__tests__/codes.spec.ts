import { describe, expect, it } from "vitest";
import {
  CODES_MOTIF,
  LIBELLES_MOTIF,
  codeMotif,
  estCodeConnu,
  libelleMotif,
  motifDepuisInspection,
} from "../codes";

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

  it("couvre les 16 codes d'origine et ajoute les 4 nouveaux en fin de liste", () => {
    expect(new Set(PAIRES.map((p) => p[2]))).toEqual(new Set(CODES_MOTIF.slice(0, 16)));
    expect(CODES_MOTIF).toHaveLength(20);
    expect(CODES_MOTIF.slice(16)).toEqual([
      "indexe_bloque_robots",
      "erreur_redirection",
      "indexe_sans_contenu",
      "bloque_outil_suppression",
    ]);
  });

  it.each([
    ["Indexed, though blocked by robots.txt", "indexe_bloque_robots"],
    ["Redirect error", "erreur_redirection"],
    ["Indexed without content", "indexe_sans_contenu"],
    ["Blocked by page removal tool", "bloque_outil_suppression"],
    ["Blocked by robots.txt", "robots_txt"],
  ])("« %s » → %s", (texte, code) => {
    expect(codeMotif(texte)).toBe(code);
    expect(libelleMotif(code)).not.toBe(code);
  });

  it("un code inconnu s'affiche brut, sans planter", () => {
    expect(libelleMotif("code_futur_inconnu")).toBe("code_futur_inconnu");
    expect(estCodeConnu("code_futur_inconnu")).toBe(false);
  });

  it("motifDepuisInspection", () => {
    const m = motifDepuisInspection;
    expect(m({ pageFetchState: "SOFT_404" })).toBe("soft_404");
    expect(m({ pageFetchState: "REDIRECT_ERROR" })).toBe("erreur_redirection");
    expect(m({ pageFetchState: "NOT_FOUND" })).toBe("introuvable_404");
    expect(m({ pageFetchState: "BLOCKED_4XX" })).toBe("erreur_4xx");
    expect(m({ pageFetchState: "ACCESS_DENIED" })).toBe("non_autorisee_401");
    expect(m({ pageFetchState: "ACCESS_FORBIDDEN" })).toBe("acces_interdit_403");
    expect(m({ pageFetchState: "SERVER_ERROR" })).toBe("erreur_5xx");
    expect(m({ pageFetchState: "BLOCKED_ROBOTS_TXT" })).toBe("robots_txt");
    expect(
      m({
        coverageState: "Indexed, though blocked by robots.txt",
        pageFetchState: "BLOCKED_ROBOTS_TXT",
      }),
    ).toBe("indexe_bloque_robots");
    expect(m({ coverageState: "Submitted and indexed", pageFetchState: "SUCCESSFUL" })).toBe(
      "indexe",
    );
    expect(m({ coverageState: "Truc inédit", pageFetchState: "SUCCESSFUL" })).toBe(
      "autre:Truc inédit",
    );
    expect(m({ pageFetchState: "SOFT_404" })).toBe("soft_404");
    // Conflit : le texte de couverture reconnu prime sur pageFetchState.
    expect(m({ coverageState: "Submitted and indexed", pageFetchState: "SOFT_404" })).toBe(
      "indexe",
    );
    expect(m({ coverageState: "Page with redirect", pageFetchState: "NOT_FOUND" })).toBe(
      codeMotif("Page with redirect"),
    );
    // Couverture vide + état absent de la table : rien de décisif, jamais « autre: ».
    for (const etat of ["SUCCESSFUL", "UNSPECIFIED", "INTERNAL_CRAWL_ERROR", "INCONNU_X"]) {
      expect(m({ pageFetchState: etat })).toBeNull();
      expect(m({ coverageState: "", pageFetchState: etat })).toBeNull();
    }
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
