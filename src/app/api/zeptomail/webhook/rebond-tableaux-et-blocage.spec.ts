// @vitest-environment node
//
// Défaut prouvé en production : une adresse au domaine inexistant a rebondi chez ZeptoMail, puis le
// site lui a renvoyé les rappels J-1 et H-1. Trois fermetures :
//   1. la charge réelle (TABLEAUX) est lue ;
//   2. un rebond dur SANS envoi rattaché bloque quand même l'adresse ;
//   3. un message authentifié mais illisible laisse une alerte sans donnée personnelle.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const p = vi.hoisted(() => ({
  emailLogFindFirst: vi.fn(),
  emailLogUpdate: vi.fn(),
  emailLogCreate: vi.fn(),
  signature: vi.fn(),
  creerOuDedup: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findFirst: (...a: unknown[]) => p.emailLogFindFirst(...a),
      update: (...a: unknown[]) => p.emailLogUpdate(...a),
      create: (...a: unknown[]) => p.emailLogCreate(...a),
    },
    submission: { findMany: vi.fn(async () => []) },
    submissionReply: { updateMany: vi.fn(async () => ({ count: 0 })) },
    jobApplicationReply: { findFirst: vi.fn(async () => null), updateMany: vi.fn() },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { get: vi.fn(), set: vi.fn() } }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: (...a: unknown[]) => p.creerOuDedup(...a),
}));
vi.mock("@/server/email/zeptomail-webhook-signature", () => ({
  verifierSignatureZeptomail: (...a: unknown[]) => p.signature(...a),
}));
vi.mock("@/server/newsletter/rebonds", () => ({ noterRebondSurAbonne: vi.fn() }));
vi.mock("@/server/email/webhook-battement", () => ({
  noterAppelRecu: vi.fn(),
  noterAppelWebhook: vi.fn(),
  noterRefusSignature: vi.fn(),
}));

import { POST } from "./route";

const reel = (type: string, adresse: string) =>
  JSON.stringify({
    event_name: [type],
    event_message: [
      {
        email_info: {
          subject: "Rappel de votre rendez-vous",
          to: [{ email_address: { address: adresse, name: "X" } }],
        },
        event_data: [
          {
            details: [
              {
                bounced_recipient: adresse,
                time: "2026-12-03T09:00:12Z",
                reason: "Domain not found",
                diagnostic_message: "smtp;550 5.1.2",
              },
            ],
            object: type,
          },
        ],
        request_id: "req-1",
      },
    ],
  });

const requete = (corps: string) =>
  new NextRequest("https://axion-ia.com/api/zeptomail/webhook", {
    method: "POST",
    headers: { "Producer-Signature": "t=1,s=x" },
    body: corps,
  });

beforeEach(() => {
  vi.clearAllMocks();
  process.env["ZEPTOMAIL_WEBHOOK_KEY"] = "cle-de-test";
  p.signature.mockReturnValue({ ok: true });
  p.emailLogFindFirst.mockResolvedValue(null);
  p.emailLogUpdate.mockResolvedValue({});
  p.emailLogCreate.mockResolvedValue({});
  p.creerOuDedup.mockResolvedValue(null);
});

describe("webhook — charge réelle en tableaux", () => {
  it("🔴 un rebond dur SANS envoi rattaché écrit la ligne qui bloque l'adresse", async () => {
    const res = await POST(requete(reel("hardbounce", "Jean@Domaine-Inexistant.fr")));
    expect(res.status).toBe(200);
    expect((await res.json()).rattache).toBe(false);
    expect(p.emailLogCreate).toHaveBeenCalledTimes(1);
    expect(p.emailLogCreate.mock.calls[0]![0].data).toMatchObject({
      recipient: "jean@domaine-inexistant.fr",
      status: "bounced",
      bounceType: "hard",
    });
  });

  it("un rebond dur RATTACHÉ marque l'envoi et n'ajoute pas de ligne", async () => {
    p.emailLogFindFirst.mockResolvedValue({ id: "log-1" });
    await POST(requete(reel("hardbounce", "a@b.fr")));
    expect(p.emailLogUpdate).toHaveBeenCalledTimes(1);
    expect(p.emailLogCreate).not.toHaveBeenCalled();
  });

  it("un rebond DOUX ne bloque rien", async () => {
    await POST(requete(reel("softbounce", "a@b.fr")));
    expect(p.emailLogCreate).not.toHaveBeenCalled();
  });
});

describe("webhook — message authentifié mais illisible", () => {
  it("🔴 un nom de rebond non reconnu laisse une alerte sans adresse", async () => {
    const res = await POST(
      requete(
        JSON.stringify({
          event_name: ["email_bounce_v2"],
          event_message: [{ x: "jean@exemple.fr" }],
        }),
      ),
    );
    expect((await res.json()).ignored).toBe("not_a_bounce");
    expect(p.creerOuDedup).toHaveBeenCalledTimes(1);
    const alerte = p.creerOuDedup.mock.calls[0]![0];
    expect(alerte.code).toBe("webhook_zeptomail_non_reconnu");
    expect(JSON.stringify(alerte)).not.toContain("jean@exemple.fr");
  });

  it("une ouverture d'e-mail ne déclenche aucune alerte", async () => {
    await POST(requete(JSON.stringify({ event_name: ["email_open"], event_message: [{}] })));
    expect(p.creerOuDedup).not.toHaveBeenCalled();
  });

  it("une signature invalide ne lit rien et ne bloque rien", async () => {
    p.signature.mockReturnValue({ ok: false, reason: "mismatch" });
    await POST(requete(reel("hardbounce", "a@b.fr")));
    expect(p.emailLogCreate).not.toHaveBeenCalled();
    expect(p.creerOuDedup).not.toHaveBeenCalled();
  });
});
