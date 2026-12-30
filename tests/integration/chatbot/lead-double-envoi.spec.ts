// Lead du chatbot, sur vrai Postgres : deux envois d'une même session réussissent, un seul lead,
// aucun champ rempli perdu ; panne avant les suites, puis nouvel essai.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  emails: [] as Array<string | undefined>,
  alertes: [] as Array<{ dedupKey?: string; payload: Record<string, unknown> }>,
  panneEmail: false,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<typeof import("@/server/queue/queues")>()),
  enqueueEmail: async (_g: string, _a: string, _l: string, _p: unknown, o?: { jobId?: string }) => {
    if (h.panneEmail) throw new Error("panne");
    h.emails.push(o?.jobId);
    return { enqueued: true };
  },
}));
vi.mock("@/server/notifications/apres-reponse", () => ({
  notifyApresReponse: (e: (typeof h.alertes)[number]) => h.alertes.push(e),
}));

import { POST } from "@/app/api/chatbot/lead/route";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { preparerChatbot } from "./preparer";

let session = "";
let email = "";
async function envoyer(champs: Record<string, unknown> = {}) {
  const r = await POST(
    new NextRequest("http://localhost:3000/api/chatbot/lead", {
      method: "POST",
      headers: { "Content-Type": "application/json", host: "localhost:3000" },
      body: JSON.stringify({
        nom: "Paul Essai",
        email,
        besoin: "Audit de nos devis",
        consentement: true,
        sessionUuid: session,
        ...champs,
      }),
    }),
  );
  return (await r.json()) as { ok: boolean; submissionId: string; idempotent: boolean };
}
const leads = () =>
  prisma.submission.findMany({ where: { contactEmailHash: hashEmailForLookup(email) } });
const uniques = (l: unknown[]) => new Set(l).size;

describe("Lead chatbot : deux envois d'une même session", () => {
  beforeAll(preparerChatbot);
  beforeEach(() => {
    process.env["PII_ENCRYPTION_KEY"] = "b".repeat(64);
    session = randomUUID();
    email = `lead-${session.slice(0, 8)}@axion-ia-test.invalid`;
    h.emails.length = h.alertes.length = 0;
    h.panneEmail = false;
  });

  it("téléphone et structure remplis dans un seul des deux : gardés", async () => {
    const r = await Promise.all([
      envoyer(),
      envoyer({ telephone: "0611223344", structure: "Atelier Essai" }),
    ]);
    expect(r.every((x) => x.ok)).toBe(true);
    const [lead, ...autres] = await leads();
    expect(autres).toEqual([]);
    expect(decryptPii(lead!.contactPhone)).toBe("0611223344");
    expect(lead!.companyName).toBe("Atelier Essai");
    // L'équipe a reçu le téléphone, dans la première alerte ou dans le complément.
    expect(h.alertes.some((a) => a.payload["contactPhone"] === "0611223344")).toBe(true);
    expect(uniques(h.emails)).toBe(1);
  });

  it("besoins et téléphones différents : un lead qui porte tout, chiffré", async () => {
    const r = await Promise.all([
      envoyer({ telephone: "0611223344" }),
      envoyer({ telephone: "0655667788", besoin: "Et une formation" }),
    ]);
    expect(r.map((x) => x.idempotent).sort()).toEqual([false, true]);
    const [lead, ...autres] = await leads();
    expect(autres).toEqual([]);
    const besoin = (lead!.details as { besoin: string }).besoin;
    expect(besoin).toContain("Audit de nos devis");
    expect(besoin).toContain("Et une formation");
    expect(lead!.contactPhone).toMatch(/^enc:v1:/);
    expect(decryptPii(lead!.contactPhone)!.split(" / ").sort()).toEqual([
      "0611223344",
      "0655667788",
    ]);
    expect(uniques(h.alertes.map((a) => a.dedupKey))).toBe(2);
    expect(uniques(h.emails)).toBe(1);
    // Rejoué : rien de plus.
    const avant = h.alertes.length;
    await envoyer({ telephone: "0655667788", besoin: "Et une formation" });
    expect(uniques(h.alertes.map((a) => a.dedupKey))).toBe(2);
    expect(h.alertes.length - avant).toBeLessThanOrEqual(1);
    expect(await leads()).toEqual([{ ...lead!, updatedAt: expect.any(Date) }]);
  });

  it("besoin en deux paragraphes, double envoi : écrit une fois, une seule alerte de plus", async () => {
    const besoin = "Nous voulons revoir nos devis.\n\nEt former l'équipe.";
    await Promise.all([
      envoyer({ besoin, telephone: "0611223344" }),
      envoyer({ besoin, telephone: "0611223344" }),
    ]);
    await envoyer({ besoin, telephone: "0611223344" });
    const [lead, ...autres] = await leads();
    expect(autres).toEqual([]);
    expect((lead!.details as { besoin: string }).besoin).toBe(besoin);
    expect(uniques(h.alertes.map((a) => a.dedupKey))).toBe(1);
  });

  it("deux personnes sur la même session : deux leads", async () => {
    const autre = `autre-${email}`;
    const r = await Promise.all([envoyer(), envoyer({ email: autre })]);
    expect(r.every((x) => x.ok)).toBe(true);
    expect(uniques(r.map((x) => x.submissionId))).toBe(2);
  });

  it("nouveau besoin plus tard : un nouveau lead", async () => {
    const { submissionId } = await envoyer();
    await prisma.submission.update({
      where: { id: submissionId },
      data: { submittedAt: new Date(Date.now() - 6 * 60_000) },
    });
    await envoyer({ besoin: "Une autre question" });
    expect(await leads()).toHaveLength(2);
  });

  it("lead effacé : un rejeu n'y réécrit rien", async () => {
    const { submissionId } = await envoyer();
    await prisma.submission.update({
      where: { id: submissionId },
      data: { contactEmailHash: null, contactPhone: null, details: {} },
    });
    await envoyer({ telephone: "0611223344" });
    const lead = await prisma.submission.findUniqueOrThrow({ where: { id: submissionId } });
    expect(lead.contactPhone).toBeNull();
    expect(lead.details).toEqual({});
  });

  it("panne avant la confirmation, puis nouvel essai : elle part, une fois", async () => {
    h.panneEmail = true;
    const muet = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const a = await envoyer();
    muet.mockRestore();
    expect(h.emails).toEqual([]);
    h.panneEmail = false;
    const b = await envoyer();
    await envoyer();
    expect(b.submissionId).toBe(a.submissionId);
    expect(h.emails).toEqual([`chatbot-lead-${a.submissionId}`]);
    expect(uniques(h.alertes.map((x) => x.dedupKey))).toBe(1);
    expect(await leads()).toHaveLength(1);
  });

  it("complément rejoué huit minutes après le premier envoi : aucune alerte de plus", async () => {
    const vieillir = async (id: string) => {
      await prisma.$executeRaw`UPDATE submissions SET submitted_at = submitted_at - interval '4 minutes' WHERE id = ${id}::uuid`;
      await prisma.$executeRaw`UPDATE chat_action_idempotency SET created_at = created_at - interval '4 minutes' WHERE resultat->>'submissionId' = ${id}`;
    };
    const { submissionId } = await envoyer();
    await vieillir(submissionId);
    const complement = { telephone: "0611223344", besoin: "Et une formation" };
    await envoyer(complement);
    await vieillir(submissionId);
    h.alertes.length = 0;
    await envoyer(complement);
    expect(h.alertes).toEqual([]);
    expect(uniques(h.emails)).toBe(1);
  });
});
