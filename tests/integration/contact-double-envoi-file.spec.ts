// Accusé de réception resté en échec dans la VRAIE file : le nouvel essai doit le remettre en file
// (BullMQ ignore sans rien dire un ajout sous un identifiant existant). Vrai Postgres, vrai Redis.
import "./redis-jetable";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { UnrecoverableError, Worker } from "bullmq";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "essai" }),
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {} }),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/server/notifications/apres-reponse", () => ({ notifyApresReponse: () => undefined }));

const BASE_JETABLE = /@(localhost|127\.0\.0\.1):\d+\/axion_ia_ci(\?|$)/.test(
  process.env["DATABASE_URL"] ?? "",
);
const dbBound = BASE_JETABLE ? describe : describe.skip;

dbBound("Contact : accusé en échec dans la file, puis nouvel essai", () => {
  beforeEach(() => {
    process.env["PII_ENCRYPTION_KEY"] = "b".repeat(64);
    process.env["IP_HASH_SALT"] = "sel-essai-".repeat(4);
  });
  afterAll(async () => (await import("@/lib/prisma")).prisma.$disconnect());

  it("le nouvel essai retire l'échec et remet l'accusé en file", async () => {
    const { traiterContactUnifie } = await import("@/features/unified-contact/traiter");
    const { emailsQueue } = await import("@/server/queue/queues");
    const { getBullConnectionOrThrow } = await import("@/server/queue/connection");
    await emailsQueue!.obliterate({ force: true });

    const email = `file-${randomUUID().slice(0, 8)}@axion-ia-test.invalid`;
    const demande = () => {
      const fd = new FormData();
      for (const [k, v] of Object.entries({
        type: "autre",
        nom: "Camille Essai",
        email,
        telephone: "+33 6 39 98 12 34",
        ville: "Lyon",
        message: "Bonjour, je souhaite un échange sur nos devis.",
        consent: "true",
        locale: "fr",
      }))
        fd.set(k, v);
      return fd;
    };

    const a = await traiterContactUnifie(demande());
    if (!a.ok) throw new Error("premier envoi refusé");
    const jobId = `accuse-contact-${a.submissionId}`;

    const worker = new Worker(
      emailsQueue!.name,
      async () => {
        throw new UnrecoverableError("relais en panne");
      },
      { connection: getBullConnectionOrThrow() },
    );
    await vi.waitFor(async () => expect(await emailsQueue!.getJobState(jobId)).toBe("failed"), {
      timeout: 15_000,
    });
    await worker.close();

    expect(await traiterContactUnifie(demande())).toMatchObject({ ok: true });
    expect(await emailsQueue!.getJobState(jobId)).toBe("waiting");
    expect(await emailsQueue!.getWaitingCount()).toBe(1);
    await emailsQueue!.obliterate({ force: true });
  });
});
