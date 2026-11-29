import { describe, expect, it } from "vitest";

import {
  remplirTexteAvenant2_8,
  TEXTE_AVENANT_2_8,
  type ValeursAvenant2_8,
} from "../texte-avenant-2-8";

const VALEURS: ValeursAvenant2_8 = {
  apporteurPartie: "Camille Durand EI",
  apporteurStatut: "entrepreneur individuel",
  apporteurSiren: "987 654 321",
  apporteurEtablissement: "établissement de Grenoble (SIRET 987 654 321 00012)",
  apporteurRepresentant: ", représentée par Camille Durand",
  versionSignee: "2.6",
  dateContresignature: "5 octobre 2026",
  contratSigneSha256: "a".repeat(64),
  apporteurSignataire: "Camille Durand",
  dateAcceptation: "15 décembre 2026",
  contrat2_8Sha256: "b".repeat(64),
};

describe("remplissage du texte de l'avenant 2.8", () => {
  it("remplit tous les champs et ne laisse ni {{…}} ni [[…]]", () => {
    const texte = remplirTexteAvenant2_8(VALEURS);
    expect(texte).toContain("**Camille Durand EI**, entrepreneur individuel, SIREN 987 654 321");
    expect(texte).toContain("conclu le 5 octobre 2026");
    expect(texte).toContain(`empreinte du texte signé : \`${"a".repeat(64)}\``);
    expect(texte).toContain(
      "**L'Apporteur** — Camille Durand, acceptation électronique du 15 décembre 2026",
    );
    expect(texte).toContain(`(empreinte\n\`${"b".repeat(64)}\`)`);
    expect(texte).not.toContain("{{");
    expect(texte).not.toContain("[[");
  });

  it("rend le passage « établissement » seulement pour un signataire en 2.5 ou avant", () => {
    const en25 = remplirTexteAvenant2_8({ ...VALEURS, versionSignee: "2.5" });
    expect(en25).toContain(
      "- ⚠️ **Moins favorable :** une nouvelle déclaration ne couvre que\n  **l'établissement déclaré**",
    );
    for (const version of ["2.6", "2.8", "2.10"]) {
      const texte = remplirTexteAvenant2_8({ ...VALEURS, versionSignee: version });
      expect(texte).not.toContain("l'établissement déclaré");
      expect(texte).not.toContain("[[");
    }
  });

  it.each<keyof ValeursAvenant2_8>([
    "apporteurPartie",
    "apporteurStatut",
    "apporteurSiren",
    "versionSignee",
    "dateContresignature",
    "contratSigneSha256",
    "apporteurSignataire",
    "dateAcceptation",
    "contrat2_8Sha256",
  ])("refuse une valeur vide pour %s plutôt que de produire un texte troué", (champ) => {
    expect(() => remplirTexteAvenant2_8({ ...VALEURS, [champ]: "" })).toThrow(
      /Champ d'avenant vide/,
    );
  });

  it("accepte l'absence de représentant (entrepreneur individuel)", () => {
    const texte = remplirTexteAvenant2_8({ ...VALEURS, apporteurRepresentant: "" });
    expect(texte).toContain(
      "SIREN 987 654 321, établissement de Grenoble (SIRET 987 654 321 00012),",
    );
    expect(texte).not.toContain("[[");
  });

  it("accepte l'absence d'établissement distinct", () => {
    const texte = remplirTexteAvenant2_8({ ...VALEURS, apporteurEtablissement: "" });
    expect(texte).toContain("SIREN 987 654 321,");
    expect(texte).toContain("représentée par Camille Durand");
    expect(texte).not.toContain("[[");
  });

  it("remplit le modèle qu'on lui donne (le texte stocké), pas seulement le modèle global", () => {
    expect(
      remplirTexteAvenant2_8(
        { ...VALEURS, apporteurPartie: "Camille Durand" },
        "Partie : {{APPORTEUR_PARTIE}}.",
      ),
    ).toBe("Partie : Camille Durand.");
  });

  it("le modèle reste le texte validé, avec ses huit articles et sa signature", () => {
    for (let n = 1; n <= 8; n++) {
      expect(TEXTE_AVENANT_2_8).toContain(`### Article ${n} —`);
    }
    expect(TEXTE_AVENANT_2_8).toContain("**Pour la Société** — M. Williams Jullin, Président");
    expect(TEXTE_AVENANT_2_8).toContain("*Pièces jointes, acceptées avec le présent avenant");
  });
});
