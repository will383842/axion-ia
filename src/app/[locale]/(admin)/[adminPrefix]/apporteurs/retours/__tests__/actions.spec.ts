/** Les deux gestes : éteint, les six rôles, saisie refusée, journal sans texte, double clic. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT ${u}`);
  }),
  retour: { createMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
  fiche: vi.fn(),
  compte: vi.fn(),
  journal: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => `chiffré:${v}` }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurRetour: m.retour,
    apporteurReseau: { findUnique: m.fiche },
    adminUser: { findUnique: m.compte },
    activityLog: { create: m.journal },
  },
}));

import { creerRetourConsole, suivreRetour } from "../actions";

const ID = "00000000-0000-4000-8000-000000000001";
const fd = (champs: Record<string, string>): FormData => {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
};
const saisie = {
  apporteurId: ID,
  type: "retour_client",
  priorite: "normale",
  sujet: "Sujet d'essai",
  texte: "Texte d'essai",
};
const role = (r: string) => m.auth.mockResolvedValue({ user: { id: ID, role: r } });

beforeEach(() => {
  vi.clearAllMocks();
  process.env.APPORTEUR_CONSOLE_V10_ENABLED = "true";
  process.env.APPORTEUR_RETOURS_ENABLED = "true";
  role("admin");
  m.fiche.mockResolvedValue({ id: ID, emailHash: "empreinte" });
  m.retour.createMany.mockResolvedValue({ count: 1 });
  m.retour.findUnique.mockResolvedValue({
    statut: "nouveau",
    priorite: "normale",
    assigneA: null,
    closAt: null,
    texteChiffre: "chiffré:t",
  });
  m.retour.updateMany.mockResolvedValue({ count: 1 });
});
afterEach(() => {
  delete process.env.APPORTEUR_CONSOLE_V10_ENABLED;
  delete process.env.APPORTEUR_RETOURS_ENABLED;
});

describe("retours : droits", () => {
  it("éteint : rien n'est écrit", async () => {
    delete process.env.APPORTEUR_RETOURS_ENABLED;
    await expect(creerRetourConsole(fd(saisie))).rejects.toThrow("REDIRECT");
    expect(m.retour.createMany).not.toHaveBeenCalled();
  });
  it.each(["super_admin", "admin", "responsable_qualite", "secretaire"])("%s écrit", async (r) => {
    role(r);
    await expect(creerRetourConsole(fd(saisie))).rejects.toThrow("ok=cree");
    expect(m.retour.createMany).toHaveBeenCalledTimes(1);
  });
  it.each(["editor", "reader"])("%s est refusé sur les deux gestes", async (r) => {
    role(r);
    await expect(creerRetourConsole(fd(saisie))).rejects.toThrow("erreur=role");
    await expect(suivreRetour(fd({ id: ID, statut: "clos", priorite: "normale" }))).rejects.toThrow(
      "erreur=role",
    );
    expect(m.retour.createMany).not.toHaveBeenCalled();
    expect(m.retour.updateMany).not.toHaveBeenCalled();
  });
  it("sans session : connexion", async () => {
    m.auth.mockResolvedValue(null);
    await expect(creerRetourConsole(fd(saisie))).rejects.toThrow("login");
  });
});

describe("retours : écriture", () => {
  it("le texte est chiffré et le journal ne le porte pas", async () => {
    await expect(creerRetourConsole(fd(saisie))).rejects.toThrow("ok=cree");
    expect(m.retour.createMany.mock.calls[0]![0].data[0].texteChiffre).toBe(
      "chiffré:Texte d'essai",
    );
    expect(JSON.stringify(m.journal.mock.calls)).not.toContain("essai");
  });
  it("double clic : même identifiant, une seule trace", async () => {
    await expect(creerRetourConsole(fd(saisie))).rejects.toThrow("ok=cree");
    m.retour.createMany.mockResolvedValueOnce({ count: 0 });
    await expect(creerRetourConsole(fd(saisie))).rejects.toThrow("ok=cree");
    const [a, b] = m.retour.createMany.mock.calls;
    expect(a![0].data[0].id).toBe(b![0].data[0].id);
    expect(m.journal).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["texte vide", { texte: "  " }],
    ["texte trop long", { texte: "x".repeat(4001) }],
    ["type inconnu", { type: "autre" }],
  ])("%s : refusé", async (_n, change) => {
    await expect(creerRetourConsole(fd({ ...saisie, ...change }))).rejects.toThrow("erreur=saisie");
    expect(m.retour.createMany).not.toHaveBeenCalled();
  });
  it("réglé : la date de clôture est posée ; rouvert : retirée", async () => {
    await expect(suivreRetour(fd({ id: ID, statut: "resolu", priorite: "haute" }))).rejects.toThrow(
      "ok=suivi",
    );
    expect(m.retour.updateMany.mock.calls[0]![0].data.closAt).toBeInstanceOf(Date);
    m.retour.findUnique.mockResolvedValue({
      statut: "resolu",
      priorite: "haute",
      assigneA: null,
      closAt: new Date(),
    });
    await expect(
      suivreRetour(fd({ id: ID, statut: "en_cours", priorite: "haute" })),
    ).rejects.toThrow("ok=suivi");
    expect(m.retour.updateMany.mock.calls[1]![0].data.closAt).toBeNull();
  });
  it("confier à un rédacteur est refusé", async () => {
    m.compte.mockResolvedValue({ role: "editor", status: "active" });
    await expect(
      suivreRetour(fd({ id: ID, statut: "nouveau", priorite: "normale", assigneA: ID })),
    ).rejects.toThrow("erreur=saisie");
    expect(m.retour.updateMany).not.toHaveBeenCalled();
  });
  it("retour effacé : figé, même si l'effacement passe entre la lecture et l'écriture", async () => {
    const geste = () => suivreRetour(fd({ id: ID, statut: "clos", priorite: "normale" }));
    m.retour.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(geste()).rejects.toThrow("erreur=efface");
    m.retour.updateMany.mockClear();
    m.retour.findUnique.mockResolvedValue({ statut: "nouveau", texteChiffre: "" });
    await expect(geste()).rejects.toThrow("erreur=efface");
    expect(m.retour.updateMany).not.toHaveBeenCalled();
    expect(m.journal).not.toHaveBeenCalled();
  });
  it("fiche effacée : aucun nouveau retour", async () => {
    m.fiche.mockResolvedValue({ id: ID, emailHash: `erased:${ID}` });
    await expect(creerRetourConsole(fd(saisie))).rejects.toThrow("erreur=saisie");
    expect(m.retour.createMany).not.toHaveBeenCalled();
  });
});
