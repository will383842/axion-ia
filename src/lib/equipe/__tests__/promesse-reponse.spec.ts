/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { faqClient } from "../faq-client";
import {
  aideSiretPromesse,
  etapesMiseEnRelation,
  phraseAccroche,
  reponseFaqSuite,
} from "../promesse-reponse";
import { etapesApres, sousTitreEcrireA } from "../ecrire-a";

describe("promesse des 4 heures : une phrase VRAIE", () => {
  it("promesse permise : prévenu(e) + 4 heures ouvrées + avec votre numéro SIRET + relais, aux trois accords", () => {
    for (const [accord, mot] of [
      ["f", "prévenue"],
      ["m", "prévenu"],
      ["n", "prévenu(e)"],
    ] as const) {
      const e = etapesMiseEnRelation("Camille", accord, true);
      expect(e[0].titre).toBe("Vous écrivez à Camille");
      expect(e[1].titre).toBe(
        `Camille est ${mot} et dispose de 4 heures ouvrées pour vous répondre, avec votre numéro SIRET`,
      );
      expect(e[1].texte).toBe("Passé ce délai, Axion-IA.com prend le relais.");
      expect(e[2].titre).toBe(
        "Axion-IA.com étudie le besoin, fait la proposition et réalise le travail",
      );
    }
  });

  it("la visio est une possibilité, plus une étape", () => {
    const e = etapesMiseEnRelation("Camille", "f", true);
    expect(e[0].texte).toContain("Vous pouvez aussi réserver une visio");
    expect(e.map((x) => x.titre).join(" ")).not.toMatch(/visio/);
  });

  it("promesse non permise : aucun délai, aucun « prévenu », aucun SIRET", () => {
    const tout = [
      ...etapesMiseEnRelation("Camille", "f", false).flatMap((x) => [x.titre, x.texte]),
      phraseAccroche("Camille", "f", false),
      sousTitreEcrireA("Camille", "f", false),
      ...etapesApres("Camille", "f", false),
      reponseFaqSuite("Camille", "f", false),
    ].join(" ");
    expect(tout).not.toMatch(/heures|prévenu|SIRET|dispose/);
    expect(aideSiretPromesse("Camille", false)).toBeNull();
  });

  it("aide sous le champ SIRET", () => {
    expect(aideSiretPromesse("Camille", true)).toBe(
      "Avec votre SIRET, Camille peut vous répondre directement.",
    );
  });

  it("la page « Écrire à » dit la même chose que la fiche", () => {
    expect(etapesApres("Léo", "m", true)[1]).toContain(
      "Léo est prévenu et dispose de 4 heures ouvrées pour vous répondre, avec votre numéro SIRET",
    );
    expect(sousTitreEcrireA("Léo", "m", true)).toContain("avec votre numéro SIRET");
  });

  it("la FAQ « Que se passe-t-il après mon message ? » dit la même chose", () => {
    const q = (p: boolean) =>
      faqClient("Camille", "f", { departement: "69" }, p).find((x) => x.id === "faq-client-suite")!;
    expect(q(true).answer).toBe(
      "Camille est prévenue et dispose de 4 heures ouvrées pour vous répondre si vous indiquez votre numéro SIRET. Passé ce délai, Axion-IA.com prend le relais et vous répond.",
    );
    expect(q(false).answer).toBe("Axion-IA.com reçoit votre message et vous répond.");
    // défaut = rien promis
    expect(
      faqClient("Camille", "f", { departement: "69" }).find((x) => x.id === "faq-client-suite")!
        .answer,
    ).not.toMatch(/heures/);
  });
});
