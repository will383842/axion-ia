import { describe, expect, it } from "vitest";
import {
  CAUSES_GOOGLE,
  CAUSES_INTERNES,
  RECETTES,
  RECETTE_CHUTE_TRAFIC,
  classerCauseGoogle,
  diagnostiquer,
  type EntreeDiagnostic,
} from "..";

const J = (s: string) => new Date(`${s}T00:00:00Z`);
const base = (o: Partial<EntreeDiagnostic>): EntreeDiagnostic => ({
  chemin: "/fr/exemple",
  couverture: null,
  dernierPassageRobot: J("2026-01-10"),
  ...o,
});

describe("classerCauseGoogle", () => {
  it.each([
    ["Crawled - currently not indexed", "explore_non_indexe"],
    ["Détectée, actuellement non indexée", "detecte_non_indexe"],
    ["Duplicate without user-selected canonical", "doublon_sans_canonique"],
    ["Duplicate, Google chose different canonical than user", "canonique_differente"],
    ["Page with redirect", "redirection"],
    ["Not found (404)", "introuvable_404"],
    ["Soft 404", "soft_404"],
    ["Blocked by robots.txt", "bloquee_robots"],
    ["Excluded by 'noindex' tag", "noindex"],
    ["Server error (5xx)", "erreur_serveur"],
    ["URL is unknown to Google", "inconnue_google"],
    ["Blocked due to unauthorized request (401)", "acces_refuse"],
    ["Blocked due to access forbidden (403)", "acces_refuse"],
    ["Blocked due to other 4xx issue", "acces_refuse"],
    ["Quelque chose d'inconnu", "autre"],
  ])("%s → %s", (couverture, attendu) => {
    expect(classerCauseGoogle(base({ couverture }))).toBe(attendu);
  });

  it("page indexée ou sans couverture : aucune cause", () => {
    expect(classerCauseGoogle(base({ couverture: "Submitted and indexed" }))).toBeNull();
    expect(classerCauseGoogle(base({}))).toBeNull();
  });

  it("les états techniques priment sur le texte", () => {
    expect(
      classerCauseGoogle(
        base({ couverture: "Crawled - currently not indexed", pageFetchState: "SOFT_404" }),
      ),
    ).toBe("soft_404");
    expect(
      classerCauseGoogle(base({ couverture: "x", indexingState: "BLOCKED_BY_META_TAG" })),
    ).toBe("noindex");
    expect(classerCauseGoogle(base({ couverture: "x", robotsTxtState: "DISALLOWED" }))).toBe(
      "bloquee_robots",
    );
  });

  it("canonique correcte mais adresses divergentes → canonique différente", () => {
    const e = base({
      couverture: "Alternate page with proper canonical tag",
      canoniqueGoogle: "https://exemple.test/a",
      canoniqueDeclaree: "https://exemple.test/b",
    });
    expect(classerCauseGoogle(e)).toBe("canonique_differente");
  });

  it("canonique correcte et adresses identiques → page normale, aucune cause", () => {
    const e = base({
      couverture: "Alternate page with proper canonical tag",
      canoniqueGoogle: "https://exemple.test/a",
      canoniqueDeclaree: "https://exemple.test/a",
    });
    expect(classerCauseGoogle(e)).toBeNull();
    const d = diagnostiquer(e);
    if (d.etat !== "ok") throw new Error("attendu ok");
    expect(d.causeGoogle).toBeNull();
    expect(d.recettes).toHaveLength(0);
  });

  it.each(["ACCESS_DENIED", "ACCESS_FORBIDDEN", "BLOCKED_4XX"])(
    "état de lecture %s → accès refusé",
    (pageFetchState) => {
      expect(classerCauseGoogle(base({ couverture: "x", pageFetchState }))).toBe("acces_refuse");
    },
  );
});

describe("diagnostiquer", () => {
  it("ignore une inspection antérieure à la dernière correction", () => {
    const d = diagnostiquer(base({ couverture: "Soft 404", derniereCorrection: J("2026-01-11") }));
    expect(d).toEqual({ etat: "ignore", raison: "inspection_anterieure_a_la_correction" });
  });

  it("ignore une inspection sans date quand une correction existe", () => {
    const d = diagnostiquer(
      base({
        couverture: "Soft 404",
        dernierPassageRobot: null,
        derniereCorrection: J("2026-01-01"),
      }),
    );
    expect(d.etat).toBe("ignore");
  });

  it("garde une inspection postérieure à la correction", () => {
    const d = diagnostiquer(base({ couverture: "Soft 404", derniereCorrection: J("2026-01-05") }));
    expect(d.etat).toBe("ok");
  });

  it("ajoute les causes internes constatées, sans rien deviner", () => {
    const d = diagnostiquer(
      base({
        couverture: "Discovered - currently not indexed",
        orpheline: true,
        dansPlanDuSite: false,
        motsDuContenu: 120,
        titreEnDouble: true,
        descriptionEnDouble: true,
      }),
    );
    if (d.etat !== "ok") throw new Error("attendu ok");
    expect(d.causeGoogle).toBe("detecte_non_indexe");
    expect(d.causesInternes).toEqual([
      "page_orpheline",
      "absente_du_plan",
      "contenu_mince",
      "titre_en_double",
      "description_en_double",
    ]);
    expect(d.recettes).toHaveLength(6);
    const vide = diagnostiquer(base({ couverture: "Submitted and indexed" }));
    if (vide.etat !== "ok") throw new Error("attendu ok");
    expect(vide.causeGoogle).toBeNull();
    expect(vide.causesInternes).toEqual([]);
    expect(vide.recettes).toEqual([]);
  });
});

describe("recettes", () => {
  it("chaque cause a une recette de classe A, B ou C avec des étapes", () => {
    for (const c of [...CAUSES_GOOGLE, ...CAUSES_INTERNES]) {
      expect(["A", "B", "C"]).toContain(RECETTES[c].classe);
      expect(RECETTES[c].etapes.length).toBeGreaterThan(0);
    }
  });

  it("la recette « chute de trafic » couvre les trois pistes de Google", () => {
    expect(RECETTE_CHUTE_TRAFIC.pistes.map((p) => p.titre)).toEqual([
      "Saisonnalité",
      "Mise à jour de Google",
      "Apparence dans les résultats",
    ]);
  });
});
