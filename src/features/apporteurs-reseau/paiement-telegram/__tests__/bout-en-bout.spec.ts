/**
 * Bout en bout, au niveau du code (F6) : annonce → clic « Payé » → confirmation → 4 caractères → « Virement fait »
 * → suivi `payeVia = telegram` → pastille. Le vrai code (route, annonce, payer, jetons, suivi) tourne ;
 * seuls la base, Telegram, Redis, `marquerVerse` et la source des virements sont simulés.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const s = {
    suivis: [] as Record<string, unknown>[],
    jetons: [] as Record<string, unknown>[],
    vus: new Set<string>(),
    envoyes: [] as { texte: string; boutons?: { callbackData?: string }[][] }[],
    editions: [] as { messageId: number; texte: string }[],
    forceReply: [] as { texte: string; messageId: number }[],
    suppressions: [] as number[],
    suppressionEchoue: false,
    aFaire: [] as Record<string, unknown>[],
    prochainId: 500,
  };
  const ok = (l: Record<string, unknown>, k: string, v: unknown): boolean => {
    if (v !== null && typeof v === "object" && !(v instanceof Date)) {
      const o = v as Record<string, unknown>;
      if ("in" in o) return (o.in as unknown[]).includes(l[k]);
      if ("not" in o) return (l[k] ?? null) !== o.not;
      if ("gt" in o) return (l[k] as Date) > (o.gt as Date);
    }
    if (v instanceof Date) return (l[k] as Date | null)?.getTime() === v.getTime();
    return (l[k] ?? null) === v;
  };
  const corr = (l: Record<string, unknown>, w: Record<string, unknown>) =>
    Object.entries(w).every(([k, v]) => ok(l, k, v));
  const modele = (lignes: Record<string, unknown>[], cle: string) => ({
    createMany: async ({ data }: { data: Record<string, unknown> }) => {
      if (lignes.some((l) => l[cle] === data[cle])) return { count: 0 };
      lignes.push({
        messageId: null,
        annonceAt: null,
        rappelJ3At: null,
        rappelJ5At: null,
        rappelJ0At: null,
        payeAt: null,
        payeVia: null,
        consommeAt: null,
        ...data,
      });
      return { count: 1 };
    },
    findUnique: async ({ where }: { where: Record<string, unknown> }) =>
      lignes.find((l) => corr(l, where)) ?? null,
    findFirst: async ({ where }: { where: Record<string, unknown> }) =>
      lignes.find((l) => corr(l, where)) ?? null,
    findMany: async ({ where }: { where: Record<string, unknown> }) =>
      lignes.filter((l) => corr(l, where)).map((l) => ({ ...l })),
    updateMany: async ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      const t = lignes.filter((l) => corr(l, where));
      for (const l of t) Object.assign(l, data);
      return { count: t.length };
    },
  });
  return { s, modele, marquerVerse: vi.fn() };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurPaiementTelegram: h.modele(h.s.suivis, "autofactureNumero"),
    apporteurPaiementTelegramJeton: h.modele(h.s.jetons, "empreinte"),
    adminUser: {
      findUnique: async () => ({ status: "active", role: "super_admin", name: "Will Jullin" }),
    },
    apporteurReseau: { findUnique: async () => ({ prenom: "Marie", nom: "Dupont", iban: "x" }) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/redis", () => ({
  redis: {
    set: async (k: string) => {
      if (h.s.vus.has(k)) return null;
      h.s.vus.add(k);
      return "OK";
    },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("../../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../../facturation", () => ({
  lireVirementsAFaire: async () => h.s.aFaire,
  marquerVerse: h.marquerVerse,
}));
vi.mock("../../interrupteur-changement-iban", () => ({ changementIbanActif: () => true }));
vi.mock("../../virement-compte", () => ({
  demandesQuiGelent: async () => new Map(),
  gelDe: async () => null,
  lireComptesVirement: async () => ({ actuel: null, precedent: null, choixExige: false }),
}));
vi.mock("@/server/notifications/personne", async (orig) => ({
  ...(await orig<typeof import("@/server/notifications/personne")>()),
  lienConsole: (c: string) => `https://exemple.test/fr/console/${c}`,
}));
vi.mock("@/server/notifications/channels/telegram-interactif", () => ({
  envoyerAvecBoutons: async (o: (typeof h.s.envoyes)[number]) => {
    h.s.envoyes.push(o);
    return { ok: true, messageId: h.s.prochainId++ };
  },
  editerMessage: async (o: { messageId: number; texte: string }) => {
    h.s.editions.push(o);
    return { ok: true };
  },
  repondreAuClic: async () => ({ ok: true }),
}));
vi.mock("@/server/notifications/channels/telegram-reponse", () => ({
  envoyerMessageForceReply: async (o: { texte: string }) => {
    const messageId = h.s.prochainId++;
    h.s.forceReply.push({ texte: o.texte, messageId });
    return { ok: true, messageId };
  },
  supprimerMessage: async (id: number) => {
    h.s.suppressions.push(id);
    return { ok: !h.s.suppressionEchoue };
  },
}));

import { prisma } from "@/lib/prisma";
import { POST } from "../../../../app/api/telegram/paiements/route";
import { annoncerAVirer } from "../annonce";
import { lirePayesViaTelegram } from "../suivi";

const SECRET = "secret-de-test";
const SALON = "-5279716584";
const ADMIN_UUID = "123e4567-e89b-42d3-a456-426614174000";
const NUM = "AXI-APP-2026-0042";
let updateId = 1;

const envoyer = (corps: unknown, secret: string | null = SECRET) => {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (secret !== null) headers["x-telegram-bot-api-secret-token"] = secret;
  return POST(
    new Request("http://localhost/api/telegram/paiements", {
      method: "POST",
      headers,
      body: JSON.stringify(corps),
    }) as never,
  );
};
const clic = (data: string, from = 111) =>
  envoyer({
    update_id: updateId++,
    callback_query: {
      id: `cq${updateId}`,
      from: { id: from },
      data,
      message: { message_id: 10, chat: { id: Number(SALON) } },
    },
  });
const reponse = (texte: string, aMessage: number, messageId = 900, from = 111) =>
  envoyer({
    update_id: updateId++,
    message: {
      message_id: messageId,
      from: { id: from },
      chat: { id: Number(SALON) },
      text: texte,
      reply_to_message: { message_id: aMessage, from: { id: 9, is_bot: true } },
    },
  });

/** Annonce l'autofacture ; rend le jeton du bouton « Payé ». */
async function annoncer(): Promise<string> {
  expect(
    await annoncerAVirer({
      apporteurId: "a1",
      numero: NUM,
      echeance: new Date("2026-12-24T12:00:00Z"),
      prenomInitiale: "Marie D.",
    }),
  ).toBe(true);
  return h.s.envoyes.at(-1)!.boutons![0]![0]!.callbackData!;
}
/** Clic « Payé » puis « Oui » ; rend l'identifiant du message qui demande les 4 caractères. */
async function jusqueALaSaisie(payer: string): Promise<number> {
  await clic(payer);
  const oui = h.s.envoyes.at(-1)!.boutons![0]![0]!.callbackData!;
  expect(oui).toMatch(/^o:/);
  await clic(oui);
  return h.s.forceReply.at(-1)!.messageId;
}

beforeEach(() => {
  vi.stubEnv("TELEGRAM_PAIEMENTS_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("APPORTEUR_PAIEMENT_TELEGRAM_BOUTON_ENABLED", "true");
  vi.stubEnv("APPORTEUR_PAIEMENT_TELEGRAM_ENABLED", "true");
  vi.stubEnv("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", SALON);
  vi.stubEnv("APPORTEUR_PAIEMENT_TELEGRAM_ADMINS", `111:${ADMIN_UUID}`);
  // Les tableaux de suivis et de jetons sont liés aux simulations : on les vide sur place.
  Object.assign(h.s, {
    envoyes: [],
    editions: [],
    forceReply: [],
    suppressions: [],
    suppressionEchoue: false,
    prochainId: 500,
  });
  h.s.suivis.length = 0;
  h.s.jetons.length = 0;
  h.s.vus.clear();
  h.s.aFaire = [
    {
      apporteurId: "a1",
      apporteur: "Marie Dupont",
      numero: NUM,
      totalCents: 75_000,
      lignes: 1,
      emissionAt: new Date("2026-11-24T10:00:00Z"),
      paiementIntegralAt: null,
    },
  ];
  h.marquerVerse.mockReset();
  h.marquerVerse.mockImplementation(async (_a: string, _n: Date, numero: string) => {
    h.s.aFaire = [];
    return { ok: true, numeros: [numero], totalCents: 75_000 };
  });
});

describe("paiement Telegram : bout en bout", () => {
  it("annonce → Payé → Oui → 4 caractères → un seul « Virement fait » → payeVia telegram → pastille", async () => {
    const payer = await annoncer();
    const annonce = h.s.envoyes.at(-1)!.texte;
    expect(annonce).toContain("Marie D.");
    expect(annonce).toContain(NUM);
    expect(annonce).not.toMatch(/Dupont|FR76|IBAN/i);

    const demande = await jusqueALaSaisie(payer);
    expect(h.marquerVerse).not.toHaveBeenCalled();

    await reponse("ab12", demande);
    expect(h.s.suppressions).toContain(900); // le message portant les 4 caractères est supprimé
    expect(h.marquerVerse).toHaveBeenCalledTimes(1);
    expect(h.marquerVerse.mock.calls[0]![2]).toBe(NUM);
    expect(h.marquerVerse.mock.calls[0]![3]).toMatchObject({
      acteurId: ADMIN_UUID,
      montantAttenduCents: 75_000,
      fin4Lue: "AB12",
    });
    // Les 4 caractères ne ressortent dans aucun message du bot.
    expect(JSON.stringify([h.s.envoyes, h.s.editions])).not.toMatch(/AB12/i);

    const suivi = h.s.suivis.find((l) => l.autofactureNumero === NUM)!;
    expect(suivi.payeVia).toBe("telegram");
    expect(suivi.payeAt).toBeInstanceOf(Date);
    expect(suivi.payeParAdminId).toBe(ADMIN_UUID);

    // F6 : la console en tire la pastille.
    expect((await lirePayesViaTelegram([NUM, "AXI-APP-2026-0099"])).has(NUM)).toBe(true);
    expect((await lirePayesViaTelegram(["AXI-APP-2026-0099"])).size).toBe(0);
    // Sous vitest (jsdom), `URL` n'est pas celui de Node : on part de `import.meta.dirname` (chemin).
    const page = readFileSync(
      join(
        import.meta.dirname,
        "../../../../app/[locale]/(admin)/[adminPrefix]/apporteurs/commissions/page.tsx",
      ),
      "utf8",
    );
    expect(page).toMatch(/payesViaTelegram\.has\(c\.autofactureNumero\)/);
    expect(page).toContain("Payé via Telegram");
  });

  it("utilisateur non autorisé : refusé, rien n'est écrit ni enregistré", async () => {
    const payer = await annoncer();
    const avant = h.s.jetons.length;
    await clic(payer, 222);
    expect(h.s.jetons.length).toBe(avant);
    expect(h.s.envoyes).toHaveLength(1); // seulement l'annonce
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.s.suivis.find((l) => l.autofactureNumero === NUM)!.payeVia).toBeNull();
  });

  it("double clic sur « Oui » avant la saisie : une seule demande, puis un seul marquerVerse", async () => {
    const payer = await annoncer();
    await clic(payer);
    const oui = h.s.envoyes.at(-1)!.boutons![0]![0]!.callbackData!;
    expect(oui).toMatch(/^o:/);
    await clic(oui);
    await clic(oui);
    expect(h.s.forceReply).toHaveLength(1);
    const demande = h.s.forceReply[0]!.messageId;
    await reponse("ab12", demande, 901);
    // Même réponse rejouée (autre update_id) : le jeton de saisie est consommé.
    await reponse("ab12", demande, 902);
    expect(h.s.forceReply).toHaveLength(1);
    expect(h.marquerVerse).toHaveBeenCalledTimes(1);
  });

  describe("pastille : lirePayesViaTelegram", () => {
    const AUTRE = "AXI-APP-2026-0050";
    afterEach(() => vi.restoreAllMocks());

    it("table absente (P2021) : ensemble vide, sans exception", async () => {
      vi.spyOn(prisma.apporteurPaiementTelegram, "findMany").mockRejectedValueOnce({
        code: "P2021",
      } as never);
      const r = await lirePayesViaTelegram([NUM]);
      expect(r.size).toBe(0);
    });

    it("autre erreur : relancée, jamais avalée", async () => {
      vi.spyOn(prisma.apporteurPaiementTelegram, "findMany").mockRejectedValueOnce({
        code: "P1001",
      } as never);
      await expect(lirePayesViaTelegram([NUM])).rejects.toMatchObject({ code: "P1001" });
    });

    it("une ligne payeVia « console » reste SANS pastille", async () => {
      h.s.suivis.push({
        autofactureNumero: AUTRE,
        payeVia: "console",
        payeAt: new Date("2026-12-01T10:00:00Z"),
      });
      expect((await lirePayesViaTelegram([AUTRE])).size).toBe(0);
    });

    it("une seule requête pour plusieurs numéros, doublon compris", async () => {
      const espion = vi.spyOn(prisma.apporteurPaiementTelegram, "findMany");
      await lirePayesViaTelegram([NUM, AUTRE, NUM]);
      expect(espion).toHaveBeenCalledTimes(1);
      const where = (espion.mock.calls[0]![0] as { where: { autofactureNumero: { in: string[] } } })
        .where;
      expect(where.autofactureNumero.in).toEqual([NUM, AUTRE]);
    });
  });

  it("jeton expiré : refusé, aucun virement enregistré", async () => {
    const payer = await annoncer();
    for (const j of h.s.jetons) j.expireAt = new Date("2020-01-01T00:00:00Z");
    await clic(payer);
    expect(h.s.envoyes).toHaveLength(1); // aucune confirmation proposée
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });

  it("suppression du message impossible : « Supprime ton message », rien n'est enregistré", async () => {
    const payer = await annoncer();
    const demande = await jusqueALaSaisie(payer);
    h.s.suppressionEchoue = true;
    await reponse("ab12", demande);
    expect(h.s.envoyes.at(-1)!.texte).toMatch(/Supprime ton message/);
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.s.suivis.find((l) => l.autofactureNumero === NUM)!.payeVia).toBeNull();
  });

  it("secret du webhook faux ou absent : 401, rien n'est lu", async () => {
    const payer = await annoncer();
    expect((await clic.call(null, payer)).status).toBe(200); // contrôle : le bon secret passe
    const corps = {
      update_id: 9999,
      callback_query: {
        id: "x",
        from: { id: 111 },
        data: payer,
        message: { message_id: 10, chat: { id: Number(SALON) } },
      },
    };
    const avant = h.s.jetons.length;
    expect((await envoyer(corps, "faux")).status).toBe(401);
    expect((await envoyer(corps, null)).status).toBe(401);
    expect(h.s.jetons.length).toBe(avant);
    expect(h.s.vus.has("telegram-paiements:update:9999")).toBe(false);
  });
});
