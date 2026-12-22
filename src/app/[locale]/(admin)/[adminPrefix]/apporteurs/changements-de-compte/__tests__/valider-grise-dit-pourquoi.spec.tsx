// D-10 (recette lot 3) : quand « Valider le changement » est grisé (délai d'opposition de 72 h),
// la raison est écrite JUSTE À CÔTÉ du bouton, dans le même bloc, et décrit le bouton.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "11111111-1111-4111-8111-111111111111";
const h = vi.hoisted(() => ({ decidable: false }));

vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("redirect");
  },
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/features/apporteurs-reseau/requetes-changements-iban", () => ({
  lireDetailDemande: async () => ({
    demande: {
      id: ID,
      apporteurId: "22222222-2222-4222-8222-222222222222",
      statut: "confirmee",
      fin4: "0189",
      ancienFin4: "3333",
      demandeeAt: new Date("2026-12-01T10:00:00Z"),
      confirmeeAt: new Date("2026-12-02T10:00:00Z"),
      motifRefus: null,
      decidable: h.decidable,
    },
    alertes: [],
    adresseChangeeLe: null,
    accesCoupeApresContestation: false,
  }),
  etatConsole: () => ({ secretAbsent: false, interrupteurAllume: true }),
  listerDemandesConsole: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/actions-changement-iban", () => ({
  validerChangementCompteAction: async () => {},
  refuserChangementCompteAction: async () => {},
  ouvrirDemandeConsoleAction: async () => {},
}));

import DetailChangementPage from "../[demandeId]/page";

const rendre = async (): Promise<string> =>
  renderToStaticMarkup(
    (await DetailChangementPage({
      params: Promise.resolve({ adminPrefix: "x", demandeId: ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement,
  ).replace(/&#x27;/g, "'");

beforeEach(() => {
  h.decidable = false;
});

describe("« Valider le changement » grisé : la raison est à côté", () => {
  it("grisé : la phrase suit le bouton dans le même bloc et le décrit", async () => {
    const html = await rendre();
    const m = html.match(
      /<button[^>]*aria-describedby="([^"]+)"[^>]*disabled[^>]*>Valider le changement<\/button>\s*<p id="\1"[^>]*>Le délai d'opposition de 72 heures n'est pas écoulé\.<\/p>/,
    );
    expect(m).not.toBeNull();
    // une seule fois, pas en doublon en haut de la carte
    expect(html.match(/délai d'opposition de 72 heures/g)?.length).toBe(1);
  });
  it("actif : aucune phrase, aucun aria-describedby", async () => {
    h.decidable = true;
    const html = await rendre();
    expect(html).not.toContain("délai d'opposition");
    expect(html).not.toMatch(/aria-describedby[^>]*>Valider le changement/);
  });
});
