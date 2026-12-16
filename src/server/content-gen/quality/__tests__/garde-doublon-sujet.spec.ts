import { describe, expect, it } from "vitest";
import {
  detecterDoublonSujet,
  motifEcarteDoublon,
  type ContenuExistant,
} from "../garde-doublon-sujet";

const pub = (titre: string, slug: string): ContenuExistant => ({ titre, slug, source: "publie" });
const file = (titre: string): ContenuExistant => ({ titre, slug: "", source: "en_file" });

describe("garde de doublon d'un sujet imposé", () => {
  it("titre identique : doublon publié, avec motif lisible", () => {
    const d = detecterDoublonSujet({ titre: "Budget IA : le dossier en une page" }, [
      pub("Budget IA : le dossier en une page", "budget-ia"),
    ]);
    expect(d?.code).toBe("doublon_publie");
    expect(d?.regle).toBe("titre_proche");
    expect(d?.detail).toContain("budget-ia");
  });

  it("titre proche à 85 % et plus : doublon", () => {
    const d = detecterDoublonSujet({ titre: "Comment former son équipe à l'IA en PME ?" }, [
      pub("Comment former son équipe à l'IA en PME", "former-equipe-ia"),
    ]);
    expect(d?.regle).toBe("titre_proche");
  });

  it("cannibalisation : mêmes mots significatifs dans un autre ordre", () => {
    const d = detecterDoublonSujet(
      { titre: "Assistant documentaire pour agents publics : tests avant déploiement" },
      [pub("Déploiement : quels tests avant un assistant documentaire pour agents publics", "x")],
    );
    expect(d?.regle).toBe("mots_communs");
    expect(d?.detail).toContain("cannibalisation");
  });

  it("cannibalisation lue aussi sur le slug de l'existant", () => {
    const d = detecterDoublonSujet(
      { titre: "Assistant documentaire pour agents publics : tests avant déploiement" },
      [
        pub(
          "Titre réécrit sans rapport",
          "assistant-documentaire-agents-publics-tests-deploiement",
        ),
      ],
    );
    expect(d?.regle).toBe("mots_communs");
  });

  it("un contenu déjà en file compte, avec son propre code", () => {
    const d = detecterDoublonSujet({ titre: "Budget IA en comité de direction : le dossier" }, [
      file("Budget IA en comité de direction : le dossier"),
    ]);
    expect(d?.code).toBe("doublon_en_file");
    expect(d?.detail).toContain("en file");
  });

  it("mot-clé contenu dans le slug d'un article publié", () => {
    const d = detecterDoublonSujet({ titre: "Titre tout autre", motCle: "former équipe ia" }, [
      pub("Sans rapport", "guide-former-equipe-ia-2026"),
    ]);
    expect(d?.regle).toBe("mot_cle_dans_slug");
  });

  it("un sujet distinct passe, et deux sujets voisins sur d'autres thèmes aussi", () => {
    expect(
      detecterDoublonSujet({ titre: "Quel budget prévoir pour un premier projet d'IA ?" }, [
        pub("Cartographier ses tâches répétitives avant d'automatiser", "cartographier"),
        file("Tester un assistant documentaire avant déploiement"),
      ]),
    ).toBeNull();
  });

  it("titre vide : jamais de doublon (pas de faux positif)", () => {
    expect(detecterDoublonSujet({ titre: "  " }, [pub("", "")])).toBeNull();
  });

  it("le motif écrit sur le job porte le préfixe plan365_ (jamais repris) et reste borné", () => {
    const d = detecterDoublonSujet({ titre: "Même titre exact" }, [pub("Même titre exact", "s")])!;
    const m = motifEcarteDoublon(d, "avant publication");
    expect(m.startsWith("plan365_doublon_publie: avant publication")).toBe(true);
    expect(m.length).toBeLessThanOrEqual(500);
  });
});
