// Un modèle modifié dans la console n'introduit jamais d'adresse ni de jeton : `{lien}` place
// le bouton, l'URL ne vit que dans son href (chantier Kbis, PR 5).

import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { renderEmailTemplate } from "@/lib/email/templates";

import { validerModele } from "../modeles-emails";
import { horsOutlook } from "@/lib/email/templates/__tests__/hors-outlook";

const URL_SECRETE = "https://axion-ia.com/apporteur/dossier/abc123/jeton-secret-xyz";

describe("modèle Kbis rendu avec {lien}", () => {
  it("l'adresse et le jeton n'apparaissent qu'une fois dans le HTML : le href du bouton", async () => {
    const r = await renderEmailTemplate("apporteur-kbis-a-deposer" as never, "fr", {
      contactName: "Claire",
      dossierUrl: URL_SECRETE,
      objetLibre: "Claire, un petit Kbis ?",
      texteLibre: "Un Kbis suffit, promis !\n\n{lien}\n\nÀ très vite.",
    });
    expect(r.subject).toBe("Claire, un petit Kbis ?");
    expect(horsOutlook(r.html).split("jeton-secret-xyz").length - 1).toBe(1);
    expect(r.html).toMatch(/href="[^"]*jeton-secret-xyz[^"]*"/);
    expect(r.html).not.toContain("{lien}");
    expect(r.html).toContain("À très vite.");
  });
  it("{lien} au milieu d'une phrase devient « le bouton ci-dessous », sans URL dans le texte", async () => {
    const r = await renderEmailTemplate("apporteur-kbis-a-deposer" as never, "fr", {
      contactName: "Claire",
      dossierUrl: URL_SECRETE,
      texteLibre: "Cliquez sur {lien} pour déposer.",
    });
    expect(r.html).not.toContain("{lien}");
    // Exactement UNE occurrence dans le HTML, et c'est le href du bouton.
    expect(horsOutlook(r.html).split("jeton-secret-xyz").length - 1).toBe(1);
    expect(r.html).toMatch(/href="[^"]*jeton-secret-xyz[^"]*"/);
    expect(r.text.split("jeton-secret-xyz").length - 1).toBeLessThanOrEqual(1);
  });
});

describe("validation : l'adresse est refusée à l'enregistrement", () => {
  it.each([
    "Allez sur https://axion-ia.com/apporteur/x",
    "Voir www.axion-ia.com",
    "axion-ia.com/apporteur/x",
  ])("refuse %s", (texte) => {
    expect(validerModele("apporteur-kbis-a-deposer", { objet: "Salut", texte }).ok).toBe(false);
  });
});
