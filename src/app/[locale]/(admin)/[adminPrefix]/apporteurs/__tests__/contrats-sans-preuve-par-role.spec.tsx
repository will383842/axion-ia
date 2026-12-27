/** File « Contrats sans preuve » : le SERVEUR ne l'ouvre qu'aux administrateurs, liste, écran et pastille. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "admin", lignes: vi.fn(), complement: vi.fn() }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("../_listes/contrats-sans-preuve", () => ({ lireLignesSansPreuve: h.lignes }));
vi.mock("@/features/apporteurs-reseau/requetes-console", async (o) => ({
  ...(await o<object>()),
  // Arrêt net après l'aiguillage : la liste ordinaire a ses propres tests.
  compterApporteurs: async () => {
    throw new Error("liste ordinaire");
  },
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-console-v10", () => ({
  consoleV10Active: () => true,
}));
vi.mock("@/server/admin/apporteurs-compteurs-a-traiter", async (o) => ({
  ...(await o<object>()),
  compteursATraiter: async () => ({}),
}));
vi.mock("@/server/admin/apporteurs-complement-a-traiter", async (o) => ({
  ...(await o<object>()),
  lireComplementATraiter: h.complement,
  totalDeLEcran: () => 0,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy({}, { get: () => new Proxy({}, { get: () => async () => [] }) }),
}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/server/actions/equipe/page-equipe-invitation-groupee", () => ({
  envoyerInvitationsSelectionFormAction: async () => undefined,
}));

import { compterApporteursNav } from "@/server/admin/apporteurs-nav-counts";
import ATraiterPage from "../a-traiter/page";
import ApporteursPage from "../page";

const params = Promise.resolve({ adminPrefix: "p" });
const ouvrir = () =>
  ApporteursPage({
    params,
    searchParams: Promise.resolve({ file: "contrats-sans-preuve" }),
  } as unknown as Parameters<typeof ApporteursPage>[0]);

beforeEach(() => {
  h.lignes.mockReset().mockResolvedValue([{ id: "a1", nom: "Alpha Un", etat: "Signé" }]);
  h.complement.mockReset().mockResolvedValue({ ajouts: [], ages: {} });
});

describe.each(["super_admin", "admin"])("administrateur : %s", (role) => {
  it("liste filtrée et ligne « À traiter »", async () => {
    h.role = role;
    expect(renderToStaticMarkup(await ouvrir())).toContain("Alpha Un");
    await ATraiterPage({ params, searchParams: Promise.resolve({}) });
    expect(h.complement.mock.calls[0]![2]).toEqual({ contrats: true });
  });
});
describe.each(["responsable_qualite", "secretaire", "editor", "reader"])(
  "autre rôle : %s",
  (role) => {
    it("aucun nom lu, aucune ligne", async () => {
      h.role = role;
      await expect(ouvrir()).rejects.toThrow("liste ordinaire");
      expect(h.lignes).not.toHaveBeenCalled();
      await ATraiterPage({ params, searchParams: Promise.resolve({}) });
      expect(h.complement.mock.calls[0]![2]).toEqual({ contrats: false });
    });
  },
);
it("la pastille transmet le droit à la même lecture que l'écran", async () => {
  await compterApporteursNav(new Date(), { contrats: true });
  expect(h.complement.mock.calls[0]![2]).toEqual({ contrats: true });
});
