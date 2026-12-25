// @vitest-environment node
// Fiche L1 : le libellé vient du catalogue ou d'une table fermée, jamais de la saisie.
import { describe, expect, it } from "vitest";

import { getFormationsV2 } from "../../../content/formations/catalog-v2";
import { libelleDemande } from "../libelle-demande";

describe("libelleDemande", () => {
  it("s'importe et répond en environnement node, sans Next, Prisma ni `@/env`", () => {
    expect(typeof window).toBe("undefined");
    const f = getFormationsV2()[0]!;
    expect(libelleDemande("formation", f.slugFr, "fr")).toBe(f.titreFr);
  });

  it("mise en place : les neuf sous-types des pages, en fr et en en", () => {
    for (const s of [
      "agents",
      "chatbot",
      "crm-erp",
      "documents",
      "ia-custom",
      "integrations",
      "no-code",
      "processus",
      "structuration",
    ]) {
      expect(libelleDemande("implementation", s, "fr")).toBeTruthy();
      expect(libelleDemande("implementation", s, "en")).toBeTruthy();
    }
  });

  it("no-code : le libellé parle de l'IA dans les scénarios, pas d'une liste d'outils", () => {
    expect(libelleDemande("implementation", "no-code", "fr")).toBe(
      "L'IA dans vos scénarios Make, Zapier, n8n",
    );
    expect(libelleDemande("implementation", "no-code", "en")).toBe("AI in your no-code tools");
  });

  it("rend null pour tout le reste, sans jamais recopier la saisie", () => {
    for (const [type, sub] of [
      ["formation", "<b>x</b>"],
      ["implementation", "Gagnez 10 000 €"],
      ["implementation", "toString"],
      ["implementation", "__proto__"],
      ["formation", "journee-dirigeant"],
      ["un_a_un", "journee-dirigeant"],
      ["audit", "agents"],
      ["formation", undefined],
      ["formation", 12],
    ] as const) {
      expect(libelleDemande(type, sub, "fr"), `${type} ${String(sub)}`).toBeNull();
    }
  });
});
