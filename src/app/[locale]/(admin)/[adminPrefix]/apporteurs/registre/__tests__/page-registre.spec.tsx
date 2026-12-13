// Lot 9 : contrôle du registre. Lecture seule ; lien vers la fiche de chaque apporteur.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin" }),
}));
const piece = vi.hoisted(() => ({ date: null as Date | null }));
vi.mock("@/features/apporteurs-reseau/controle-registre", () => ({
  justificatifImmatriculationConforme: async () => piece.date,
  libelleValideSurJustificatif: () => "Validé sur justificatif (05/12/2026)",
  listerRegistreEnDefaut: async () => [
    {
      apporteurId: "aaaaaaaa-1111-4111-8111-111111111111",
      etat: "fermee",
      etatDepuis: new Date("2026-11-01T10:00:00Z"),
      consecutifs: 2,
      alerteeAt: null,
    },
    {
      apporteurId: "bbbbbbbb-2222-4222-8222-222222222222",
      etat: "introuvable",
      etatDepuis: new Date("2026-11-01T10:00:00Z"),
      consecutifs: 3,
      alerteeAt: null,
    },
  ],
}));

import Page from "../page";

describe("Contrôle du registre", () => {
  it("lie chaque ligne à la fiche de l'apporteur et traduit l'état", async () => {
    const el = await Page({ params: Promise.resolve({ adminPrefix: "x" }) });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("/fr/x/apporteurs/aaaaaaaa-1111-4111-8111-111111111111");
    expect(html).toContain("Fermée au registre");
    expect(html).toContain("2 contrôles");
  });

  it("introuvable sans justificatif conforme : texte actuel", async () => {
    piece.date = null;
    const el = await Page({ params: Promise.resolve({ adminPrefix: "x" }) });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("Introuvable au registre");
    expect(html).not.toContain("Validé sur justificatif");
  });

  it("introuvable avec justificatif conforme : « Validé sur justificatif »", async () => {
    piece.date = new Date("2026-12-05T10:00:00Z");
    const el = await Page({ params: Promise.resolve({ adminPrefix: "x" }) });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("Validé sur justificatif (05/12/2026)");
    expect(html).not.toContain("Introuvable au registre");
  });
});
