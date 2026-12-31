/**
 * T-17 — Tool capturer_lead (idempotent → Submission, source=chatbot).
 *
 * Couvre : consentement RGPD requis · Submission créée avec source=chatbot ·
 * retry idempotent (pas de doublon) · conversationId requis · atomicité
 * transactionnelle + course concurrente (conflit P2002 → 0 doublon).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Prisma } from "../../../../prisma/generated/client";

const findUnique = vi.fn();
const submissionCreate = vi.fn();
const idemCreate = vi.fn();
const convUpdate = vi.fn();

// Transaction interactive : exécute le callback avec un client `tx` exposant les
// mêmes mocks (submission.create + chatActionIdempotency.create + conv.update).
const transaction = vi.fn(
  (fn: (tx: unknown) => unknown) =>
    fn({
      // Verrou, puis relecture sous verrou : aucun lead antérieur dans cette conversation.
      $executeRaw: async () => 0,
      submission: {
        create: (...a: unknown[]) => submissionCreate(...a),
        findFirst: async () => null,
      },
      chatActionIdempotency: {
        create: (...a: unknown[]) => idemCreate(...a),
        findUnique: async () => null,
      },
      chatConversation: {
        update: (...a: unknown[]) => convUpdate(...a),
        findUnique: async () => ({ submissionId: null }),
      },
    }) as unknown,
);

const enqueueEmailMock = vi.fn((..._a: unknown[]) => Promise.resolve({ enqueued: true }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    chatActionIdempotency: {
      findUnique: (...a: unknown[]) => findUnique(...a),
      create: (...a: unknown[]) => idemCreate(...a),
    },
    submission: { create: (...a: unknown[]) => submissionCreate(...a) },
    $transaction: (...a: unknown[]) => transaction(...(a as [(tx: unknown) => unknown])),
  },
}));

vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => enqueueEmailMock(...a),
}));

// Décision Will 15/10 : le lead chatbot part par `notify()` (salon « Clients »),
// plus par le `sendTelegram` legacy.
const notifyMock = vi.fn((..._a: unknown[]) => Promise.resolve({ ok: true, channels: {} }));
vi.mock("@/server/notifications", () => ({
  notify: (...a: unknown[]) => notifyMock(...a),
}));

import { capturerLead, CapturerLeadInputSchema } from "@/server/chatbot/tools/capturer-lead";
import { decryptPii, isEncryptedPii } from "@/lib/pii-crypto";

const ctx = { tenantId: "t1", conversationId: "conv-1" };
const validInput = {
  nom: "Jean Dupont",
  email: "jean@acme.fr",
  besoin_resume: "Audit IA pour ma PME",
  consentement_rgpd: true as const,
};

beforeEach(() => {
  findUnique.mockReset();
  submissionCreate.mockReset();
  idemCreate.mockReset();
  convUpdate.mockReset();
  transaction.mockClear();
  enqueueEmailMock.mockClear();
  notifyMock.mockClear();
});

describe("T-17 capturer_lead", () => {
  it("refuse sans consentement RGPD (Zod literal true)", () => {
    expect(() =>
      CapturerLeadInputSchema.parse({ ...validInput, consentement_rgpd: false }),
    ).toThrow();
  });

  it("crée un Submission avec source=chatbot (dans une transaction)", async () => {
    findUnique.mockResolvedValue(null);
    submissionCreate.mockResolvedValue({ id: "sub-1" });
    idemCreate.mockResolvedValue({});
    const r = await capturerLead(validInput, ctx);
    expect(r).toEqual({ submissionId: "sub-1", idempotent: false });
    expect(transaction).toHaveBeenCalledOnce();
    const data = submissionCreate.mock.calls[0]![0].data;
    expect(data.source).toBe("chatbot");
    expect(data.contactEmail).toBe("jean@acme.fr");
    expect(data.type).toBe("contact");
    // La clé d'idempotence est créée (pas upsert) dans la même transaction.
    expect(idemCreate).toHaveBeenCalledOnce();
    expect(idemCreate.mock.calls[0]![0].data.resultat).toEqual({ submissionId: "sub-1" });
    // Backlink conversation → lead (RGPD : rattachement export/erase).
    expect(convUpdate).toHaveBeenCalledOnce();
    expect(convUpdate.mock.calls[0]![0]).toEqual({
      where: { id: "conv-1" },
      data: { submissionId: "sub-1" },
    });
  });

  it("retry idempotent → renvoie le lead mémorisé, AUCUNE transaction", async () => {
    findUnique.mockResolvedValue({ cle: "k", resultat: { submissionId: "sub-1" } });
    const r = await capturerLead(validInput, ctx);
    expect(r).toEqual({ submissionId: "sub-1", idempotent: true });
    expect(transaction).not.toHaveBeenCalled();
    expect(submissionCreate).not.toHaveBeenCalled();
  });

  it("course concurrente (P2002 sur la clé) → 0 doublon, renvoie le gagnant", async () => {
    // 1er findUnique (pré-check) = rien → on entre en transaction.
    // La création de la clé conflicte (un appel concurrent a gagné) → P2002.
    // 2e findUnique (relecture post-conflit) = résultat du gagnant.
    findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ cle: "k", resultat: { submissionId: "sub-winner" } });
    submissionCreate.mockResolvedValue({ id: "sub-loser" });
    idemCreate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "x",
      }),
    );
    const r = await capturerLead(validInput, ctx);
    expect(r).toEqual({ submissionId: "sub-winner", idempotent: true });
  });

  it("exige un conversationId (idempotence impossible sinon)", async () => {
    await expect(capturerLead(validInput, { tenantId: "t1" })).rejects.toThrow(/conversationId/);
  });

  it("propage l'ipHash si fourni", async () => {
    findUnique.mockResolvedValue(null);
    submissionCreate.mockResolvedValue({ id: "sub-2" });
    idemCreate.mockResolvedValue({});
    await capturerLead(validInput, { ...ctx, ipHash: "abcdef" });
    expect(submissionCreate.mock.calls[0]![0].data.ipHash).toBe("abcdef");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Confirmation au visiteur (2026-08-13)
// ─────────────────────────────────────────────────────────────────────────────
//
// Ce que ces tests protègent : le visiteur laissait son adresse dans une
// fenêtre de discussion qu'il allait fermer, et ne recevait RIEN. Aucune
// trace de son geste, ni preuve, ni moyen de relancer.

describe("capturer_lead — confirmation au visiteur", () => {
  it("envoie une confirmation sur un NOUVEAU lead", async () => {
    findUnique.mockResolvedValue(null);
    submissionCreate.mockResolvedValue({ id: "sub-neuf" });
    idemCreate.mockResolvedValue({});

    await capturerLead(validInput, ctx);

    expect(enqueueEmailMock).toHaveBeenCalledTimes(1);
    const [gabarit, destinataire] = enqueueEmailMock.mock.calls[0]!;
    expect(gabarit).toBe("chatbot-demande-transmise");
    expect(destinataire).toBe("jean@acme.fr");
  }, 20_000);

  it("N'ENVOIE RIEN sur un rejeu idempotent", async () => {
    // Le chatbot rejoue ses actions. Sans la garde `!result.idempotent`, la
    // même personne recevrait un e-mail à chaque rejeu — exactement le genre
    // de nuisance qui fait marquer un expéditeur comme indésirable.
    findUnique.mockResolvedValue({ resultat: { submissionId: "sub-existant" } });

    await capturerLead(validInput, ctx);

    expect(enqueueEmailMock).not.toHaveBeenCalled();
  }, 20_000);
});

// ─────────────────────────────────────────────────────────────────────────────
// PII chiffré au repos (2026-08-18, préalables CRM ligne 13)
// ─────────────────────────────────────────────────────────────────────────────
//
// Ce que ces tests protègent : `capturer_lead` était le SEUL point de capture
// du site à écrire nom / e-mail / téléphone EN CLAIR dans `submissions`. Le
// formulaire unifié chiffre depuis 2026-07-01 (`unified-contact/actions.ts`),
// et les colonnes sont en `@db.Text` précisément pour recevoir du `enc:v1:`.
// Le chatbot est éteint (`CHATBOT_ENABLED`) : c'est un défaut DORMANT, qui
// attend un rallumage — donc invisible tant qu'on ne le regarde pas.
//
// Contrepartie testée aussi : la notification interne et l'e-mail de
// confirmation doivent continuer de porter la valeur EN CLAIR. Un Telegram qui
// annonce « Email : enc:v1:… » et un envoi vers cette même chaîne, c'est un
// lead perdu — le remède serait pire que le mal.

const CLE_TEST = "a".repeat(64);

describe("capturer_lead — PII chiffré au repos (AES-256-GCM)", () => {
  beforeEach(() => {
    process.env.PII_ENCRYPTION_KEY = CLE_TEST;
    findUnique.mockResolvedValue(null);
    submissionCreate.mockResolvedValue({ id: "sub-pii" });
    idemCreate.mockResolvedValue({});
  });
  afterEach(() => {
    delete process.env.PII_ENCRYPTION_KEY;
  });

  it("chiffre nom / e-mail / téléphone avant l'écriture en base", async () => {
    await capturerLead({ ...validInput, telephone: "+33611223344" }, ctx);

    const data = submissionCreate.mock.calls[0]![0].data as Record<string, string>;
    expect(isEncryptedPii(data.contactName)).toBe(true);
    expect(isEncryptedPii(data.contactEmail)).toBe(true);
    expect(isEncryptedPii(data.contactPhone)).toBe(true);
    // Rien d'exploitable en clair ne doit subsister dans la ligne écrite.
    expect(JSON.stringify(data)).not.toContain("jean@acme.fr");
    expect(JSON.stringify(data)).not.toContain("Jean Dupont");
    expect(JSON.stringify(data)).not.toContain("+33611223344");
    // …et le chiffrement doit être réversible, sinon on a perdu le lead.
    expect(decryptPii(data.contactName)).toBe("Jean Dupont");
    expect(decryptPii(data.contactEmail)).toBe("jean@acme.fr");
    expect(decryptPii(data.contactPhone)).toBe("+33611223344");
  }, 20_000);

  it("garde le hash de recherche calculé sur l'adresse EN CLAIR", async () => {
    // `contactEmailHash` est l'index RGPD (art. 15 / 17). Le calculer sur le
    // ciphertext le rendrait inutilisable : l'IV est aléatoire, donc deux
    // captures de la même adresse donneraient deux hash différents et la
    // personne redeviendrait introuvable.
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    await capturerLead(validInput, ctx);
    const data = submissionCreate.mock.calls[0]![0].data as Record<string, string>;
    expect(data.contactEmailHash).toBe(hashEmailForLookup("jean@acme.fr"));
  }, 20_000);

  it("notifie le salon « Clients » avec la valeur EN CLAIR, jamais le chiffré", async () => {
    await capturerLead({ ...validInput, telephone: "+33611223344" }, ctx);

    // Décision Will 15/10 : un lead chatbot est un CLIENT — le salon « Clients »
    // reçoit tout le détail, donc les valeurs en clair, jamais `enc:v1:`.
    const appel = notifyMock.mock.calls[0]![0] as {
      category: string;
      payload: Record<string, string>;
    };
    expect(appel.category).toBe("CHATBOT_LEAD_CAPTURED");
    expect(appel.payload.contactName).toBe("Jean Dupont");
    expect(appel.payload.contactEmail).toBe("jean@acme.fr");
    expect(appel.payload.contactPhone).toBe("+33611223344");
    expect(appel.payload.message).toBe("Audit IA pour ma PME");
    expect(JSON.stringify(appel)).not.toContain("enc:v1:");

    expect(enqueueEmailMock.mock.calls[0]![1]).toBe("jean@acme.fr");
  }, 20_000);

  it("sans clé, la ligne reste en clair (repli dev) — aucun `enc:v1:` bâtard", async () => {
    delete process.env.PII_ENCRYPTION_KEY;
    await capturerLead(validInput, ctx);
    const data = submissionCreate.mock.calls[0]![0].data as Record<string, string>;
    expect(data.contactEmail).toBe("jean@acme.fr");
  }, 20_000);
});
