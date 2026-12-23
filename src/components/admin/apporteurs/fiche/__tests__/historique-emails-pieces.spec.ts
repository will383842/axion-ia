import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HistoriqueEmails } from "@/components/admin/apporteurs/fiche/HistoriqueEmails";
import { NOM_CONTRAT_SIGNE } from "@/features/apporteurs-reseau/documents-joints";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const rendre = (peut: boolean) =>
  renderToStaticMarkup(
    createElement(HistoriqueEmails, {
      base: "/fr/console",
      apporteurId: ID,
      peutOuvrirContrat: peut,
      peutOuvrirDocuments: peut,
      emails: [
        {
          id: "8a1c2f3e-1111-4222-8333-444455556666",
          template: "apporteur-contrat-signe",
          objet: "Votre contrat",
          destinataire: "camille@exemple.test",
          piecesJointes: [NOM_CONTRAT_SIGNE, "autre.pdf"],
          status: "sent",
          date: new Date("2026-12-02T09:30:00Z"),
          dueAt: null,
          error: null,
        },
      ],
    }),
  );

describe("historique des e-mails d'un apporteur : pièces jointes", () => {
  it("lien « Ouvrir » vers le contrat, « (non conservée) » pour le reste", () => {
    const html = rendre(true);
    expect(html).toContain(`/fr/console/apporteurs/${ID}/contrat?quel=signe`);
    expect(html).toContain("(non conservée)");
  });
  it("rôle sans accès : aucun lien", () => {
    const html = rendre(false);
    expect(html).not.toContain("/contrat?quel=");
    expect(html).toContain("(accès réservé)");
  });
});
