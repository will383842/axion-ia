import { describe, it, expect, vi, beforeEach } from "vitest";

const d = vi.hoisted(() => ({
  publish: vi.fn(),
  lever: vi.fn(),
  log: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireAdminPublish: (...a: unknown[]) => d.publish(...a),
  logQualiopiActivity: (...a: unknown[]) => d.log(...a),
}));
vi.mock("@/server/email/rebond-dur", () => ({
  leverBlocageAdresse: (...a: unknown[]) => d.lever(...a),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/queue/queues", () => ({ emailsQueue: null }));
vi.mock("@/server/email/suppression", () => ({ verdictAvantEnvoi: vi.fn() }));

import { leverBlocageAdresseAction } from "../actions";

beforeEach(() => {
  vi.clearAllMocks();
  d.publish.mockResolvedValue({ userId: "u-1", role: "admin" });
  d.lever.mockResolvedValue(2);
});

describe("leverBlocageAdresseAction", () => {
  it("réservée aux rôles d'administration : la garde refuse, rien n'est levé", async () => {
    d.publish.mockRejectedValue(new Error("forbidden"));
    await expect(leverBlocageAdresseAction({ adresse: "a@exemple.fr" })).rejects.toThrow(
      "forbidden",
    );
    expect(d.lever).not.toHaveBeenCalled();
  });
  it("lève, trace qui, et rend le nombre de lignes", async () => {
    const r = await leverBlocageAdresseAction({ adresse: "a@exemple.fr" });
    expect(r).toEqual({ ok: true, levees: 2 });
    expect(d.lever).toHaveBeenCalledWith({ adresse: "a@exemple.fr", parUserId: "u-1" });
    expect(d.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: "email.blocage_adresse.leve" }),
    );
  });
  it("adresse invalide : refus sans écriture", async () => {
    expect(await leverBlocageAdresseAction({ adresse: "pas-une-adresse" })).toEqual({
      ok: false,
      error: "Adresse invalide.",
    });
    expect(d.lever).not.toHaveBeenCalled();
  });
});
