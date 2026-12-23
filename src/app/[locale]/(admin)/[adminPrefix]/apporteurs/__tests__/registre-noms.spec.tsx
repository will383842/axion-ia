/**
 * @vitest-environment node
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findMany: vi.fn(),
  autorise: true,
  role: "admin",
}));

vi.mock("@/lib/prisma", () => ({ prisma: { apporteurReseau: { findMany: h.findMany } } }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () =>
    h.autorise ? { autorise: true, role: h.role } : { autorise: false, motif: "Refusé." },
}));
vi.mock("@/lib/pii-crypto", () => ({
  PII_DECRYPT_PLACEHOLDER: "[illisible]",
  decryptPii: (v: string) => {
    if (v === "casse") throw new Error("illisible");
    return v.replace("chiffre:", "");
  },
}));
vi.mock("@/features/apporteurs-reseau/controle-registre", () => ({
  listerRegistreEnDefautPage: async () => ({
    lignes: ["aaaaaaaa-1", "bbbbbbbb-2"].map((apporteurId) => ({
      apporteurId,
      etat: "fermee",
      etatDepuis: new Date("2026-03-05T12:00:00Z"),
      consecutifs: 2,
      alerteeAt: null,
    })),
    suite: false,
    curseurSuivant: null,
  }),
  compterRegistreEnDefaut: async () => 2,
  validesSurJustificatif: async () => new Map(),
  libelleValideSurJustificatif: () => "",
}));
vi.mock("@/components/admin/ui/SuiteDeLaListe", () => ({ SuiteDeLaListe: () => null }));

import Page from "../registre/page";

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ adminPrefix: "p" }) }));

beforeEach(() => {
  h.autorise = true;
  h.role = "admin";
  h.findMany.mockReset();
  h.findMany.mockResolvedValue([
    { id: "aaaaaaaa-1", prenom: "chiffre:Camille", nom: "chiffre:Exemple" },
    { id: "bbbbbbbb-2", prenom: "casse", nom: "casse" },
  ]);
});

describe("contrôle du registre", () => {
  it("affiche le prénom et le nom, et la date en JJ/MM/AAAA", async () => {
    const html = await rendre();
    expect(html).toContain("Camille Exemple");
    expect(html).toContain("05/03/2026");
    expect(html).not.toContain("2026-03-05");
    expect(html).not.toContain("chiffre:");
  });
  it("repli sur l'ancien libellé si le déchiffrement échoue", async () => {
    expect(await rendre()).toContain("Apporteur bbbbbbbb");
  });
  it("lecture des noms en panne : la liste reste, avec l'ancien libellé", async () => {
    h.findMany.mockRejectedValue(new Error("panne"));
    expect(await rendre()).toContain("Apporteur aaaaaaaa");
  });
  it.each(["reader", "editor", "secretaire", "responsable_qualite"])(
    "rôle « %s » : la liste reste, sans lire aucun nom",
    async (role) => {
      h.role = role;
      const html = await rendre();
      expect(html).toContain("Apporteur aaaaaaaa");
      expect(html).not.toContain("Camille");
      expect(h.findMany).not.toHaveBeenCalled();
    },
  );
  it("accès refusé : aucun nom lu", async () => {
    h.autorise = false;
    await rendre();
    expect(h.findMany).not.toHaveBeenCalled();
  });
});
