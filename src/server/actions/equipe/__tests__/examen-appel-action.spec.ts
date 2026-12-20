/**
 * @vitest-environment node
 * L'action d'examen lit l'interrupteur `equipe.console_appels` à chaque geste : éteint = refus avant toute écriture.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  actif: vi.fn(),
  auth: vi.fn(),
  transaction: vi.fn(),
  admin: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, s: string) => `/fr/console/${s}` }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: m.transaction,
    adminUser: { findUnique: m.admin },
    teamMemberDemande: { findUnique: vi.fn(async () => null) },
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { consoleAppels: "equipe.console_appels" },
  interrupteurEquipeActif: m.actif,
}));

import { cloreExamenAppel, ouvrirExamenAppel } from "../examen-appel";

const ID = "11111111-1111-4111-8111-111111111111";
const formulaire = () => {
  const fd = new FormData();
  fd.set("demandeId", ID);
  fd.set("ligneId", ID);
  fd.set("motif", "Le client ne reconnaît pas l'appel");
  fd.set("decision", "maintenir");
  return fd;
};

beforeEach(() => {
  vi.resetAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1", role: "super_admin" } });
  m.admin.mockResolvedValue({ role: "super_admin", status: "active" });
});

describe("action d'examen : interrupteur", () => {
  it("lit la clé equipe.console_appels, éteinte : refus, aucune transaction", async () => {
    m.actif.mockResolvedValue(false);
    expect(await ouvrirExamenAppel(null, formulaire())).toMatchObject({
      ok: false,
      code: "interrupteur_eteint",
    });
    expect(await cloreExamenAppel(null, formulaire())).toMatchObject({
      code: "interrupteur_eteint",
    });
    expect(m.actif).toHaveBeenCalledWith("equipe.console_appels");
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("allumée : le geste va jusqu'à la transaction", async () => {
    m.actif.mockResolvedValue(true);
    m.transaction.mockRejectedValue(new Error("stop"));
    await ouvrirExamenAppel(null, formulaire());
    expect(m.actif).toHaveBeenCalledWith("equipe.console_appels");
    expect(m.transaction).toHaveBeenCalled();
  });
});
