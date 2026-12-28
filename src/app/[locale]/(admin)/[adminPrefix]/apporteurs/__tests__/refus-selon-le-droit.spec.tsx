// R5 et R6 (recette console) : le refus arrive avant le dépôt du RIB, et il parle du bon sujet.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "secretaire" }));

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async (_login: string, motif: (role: string) => string) => ({
    autorise: false,
    role: h.role,
    motif: motif(h.role),
  }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/actions-changement-iban", () => ({
  ouvrirDemandeConsoleAction: async () => ({ ok: true }),
}));

import NouveauCompte from "../changements-de-compte/nouvelle/page";
import Primes from "../challenges/[id]/primes/page";
import Origine from "../ventes-origine/page";

const params = Promise.resolve({ adminPrefix: "x", id: "11111111-1111-4111-8111-111111111111" });
const searchParams = Promise.resolve({ apporteur: "22222222-2222-4222-8222-222222222222" });

describe("« Nouveau compte » (R5)", () => {
  const rendre = async (role: string) => {
    h.role = role;
    return renderToStaticMarkup(await NouveauCompte({ params, searchParams }));
  };
  it.each(["secretaire", "quality_manager"])("%s : refusé, aucun dépôt de RIB", async (role) => {
    const html = await rendre(role);
    expect(html).toContain("réservé aux administrateurs");
    expect(html).not.toMatch(/<(form|input)/);
  });
  it("administrateur : le formulaire", async () => {
    expect(await rendre("admin")).toContain('type="file"');
  });
});

describe("le motif du refus (R6)", () => {
  it("page des primes : parle des primes", async () => {
    const html = renderToStaticMarkup(await Primes({ params, searchParams }));
    expect(html).toContain("Les primes d&#x27;un challenge montrent le nom des apporteurs");
  });
  it("origine des ventes : parle de l'origine des ventes", async () => {
    const html = renderToStaticMarkup(await Origine({ params, searchParams }));
    expect(html).toContain("L&#x27;origine des ventes est réservée au super administrateur.");
  });
});
