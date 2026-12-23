// W1-S6 — le rapport hebdomadaire survit à une coupure ; une issue douteuse n'est jamais réessayée.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { UnrecoverableError } from "bullmq";
import type { Job } from "bullmq";

const doublures = vi.hoisted(() => ({
  sendEmail: vi.fn(),
  cloturer: vi.fn(),
  files: new Map<string, Record<string, unknown>>(),
}));

vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<typeof import("bullmq")>()),
  Queue: class {
    constructor(name: string, options: Record<string, unknown>) {
      doublures.files.set(name, options);
    }
  },
}));
vi.mock("../../connection", () => ({
  getBullConnection: () => ({ host: "doublure" }),
  getBullConnectionOrThrow: () => ({ host: "doublure" }),
  isBullmqDisabled: () => false,
}));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => doublures.sendEmail(...a),
  verifyTransport: vi.fn(),
}));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: (...a: unknown[]) => doublures.cloturer(...a),
}));
vi.mock("@/lib/prisma", () => {
  const modele = {
    count: async () => 0,
    aggregate: async () => ({ _avg: { qualityScore: null }, _sum: { cost: null } }),
    groupBy: async () => [],
    findUnique: async () => null,
  };
  return {
    prisma: {
      article: modele,
      contentGenJob: modele,
      generationProvenance: modele,
      contentGenConfig: modele,
    },
  };
});
vi.mock("@/server/seo-pilotage/rapport-donnees", () => ({
  collecterSectionPilotage: async () => null,
}));
vi.mock("@/server/seo-pilotage/rapport", () => ({
  construireSectionPilotage: () => null,
  ajouterSectionAuCourriel: (courriel: unknown) => courriel,
}));

import { processJob } from "../content-weekly-report-worker";
import "../../queues";

const essai = (attemptsMade: number) =>
  ({ attemptsMade, opts: { attempts: 4 }, data: { trigger: "essai" } }) as unknown as Job<{
    readonly trigger: string;
  }>;
const coupure = () =>
  Object.assign(new Error("connect ECONNREFUSED"), { code: "ESOCKET", syscall: "connect" });
const douteuse = () => Object.assign(new Error("Timeout"), { code: "ETIMEDOUT" });

beforeEach(() => {
  doublures.sendEmail.mockReset().mockResolvedValue({ messageId: "<m@x>" });
  doublures.cloturer.mockReset().mockResolvedValue(undefined);
});

describe("rapport hebdomadaire : essais", () => {
  it("rien n'est parti et il reste un essai : erreur relancée, reprise permise, journal non clos", async () => {
    doublures.sendEmail.mockRejectedValue(coupure());
    const relancee = await processJob(essai(0)).catch((e: unknown) => e);
    expect(relancee).toMatchObject({ code: "ESOCKET" });
    expect(relancee).not.toBeInstanceOf(UnrecoverableError);
    expect(doublures.cloturer).not.toHaveBeenCalled();
  });

  it("rien n'est parti au 4e essai : journal en échec, 4 essais notés", async () => {
    doublures.sendEmail.mockRejectedValue(coupure());
    await expect(processJob(essai(3))).rejects.toBeInstanceOf(UnrecoverableError);
    expect(doublures.cloturer).toHaveBeenCalledWith(
      expect.objectContaining({ status: "failed", attempts: 4 }),
    );
  });

  it("issue douteuse au 1er essai : jamais réessayée", async () => {
    doublures.sendEmail.mockRejectedValue(douteuse());
    await expect(processJob(essai(0))).rejects.toBeInstanceOf(UnrecoverableError);
    expect(doublures.cloturer).toHaveBeenCalledWith(
      expect.objectContaining({ status: "failed", attempts: 1 }),
    );
  });

  it("succès au 2e essai : noté envoyé avec 2 essais", async () => {
    await processJob(essai(1));
    expect(doublures.cloturer).toHaveBeenCalledWith(
      expect.objectContaining({ status: "sent", attempts: 2 }),
    );
  });

  it("la file du rapport a 4 essais, espacés à partir d'une minute", () => {
    expect(doublures.files.get("content-weekly-report")?.["defaultJobOptions"]).toMatchObject({
      attempts: 4,
      backoff: { type: "exponential", delay: 60_000 },
    });
  });

  it.each([
    ["issue douteuse", 0],
    ["rien n'est parti, il reste un essai", 0],
    ["rien n'est parti, dernier essai", 3],
  ])("%s : nom et code d'origine gardés, ni adresse ni objet d'origine", async (cas, faits) => {
    const origine = Object.assign(new TypeError("refus pour dest@exemple.fr"), {
      code: cas === "issue douteuse" ? "ETIMEDOUT" : "ECONNREFUSED",
      syscall: cas === "issue douteuse" ? undefined : "connect",
      command: "RCPT TO:<dest@exemple.fr>",
    });
    doublures.sendEmail.mockRejectedValue(origine);
    const relancee = (await processJob(essai(faits)).catch((e: unknown) => e)) as Error;
    expect(relancee).not.toBe(origine);
    expect(relancee.message).toContain("TypeError");
    expect(relancee.message).toContain(origine.code);
    expect((relancee as Error & { code?: string }).code).toBe(origine.code);
    expect(`${relancee.message} ${relancee.stack} ${JSON.stringify(relancee)}`).not.toContain(
      "@exemple.fr",
    );
    const reprise = cas === "rien n'est parti, il reste un essai";
    expect(relancee instanceof UnrecoverableError).toBe(!reprise);
  });
});
