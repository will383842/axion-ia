// Lot 9 : contrôle du registre. Lecture seule ; lien vers la fiche de chaque apporteur.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin" }),
}));
vi.mock("@/features/apporteurs-reseau/controle-registre", () => ({
  listerRegistreEnDefaut: async () => [
    {
      apporteurId: "aaaaaaaa-1111-4111-8111-111111111111",
      etat: "fermee",
      etatDepuis: new Date("2026-11-01T10:00:00Z"),
      consecutifs: 2,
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
});
