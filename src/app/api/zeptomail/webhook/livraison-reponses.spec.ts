// @vitest-environment node
//
// Lot L4b — ce que le webhook fait d'une RÉPONSE écrite à la main (`SubmissionReply`) :
//   · rebond MOU : état inchangé, l'événement est noté, alerte seulement s'il dure plus de 24 h ;
//   · rebond DUR : « rejetée » sur la DERNIÈRE réponse partie seulement, une alerte, jamais deux ;
//   · plainte : « signalée comme indésirable » sur la dernière réponse partie dans les 30 jours ;
//   · colonnes L4a absentes (P2022) : repli sur l'écriture de l'état seul ;
//   · l'alerte Telegram et l'alerte console ne portent aucune adresse, aucun objet.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const p = vi.hoisted(() => ({
  emailLogFindFirst: vi.fn(),
  submissionFindMany: vi.fn(),
  submissionFindUnique: vi.fn(),
  replyFindFirst: vi.fn(),
  replyFindUnique: vi.fn(),
  replyUpdateMany: vi.fn(),
  creerOuDedup: vi.fn(),
  notify: vi.fn(),
  opposition: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findFirst: (...a: unknown[]) => p.emailLogFindFirst(...a),
      update: vi.fn(),
    },
    submission: {
      findMany: (...a: unknown[]) => p.submissionFindMany(...a),
      findUnique: (...a: unknown[]) => p.submissionFindUnique(...a),
    },
    submissionReply: {
      findFirst: (...a: unknown[]) => p.replyFindFirst(...a),
      findUnique: (...a: unknown[]) => p.replyFindUnique(...a),
      updateMany: (...a: unknown[]) => p.replyUpdateMany(...a),
    },
    jobApplicationReply: {
      findFirst: vi.fn(async () => null),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { get: vi.fn(), set: vi.fn() } }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/server/notifications", () => ({ notify: (...a: unknown[]) => p.notify(...a) }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: (...a: unknown[]) => p.creerOuDedup(...a),
}));
vi.mock("@/server/email/zeptomail-webhook-signature", () => ({
  verifierSignatureZeptomail: () => ({ ok: true }),
}));
vi.mock("@/server/newsletter/rebonds", () => ({ noterRebondSurAbonne: vi.fn(async () => {}) }));
vi.mock("@/server/email/webhook-battement", () => ({
  noterAppelRecu: vi.fn(),
  noterAppelWebhook: vi.fn(),
  noterRefusSignature: vi.fn(),
}));
vi.mock("@/server/email/opposition", () => ({
  enregistrerOppositionPourAdresse: (...a: unknown[]) => p.opposition(...a),
}));

import { POST } from "./route";

const ADRESSE = "prospect@societe.fr";
const OBJET = "Re: votre projet confidentiel";
const INSTANT = "2026-12-11T10:00:00Z";
const SURVENU = new Date(INSTANT);

function evenement(nom: string, raison = "550 5.1.1 <prospect@societe.fr>: user unknown"): string {
  return JSON.stringify({
    event_name: nom,
    event_message: {
      request_id: "req-1",
      email_info: { to: [{ email_address: [{ address: ADRESSE }] }], subject: OBJET },
      event_data: { details: { time: INSTANT, reason: raison } },
    },
  });
}

function requete(corps: string): NextRequest {
  return new NextRequest("https://axion-ia.com/api/zeptomail/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "Producer-Signature": "t=1,s=x" },
    body: corps,
  });
}

function reponse(id: string, statut = "sent") {
  return {
    id,
    submissionId: "sub-1",
    sentAt: new Date("2026-12-10T15:00:00Z"),
    deliveryStatus: statut,
  };
}

/** Les écritures `updateMany` sur les réponses, dans l'ordre. */
function ecritures(): Array<{ where: Record<string, unknown>; data: Record<string, unknown> }> {
  return p.replyUpdateMany.mock.calls.map(
    (c) => c[0] as { where: Record<string, unknown>; data: Record<string, unknown> },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env["ZEPTOMAIL_WEBHOOK_KEY"] = "cle-de-test";
  p.emailLogFindFirst.mockResolvedValue(null);
  p.submissionFindMany.mockResolvedValue([{ id: "sub-1" }]);
  p.submissionFindUnique.mockResolvedValue({
    type: "audit",
    details: { unifiedType: "audit" },
    submittedAt: new Date("2026-12-09T08:00:00Z"),
  });
  p.replyFindFirst.mockResolvedValue(null);
  p.replyFindUnique.mockResolvedValue({
    livraisonEvenement: null,
    livraisonLe: null,
    alerteLivraisonLe: null,
  });
  p.replyUpdateMany.mockResolvedValue({ count: 1 });
  p.creerOuDedup.mockResolvedValue(null);
  p.notify.mockResolvedValue({ ok: true });
  p.opposition.mockResolvedValue({ ok: true });
});

describe("L4b — rebond MOU : « Retardée », jamais « Rejeté »", () => {
  it("🔴 l'état reste `sent` : seul l'événement est noté", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    await POST(requete(evenement("softbounce", "452 mailbox full")));

    expect(ecritures()).toHaveLength(1);
    const { where, data } = ecritures()[0]!;
    expect(where).toEqual({ id: "rep-1", deliveryStatus: "sent" });
    expect(data).not.toHaveProperty("deliveryStatus");
    expect(data["livraisonEvenement"]).toBe("rebond-mou");
    expect(data["livraisonLe"]).toEqual(SURVENU);
    expect(p.notify).not.toHaveBeenCalled();
  });

  it("un second rebond mou moins de 24 h après le premier : rien de plus, aucune alerte", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.replyFindUnique.mockResolvedValue({
      livraisonEvenement: "rebond-mou",
      livraisonLe: new Date(SURVENU.getTime() - 3 * 3600_000),
      alerteLivraisonLe: null,
    });
    await POST(requete(evenement("softbounce", "452 mailbox full")));
    expect(p.replyUpdateMany).not.toHaveBeenCalled();
    expect(p.notify).not.toHaveBeenCalled();
  });

  it("un second rebond mou plus de 24 h après le premier : UNE alerte « retardée », date du premier gardée", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.replyFindUnique.mockResolvedValue({
      livraisonEvenement: "rebond-mou",
      livraisonLe: new Date(SURVENU.getTime() - 25 * 3600_000),
      alerteLivraisonLe: null,
    });
    await POST(requete(evenement("softbounce", "452 mailbox full")));

    expect(ecritures()).toHaveLength(1);
    // On réclame l'alerte (colonne vide) sans toucher à la date du premier rebond.
    expect(ecritures()[0]!.where).toEqual({ id: "rep-1", alerteLivraisonLe: null });
    expect(Object.keys(ecritures()[0]!.data)).toEqual(["alerteLivraisonLe"]);
    expect(p.notify).toHaveBeenCalledTimes(1);
    expect(p.notify.mock.calls[0]![0]).toMatchObject({
      category: "REPONSE_NON_REMISE",
      payload: { nature: "retardee", submissionId: "sub-1" },
      dedupKey: "reponse-non-remise:rep-1:retardee",
    });
  });

  it("rejeu après l'alerte (colonne déjà posée) : aucune seconde alerte", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.replyFindUnique.mockResolvedValue({
      livraisonEvenement: "rebond-mou",
      livraisonLe: new Date(SURVENU.getTime() - 30 * 3600_000),
      alerteLivraisonLe: new Date(SURVENU.getTime() - 3600_000),
    });
    await POST(requete(evenement("softbounce", "452 mailbox full")));
    expect(p.replyUpdateMany).not.toHaveBeenCalled();
    expect(p.notify).not.toHaveBeenCalled();
  });

  it("deux rebonds mous qui se rejouent en même temps : la réclamation perdue n'alerte pas", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.replyFindUnique.mockResolvedValue({
      livraisonEvenement: "rebond-mou",
      livraisonLe: new Date(SURVENU.getTime() - 30 * 3600_000),
      alerteLivraisonLe: null,
    });
    p.replyUpdateMany.mockResolvedValue({ count: 0 });
    await POST(requete(evenement("softbounce", "452 mailbox full")));
    expect(p.notify).not.toHaveBeenCalled();
  });

  it("colonnes L4a absentes (P2022) : rien n'est écrit, l'état `sent` reste exact, 200 rendu", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.replyFindUnique.mockRejectedValue({ code: "P2022" });
    const res = await POST(requete(evenement("softbounce", "452 mailbox full")));
    expect(res.status).toBe(200);
    expect(p.replyUpdateMany).not.toHaveBeenCalled();
    expect(p.notify).not.toHaveBeenCalled();
  });
});

describe("L4b — rebond DUR : la dernière réponse partie, une seule fois", () => {
  it("🔴 deux réponses dans la fenêtre : seule la dernière change (la recherche est triée, une seule écriture)", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-recente"));
    await POST(requete(evenement("hardbounce")));

    const recherche = p.replyFindFirst.mock.calls[0]![0] as {
      orderBy: unknown;
      where: Record<string, unknown>;
    };
    expect(recherche.orderBy).toEqual({ sentAt: "desc" });
    expect(recherche.where["deliveryStatus"]).toEqual({ in: ["sent", "bounced"] });
    expect(ecritures()).toHaveLength(1);
    expect(ecritures()[0]!.where).toEqual({ id: "rep-recente", deliveryStatus: "sent" });
    expect(ecritures()[0]!.data["deliveryStatus"]).toBe("bounced");
    expect(ecritures()[0]!.data["livraisonEvenement"]).toBe("rebond-dur");
  });

  it("🔴 le motif écrit en base masque l'adresse que le serveur distant a citée", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    await POST(requete(evenement("hardbounce")));
    const motif = String(ecritures()[0]!.data["livraisonMotif"]);
    expect(motif).toContain("p****@societe.fr");
    expect(motif).not.toContain("prospect@");
  });

  it("rejeu du même rebond (la dernière est déjà rejetée) : aucune écriture, aucune seconde alerte", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1", "bounced"));
    await POST(requete(evenement("hardbounce")));
    expect(p.replyUpdateMany).not.toHaveBeenCalled();
    expect(p.notify).not.toHaveBeenCalled();
  });

  it("écriture perdue contre un renvoi concurrent (0 ligne) : pas d'alerte", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.replyUpdateMany.mockResolvedValue({ count: 0 });
    await POST(requete(evenement("hardbounce")));
    expect(p.notify).not.toHaveBeenCalled();
  });

  it("adresse inexistante : alerte Telegram « adresse-inexistante », clé par réponse et nature", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    await POST(requete(evenement("hardbounce")));
    expect(p.notify).toHaveBeenCalledTimes(1);
    expect(p.notify.mock.calls[0]![0]).toMatchObject({
      category: "REPONSE_NON_REMISE",
      payload: {
        submissionId: "sub-1",
        typeDemande: "Audit IA",
        nature: "adresse-inexistante",
        envoyeeLe: "2026-12-10T15:00:00.000Z",
        recueLe: "2026-12-09T08:00:00.000Z",
      },
      dedupKey: "reponse-non-remise:rep-1:adresse-inexistante",
    });
  });

  it("refus de politique (5.7.x) : nature « refusee »", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    await POST(requete(evenement("hardbounce", "550 5.7.1 message refused by policy")));
    expect(p.notify.mock.calls[0]![0]).toMatchObject({ payload: { nature: "refusee" } });
  });

  it("🔴 la charge Telegram ne porte ni adresse, ni nom, ni objet, ni extrait", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    await POST(requete(evenement("hardbounce")));
    const charge = JSON.stringify(p.notify.mock.calls[0]![0]);
    expect(charge).not.toContain("prospect");
    expect(charge).not.toContain("societe.fr");
    expect(charge).not.toContain("@");
    expect(charge).not.toContain("confidentiel");
    expect(charge).not.toContain(OBJET);
  });

  it("une panne de lecture du type de demande n'empêche pas l'alerte", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.submissionFindUnique.mockRejectedValue(new Error("base indisponible"));
    await POST(requete(evenement("hardbounce")));
    expect(p.notify).toHaveBeenCalledTimes(1);
    const payload = (p.notify.mock.calls[0]![0] as { payload: Record<string, unknown> }).payload;
    expect(payload).not.toHaveProperty("typeDemande");
    expect(payload["nature"]).toBe("adresse-inexistante");
  });

  it("colonnes L4a absentes (P2022) : retombe sur l'écriture de l'état seul, et alerte quand même", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.replyUpdateMany.mockRejectedValueOnce({ code: "P2022" }).mockResolvedValueOnce({ count: 1 });
    const res = await POST(requete(evenement("hardbounce")));
    expect(res.status).toBe(200);
    expect(ecritures()).toHaveLength(2);
    expect(ecritures()[1]).toEqual({
      where: { id: "rep-1", deliveryStatus: "sent" },
      data: { deliveryStatus: "bounced" },
    });
    expect(p.notify).toHaveBeenCalledTimes(1);
  });

  it("une autre erreur de base ne casse pas le webhook (200) et n'alerte pas", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.replyUpdateMany.mockRejectedValue(new Error("base indisponible"));
    const res = await POST(requete(evenement("hardbounce")));
    expect(res.status).toBe(200);
    expect(p.notify).not.toHaveBeenCalled();
    // L'alerte console existante part quand même.
    expect(p.creerOuDedup).toHaveBeenCalledTimes(1);
  });

  it("🔴 l'alerte console masque l'adresse et n'écrit plus l'objet (critique C14)", async () => {
    await POST(requete(evenement("hardbounce")));
    const alerte = p.creerOuDedup.mock.calls[0]![0] as { code: string; message: string };
    expect(alerte.code).toBe("email_rebond_dur");
    expect(alerte.message).toContain("p****@societe.fr");
    expect(alerte.message).not.toContain("prospect@");
    expect(alerte.message).not.toContain("confidentiel");
  });
});

describe("L4b — plainte pour spam : « signalée comme indésirable »", () => {
  it("🔴 marque la dernière réponse partie dans les 30 jours", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    await POST(requete(evenement("feedback_loop")));

    const recherche = p.replyFindFirst.mock.calls[0]![0] as {
      where: { sentAt: { gte: Date; lte: Date }; deliveryStatus: unknown };
      orderBy: unknown;
    };
    expect(recherche.orderBy).toEqual({ sentAt: "desc" });
    expect(recherche.where.deliveryStatus).toEqual({ in: ["sent", "delivered", "complained"] });
    expect(recherche.where.sentAt.lte.getTime() - recherche.where.sentAt.gte.getTime()).toBe(
      30 * 24 * 3600_000,
    );
    expect(ecritures()).toHaveLength(1);
    expect(ecritures()[0]!.where).toEqual({
      id: "rep-1",
      deliveryStatus: { in: ["sent", "delivered"] },
    });
    expect(ecritures()[0]!.data["deliveryStatus"]).toBe("complained");
    expect(ecritures()[0]!.data["livraisonEvenement"]).toBe("plainte");
    expect(p.notify.mock.calls[0]![0]).toMatchObject({
      category: "REPONSE_NON_REMISE",
      payload: { nature: "indesirable" },
      dedupKey: "reponse-non-remise:rep-1:indesirable",
    });
  });

  it("l'opposition est enregistrée même si la lecture des réponses échoue", async () => {
    p.replyFindFirst.mockRejectedValue(new Error("base indisponible"));
    const res = await POST(requete(evenement("feedback_loop")));
    expect(res.status).toBe(200);
    expect(p.opposition).toHaveBeenCalledTimes(1);
    expect(p.creerOuDedup).toHaveBeenCalledTimes(1);
  });

  it("rejeu : la dernière réponse est déjà « indésirable » → rien, aucune seconde alerte", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1", "complained"));
    await POST(requete(evenement("feedback_loop")));
    expect(p.replyUpdateMany).not.toHaveBeenCalled();
    expect(p.notify).not.toHaveBeenCalled();
  });

  it("aucune demande pour cette adresse : aucune lecture de réponse", async () => {
    p.submissionFindMany.mockResolvedValue([]);
    await POST(requete(evenement("feedback_loop")));
    expect(p.replyFindFirst).not.toHaveBeenCalled();
    expect(p.notify).not.toHaveBeenCalled();
  });

  it("colonnes L4a absentes (P2022) : retombe sur l'état seul", async () => {
    p.replyFindFirst.mockResolvedValue(reponse("rep-1"));
    p.replyUpdateMany.mockRejectedValueOnce({ code: "P2022" }).mockResolvedValueOnce({ count: 1 });
    await POST(requete(evenement("feedback_loop")));
    expect(ecritures()[1]!.data).toEqual({ deliveryStatus: "complained" });
    expect(p.notify).toHaveBeenCalledTimes(1);
  });
});
