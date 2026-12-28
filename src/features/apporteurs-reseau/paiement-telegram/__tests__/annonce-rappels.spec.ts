import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    suivis: [] as Record<string, unknown>[],
    jetons: [] as Record<string, unknown>[],
    envois: [] as {
      texte: string;
      boutons?: { texte: string; callbackData?: string; url?: string }[][];
      repondreA?: number;
    }[],
    echecEnvoi: false,
    lectures: 0,
    virements: [] as Record<string, unknown>[],
    apresLecture: null as null | (() => Promise<void>),
    prochainId: 100,
  };
  const correspond = (l: Record<string, unknown>, where: Record<string, unknown>) =>
    Object.entries(where).every(([k, v]) => {
      if (v !== null && typeof v === "object" && "in" in (v as object))
        return (v as { in: unknown[] }).in.includes(l[k]);
      if (v !== null && typeof v === "object" && "not" in (v as object))
        return (l[k] ?? null) !== (v as { not: unknown }).not;
      if (v !== null && typeof v === "object" && "gt" in (v as object))
        return (l[k] as Date) > (v as { gt: Date }).gt;
      if (v instanceof Date) return (l[k] as Date | null)?.getTime() === v.getTime();
      return (l[k] ?? null) === v;
    });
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
        ...data,
      });
      return { count: 1 };
    },
    findMany: async ({ where }: { where: Record<string, unknown> }) =>
      lignes.filter((l) => correspond(l, where)).map((l) => ({ ...l })), // copies : lecture d'un instant
    updateMany: async ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      const t = lignes.filter((l) => correspond(l, where));
      for (const l of t) Object.assign(l, data);
      return { count: t.length };
    },
  });
  return Object.assign(etat, { modele });
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurPaiementTelegram: h.modele(h.suivis, "autofactureNumero"),
    apporteurPaiementTelegramJeton: h.modele(h.jetons, "empreinte"),
  },
}));
vi.mock("@/server/notifications/channels/telegram-interactif", () => ({
  envoyerAvecBoutons: async (o: (typeof h.envois)[number]) => {
    if (h.echecEnvoi) return { ok: false, raison: "erreur_reseau" };
    h.envois.push(o);
    return { ok: true, messageId: h.prochainId++ };
  },
}));
vi.mock("../../facturation", () => ({
  lireVirementsAFaire: async () => {
    h.lectures += 1;
    const copie = [...h.virements];
    const apres = h.apresLecture;
    h.apresLecture = null; // une seule fois : la relecture voit l'état réel
    if (apres) await apres();
    return copie;
  },
}));
vi.mock("../../signaler", () => ({ signalerErreurReseau: vi.fn() }));
const gel = vi.hoisted(() => ({ ids: new Set<string>(), alertes: [] as string[][] }));
vi.mock("../../virement-compte", () => ({
  demandesQuiGelent: async (ids: string[]) =>
    new Map(ids.filter((i) => gel.ids.has(i)).map((i) => [i, { id: "d-" + i }])),
  gelDe: async (i: string) => (gel.ids.has(i) ? { id: "d-" + i } : null),
}));
vi.mock("../../alerte-virement-gele", () => ({
  alerterVirementsGeles: async (ids: string[]) => {
    gel.alertes.push([...ids]);
  },
}));
vi.mock("@/server/notifications/personne", async (orig) => ({
  ...(await orig<typeof import("@/server/notifications/personne")>()),
  lienConsole: (c: string) => `https://exemple.test/fr/console/${c}`,
}));

import { annoncerAVirer } from "../annonce";
import { passerRappelsPaiements } from "../rappels";
import { empreinteDuJeton } from "../suivi";

const NUM = "AXI-APP-2026-0007";
const ECHEANCE = new Date("2026-12-24T12:00:00Z");
const ARGS = {
  apporteurId: "a1",
  numero: NUM,
  echeance: ECHEANCE,
  prenomInitiale: "Marie D.",
};
// Émission 24/11 → échéance 24/12 (30 jours).
const virement = (extra: Record<string, unknown> = {}) => ({
  apporteurId: "a1",
  apporteur: "Marie Dupont",
  numero: NUM,
  totalCents: 75000,
  lignes: 1,
  emissionAt: new Date("2026-11-24T10:00:00Z"),
  paiementIntegralAt: null,
  ...extra,
});

beforeEach(() => {
  h.suivis.length = 0;
  h.jetons.length = 0;
  h.envois.length = 0;
  h.virements.length = 0;
  h.echecEnvoi = false;
  h.lectures = 0;
  h.apresLecture = null;
  process.env.APPORTEUR_PAIEMENT_TELEGRAM_ENABLED = "true";
  process.env.TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS = "-100";
});

describe("annoncerAVirer", () => {
  beforeEach(() => {
    h.virements.push(virement());
  });

  it("interrupteur éteint : rien", async () => {
    process.env.APPORTEUR_PAIEMENT_TELEGRAM_ENABLED = "false";
    await annoncerAVirer(ARGS);
    expect(h.envois).toHaveLength(0);
    expect(h.suivis).toHaveLength(0);
  });

  it("texte et boutons : prénom + initiale, montant fr-FR, jamais d'IBAN ni de nom complet", async () => {
    await annoncerAVirer(ARGS);
    const [m] = h.envois;
    expect(m!.texte).toBe(
      "💶 À payer : Marie D. · 750,00 € · Facture AXI-APP-2026-0007 · avant le 24/12",
    );
    expect(m!.texte).not.toMatch(/Dupont|IBAN|FR76|@/i);
    const [payer, console_] = m!.boutons![0]!;
    expect(payer!.callbackData).toMatch(/^p:[A-Za-z0-9_-]{22}$/);
    expect(Buffer.byteLength(payer!.callbackData!, "utf8")).toBeLessThanOrEqual(64);
    expect(console_!.url).toBe("https://exemple.test/fr/console/apporteurs/a1");
    expect(h.suivis[0]).toMatchObject({ messageId: 100 });
    expect(h.suivis[0]!.annonceAt).toBeInstanceOf(Date);
  });

  it("enregistre le jeton par son empreinte seule (45 jours, action payer)", async () => {
    await annoncerAVirer(ARGS);
    const jeton = h.envois[0]!.boutons![0]![0]!.callbackData!.slice(2);
    expect(h.jetons).toHaveLength(1);
    expect(h.jetons[0]).toMatchObject({
      empreinte: empreinteDuJeton(jeton),
      action: "payer",
      autofactureNumero: NUM,
      montantCents: 75000,
      telegramUserId: null,
    });
    expect(JSON.stringify(h.jetons)).not.toContain(jeton);
    const jours = ((h.jetons[0]!.expireAt as Date).getTime() - Date.now()) / 86400000;
    expect(jours).toBeGreaterThan(44.9);
    expect(jours).toBeLessThan(45.1);
  });

  it("idempotente : deux appels, un seul message", async () => {
    await annoncerAVirer(ARGS);
    await annoncerAVirer(ARGS);
    expect(h.envois).toHaveLength(1);
  });

  it("deux appels CONCURRENTS : un seul message (réservation en base avant l'envoi)", async () => {
    await Promise.all([annoncerAVirer(ARGS), annoncerAVirer(ARGS), annoncerAVirer(ARGS)]);
    expect(h.envois).toHaveLength(1);
    expect(h.suivis).toHaveLength(1);
    expect(h.suivis[0]!.messageId).not.toBeNull();
    expect(h.suivis[0]!.annonceAt).toBeInstanceOf(Date);
  });

  it("montant : jeton et texte portent le total à virer de la source de marquerVerse (reprise déduite)", async () => {
    // L'appelant ne fournit plus de montant ; la source dit 700,00 € (750 € moins une reprise de 50 €).
    h.virements.length = 0;
    h.virements.push(virement({ totalCents: 70000 }));
    await annoncerAVirer(ARGS);
    expect(h.envois[0]!.texte).toContain("700,00 €");
    expect(h.envois[0]!.texte).not.toContain("750,00 €");
    expect(h.jetons[0]).toMatchObject({ montantCents: 70000 });
  });

  it("montant : l'annonce et le rappel lisent la même source, donc le même jeton montant", async () => {
    h.virements.length = 0;
    h.virements.push(virement({ totalCents: 70000 }));
    await annoncerAVirer(ARGS);
    await passerRappelsPaiements(new Date("2026-12-24T07:00:00Z"));
    expect(h.envois).toHaveLength(2);
    expect(h.jetons.map((j) => j.montantCents)).toEqual([70000, 70000]);
  });

  it("rien à virer à la source (réglée, suspendue ou nulle) : aucune annonce", async () => {
    h.virements.length = 0;
    await annoncerAVirer(ARGS);
    expect(h.envois).toHaveLength(0);
    expect(h.suivis).toHaveLength(0);
  });

  it("déjà payée : jamais annoncée", async () => {
    h.suivis.push({
      autofactureNumero: NUM,
      apporteurId: "a1",
      chatId: "-100",
      messageId: null,
      annonceAt: null,
      rappelJ3At: null,
      rappelJ5At: null,
      rappelJ0At: null,
      payeAt: new Date(),
    });
    await annoncerAVirer(ARGS);
    expect(h.envois).toHaveLength(0);
  });

  it("envoi raté : rien de noté, nouvel essai possible", async () => {
    h.echecEnvoi = true;
    await annoncerAVirer(ARGS);
    expect(h.suivis[0]!.annonceAt).toBeNull();
    h.echecEnvoi = false;
    await annoncerAVirer(ARGS);
    expect(h.envois).toHaveLength(1);
  });
});

describe("passerRappelsPaiements", () => {
  const annoncee = (annonceAt: string, extra: Record<string, unknown> = {}) =>
    h.suivis.push({
      autofactureNumero: NUM,
      apporteurId: "a1",
      chatId: "-100",
      messageId: 42,
      annonceAt: new Date(annonceAt),
      rappelJ3At: null,
      rappelJ5At: null,
      rappelJ0At: null,
      payeAt: null,
      ...extra,
    });

  it("interrupteur éteint : rien", async () => {
    process.env.APPORTEUR_PAIEMENT_TELEGRAM_ENABLED = "false";
    h.virements.push(virement());
    await passerRappelsPaiements(new Date("2026-12-24T07:00:00Z"));
    expect(h.envois).toHaveLength(0);
  });

  it("jamais annoncée : annonce de rattrapage, sans rappel", async () => {
    h.virements.push(virement());
    await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.texte).toMatch(/^💶 À payer/);
  });

  it("J+3 : rappel neutre qui répond au message d'origine, avec bouton Payé neuf", async () => {
    h.virements.push(virement());
    annoncee("2026-11-24T10:00:00Z");
    await passerRappelsPaiements(new Date("2026-11-27T07:00:00Z"));
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.texte).toMatch(/^⏰ Toujours à payer : Marie D\./);
    expect(h.envois[0]!.repondreA).toBe(42);
    expect(h.envois[0]!.boutons![0]![0]!.callbackData).toMatch(/^p:/);
  });

  it("deux passages le même jour : un seul message par palier", async () => {
    h.virements.push(virement());
    annoncee("2026-11-24T10:00:00Z");
    await passerRappelsPaiements(new Date("2026-11-27T07:00:00Z"));
    await passerRappelsPaiements(new Date("2026-11-27T07:05:00Z"));
    expect(h.envois).toHaveLength(1);
  });

  it("envoi raté : palier libéré, rejoué le lendemain", async () => {
    h.virements.push(virement());
    annoncee("2026-11-24T10:00:00Z");
    h.echecEnvoi = true;
    await passerRappelsPaiements(new Date("2026-11-27T07:00:00Z"));
    expect(h.suivis[0]!.rappelJ3At).toBeNull();
    h.echecEnvoi = false;
    await passerRappelsPaiements(new Date("2026-11-28T07:00:00Z"));
    expect(h.envois).toHaveLength(1);
    expect(h.suivis[0]!.rappelJ3At).toBeInstanceOf(Date);
  });

  it("J-5 : 🟠 ; jour J : 🔴 aujourd'hui ; après : 🔴 dépassée", async () => {
    h.virements.push(virement());
    annoncee("2026-11-24T10:00:00Z", { rappelJ3At: new Date("2026-11-27T07:00:00Z") });
    await passerRappelsPaiements(new Date("2026-12-19T07:00:00Z"));
    await passerRappelsPaiements(new Date("2026-12-24T07:00:00Z"));
    expect(h.envois.map((e) => e.texte.slice(0, 30))).toEqual([
      expect.stringMatching(/^🟠 Échéance proche/),
      expect.stringMatching(/^🔴 Échéance aujourd'hui/),
    ]);
    h.suivis[0]!.rappelJ0At = null;
    await passerRappelsPaiements(new Date("2026-12-26T07:00:00Z"));
    expect(h.envois[2]!.texte).toMatch(/^🔴 Échéance dépassée/);
  });

  it("paliers cumulés : seul le plus grave part, les autres sont marqués faits", async () => {
    h.virements.push(virement());
    annoncee("2026-11-24T10:00:00Z");
    await passerRappelsPaiements(new Date("2026-12-26T07:00:00Z"));
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.texte).toMatch(/^🔴/);
    expect(h.suivis[0]).toMatchObject({
      rappelJ3At: expect.any(Date),
      rappelJ5At: expect.any(Date),
      rappelJ0At: expect.any(Date),
    });
    await passerRappelsPaiements(new Date("2026-12-27T07:00:00Z"));
    expect(h.envois).toHaveLength(1);
  });

  it("palier grave seul échu : TOUS les paliers moins graves sont marqués faits, même non échus", async () => {
    h.virements.push(virement());
    // Annoncée le 24/12 : J+3 pas échu ; le jour J (24/12) J-5 et J0 le sont. J0 part, J3 est marqué aussi.
    annoncee("2026-12-24T06:00:00Z");
    await passerRappelsPaiements(new Date("2026-12-24T07:00:00Z"));
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.texte).toMatch(/^🔴/);
    expect(h.suivis[0]).toMatchObject({
      rappelJ0At: expect.any(Date),
      rappelJ5At: expect.any(Date),
      rappelJ3At: expect.any(Date),
    });
    await passerRappelsPaiements(new Date("2026-12-28T07:00:00Z"));
    expect(h.envois).toHaveLength(1);
  });

  it("rattrapages : une seule lecture de la source, montant passé tel quel, plafond de 20 par passage", async () => {
    for (let i = 1; i <= 25; i++) {
      h.virements.push(
        virement({ numero: `AXI-APP-2026-${String(i).padStart(4, "0")}`, apporteurId: `a${i}` }),
      );
    }
    const bilan = await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    expect(bilan.annonces).toBe(20);
    expect(h.envois).toHaveLength(20);
    expect(h.lectures).toBe(1);
    // Le passage suivant reprend les 5 restantes.
    const suite = await passerRappelsPaiements(new Date("2026-12-01T07:10:00Z"));
    expect(suite.annonces).toBe(5);
    expect(h.envois).toHaveLength(25);
  });

  it("versement partiel (payeAt posé, numéro de nouveau à virer) : suivi rouvert, complément réannoncé UNE fois", async () => {
    h.virements.push(virement({ totalCents: 30000 }));
    annoncee("2026-11-24T10:00:00Z", {
      payeAt: new Date("2026-11-26T10:00:00Z"),
      payeVia: "telegram",
      rappelJ3At: new Date("2026-11-27T10:00:00Z"),
    });
    const bilan = await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    expect(bilan.annonces).toBe(1);
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.texte).toContain("300,00");
    expect(h.suivis[0]).toMatchObject({ payeAt: null, payeVia: null, rappelJ3At: null });
    expect(h.suivis[0]!.annonceAt).not.toBeNull();
    // Passage suivant : plus d'annonce.
    await passerRappelsPaiements(new Date("2026-12-01T07:10:00Z"));
    expect(h.envois).toHaveLength(1);
  });

  it("rouvrir le suivi passe AVANT le plafond de rattrapages : la ligne payée est rouverte même au plafond", async () => {
    for (let i = 0; i < 20; i++)
      h.virements.push(virement({ numero: `AXI-APP-2026-01${String(i).padStart(2, "0")}` }));
    h.virements.push(virement({ totalCents: 30000 }));
    annoncee("2026-11-24T10:00:00Z", {
      payeAt: new Date("2026-11-26T10:00:00Z"),
      payeVia: "telegram",
    });
    const bilan = await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    expect(bilan.annonces).toBe(20);
    expect(h.suivis.find((s) => s.autofactureNumero === NUM)).toMatchObject({
      payeAt: null,
      annonceAt: null,
    });
  });

  it("total nul ou négatif : sauté sans consommer de tentative (40 lignes vides n'empêchent pas la suivante)", async () => {
    for (let i = 0; i < 45; i++)
      h.virements.push(
        virement({
          numero: `AXI-APP-2026-02${String(i).padStart(2, "0")}`,
          totalCents: i % 2 ? 0 : -500,
        }),
      );
    h.virements.push(virement());
    const bilan = await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    expect(bilan.annonces).toBe(1);
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.texte).toContain(NUM);
  });

  it("après réouverture, l'annonce relit la source SANS montantCents : le montant réel, pas celui du passage", async () => {
    h.virements.push(virement({ totalCents: 30000 }));
    annoncee("2026-11-24T10:00:00Z", {
      payeAt: new Date("2026-11-26T10:00:00Z"),
      payeVia: "telegram",
    });
    // Entre la première lecture (passage) et la relecture (annonce), le reste à virer a changé.
    h.apresLecture = async () => {
      h.virements[0]!.totalCents = 20000;
    };
    await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    expect(h.lectures).toBe(2);
    expect(h.envois).toHaveLength(1);
    expect(h.envois[0]!.texte).toContain("200,00");
    expect(h.envois[0]!.texte).not.toContain("300,00");
  });

  it("après réouverture, source vidée entre les deux lectures : aucune annonce", async () => {
    h.virements.push(virement({ totalCents: 30000 }));
    annoncee("2026-11-24T10:00:00Z", {
      payeAt: new Date("2026-11-26T10:00:00Z"),
      payeVia: "telegram",
    });
    h.apresLecture = async () => {
      h.virements.length = 0;
    };
    await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    expect(h.envois).toHaveLength(0);
  });

  it("autofacture versée (sortie des virements à faire) : rien", async () => {
    annoncee("2026-11-24T10:00:00Z", { payeAt: new Date("2026-11-26T10:00:00Z") });
    await passerRappelsPaiements(new Date("2026-12-26T07:00:00Z"));
    expect(h.envois).toHaveLength(0);
    expect(h.suivis[0]!.payeAt).not.toBeNull(); // jamais remis à null
  });

  it("complément viré depuis la console pendant le passage (payeAt = T, numéro retiré après la lecture) : aucune annonce", async () => {
    h.virements.push(virement());
    const T = new Date("2026-11-26T10:00:00Z");
    annoncee("2026-11-24T10:00:00Z", { payeAt: T, payeVia: "telegram" });
    const { noterPaye } = await import("../suivi");
    // Après la lecture de la source par le passage, l'admin solde : le numéro sort des virements à faire.
    h.apresLecture = async () => {
      h.virements.length = 0;
      await noterPaye(NUM, {
        via: "console",
        adminId: "adm1",
        now: new Date("2026-12-01T06:59:00Z"),
        aVirer: [],
      });
    };
    const bilan = await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    expect(bilan.annonces).toBe(0);
    expect(h.envois).toHaveLength(0);
    // payeAt réécrit : une réouverture sur l'ancien T ne touche plus rien.
    expect(h.suivis[0]!.payeAt).toEqual(new Date("2026-12-01T06:59:00Z"));
    // Seul `payeAt` est réécrit : la trace du premier payeur reste.
    expect(h.suivis[0]!.payeVia).toBe("telegram");
  });

  it("le plafond de tentatives (40) borne les essais quand Telegram est en panne", async () => {
    for (let i = 1; i <= 60; i++) {
      h.virements.push(
        virement({ numero: `AXI-APP-2026-${String(i).padStart(4, "0")}`, apporteurId: `a${i}` }),
      );
    }
    h.echecEnvoi = true;
    await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    // Seules 40 lignes ont été créées (une par tentative), pas 60.
    expect(h.suivis).toHaveLength(40);
  });

  it("le plafond de 20 ne compte que les annonces réussies", async () => {
    for (let i = 1; i <= 25; i++) {
      h.virements.push(
        virement({ numero: `AXI-APP-2026-${String(i).padStart(4, "0")}`, apporteurId: `a${i}` }),
      );
    }
    h.echecEnvoi = true;
    const bilan = await passerRappelsPaiements(new Date("2026-12-01T07:00:00Z"));
    expect(bilan.annonces).toBe(0);
    expect(h.suivis.every((l) => l.annonceAt === null)).toBe(true);
  });

  it("autofacture sortie des virements à faire : rien", async () => {
    annoncee("2026-11-24T10:00:00Z");
    await passerRappelsPaiements(new Date("2026-12-26T07:00:00Z"));
    expect(h.envois).toHaveLength(0);
  });

  it("aucun message ne contient de nom complet, d'IBAN ni d'e-mail", async () => {
    h.virements.push(virement());
    annoncee("2026-11-24T10:00:00Z");
    await passerRappelsPaiements(new Date("2026-12-26T07:00:00Z"));
    for (const e of h.envois) expect(e.texte).not.toMatch(/Dupont|IBAN|FR76|@/i);
  });

  it("total nul ou négatif : ni annonce ni réouverture, la ligne payée garde sa trace", async () => {
    h.virements.push(virement({ totalCents: 0 }));
    h.suivis.push({
      autofactureNumero: NUM,
      apporteurId: "a1",
      messageId: 5,
      annonceAt: new Date("2026-11-25T10:00:00Z"),
      rappelJ3At: null,
      rappelJ5At: null,
      rappelJ0At: null,
      payeAt: new Date("2026-11-30T10:00:00Z"),
      payeVia: "telegram",
    });
    await passerRappelsPaiements(new Date("2026-12-26T07:00:00Z"));
    expect(h.envois).toHaveLength(0);
    expect(h.suivis[0]).toMatchObject({ payeVia: "telegram" });
    expect(h.suivis[0]!.payeAt).toBeInstanceOf(Date);
    expect(h.suivis[0]!.annonceAt).toBeInstanceOf(Date);
  });

  it("encaissement du client non enregistré : ni annonce ni rappel", async () => {
    h.virements.push({ ...virement(), facturesNonCouvertes: ["F-1"] } as never);
    await passerRappelsPaiements(new Date("2026-12-26T07:00:00Z"));
    expect(await annoncerAVirer(ARGS)).toBe(false);
    expect(h.envois).toHaveLength(0);
  });

  it("annoncerAVirer relit la source : total nul ou négatif → rien à annoncer", async () => {
    h.virements.length = 0;
    h.virements.push(virement({ totalCents: 0 }));
    expect(await annoncerAVirer(ARGS)).toBe(false);
    h.virements.length = 0;
    h.virements.push(virement({ totalCents: -500 }));
    expect(await annoncerAVirer(ARGS)).toBe(false);
    expect(h.envois).toHaveLength(0);
  });
});

describe("virement gelé (changement de compte en cours)", () => {
  beforeEach(() => {
    gel.ids.clear();
    gel.alertes.length = 0;
  });

  it("aucune annonce « à payer » pour la personne gelée", async () => {
    gel.ids.add("a1");
    expect(await annoncerAVirer(ARGS)).toBe(false);
    expect(h.envois).toHaveLength(0);
  });

  it("aucun rappel ni rattrapage : une alerte à part, puis reprise après la décision", async () => {
    gel.ids.add("a1");
    h.virements = [virement()];
    const b = await passerRappelsPaiements(new Date("2026-12-28T08:00:00Z"));
    expect(b).toEqual({ annonces: 0, rappels: 0 });
    expect(h.envois).toHaveLength(0);
    expect(gel.alertes).toEqual([["a1"]]);
    gel.ids.clear();
    const apres = await passerRappelsPaiements(new Date("2026-12-28T09:00:00Z"));
    expect(apres.annonces).toBe(1);
  });

  it("déjà annoncée puis gelée : plus aucun rappel, même le jour de l'échéance", async () => {
    h.virements = [virement()];
    await passerRappelsPaiements(new Date("2026-11-25T08:00:00Z"));
    const avant = h.envois.length;
    expect(avant).toBe(1);
    gel.ids.add("a1");
    const b = await passerRappelsPaiements(new Date("2026-12-24T08:00:00Z"));
    expect(b.rappels).toBe(0);
    expect(h.envois).toHaveLength(avant);
  });
});
