import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
  updateMany: vi.fn(),
  findFirst: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenConfig: { findUnique: m.findUnique, create: m.create, updateMany: m.updateMany },
    contentGenJob: { findFirst: m.findFirst },
  },
}));
vi.mock("../../audit-log", () => ({ writeAuditLog: m.audit }));
import { deplacerSujet, lireJoursDeplacesBase } from "../jours-deplaces-io";
import { PLAN_COMPLET } from "../plan-complet";

const SUJET = PLAN_COMPLET.find((s) => !s.titreDate)!;
const AUTRE = PLAN_COMPLET.find((s) => !s.titreDate && s.id !== SUJET.id)!;
const ACTEUR = { userId: "u1", email: "a@exemple.test" };
const MAINTENANT = new Date("2026-12-20T10:00:00Z");
const DEMAIN_PLUS = "2027-03-01";
const LIGNE = (jours: Record<string, string>) => ({
  value: { v: 1, jours },
  updatedAt: new Date("2026-12-19T00:00:00Z"),
});

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.findFirst.mockResolvedValue(null);
  m.audit.mockResolvedValue(undefined);
});

describe("lireJoursDeplacesBase", () => {
  it("clé absente → carte vide", async () => {
    m.findUnique.mockResolvedValue(null);
    expect((await lireJoursDeplacesBase()).size).toBe(0);
  });
});

describe("deplacerSujet", () => {
  it("création : écrit la ligne et journalise le diff d'un seul sujet", async () => {
    m.findUnique.mockResolvedValue(null);
    m.create.mockResolvedValue({});
    const r = await deplacerSujet(SUJET.id, DEMAIN_PLUS, ACTEUR, MAINTENANT);
    expect(r.ok).toBe(true);
    expect(m.create).toHaveBeenCalledTimes(1);
    expect(m.audit).toHaveBeenCalledTimes(1);
    expect(m.audit.mock.calls[0]?.[0]).toMatchObject({
      action: "plan365DeplacerSujet",
      oldValue: { id: SUJET.id, jour: SUJET.jourCible },
      newValue: { id: SUJET.id, jour: DEMAIN_PLUS },
      actorUserId: "u1",
      actorEmail: "a@exemple.test",
    });
  });

  it("verrou optimiste : count 0 puis réussite", async () => {
    m.findUnique.mockResolvedValue(LIGNE({}));
    m.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    const r = await deplacerSujet(SUJET.id, DEMAIN_PLUS, ACTEUR, MAINTENANT);
    expect(r.ok).toBe(true);
    expect(m.updateMany).toHaveBeenCalledTimes(2);
    expect(m.updateMany.mock.calls[0]?.[0].where.updatedAt).toEqual(
      new Date("2026-12-19T00:00:00Z"),
    );
  });

  it("deux échecs du verrou → message clair, aucun journal", async () => {
    m.findUnique.mockResolvedValue(LIGNE({}));
    m.updateMany.mockResolvedValue({ count: 0 });
    const r = await deplacerSujet(SUJET.id, DEMAIN_PLUS, ACTEUR, MAINTENANT);
    expect(r).toMatchObject({ ok: false });
    expect(r.ok === false && r.raison).toMatch(/rechargez la page/);
    expect(m.audit).not.toHaveBeenCalled();
  });

  it("P2002 à la création : une reprise réussit", async () => {
    m.findUnique.mockResolvedValueOnce(null).mockResolvedValue(LIGNE({}));
    m.findUnique.mockResolvedValueOnce(null);
    m.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "P2002" }));
    m.updateMany.mockResolvedValue({ count: 1 });
    const r = await deplacerSujet(SUJET.id, DEMAIN_PLUS, ACTEUR, MAINTENANT);
    expect(r.ok).toBe(true);
    expect(m.create).toHaveBeenCalledTimes(1);
    expect(m.updateMany).toHaveBeenCalledTimes(1);
  });

  it("même date que l'actuelle : ni écriture ni journal", async () => {
    m.findUnique.mockResolvedValue(LIGNE({ [SUJET.id]: DEMAIN_PLUS }));
    const r = await deplacerSujet(SUJET.id, DEMAIN_PLUS, ACTEUR, MAINTENANT);
    expect(r.ok).toBe(true);
    expect(m.updateMany).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
    expect(m.audit).not.toHaveBeenCalled();
  });

  it("sujet déjà enfilé : refus, rien d'écrit", async () => {
    m.findFirst.mockResolvedValue({ id: "j1" });
    const r = await deplacerSujet(SUJET.id, DEMAIN_PLUS, ACTEUR, MAINTENANT);
    expect(r.ok).toBe(false);
    expect(m.findUnique).not.toHaveBeenCalled();
    expect(m.audit).not.toHaveBeenCalled();
  });

  it("job apparu pendant l'écriture : l'entrée est retirée, message « déjà écrit »", async () => {
    m.findUnique.mockResolvedValue(LIGNE({ [AUTRE.id]: "2027-04-01" }));
    m.updateMany.mockResolvedValue({ count: 1 });
    // 1er findFirst (contrôle initial) : rien ; 2e (relecture après écriture) : le worker a enfilé.
    m.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "j1" });
    const r = await deplacerSujet(SUJET.id, DEMAIN_PLUS, ACTEUR, MAINTENANT);
    expect(r.ok === false && r.raison).toMatch(/déjà écrit ou en cours/);
    expect(m.findFirst.mock.calls[1]?.[0].where.idempotencyKey).toBeDefined();
    expect(m.updateMany).toHaveBeenCalledTimes(2);
    const retrait = m.updateMany.mock.calls[1]?.[0].data.value.jours;
    expect(retrait).toEqual({ [AUTRE.id]: "2027-04-01" });
    expect(m.audit).not.toHaveBeenCalled();
  });

  it("date passée et sujet inconnu : refus", async () => {
    expect((await deplacerSujet(SUJET.id, "2026-12-20", ACTEUR, MAINTENANT)).ok).toBe(false);
    expect((await deplacerSujet("ZZ999", DEMAIN_PLUS, ACTEUR, MAINTENANT)).ok).toBe(false);
  });
});
