// @vitest-environment node
//
// Rebond d'un e-mail écrit à la main (lot 3) : la DERNIÈRE ligne partie vers l'adresse est
// marquée ; un webhook reçu deux fois ne change qu'une fois ; le blocage se lève à la main.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type L = Record<string, unknown>;
const p = vi.hoisted(() => ({ manuels: [] as Record<string, unknown>[], ecritures: 0 }));

vi.mock("@/lib/prisma", () => {
  const vaut = (l: L, where: L) =>
    Object.entries(where).every(([k, c]) => {
      if (c === null || typeof c !== "object") return l[k] === c;
      const o = c as { in?: unknown[]; gte?: Date; lte?: Date };
      if (o.in) return o.in.includes(l[k]);
      const t = (l[k] as Date | null)?.getTime();
      return t !== undefined && t >= o.gte!.getTime() && t <= o.lte!.getTime();
    });
  const rien = {
    findFirst: async () => null,
    findMany: async () => [],
    findUnique: async () => null,
    update: async () => ({}),
    updateMany: async () => ({ count: 0 }),
    create: async () => ({}),
  };
  const emailManuel = {
    findFirst: async ({ where }: { where: L }) =>
      p.manuels
        .filter((l) => vaut(l, where))
        .sort((a, b) => (b["envoyeLe"] as Date).getTime() - (a["envoyeLe"] as Date).getTime())[0] ??
      null,
    findMany: async ({ where }: { where: L }) => p.manuels.filter((l) => vaut(l, where)),
    updateMany: async ({ where, data }: { where: L; data: L }) => {
      const cibles = p.manuels.filter((l) => vaut(l, where));
      cibles.forEach((l) => Object.assign(l, data));
      p.ecritures += cibles.length;
      return { count: cibles.length };
    },
  };
  return {
    prisma: new Proxy({}, { get: (_t, nom) => (nom === "emailManuel" ? emailManuel : rien) }),
  };
});
vi.mock("@/lib/redis", () => ({ redis: { get: vi.fn(), set: vi.fn() } }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: vi.fn(async () => {}),
}));
vi.mock("@/server/email/zeptomail-webhook-signature", () => ({
  verifierSignatureZeptomail: () => ({ ok: true }),
}));
vi.mock("@/server/newsletter/rebonds", () => ({ noterRebondSurAbonne: vi.fn() }));
vi.mock("@/server/email/webhook-battement", () => ({
  noterAppelRecu: vi.fn(),
  noterAppelWebhook: vi.fn(),
}));

import { POST } from "./route";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { adressesEnRebondDur, leverBlocageAdresse } from "@/server/email/rebond-dur";
import { lireRebondDur } from "@/server/email/verdict-envoi";

const MAIL = "nadia@exemple-fictif.fr";
const INSTANT = "2026-10-07T08:00:00Z";
const avant = (heures: number) => new Date(Date.parse(INSTANT) - heures * 3600_000);

async function rebondir(type: "hardbounce" | "softbounce") {
  process.env["ZEPTOMAIL_WEBHOOK_KEY"] = "cle";
  const corps = JSON.stringify({
    event_name: type,
    event_message: {
      request_id: "req-1",
      email_info: { to: [{ email_address: { address: MAIL } }] },
      event_data: [{ details: [{ reason: "unknown user", time: INSTANT }] }],
    },
  });
  await POST(new NextRequest("http://x/api/zeptomail/webhook", { method: "POST", body: corps }));
}

const ligne = (id: string, heures: number): L => ({
  id,
  destinataireHash: hashEmailForLookup(MAIL),
  statut: "envoye",
  envoyeLe: avant(heures),
  rebondType: null,
  rebondiLe: null,
});

beforeEach(() => {
  p.manuels = [ligne("ancienne", 48), ligne("derniere", 1)];
  p.ecritures = 0;
});

describe("webhook : rebond sur un e-mail écrit à la main", () => {
  it("dur : la dernière ligne seule passe « rebondi » ; reçu deux fois, un seul changement", async () => {
    await rebondir("hardbounce");
    await rebondir("hardbounce");
    expect(p.manuels.map((l) => l["statut"])).toEqual(["envoye", "rebondi"]);
    expect(p.manuels[1]!["rebondType"]).toBe("hard");
    expect(p.ecritures).toBe(1);
  });
  it("mou : noté, l'état reste « envoye », aucun blocage", async () => {
    await rebondir("softbounce");
    expect(p.manuels[1]).toMatchObject({ statut: "envoye", rebondType: "soft" });
    expect(await lireRebondDur(MAIL)).toBeNull();
  });
  it("le blocage se voit et se lève à la main", async () => {
    await rebondir("hardbounce");
    expect(await lireRebondDur(MAIL)).not.toBeNull();
    expect([...(await adressesEnRebondDur([MAIL]))]).toEqual([MAIL]);
    expect(await leverBlocageAdresse({ adresse: MAIL, parUserId: "u-1" })).toBe(1);
    expect(await lireRebondDur(MAIL)).toBeNull();
  });
});
