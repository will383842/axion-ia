// Page « Versement du mois » : introuvable réglage éteint, refusée aux rôles sans consultation.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin" as string, mensuel: false }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/actions-commissions", () => ({
  marquerVerseAction: vi.fn(),
  ouvrirRibAVirerAction: vi.fn(),
  qualifierCommissionAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-versement-mensuel", () => ({
  versementMensuelActif: () => h.mensuel,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("introuvable");
  },
  redirect: (u: string) => {
    throw new Error(`redirection ${u}`);
  },
}));

import Page from "./page";

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ adminPrefix: "x" }) }));

afterEach(() => {
  delete process.env.APPORTEUR_CONSOLE_V10_ENABLED;
  delete process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED;
});

function allumer() {
  process.env.APPORTEUR_CONSOLE_V10_ENABLED = "true";
  process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED = "true";
}

describe("/apporteurs/versement", () => {
  it("réglage éteint : introuvable", async () => {
    await expect(rendre()).rejects.toThrow("introuvable");
  });

  it("versement mensuel éteint : la page le dit et mène aux commissions", async () => {
    allumer();
    for (const role of ["super_admin", "admin", "secretaire", "responsable_qualite"]) {
      h.role = role;
      const html = await rendre();
      expect(html, role).toContain("Le versement mensuel est éteint");
      expect(html, role).toContain("/fr/x/apporteurs/commissions");
    }
  });

  it("lecteur et rédacteur : refusés, aucun contenu", async () => {
    allumer();
    for (const role of ["reader", "editor"]) {
      h.role = role;
      const html = await rendre();
      expect(html, role).not.toContain("versement mensuel est éteint");
    }
  });
});
