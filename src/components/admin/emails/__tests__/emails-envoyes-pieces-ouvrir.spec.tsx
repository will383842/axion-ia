import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EmailsEnvoyesDeLaFiche } from "@/components/admin/emails/EmailsEnvoyesDeLaFiche";

const email = {
  id: "8a1c2f3e-1111-4222-8333-444455556666",
  template: "apporteur-contrat-signe",
  objet: "Votre contrat",
  destinataire: "camille@exemple.test",
  piecesJointes: ["a.pdf", "b.pdf", "c.pdf"],
  status: "sent" as const,
  date: new Date("2026-12-02T09:30:00Z"),
  dueAt: null,
  error: null,
};
const rendre = (extra: Record<string, unknown>) =>
  renderToStaticMarkup(
    createElement(EmailsEnvoyesDeLaFiche, {
      titre: "Historique",
      emails: [email],
      base: "/fr/console",
      ...extra,
    }),
  );

describe("pièces jointes de l'historique", () => {
  it("avec un résolveur : « Ouvrir », « (non conservée) » et « (accès réservé) »", () => {
    const html = rendre({
      pieceJointe: (nom: string) =>
        nom === "a.pdf"
          ? { etat: "lien", href: "/fr/console/apporteurs/documents/guide" }
          : nom === "b.pdf"
            ? { etat: "non-conservee" }
            : { etat: "reserve" },
    });
    expect(html).toContain("a.pdf");
    expect(html).toContain('href="/fr/console/apporteurs/documents/guide"');
    expect(html).toContain("Ouvrir");
    expect(html).toContain("b.pdf");
    expect(html).toContain("(non conservée)");
    expect(html).toContain("(accès réservé)");
  });

  it("sans résolveur : la liste de noms d'avant, inchangée", () => {
    const html = rendre({});
    expect(html).toContain("a.pdf, b.pdf, c.pdf");
    expect(html).not.toContain("Ouvrir");
    expect(html).not.toContain("non conservée");
  });
});
