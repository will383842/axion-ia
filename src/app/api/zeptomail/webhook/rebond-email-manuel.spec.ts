// @vitest-environment node
//
// Rebond d'un e-mail écrit à la main (lot 3) : la DERNIÈRE ligne partie vers l'adresse est
// marquée ; un webhook reçu deux fois ne change qu'une fois ; le blocage se lève à la main.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type L = Record<string, unknown>;
const p = vi.hoisted(() => ({
  manuels: [] as Record<string, unknown>[],
  journal: [] as Record<string, unknown>[],
  alertes: [] as { message: string }[],
  ecritures: 0,
}));

vi.mock("@/lib/prisma", () => {
  const vaut = (l: L, where: L) =>
    Object.entries(where).every(([k, c]) => {
      if (c === null || typeof c !== "object") return l[k] === c;
      const o = c as { in?: unknown[]; not?: unknown; gte?: Date; lte?: Date };
      if (o.in) return o.in.includes(l[k]);
      if ("not" in o) return l[k] !== o.not;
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
  const trouves = (where: L) =>
    p.journal
      .filter((l) => vaut(l, where))
      .sort((a, b) => (b["createdAt"] as Date).getTime() - (a["createdAt"] as Date).getTime());
  const emailLog = {
    findFirst: async ({ where }: { where: L }) => trouves(where)[0] ?? null,
    findMany: async ({ where }: { where: L }) => trouves(where),
    update: async ({ where, data }: { where: L; data: L }) =>
      Object.assign(trouves(where)[0]!, data),
    updateMany: async ({ where, data }: { where: L; data: L }) => {
      const cibles = trouves(where);
      cibles.forEach((l) => Object.assign(l, data));
      return { count: cibles.length };
    },
    create: async ({ data }: { data: L }) =>
      p.journal.push({ id: `j-${p.journal.length}`, createdAt: new Date(), ...data }),
  };
  const tables: Record<string, unknown> = { emailManuel, emailLog };
  return {
    prisma: new Proxy({}, { get: (_t, nom: string) => tables[nom] ?? rien }),
  };
});
vi.mock("@/lib/redis", () => ({ redis: { get: vi.fn(), set: vi.fn() } }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: vi.fn(async (a: { message: string }) => {
    p.alertes.push(a);
  }),
}));
vi.mock("@/server/email/zeptomail-webhook-signature", () => ({
  verifierSignatureZeptomail: () => ({ ok: true }),
}));
vi.mock("@/server/newsletter/rebonds", () => ({ noterRebondSurAbonne: vi.fn() }));
vi.mock("@/server/email/webhook-battement", () => ({
  noterAppelRecu: vi.fn(),
  noterAppelWebhook: vi.fn(),
  noterRefusSignature: vi.fn(),
}));

import { POST } from "./route";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { adressesEnRebondDur, leverBlocageAdresse } from "@/server/email/rebond-dur";
import { lireRebondDur } from "@/server/email/verdict-envoi";
import { lireAdressesEnRebondDur } from "@/features/apporteurs-reseau/rebonds";

const MAIL = "nadia@exemple-fictif.fr";
const INSTANT = "2026-10-07T08:00:00Z";
const avant = (heures: number) => new Date(Date.parse(INSTANT) - heures * 3600_000);

async function rebondir(type: "hardbounce" | "softbounce", motif = "unknown user") {
  process.env["ZEPTOMAIL_WEBHOOK_KEY"] = "cle";
  const corps = JSON.stringify({
    event_name: type,
    event_message: {
      request_id: "req-1",
      email_info: { to: [{ email_address: { address: MAIL } }] },
      event_data: [{ details: [{ reason: motif, time: INSTANT }] }],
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
  p.journal = [];
  p.alertes = [];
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
    expect(await leverBlocageAdresse({ adresse: MAIL, parUserId: "u-1" })).toBe(2); // ligne manuelle + journal
    expect(await lireRebondDur(MAIL)).toBeNull();
  });
});

const envoiJournal = (heures: number): L => ({
  id: "j-auto",
  template: "devis-envoi",
  recipient: MAIL,
  status: "sent",
  createdAt: avant(heures),
  sentAt: avant(heures),
});

describe("webhook : le plus récent des deux tables seulement (A3)", () => {
  it("envoi automatique plus récent : lui seul rebondit", async () => {
    p.manuels = [ligne("manuel", 48)];
    p.journal = [envoiJournal(1)];
    await rebondir("hardbounce");
    expect(p.journal[0]!["status"]).toBe("bounced");
    expect(p.manuels[0]!["statut"]).toBe("envoye");
  });
  it("e-mail écrit à la main plus récent : lui seul, même si le webhook est répété", async () => {
    p.manuels = [ligne("manuel", 1)];
    p.journal = [envoiJournal(48)];
    await rebondir("hardbounce");
    await rebondir("hardbounce");
    expect(p.manuels[0]!["statut"]).toBe("rebondi");
    expect(p.journal[0]!["status"]).toBe("sent");
  });
  it("webhook répété d'un envoi automatique : l'e-mail écrit à la main reste intact", async () => {
    p.manuels = [ligne("manuel", 48)];
    p.journal = [envoiJournal(1)];
    await rebondir("hardbounce");
    await rebondir("hardbounce");
    expect(p.manuels[0]!["statut"]).toBe("envoye");
  });
});

describe("webhook : une adresse bloquée le dit et se débloque (angle C, point 2)", () => {
  const POLITIQUE = "554 message rejected by policy";
  it("premier contact, refus de politique : ligne au journal, alerte exacte, levée possible", async () => {
    p.manuels = [ligne("premier", 1)];
    await rebondir("hardbounce", POLITIQUE);
    expect(p.journal).toEqual([
      expect.objectContaining({
        template: "rebond-consigne",
        recipient: MAIL,
        status: "bounced",
        bounceType: "hard",
      }),
    ]);
    const message = p.alertes.at(-1)!.message;
    expect(message).toContain("l'adresse est bloquée");
    expect(message).toContain("lever le blocage depuis « E-mails envoyés »");
    expect(message).not.toContain("Aucun envoi n'a pu être rattaché");
    expect([...(await lireAdressesEnRebondDur([MAIL]))]).toEqual([MAIL]);
    await leverBlocageAdresse({ adresse: MAIL, parUserId: "u-1" });
    expect(await lireRebondDur(MAIL)).toBeNull();
  });
  it("webhook répété : une seule ligne au journal, même texte d'alerte", async () => {
    p.manuels = [ligne("premier", 1)];
    await rebondir("hardbounce", POLITIQUE);
    await rebondir("hardbounce", POLITIQUE);
    expect(p.journal).toHaveLength(1);
    expect(p.alertes.at(-1)!.message).toBe(p.alertes[0]!.message);
  });
  it("rebond mou : aucune ligne au journal", async () => {
    await rebondir("softbounce");
    expect(p.journal).toEqual([]);
  });
});

describe("webhook : bornes de la fenêtre (angle C, points 1 et 4)", () => {
  it.each([
    ["trop ancien (73 h)", 73],
    ["parti une heure après le rebond", -1],
  ])("e-mail %s : jamais marqué", async (_nom, heures) => {
    p.manuels = [ligne("hors", heures)];
    await rebondir("hardbounce");
    expect(p.manuels[0]!["statut"]).toBe("envoye");
  });
  it("refus immédiat : `envoyeLe` écrit juste après le rebond, la ligne est marquée", async () => {
    p.manuels = [ligne("immediat", -0.4 / 3600)];
    await rebondir("hardbounce");
    expect(p.manuels[0]!["statut"]).toBe("rebondi");
  });
});

describe("webhook : on compare des départs, pas des créations (relecture du lot 3)", () => {
  it.each([70, 100])(
    "un rappel créé %i h avant et parti 10 min avant le rebond : l'e-mail écrit à la main reste",
    async (heures) => {
      p.manuels = [ligne("manuel", 48)];
      p.journal = [{ ...envoiJournal(1 / 6), createdAt: avant(heures) }];
      await rebondir("hardbounce");
      expect(p.manuels[0]!["statut"]).toBe("envoye");
    },
  );
  it("créé après l'e-mail écrit à la main mais parti avant : c'est l'e-mail écrit à la main", async () => {
    p.manuels = [ligne("manuel", 10)];
    p.journal = [{ ...envoiJournal(20), createdAt: avant(1) }];
    await rebondir("hardbounce");
    expect(p.manuels[0]!["statut"]).toBe("rebondi");
    expect(p.journal[0]!["status"]).toBe("sent");
  });
  it("blocage levé : le même webhook répété ne le remet pas (refus de politique)", async () => {
    p.manuels = [ligne("manuel", 1)];
    await rebondir("hardbounce", "554 message rejected by policy");
    await leverBlocageAdresse({ adresse: MAIL, parUserId: "u-1" });
    await rebondir("hardbounce", "554 message rejected by policy");
    expect(await lireRebondDur(MAIL)).toBeNull();
  });
});
