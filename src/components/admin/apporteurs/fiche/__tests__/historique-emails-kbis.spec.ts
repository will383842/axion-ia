/**
 * Un e-mail Kbis automatique apparaît dans l'historique de la fiche : date, objet réel,
 * badge « automatique » et lien « Voir la copie exacte ». Aucune adresse réelle (`.test`).
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HistoriqueEmails } from "@/components/admin/apporteurs/fiche/HistoriqueEmails";
import {
  estEnvoiAutomatique,
  libelleGabaritApporteur,
} from "@/features/apporteurs-reseau/libelle-gabarit";

const ID = "8a1c2f3e-1111-4222-8333-444455556666";
const rendre = (jobId: string | null, objet: string | null = "Votre Kbis, en deux minutes") =>
  renderToStaticMarkup(
    createElement(HistoriqueEmails, {
      base: "/fr/console",
      emails: [
        {
          id: ID,
          template: "apporteur-kbis-a-deposer",
          objet,
          destinataire: "camille@exemple.test",
          piecesJointes: [],
          status: "sent",
          date: new Date("2026-12-02T09:30:00Z"),
          dueAt: null,
          error: null,
          jobId,
        },
      ],
    }),
  );

describe("historique des e-mails — Kbis", () => {
  it("montre date, objet réel, badge automatique et lien vers la copie exacte", () => {
    const html = rendre("apporteur-kbis-abc123");
    expect(html).toContain("2 déc. 2026, 10:30");
    expect(html).toContain("Votre Kbis, en deux minutes");
    expect(html).toContain("automatique");
    expect(html).toContain(`/fr/console/emails-envoyes/${ID}`);
    expect(html).toContain("Voir la copie exacte");
  });

  it("pas de badge pour un envoi manuel", () => {
    expect(rendre("apporteur-lien-espace-1")).not.toContain("automatique");
    expect(rendre(null)).not.toContain("automatique");
  });

  it("sans copie : libellé accentué lisible", () => {
    expect(rendre("apporteur-kbis-x", null)).toContain("Kbis à déposer");
    expect(libelleGabaritApporteur("apporteur-lien-espace")).toBe("Lien espace");
    expect(estEnvoiAutomatique("apporteur-kbis-1")).toBe(true);
    expect(estEnvoiAutomatique("autre")).toBe(false);
  });
});
