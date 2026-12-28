// Les actions des QR codes renvoient un message lisible (redirection ?erreur=) au lieu d'une erreur 500.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  qr: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  carte: { findUnique: vi.fn(), update: vi.fn() },
}));

vi.mock("@/auth", () => ({ auth: h.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: h.redirect }));
vi.mock("@/lib/prisma", () => ({ prisma: { qrLink: h.qr, apporteurCarteCode: h.carte } }));

import {
  basculerCarteApporteurAction,
  createQrLinkAction,
  deleteQrLinkAction,
  toggleQrLinkAction,
  updateQrLinkAction,
} from "./actions";
import { messageErreurQr } from "./erreurs";

const ID = "11111111-1111-4111-8111-111111111111";
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const valide = {
  slug: "mon-qr",
  destinationUrl: "https://axion-ia.com/",
  label: "Mon QR",
  category: "general",
};

beforeEach(() => {
  vi.clearAllMocks();
  h.auth.mockResolvedValue({ user: { id: "u1", role: "admin" } });
});

describe("actions QR : message clair, jamais d'erreur 500", () => {
  it("sans droit : renvoie 'droit' et n'écrit rien", async () => {
    h.auth.mockResolvedValue({ user: { id: "u1", role: "viewer" } });
    await expect(createQrLinkAction(form(valide))).rejects.toThrow("REDIRECT:/fr/");
    expect(h.qr.create).not.toHaveBeenCalled();
    await expect(deleteQrLinkAction(form({ id: ID }))).rejects.toThrow("erreur=droit");
    expect(h.qr.delete).not.toHaveBeenCalled();
    await expect(basculerCarteApporteurAction(form({ code: "0123456789" }))).rejects.toThrow(
      "erreur=droit",
    );
    expect(h.carte.update).not.toHaveBeenCalled();
  });

  it.each(["editor", "reader", "responsable_qualite", "secretaire"])(
    "carte d'apporteur, rôle %s : refusé, rien d'écrit",
    async (role) => {
      h.auth.mockResolvedValue({ user: { id: "u1", role } });
      h.carte.findUnique.mockResolvedValue({ desactiveLe: null });
      await expect(basculerCarteApporteurAction(form({ code: "0123456789" }))).rejects.toThrow(
        "erreur=droit",
      );
      expect(h.carte.update).not.toHaveBeenCalled();
    },
  );

  it.each(["admin", "super_admin"])("carte d'apporteur, rôle %s : bascule", async (role) => {
    h.auth.mockResolvedValue({ user: { id: "u1", role } });
    h.carte.findUnique.mockResolvedValue({ desactiveLe: null });
    await basculerCarteApporteurAction(form({ code: "0123456789" }));
    expect(h.carte.update).toHaveBeenCalledOnce();
  });

  it("sans session : même message", async () => {
    h.auth.mockResolvedValue(null);
    await expect(toggleQrLinkAction(form({ id: ID }))).rejects.toThrow("erreur=droit");
  });

  it("saisie mauvaise : 'saisie'", async () => {
    await expect(
      createQrLinkAction(form({ ...valide, destinationUrl: "pas une url" })),
    ).rejects.toThrow("qr-codes/new?erreur=saisie");
    await expect(updateQrLinkAction(form({ ...valide, id: ID, slug: "A B" }))).rejects.toThrow(
      `qr-codes/${ID}?erreur=saisie`,
    );
    expect(h.qr.create).not.toHaveBeenCalled();
  });

  it("identifiant mauvais ou QR absent : 'introuvable'", async () => {
    await expect(deleteQrLinkAction(form({ id: "x" }))).rejects.toThrow("erreur=introuvable");
    h.qr.findUnique.mockResolvedValue(null);
    await expect(toggleQrLinkAction(form({ id: ID }))).rejects.toThrow("erreur=introuvable");
    h.carte.findUnique.mockResolvedValue(null);
    await expect(basculerCarteApporteurAction(form({ code: "0123456789" }))).rejects.toThrow(
      "erreur=introuvable",
    );
    await expect(basculerCarteApporteurAction(form({ code: "zz" }))).rejects.toThrow(
      "erreur=introuvable",
    );
  });

  it("slug déjà pris : 'slug-pris'", async () => {
    h.qr.findUnique.mockResolvedValue({ id: "autre" });
    await expect(createQrLinkAction(form(valide))).rejects.toThrow("erreur=slug-pris");
    h.qr.findFirst.mockResolvedValue({ id: "autre" });
    await expect(updateQrLinkAction(form({ ...valide, id: ID }))).rejects.toThrow(
      "erreur=slug-pris",
    );
  });

  it("chemin heureux : crée puis revient à la liste", async () => {
    h.qr.findUnique.mockResolvedValue(null);
    await expect(createQrLinkAction(form(valide))).rejects.toThrow(/REDIRECT:\/fr\/[^?]*$/);
    expect(h.qr.create).toHaveBeenCalledOnce();
  });

  it("seuls les codes connus donnent un message", () => {
    expect(messageErreurQr("droit")).toMatch(/droit/);
    expect(messageErreurQr("<script>")).toBeNull();
    expect(messageErreurQr("toString")).toBeNull();
    expect(messageErreurQr(undefined)).toBeNull();
  });
});
