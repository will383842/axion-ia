/**
 * « Demander les pièces » : le lien vers le journal des e-mails dit « Voir l'e-mail envoyé » pour un
 * envoi réellement parti (`envoyee`), « Voir l'e-mail » pour tout autre état (rejeté, annulé, en
 * attente) : on ne prétend pas qu'un e-mail est parti quand il ne l'est pas. Aucun lien sans la base
 * du journal (rôles non autorisés) ni sans identifiant de journal.
 */

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  apercuDemandePiecesAction: vi.fn(),
  envoyerDemandePiecesAction: vi.fn(),
  jugerPieceAction: vi.fn(),
}));

import { PiecesVerification, type DemandePiecesAffichee } from "../PiecesVerification";

const APP = "33333333-3333-4333-8333-333333333333";
const BASE = "/fr/gestion/emails-envoyes";

function demande(
  etat: NonNullable<DemandePiecesAffichee["suivi"]>["etat"],
  emailLogId: string | null = "log-1",
): DemandePiecesAffichee {
  return {
    lignes: ["Pièce d'identité"],
    suivi: { etat, le: "02/10/2026 à 11:30", emailLogId },
    dejaEnvoyee: false,
  };
}

function rendre(d: DemandePiecesAffichee, base: string | null | undefined) {
  render(
    <PiecesVerification
      apporteurId={APP}
      pieces={[]}
      modifiable
      demande={d}
      {...(base === undefined ? {} : { baseEmailsEnvoyes: base })}
    />,
  );
}

describe("lien vers l'e-mail de la demande de pièces", () => {
  it("envoyee : « Voir l'e-mail envoyé »", () => {
    rendre(demande("envoyee"), BASE);
    const a = screen.getByRole("link", { name: "Voir l'e-mail envoyé" });
    expect(a.getAttribute("href")).toBe(`${BASE}/log-1`);
  });

  it.each(["rejetee", "annulee", "en_attente"] as const)("%s : « Voir l'e-mail »", (etat) => {
    rendre(demande(etat), BASE);
    expect(screen.getByRole("link", { name: "Voir l'e-mail" })).toBeTruthy();
    expect(screen.queryByText("Voir l'e-mail envoyé")).toBeNull();
  });

  it.each(["envoyee", "rejetee", "annulee", "en_attente"] as const)(
    "%s sans baseEmailsEnvoyes : aucun lien",
    (etat) => {
      rendre(demande(etat), undefined);
      expect(screen.queryByRole("link")).toBeNull();
    },
  );

  it("sans identifiant de journal : aucun lien", () => {
    rendre(demande("envoyee", null), BASE);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
