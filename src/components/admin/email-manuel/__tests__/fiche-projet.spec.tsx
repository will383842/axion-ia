// @vitest-environment jsdom
/**
 * E-mail écrit à la main, lot 9 : bouton et historique sur la page d'une prestation. Éteint ou sans
 * le droit : rien, aucune lecture. Le composeur ouvre le brouillon DE cette prestation.
 */
import { readFileSync } from "node:fs";

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const b = vi.hoisted(() => ({
  auth: vi.fn(async () => ({ user: { id: "u1" } })),
  findMany: vi.fn(async () => []),
  ouvrir: vi.fn(async () => ({ ok: false as const, message: "refus" })),
}));
vi.mock("@/auth", () => ({ auth: b.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { emailManuel: { findMany: b.findMany } } }));
vi.mock("@/server/email-manuel/destinataires", () => ({
  resoudreDestinataires: vi.fn(),
}));
vi.mock("@/server/email-manuel/personne", () => ({ empreintesDesPersonnes: vi.fn() }));
// Effacement constaté sur d'autres e-mails : lu sur un vrai Postgres (tests d'intégration).
vi.mock("@/server/email-manuel/information", () => ({ empreintesEffacees: async () => new Set() }));
vi.mock("@/features/email-manuel/actions", () => ({
  ouvrirComposeurAction: b.ouvrir,
  apercuAction: vi.fn(),
  envoyerAction: vi.fn(),
  rejouerAction: vi.fn(),
  annoncerPiecesAction: vi.fn(),
  finaliserPiecesAction: vi.fn(),
  retirerPieceAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { SectionEmailsDuProjet } from "../SectionEmailsManuels";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("EMAIL_MANUEL_ACTIF", "true");
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const monter = async (role = "admin") => {
  const rendu = await SectionEmailsDuProjet({ role, clientId: "c1", projetId: "p1" });
  return rendu === null ? null : render(rendu);
};

describe("page d'une prestation", () => {
  it.each([
    ["admin", ""],
    ["super_admin", "false"],
    ["secretaire", "true"],
  ])("rôle « %s », interrupteur « %s » : rien, aucune lecture", async (role, interrupteur) => {
    vi.stubEnv("EMAIL_MANUEL_ACTIF", interrupteur);
    expect(await monter(role)).toBeNull();
    expect(b.auth).not.toHaveBeenCalled();
    expect(b.findMany).not.toHaveBeenCalled();
  });

  it("allumé : l'historique de CETTE prestation de CE client seulement", async () => {
    await monter();
    expect(screen.getByText(/pour cette prestation\./)).toBeTruthy();
    expect((b.findMany.mock.calls[0] as unknown as [{ where: unknown }])[0].where).toEqual({
      projetId: "p1",
      clientId: "c1",
      statut: { not: "brouillon" },
    });
  });

  it("le bouton ouvre le brouillon du client, rattaché à la prestation", async () => {
    await monter();
    fireEvent.click(screen.getByRole("button", { name: "Écrire un e-mail" }));
    await waitFor(() =>
      expect(b.ouvrir).toHaveBeenCalledWith(
        expect.objectContaining({ entiteType: "Client", entiteId: "c1", projetId: "p1" }),
      ),
    );
  });

  it("la page de la prestation monte la section avec le rôle de la garde", () => {
    const page = readFileSync(
      "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/clients/[id]/projets/[projetId]/page.tsx",
      "utf8",
    );
    expect(page).toContain(
      "<SectionEmailsDuProjet role={acces.role} clientId={id} projetId={projet.id} />",
    );
  });
});
