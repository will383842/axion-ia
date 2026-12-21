// Recette lot 5, D-10 : la personne qui valide un changement de compte voit la FIN (4 caractères) du nouvel IBAN,
// sur la liste (ancienne et nouvelle console) et sur la demande ; jamais l'IBAN entier.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const ID = "11111111-1111-4111-8111-111111111111";
const APP = "22222222-2222-4222-8222-222222222222";
const IBAN_ENTIER = "FR1420041010050500013M02606";

const h = vi.hoisted(() => ({ v10: false }));
const LIGNE = {
  id: ID,
  apporteurId: APP,
  statut: "confirmee",
  fin4: "2606",
  ancienFin4: "0189",
  origine: "espace",
  demandeeAt: new Date("2026-12-01T10:00:00Z"),
  confirmeeAt: new Date("2026-12-02T10:00:00Z"),
  motifRefus: null,
  decidable: true,
};

vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-console-v10", () => ({
  consoleV10Active: () => h.v10,
}));
vi.mock("@/features/apporteurs-reseau/requetes-changements-iban", () => ({
  lireDetailDemande: async () => ({
    demande: LIGNE,
    alertes: [],
    adresseChangeeLe: null,
    accesCoupeApresContestation: false,
  }),
  etatConsole: () => ({ secretAbsent: false, interrupteurAllume: true }),
  listerDemandesConsole: async () => [LIGNE],
}));
vi.mock("@/features/apporteurs-reseau/actions-changement-iban", () => ({
  validerChangementCompteAction: vi.fn(),
  refuserChangementCompteAction: vi.fn(),
}));

import DetailChangementPage from "../[demandeId]/page";
import ChangementsDeComptePage from "../page";

const params = { adminPrefix: "x", demandeId: ID };

describe("fin du nouvel IBAN dans l'écran des changements de compte", () => {
  it("liste (ancienne console) : « compte se terminant par 2606 »", async () => {
    h.v10 = false;
    const html = renderToStaticMarkup(
      (await ChangementsDeComptePage({ params: Promise.resolve(params) })) as ReactElement,
    );
    expect(html).toContain("compte se terminant par 2606");
    expect(html).not.toContain(IBAN_ENTIER);
  });

  it("liste (console V10) : « compte se terminant par 2606 »", async () => {
    h.v10 = true;
    const html = renderToStaticMarkup(
      (await ChangementsDeComptePage({ params: Promise.resolve(params) })) as ReactElement,
    );
    expect(html).toContain("compte se terminant par 2606");
    expect(html).not.toContain(IBAN_ENTIER);
  });

  it("demande : le compte demandé se termine par 2606, l'actuel par 0189, aucun IBAN entier", async () => {
    const html = renderToStaticMarkup(
      (await DetailChangementPage({
        params: Promise.resolve(params),
        searchParams: Promise.resolve({}),
      })) as ReactElement,
    );
    expect(html).toContain("compte demandé se terminant par 2606");
    expect(html).toContain("Compte demandé : se termine par");
    expect(html).toMatch(/se termine par[^<]*(<!-- -->)?\s*2606/);
    expect(html).not.toContain(IBAN_ENTIER);
  });
});
