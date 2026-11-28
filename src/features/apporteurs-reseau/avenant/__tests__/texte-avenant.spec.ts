import { describe, expect, it } from "vitest";

import { TEXTE_AVENANT_SHA256 } from "../console-texte";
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

  it("refuse une valeur vide plutôt que de produire un texte troué", () => {
    expect(() => remplirTexteAvenant2_8({ ...VALEURS, apporteurPartie: "" })).toThrow(
      /Champ d'avenant vide/,
    );
  });

  it("accepte un établissement et un représentant vides (entrepreneur individuel sans représentant)", () => {
    const texte = remplirTexteAvenant2_8({
      ...VALEURS,
      apporteurEtablissement: "",
      apporteurRepresentant: "",
    });
    expect(texte).toContain("**Camille Durand EI**, entrepreneur individuel, SIREN 987 654 321");
    expect(texte).not.toContain("{{");
    expect(texte).not.toContain("[[");
  });

  it('refuse une valeur non textuelle, même pour un champ facultatif (seul "" est admis)', () => {
    expect(() =>
      remplirTexteAvenant2_8({ ...VALEURS, apporteurSiren: null as unknown as string }),
    ).toThrow(/Champ d'avenant vide/);
    expect(() =>
      remplirTexteAvenant2_8({ ...VALEURS, apporteurEtablissement: null as unknown as string }),
    ).toThrow(/Champ d'avenant vide/);
  });

  it("garde tous les autres champs obligatoires", () => {
    const obligatoires: Array<keyof ValeursAvenant2_8> = [
      "apporteurPartie",
      "apporteurStatut",
      "apporteurSiren",
      "versionSignee",
      "dateContresignature",
      "contratSigneSha256",
      "apporteurSignataire",
      "dateAcceptation",
      "contrat2_8Sha256",
    ];
    for (const champ of obligatoires) {
      expect(() => remplirTexteAvenant2_8({ ...VALEURS, [champ]: "" })).toThrow(
        /Champ d'avenant vide/,
      );
    }
  });

  it("l'empreinte du modèle est figée : aucun caractère ne doit changer", () => {
    // SHA-256 du texte RENDU (les \` du source ne sont que des échappements) : c'est
    // l'empreinte enregistrée avec la proposition, puis vérifiée à l'acceptation.
    expect(TEXTE_AVENANT_SHA256).toBe(
      "4c95404ca561be1a190680cf26b5c6b2bde16656c3b702defa8e020254febd14",
    );
  });

  it("le modèle reste le texte validé, avec ses huit articles et sa signature", () => {
    for (let n = 1; n <= 8; n++) {
      expect(TEXTE_AVENANT_2_8).toContain(`### Article ${n} —`);
    }
    expect(TEXTE_AVENANT_2_8).toContain("**Pour la Société** — M. Williams Jullin, Président");
    expect(TEXTE_AVENANT_2_8).toContain("*Pièces jointes, acceptées avec le présent avenant");
  });
});
