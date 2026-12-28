/**
 * Lot L4c — pré-vol, issue inconnue, renvoi (nouvelle ligne) et autre adresse.
 *
 * Mêmes moqueries que `retry-failed-reply-atomique.spec.ts` : la base, la file et la session sont
 * simulées ; le verdict d'envoi (rebond dur, mise à l'écart) est la frontière avec la base.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const authMock = vi.fn();
const enqueue = vi.fn();
const verdict = vi.fn();
const replyFind = vi.fn();
const replyCreate = vi.fn();
const replyUpdate = vi.fn();
const replyUpdateMany = vi.fn();
const submissionFind = vi.fn();
const submissionUpdate = vi.fn();
const journalCreate = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: (...a: unknown[]) => enqueue(...a) }));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: vi.fn().mockResolvedValue({ subject: "S", html: "<p>x</p>", text: "x" }),
}));
vi.mock("@/server/email/verdict-envoi", () => ({
  verdictAvantEnvoi: (...a: unknown[]) => verdict(...a),
}));
// Chiffrement simulé : un préfixe suffit pour voir qu'une adresse est passée par `encryptPii`.
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string) => `enc:${v}`,
  decryptPii: (v: string) => (v.startsWith("enc:") ? v.slice(4) : v),
  isDecryptedEmailUsable: (v: string) => v.includes("@"),
}));
vi.mock("@/lib/prisma", () => {
  const tx = {
    submissionReply: { create: (...a: unknown[]) => replyCreate(...a) },
    submission: { update: (...a: unknown[]) => submissionUpdate(...a) },
    activityLog: { create: (...a: unknown[]) => journalCreate(...a) },
  };
  return {
    prisma: {
      submission: {
        findUnique: (...a: unknown[]) => submissionFind(...a),
        findMany: async () => [],
      },
      submissionReply: {
        findUnique: (...a: unknown[]) => replyFind(...a),
        update: (...a: unknown[]) => replyUpdate(...a),
        updateMany: (...a: unknown[]) => replyUpdateMany(...a),
        create: (...a: unknown[]) => replyCreate(...a),
      },
      $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});
// Jeton simulé : l'adresse y est lisible en base64url, comme dans un jeton « op1 ».
vi.mock("@/server/email/opposition-jeton", () => ({
  jetonOpposition: (a: string) => `op1.${Buffer.from(a).toString("base64url")}.sig`,
}));
vi.mock("@/features/admin-emails/emails-de-la-personne", () => ({
  peutVoirEmailsDesFiches: (r: string) => r === "admin" || r === "super_admin",
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(),
}));

import {
  renvoyerReponseAction,
  replyToSubmissionAction,
  retryFailedReplyAction,
} from "../reply-actions";

const SUBMISSION_ID = "11111111-1111-1111-1111-111111111111";
const ADRESSE_DEMANDE = "demande@exemple.invalid";
const AUTRE_ADRESSE = "autre@exemple.invalid";
const IL_Y_A = (heures: number): Date => new Date(Date.now() - heures * 3600_000);

function ligne(statut: string, extra: Record<string, unknown> = {}) {
  return {
    id: "r1",
    submissionId: SUBMISSION_ID,
    toEmail: `enc:${ADRESSE_DEMANDE}`,
    subject: "Votre demande",
    bodyHtml: "<p>Bonjour</p>",
    bodyText: "Bonjour",
    templateUsed: "default",
    deliveryStatus: statut,
    errorMsg: null,
    sentAt: null,
    livraisonEvenement: null,
    livraisonLe: null,
    submission: { id: SUBMISSION_ID, locale: "fr" },
    ...extra,
  };
}

const RETENU_REBOND = { retenu: true, motif: "rebond_dur", depuis: new Date() };
const RETENU_ECARTE = { retenu: true, motif: "ecarte_effacement", depuis: new Date() };

beforeEach(() => {
  for (const m of [
    authMock,
    enqueue,
    verdict,
    replyFind,
    replyCreate,
    replyUpdate,
    replyUpdateMany,
    submissionFind,
    submissionUpdate,
    journalCreate,
  ])
    m.mockReset();
  authMock.mockResolvedValue({ user: { id: "u1", role: "admin", name: "Fondateur" } });
  enqueue.mockResolvedValue({ enqueued: true });
  verdict.mockResolvedValue({ retenu: false });
  replyCreate.mockResolvedValue({ id: "nouvelle" });
  replyUpdateMany.mockResolvedValue({ count: 1 });
  submissionFind.mockResolvedValue({
    id: SUBMISSION_ID,
    locale: "fr",
    details: null,
    contactEmail: `enc:${ADRESSE_DEMANDE}`,
    status: "in_progress",
  });
});

describe("pré-vol d'une nouvelle réponse", () => {
  const entree = { submissionId: SUBMISSION_ID, subject: "Bonjour", bodyMarkdown: "Texte" };

  it("🔴 adresse en rebond dur : envoi refusé avec le motif, rien d'enregistré ni de mis en file", async () => {
    verdict.mockResolvedValue(RETENU_REBOND);
    const r = await replyToSubmissionAction(entree);
    expect(r).toEqual({ ok: false, error: "adresse_en_rebond_dur" });
    expect(replyCreate).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("🔴 personne mise à l'écart : envoi refusé avec le motif", async () => {
    verdict.mockResolvedValue(RETENU_ECARTE);
    const r = await replyToSubmissionAction(entree);
    expect(r).toEqual({ ok: false, error: "personne_ecartee" });
    expect(replyCreate).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("le pré-vol lit le verdict comme une réponse ordinaire (ni marketing, ni sollicitation)", async () => {
    await replyToSubmissionAction(entree);
    expect(verdict).toHaveBeenCalledWith(ADRESSE_DEMANDE, {
      template: "submission-reply",
      marketing: false,
      sollicitation: false,
    });
  });

  it("une panne de lecture du verdict n'interdit rien (le worker relit au départ)", async () => {
    verdict.mockRejectedValue(new Error("base muette"));
    const r = await replyToSubmissionAction(entree);
    expect(r.ok).toBe(true);
  });
});

describe("retryFailedReplyAction — issue inconnue et pré-vol", () => {
  const INCONNUE = "[issue-inconnue] Envoi interrompu, on ne sait pas si l'e-mail est parti.";

  it("🔴 issue inconnue sans confirmation : refusée, aucune écriture, rien en file", async () => {
    replyFind.mockResolvedValue(ligne("failed", { errorMsg: INCONNUE }));
    expect(await retryFailedReplyAction("r1")).toEqual({
      ok: false,
      error: "verification_requise",
    });
    expect(await retryFailedReplyAction("r1", { confirmeVerification: false })).toEqual({
      ok: false,
      error: "verification_requise",
    });
    expect(replyUpdateMany).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("issue inconnue avec confirmation : rejouée", async () => {
    replyFind.mockResolvedValue(ligne("failed", { errorMsg: INCONNUE }));
    expect(await retryFailedReplyAction("r1", { confirmeVerification: true })).toEqual({
      ok: true,
    });
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("un échec ordinaire n'exige aucune confirmation", async () => {
    replyFind.mockResolvedValue(ligne("failed", { errorMsg: "Essai 5/5 échoué" }));
    expect(await retryFailedReplyAction("r1")).toEqual({ ok: true });
  });

  it("🔴 adresse devenue rebond dur depuis : rejeu refusé", async () => {
    replyFind.mockResolvedValue(ligne("failed"));
    verdict.mockResolvedValue(RETENU_REBOND);
    expect(await retryFailedReplyAction("r1")).toEqual({
      ok: false,
      error: "adresse_en_rebond_dur",
    });
    expect(replyUpdateMany).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe("renvoyerReponseAction", () => {
  const entree = { replyId: "r1", jeton: "jeton-du-formulaire-1" };

  it("🔴 renvoi = NOUVELLE ligne ; l'ancienne n'est jamais écrite ; la demande garde son adresse", async () => {
    replyFind.mockResolvedValue(ligne("bounced"));
    const r = await renvoyerReponseAction(entree);
    expect(r.ok).toBe(true);
    expect(replyCreate).toHaveBeenCalledTimes(1);
    const data = (replyCreate.mock.calls[0]?.[0] as { data: Record<string, unknown> }).data;
    expect(data["id"]).toMatch(/^rnv[0-9a-f]{32}$/);
    expect(data["id"]).not.toBe("r1");
    expect(data["toEmail"]).toBe(`enc:${ADRESSE_DEMANDE}`);
    expect(data["deliveryStatus"]).toBe("pending");
    expect(data["subject"]).toBe("Votre demande");
    // L'ancienne ligne : ni `update`, ni `updateMany` ; la demande : seul le compteur avance.
    expect(replyUpdate).not.toHaveBeenCalled();
    expect(replyUpdateMany).not.toHaveBeenCalled();
    expect(submissionUpdate).toHaveBeenCalledWith({
      where: { id: SUBMISSION_ID },
      data: { replyCount: { increment: 1 } },
    });
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue.mock.calls[0]?.[3]).toMatchObject({ replyId: data["id"] });
  });

  it("🔴 autre adresse : chiffrée dans `toEmail`, adresse de la demande inchangée", async () => {
    replyFind.mockResolvedValue(ligne("bounced"));
    const r = await renvoyerReponseAction({
      ...entree,
      autreAdresse: ` ${AUTRE_ADRESSE.toUpperCase()} `,
    });
    expect(r.ok).toBe(true);
    const data = (replyCreate.mock.calls[0]?.[0] as { data: Record<string, unknown> }).data;
    expect(data["toEmail"]).toBe(`enc:${AUTRE_ADRESSE}`);
    const maj = submissionUpdate.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(maj.data).not.toHaveProperty("contactEmail");
  });

  it("🔴 le pré-vol s'applique à l'autre adresse (et non à celle de la demande)", async () => {
    replyFind.mockResolvedValue(ligne("bounced"));
    verdict.mockResolvedValue(RETENU_REBOND);
    const r = await renvoyerReponseAction({ ...entree, autreAdresse: AUTRE_ADRESSE });
    expect(r).toEqual({ ok: false, error: "adresse_en_rebond_dur" });
    expect(verdict.mock.calls[0]?.[0]).toBe(AUTRE_ADRESSE);
    expect(replyCreate).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("🔴 même adresse en rebond dur : renvoi refusé (il faut une autre adresse)", async () => {
    replyFind.mockResolvedValue(ligne("bounced"));
    verdict.mockResolvedValue(RETENU_ECARTE);
    expect(await renvoyerReponseAction(entree)).toEqual({ ok: false, error: "personne_ecartee" });
    expect(replyCreate).not.toHaveBeenCalled();
  });

  it("🔴 double clic (même jeton) : une seule ligne, une seule mise en file", async () => {
    replyFind.mockResolvedValue(ligne("bounced"));
    replyCreate
      .mockResolvedValueOnce({ id: "x" })
      .mockRejectedValueOnce(Object.assign(new Error("doublon"), { code: "P2002" }));
    const premier = await renvoyerReponseAction(entree);
    const second = await renvoyerReponseAction(entree);
    expect(premier.ok && second.ok).toBe(true);
    if (premier.ok && second.ok) {
      expect(second.replyId).toBe(premier.replyId);
      expect(second.dejaFait).toBe(true);
    }
    expect(enqueue).toHaveBeenCalledTimes(1);
    const ids = replyCreate.mock.calls.map((c) => (c[0] as { data: { id: string } }).data.id);
    expect(ids[0]).toBe(ids[1]);
  });

  it("un autre jeton (autre geste) donne une autre ligne", async () => {
    replyFind.mockResolvedValue(ligne("bounced"));
    await renvoyerReponseAction(entree);
    await renvoyerReponseAction({ ...entree, jeton: "jeton-du-formulaire-2" });
    const ids = replyCreate.mock.calls.map((c) => (c[0] as { data: { id: string } }).data.id);
    expect(new Set(ids).size).toBe(2);
  });

  it("🔴 issue inconnue sans confirmation : refusée ; avec confirmation : passe", async () => {
    replyFind.mockResolvedValue(ligne("failed", { errorMsg: "[issue-inconnue] on ne sait pas" }));
    expect(await renvoyerReponseAction(entree)).toEqual({
      ok: false,
      error: "verification_requise",
    });
    expect(replyCreate).not.toHaveBeenCalled();
    const r = await renvoyerReponseAction({ ...entree, confirmeVerification: true });
    expect(r.ok).toBe(true);
  });

  it("une réponse « retardée » (rebond mou) ne se renvoie qu'après 24 h", async () => {
    replyFind.mockResolvedValue(
      ligne("sent", {
        livraisonEvenement: "rebond-mou",
        livraisonLe: IL_Y_A(2),
        sentAt: IL_Y_A(2),
      }),
    );
    expect(await renvoyerReponseAction(entree)).toEqual({ ok: false, error: "not_resendable" });
    replyFind.mockResolvedValue(
      ligne("sent", {
        livraisonEvenement: "rebond-mou",
        livraisonLe: IL_Y_A(30),
        sentAt: IL_Y_A(30),
      }),
    );
    expect((await renvoyerReponseAction(entree)).ok).toBe(true);
  });

  it.each(["pending", "sent", "delivered"])(
    "une réponse %s (sans rebond mou) ne se renvoie pas",
    async (statut) => {
      replyFind.mockResolvedValue(ligne(statut, { sentAt: IL_Y_A(100) }));
      expect(await renvoyerReponseAction(entree)).toEqual({ ok: false, error: "not_resendable" });
      expect(replyCreate).not.toHaveBeenCalled();
    },
  );

  it("🔴 une plainte : jamais de renvoi, même à une autre adresse", async () => {
    replyFind.mockResolvedValue(ligne("complained"));
    expect(await renvoyerReponseAction({ ...entree, autreAdresse: AUTRE_ADRESSE })).toEqual({
      ok: false,
      error: "plainte_indesirable",
    });
    expect(replyCreate).not.toHaveBeenCalled();
  });

  it("autre adresse mal écrite : refusée avant toute lecture de la base", async () => {
    expect(await renvoyerReponseAction({ ...entree, autreAdresse: "pas-une-adresse" })).toEqual({
      ok: false,
      error: "adresse_invalide",
    });
    expect(replyFind).not.toHaveBeenCalled();
  });

  it("garde d'accès : sans session, rien ne se lit ni ne s'écrit", async () => {
    authMock.mockResolvedValue(null);
    expect(await renvoyerReponseAction(entree)).toEqual({ ok: false, error: "unauthorized" });
    authMock.mockResolvedValue({ user: { id: "u2", role: "viewer", name: "X" } });
    expect(await renvoyerReponseAction(entree)).toEqual({ ok: false, error: "forbidden" });
    expect(replyFind).not.toHaveBeenCalled();
  });

  it("🔴 autre adresse : le jeton d'opposition de la personne d'origine disparaît du HTML et du texte", async () => {
    const jetonA = `op1.${Buffer.from(ADRESSE_DEMANDE).toString("base64url")}.sig`;
    const lien = `https://x.invalid/api/unsubscribe?token=${jetonA}`;
    replyFind.mockResolvedValue(
      ligne("bounced", {
        bodyHtml: `<p>Bonjour</p><a href="${lien}">Se désinscrire</a>`,
        bodyText: `Bonjour\nSe désinscrire : ${lien}`,
      }),
    );
    await renvoyerReponseAction({ ...entree, autreAdresse: AUTRE_ADRESSE });
    const data = (replyCreate.mock.calls[0]?.[0] as { data: Record<string, string> }).data;
    const a = Buffer.from(ADRESSE_DEMANDE).toString("base64url");
    const b = Buffer.from(AUTRE_ADRESSE).toString("base64url");
    expect(data["bodyHtml"]).not.toContain(a);
    expect(data["bodyText"]).not.toContain(a);
    expect(data["bodyHtml"]).toContain(`token=op1.${b}.sig`);
    expect(data["bodyText"]).toContain(`token=op1.${b}.sig`);
  });

  it("même adresse : le HTML est copié tel quel", async () => {
    const jetonA = `op1.${Buffer.from(ADRESSE_DEMANDE).toString("base64url")}.sig`;
    const html = `<a href="https://x.invalid/api/unsubscribe?token=${jetonA}">x</a>`;
    replyFind.mockResolvedValue(ligne("bounced", { bodyHtml: html }));
    await renvoyerReponseAction(entree);
    expect((replyCreate.mock.calls[0]?.[0] as { data: { bodyHtml: string } }).data.bodyHtml).toBe(
      html,
    );
  });

  it("🔴 file en panne puis même jeton : jamais un faux succès", async () => {
    replyFind.mockImplementation(async (a: { where: { id: string } }) =>
      a.where.id.startsWith("rnv") ? { deliveryStatus: "failed" } : ligne("bounced"),
    );
    enqueue.mockResolvedValueOnce({ enqueued: false });
    const premier = await renvoyerReponseAction(entree);
    expect(premier).toMatchObject({ ok: false, error: "enqueue_failed" });
    replyCreate.mockRejectedValueOnce(Object.assign(new Error("doublon"), { code: "P2002" }));
    const second = await renvoyerReponseAction(entree);
    expect(second).toMatchObject({ ok: false, error: "enqueue_failed" });
    expect(second.ok).toBe(false);
  });

  it("🔴 même jeton mais autre adresse : une autre ligne", async () => {
    replyFind.mockResolvedValue(ligne("bounced"));
    await renvoyerReponseAction(entree);
    await renvoyerReponseAction({ ...entree, autreAdresse: AUTRE_ADRESSE });
    const ids = replyCreate.mock.calls.map((c) => (c[0] as { data: { id: string } }).data.id);
    expect(new Set(ids).size).toBe(2);
  });

  it("autre adresse : réservée aux rôles qui voient les coordonnées", async () => {
    authMock.mockResolvedValue({ user: { id: "u3", role: "editor", name: "Éditeur" } });
    expect(await renvoyerReponseAction({ ...entree, autreAdresse: AUTRE_ADRESSE })).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(replyCreate).not.toHaveBeenCalled();
  });

  it.each(["x@axion-ia.com", "x@erased.local"])("autre adresse %s refusée", async (a) => {
    replyFind.mockResolvedValue(ligne("bounced"));
    expect(await renvoyerReponseAction({ ...entree, autreAdresse: a })).toEqual({
      ok: false,
      error: "adresse_invalide",
    });
    expect(replyCreate).not.toHaveBeenCalled();
  });

  it("une ligne au journal d'activité, sans adresse", async () => {
    replyFind.mockResolvedValue(ligne("bounced"));
    await renvoyerReponseAction({ ...entree, autreAdresse: AUTRE_ADRESSE });
    expect(journalCreate).toHaveBeenCalledTimes(1);
    const json = JSON.stringify(journalCreate.mock.calls[0]?.[0]);
    expect(json).toContain("submission.reply_resent");
    expect(json).not.toContain("@");
  });

  it("lecture de la réponse en échec de base : db_failed", async () => {
    replyFind.mockRejectedValue(Object.assign(new Error("colonne"), { code: "P2022" }));
    expect(await renvoyerReponseAction(entree)).toEqual({ ok: false, error: "db_failed" });
  });

  it("file d'envoi en panne : la nouvelle ligne passe `failed`, jamais `pending` pour toujours", async () => {
    replyFind.mockResolvedValue(ligne("bounced"));
    enqueue.mockResolvedValue({ enqueued: false });
    const r = await renvoyerReponseAction(entree);
    expect(r).toMatchObject({ ok: false, error: "enqueue_failed" });
    expect(replyUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ deliveryStatus: "failed" }) }),
    );
  });
});
