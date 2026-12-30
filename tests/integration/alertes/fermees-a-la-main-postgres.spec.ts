/**
 * Une alerte d'évaluateur fermée à la main ne revient que si le fait a changé, contre un VRAI
 * Postgres. Dans le doute, elle revient.
 *
 *   DATABASE_URL=… DIRECT_URL=… pnpm test:integration tests/integration/alertes
 *
 * Données FICTIVES. Sans base jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ default: () => ({ auth: async () => null, handlers: {} }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const moteur = vi.hoisted(() => ({ candidates: [] as unknown[], enEchec: [] as string[] }));
vi.mock("@/server/qualiopi/alertes/evaluateur", () => ({
  evaluerAlertesDetaille: async () => ({
    candidates: moteur.candidates,
    reglesEnEchec: moteur.enEchec,
    reglesTronquees: [],
    codesTronques: [] as string[],
  }),
}));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

describe.skipIf(!jetable)("alertes d'évaluateur fermées à la main", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let service: typeof import("@/server/qualiopi/alertes/alertes-service");
  const cibles: string[] = [];

  const fait = (over: Record<string, unknown> = {}) => {
    const cibleId = randomUUID();
    cibles.push(cibleId);
    return {
      code: "suppression_rgpd_j30",
      niveau: "important",
      titre: "Demande de suppression non traitée",
      message: "Demande fictive en attente depuis le 01/11/2026 (>30 jours).",
      cibleType: "RgpdDemande",
      cibleId,
      ...over,
    };
  };
  const lignes = (cibleId: string) =>
    prisma.alerteSysteme.findMany({ where: { cibleId }, orderBy: { createdAt: "asc" } });
  const ouvertes = async (cibleId: string) =>
    (await lignes(cibleId)).filter((a) => !a.resolue).length;
  async function creerPuisFermer(c: ReturnType<typeof fait>): Promise<void> {
    moteur.candidates = [c];
    await service.synchroniserAlertes();
    const [a] = (await lignes(c.cibleId)).filter((l) => !l.resolue);
    await service.resoudreAlerte(a!.id);
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    service = await import("@/server/qualiopi/alertes/alertes-service");
  });
  beforeEach(() => {
    moteur.candidates = [];
    moteur.enEchec = [];
  });
  afterAll(async () => {
    await prisma.alerteSysteme.deleteMany({ where: { cibleId: { in: cibles } } });
  });

  it("fait inchangé : reste fermée, balayage après balayage", async () => {
    const c = fait();
    await creerPuisFermer(c);
    await service.synchroniserAlertes();
    await service.synchroniserAlertes();
    expect(await ouvertes(c.cibleId)).toBe(0);
    expect(await lignes(c.cibleId)).toHaveLength(1);
  });

  it.each([
    ["le message", { message: "Demande fictive en attente depuis le 02/12/2026 (>30 jours)." }],
    ["le niveau", { niveau: "critique" }],
    ["le titre", { titre: "Autre titre" }],
  ])("fait changé (%s) : elle revient", async (_nom, changement) => {
    const c = fait();
    await creerPuisFermer(c);
    moteur.candidates = [{ ...c, ...changement }];
    await service.synchroniserAlertes();
    expect(await ouvertes(c.cibleId)).toBe(1);
  });

  it("changée puis revenue à l'ancien texte, fermée entre-temps : elle revient", async () => {
    const c = fait();
    await creerPuisFermer(c);
    await creerPuisFermer({ ...c, message: "Autre fait." });
    moteur.candidates = [c];
    await service.synchroniserAlertes();
    expect(await ouvertes(c.cibleId)).toBe(1);
  });

  it("cause disparue puis revenue à l'identique : elle revient", async () => {
    const c = fait();
    await creerPuisFermer(c);
    moteur.candidates = [];
    await service.synchroniserAlertes();
    moteur.candidates = [c];
    await service.synchroniserAlertes();
    expect(await ouvertes(c.cibleId)).toBe(1);
  });

  it("cause disparue et revenue pendant une panne : elle revient", async () => {
    const c = fait();
    await creerPuisFermer(c);
    moteur.enEchec = ["regle"];
    moteur.candidates = [];
    await service.synchroniserAlertes();
    moteur.candidates = [c];
    await service.synchroniserAlertes();
    expect(await ouvertes(c.cibleId)).toBe(1);
  });

  it("cause disparue pendant une panne, revenue après : elle revient", async () => {
    const c = fait();
    await creerPuisFermer(c);
    moteur.enEchec = ["regle"];
    moteur.candidates = [];
    await service.synchroniserAlertes();
    moteur.enEchec = [];
    moteur.candidates = [c];
    await service.synchroniserAlertes();
    expect(await ouvertes(c.cibleId)).toBe(1);
  });

  it("panne d'une autre règle, fait toujours constaté : reste fermée", async () => {
    const c = fait();
    await creerPuisFermer(c);
    moteur.enEchec = ["regle"];
    await service.synchroniserAlertes();
    moteur.enEchec = [];
    await service.synchroniserAlertes();
    expect(await ouvertes(c.cibleId)).toBe(0);
  });

  it("alerte sans cible précise : dans le doute, elle revient", async () => {
    const avant = await prisma.alerteSysteme.findMany({
      where: { code: "suppression_rgpd_j30", cibleId: null },
      select: { id: true },
    });
    const c = fait({ cibleId: undefined, message: `Fait global ${randomUUID()}` });
    moteur.candidates = [c];
    await service.synchroniserAlertes();
    const a = await prisma.alerteSysteme.findFirst({ where: { message: c.message } });
    await service.resoudreAlerte(a!.id);
    await service.synchroniserAlertes();
    expect(
      await prisma.alerteSysteme.count({ where: { message: c.message, resolue: false } }),
    ).toBe(1);
    await prisma.alerteSysteme.deleteMany({
      where: {
        code: "suppression_rgpd_j30",
        cibleId: null,
        id: { notIn: avant.map((x) => x.id) },
      },
    });
  });

  it("fermée sans motif « à la main » : elle revient", async () => {
    const c = fait();
    moteur.candidates = [c];
    await service.synchroniserAlertes();
    await prisma.alerteSysteme.updateMany({
      where: { cibleId: c.cibleId },
      data: { resolue: true, resolueAt: new Date() },
    });
    await service.synchroniserAlertes();
    expect(await ouvertes(c.cibleId)).toBe(1);
  });
});
