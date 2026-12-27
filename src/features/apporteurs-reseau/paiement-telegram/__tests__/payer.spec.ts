import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    jetons: [] as Record<string, unknown>[],
    suivis: [] as Record<string, unknown>[],
    envoyes: [] as { texte: string; boutons?: { callbackData?: string }[][] }[],
    editions: [] as { messageId: number; texte: string }[],
    reponses: [] as string[],
    suppressions: [] as number[],
    forceReply: [] as string[],
    sentry: [] as unknown[],
    prochainMessage: 500,
    ibanActif: false,
    gel: false,
    choixExige: false,
    aFaire: [] as {
      apporteurId: string;
      numero: string;
      totalCents: number;
      facturesNonCouvertes?: string[];
    }[],
    marquerVerseRefus: null as string | null,
    marquerVerseLeve: false,
    suppressionEchoue: false,
  };
  const correspond = (l: Record<string, unknown>, where: Record<string, unknown>) =>
    Object.entries(where).every(([k, v]) => {
      if (v !== null && typeof v === "object" && "gt" in (v as object))
        return (l[k] as Date) > (v as { gt: Date }).gt;
      return (l[k] ?? null) === v;
    });
  return {
    etat,
    marquerVerse: vi.fn(),
    revalidatePath: vi.fn(),
    correspond,
  };
});

// Aléa figé : jetons (base64url) et empreintes (hex) sont déterministes, donc la valeur fictive
// « ZQ47 » (Q absent de l'hexadécimal) ne peut jamais y apparaître par hasard.
vi.mock("node:crypto", async (importOriginal) => {
  const reel = await importOriginal<typeof import("node:crypto")>();
  let n = 0;
  const randomBytes = (taille: number) => Buffer.alloc(taille, (++n % 200) + 1);
  return { ...reel, default: { ...reel, randomBytes }, randomBytes };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurPaiementTelegramJeton: {
      createMany: async ({ data }: { data: Record<string, unknown> }) => {
        if (h.etat.jetons.some((l) => l.empreinte === data.empreinte)) return { count: 0 };
        h.etat.jetons.push({ consommeAt: null, ...data });
        return { count: 1 };
      },
      findUnique: async ({ where }: { where: { empreinte: string } }) =>
        h.etat.jetons.find((l) => l.empreinte === where.empreinte) ?? null,
      updateMany: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const t = h.etat.jetons.filter((l) => h.correspond(l, where));
        for (const l of t) Object.assign(l, data);
        return { count: t.length };
      },
    },
    apporteurPaiementTelegram: {
      findUnique: async ({ where }: { where: { autofactureNumero: string } }) =>
        h.etat.suivis.find((l) => l.autofactureNumero === where.autofactureNumero) ?? null,
      updateMany: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const t = h.etat.suivis.filter((l) => h.correspond(l, where));
        for (const l of t) Object.assign(l, data);
        return { count: t.length };
      },
    },
    apporteurReseau: { findUnique: async () => ({ prenom: "Marie", nom: "Dupont", iban: "x" }) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("next/cache", () => ({ revalidatePath: h.revalidatePath }));
vi.mock("@sentry/nextjs", () => ({
  captureException: (e: unknown) => h.etat.sentry.push(e),
  captureMessage: (e: unknown) => h.etat.sentry.push(e),
}));
vi.mock("../../facturation", () => ({
  lireVirementsAFaire: async () => h.etat.aFaire,
  marquerVerse: h.marquerVerse,
}));
vi.mock("../../interrupteur-changement-iban", () => ({
  changementIbanActif: () => h.etat.ibanActif,
}));
vi.mock("../../virement-compte", () => ({
  demandesQuiGelent: async (ids: string[]) => new Map(h.etat.gel ? ids.map((i) => [i, {}]) : []),
  lireComptesVirement: async () => ({
    actuel: null,
    precedent: null,
    choixExige: h.etat.choixExige,
  }),
}));
vi.mock("@/server/notifications/channels/telegram-interactif", () => ({
  envoyerAvecBoutons: async (o: { texte: string; boutons?: { callbackData?: string }[][] }) => {
    h.etat.envoyes.push(o);
    return { ok: true, messageId: h.etat.prochainMessage++ };
  },
  editerMessage: async (o: { messageId: number; texte: string }) => {
    h.etat.editions.push(o);
    return { ok: true };
  },
  repondreAuClic: async (o: { texte?: string }) => {
    h.etat.reponses.push(o.texte ?? "");
    return { ok: true };
  },
}));
vi.mock("@/server/notifications/channels/telegram-reponse", () => ({
  envoyerMessageForceReply: async (o: { texte: string }) => {
    h.etat.forceReply.push(o.texte);
    return { ok: true, messageId: h.etat.prochainMessage++ };
  },
  supprimerMessage: async (id: number) => {
    h.etat.suppressions.push(id);
    return { ok: !h.etat.suppressionEchoue };
  },
}));

import { creerJetonAction } from "../jetons";
import { traiterClic, traiterReponse, type ContexteAdmin } from "../payer";

const NOW = new Date("2026-12-10T10:00:00Z");
const ADMIN = "123e4567-e89b-42d3-a456-426614174000";
const ctx = (over: Partial<ContexteAdmin> = {}): ContexteAdmin => ({
  fromId: "111",
  adminId: ADMIN,
  prenom: "Will",
  now: NOW,
  ...over,
});
const NUMERO = "AXI-APP-2026-0001";
const SALON = "-5279716584";

async function annonce(montantCents = 75_000, expire = 45 * 86_400_000): Promise<string> {
  const j = await creerJetonAction({
    action: "payer",
    numero: NUMERO,
    telegramUserId: "",
    montantCents,
    dureeMs: expire,
    now: NOW,
  });
  return j!;
}

/** Clic sur Payé → rend le jeton de confirmation lu dans les boutons envoyés. */
async function cliquerPaye(): Promise<string> {
  const j = await annonce();
  await traiterClic({ clicId: "c1", data: `p:${j}`, messageId: 10 }, ctx());
  const bouton = h.etat.envoyes.at(-1)?.boutons?.[0]?.[0]?.callbackData;
  expect(bouton).toMatch(/^o:/);
  return bouton!.slice(2);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS", SALON);
  Object.assign(h.etat, {
    jetons: [],
    suivis: [{ autofactureNumero: NUMERO, messageId: 10, payeAt: null }],
    envoyes: [],
    editions: [],
    reponses: [],
    suppressions: [],
    forceReply: [],
    sentry: [],
    prochainMessage: 500,
    ibanActif: false,
    gel: false,
    choixExige: false,
    aFaire: [{ apporteurId: "APP1", numero: NUMERO, totalCents: 75_000 }],
  });
  h.marquerVerse.mockImplementation(async (_a: string, _n: Date, numero: string) => {
    if (h.etat.marquerVerseLeve)
      throw Object.assign(new Error("secret ZQ47 IBAN"), { name: "PanneBase" });
    if (h.etat.marquerVerseRefus) return { ok: false, message: h.etat.marquerVerseRefus };
    h.etat.aFaire = [];
    return { ok: true, numeros: [numero], totalCents: 75_000 };
  });
  h.etat.marquerVerseRefus = null;
  h.etat.marquerVerseLeve = false;
  h.etat.suppressionEchoue = false;
});

describe("Payé → confirmation", () => {
  it("annonce valide : message de confirmation avec Oui/Non, annonce NON consommée", async () => {
    const j = await annonce();
    await traiterClic({ clicId: "c1", data: `p:${j}`, messageId: 10 }, ctx());
    expect(h.etat.envoyes).toHaveLength(1);
    expect(h.etat.envoyes[0]!.texte).toBe("Confirmer : 750 € virés à Marie D. ?");
    expect(h.etat.envoyes[0]!.boutons![0]!.map((b) => b.callbackData?.[0])).toEqual(["o", "n"]);
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.jetons.find((l) => l.action === "payer")!.consommeAt).toBeNull();
  });

  it("jeton falsifié, inconnu ou expiré → rien", async () => {
    await traiterClic({ clicId: "c", data: "p:AAAAAAAAAAAAAAAAAAAAAA", messageId: 1 }, ctx());
    await traiterClic({ clicId: "c", data: "p:court", messageId: 1 }, ctx());
    const expire = await annonce(75_000, -1000);
    await traiterClic({ clicId: "c", data: `p:${expire}`, messageId: 1 }, ctx());
    expect(h.etat.envoyes).toHaveLength(0);
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });

  it("gel → console, pas de confirmation", async () => {
    h.etat.gel = true;
    const j = await annonce();
    await traiterClic({ clicId: "c1", data: `p:${j}`, messageId: 10 }, ctx());
    expect(h.etat.reponses[0]).toBe("À faire dans la console");
    expect(h.etat.envoyes).toHaveLength(1);
    expect(h.etat.envoyes[0]!.texte).toMatch(/À faire dans la console : https?:\/\//);
    expect(h.etat.envoyes[0]!.boutons).toBeUndefined();
  });

  it("choix du compte exigé → console", async () => {
    h.etat.choixExige = true;
    const j = await annonce();
    await traiterClic({ clicId: "c1", data: `p:${j}`, messageId: 10 }, ctx());
    expect(h.etat.reponses[0]).toBe("À faire dans la console");
    expect(h.etat.envoyes).toHaveLength(1);
    expect(h.etat.envoyes[0]!.texte).toMatch(/À faire dans la console : https?:\/\//);
    expect(h.etat.envoyes[0]!.boutons).toBeUndefined();
  });

  it("montant changé depuis l'annonce → console", async () => {
    h.etat.aFaire = [{ apporteurId: "APP1", numero: NUMERO, totalCents: 70_000 }];
    const j = await annonce();
    await traiterClic({ clicId: "c1", data: `p:${j}`, messageId: 10 }, ctx());
    expect(h.etat.reponses[0]).toBe("À faire dans la console");
    expect(h.etat.envoyes).toHaveLength(1);
    expect(h.etat.envoyes[0]!.texte).toMatch(/À faire dans la console : https?:\/\//);
    expect(h.etat.envoyes[0]!.boutons).toBeUndefined();
  });

  it("encaissement du client non enregistré → console, rien n'est confirmé", async () => {
    h.etat.aFaire = [
      { apporteurId: "APP1", numero: NUMERO, totalCents: 75_000, facturesNonCouvertes: ["F-1"] },
    ];
    const j = await annonce();
    await traiterClic({ clicId: "c1", data: `p:${j}`, messageId: 10 }, ctx());
    expect(h.etat.envoyes[0]!.texte).toContain("Ne pas virer");
    expect(h.etat.envoyes[0]!.boutons).toBeUndefined();
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });

  it("déjà payé depuis la console → « Déjà traité »", async () => {
    h.etat.suivis[0]!.payeAt = NOW;
    h.etat.aFaire = []; // la source de vérité : plus rien à virer
    const j = await annonce();
    await traiterClic({ clicId: "c1", data: `p:${j}`, messageId: 10 }, ctx());
    expect(h.etat.reponses[0]).toBe("Déjà traité");
    expect(h.etat.envoyes).toHaveLength(0);
  });
});

describe("versement partiel puis suspension levée", () => {
  it("payeAt ancien mais numéro encore à virer : console « Reste à virer », jamais « Déjà traité »", async () => {
    h.etat.suivis[0]!.payeAt = NOW; // ligne héritée d'un versement partiel
    const j = await annonce();
    await traiterClic({ clicId: "c1", data: `p:${j}`, messageId: 10 }, ctx());
    expect(h.etat.reponses[0]).toBe("À faire dans la console");
    expect(h.etat.reponses).not.toContain("Déjà traité");
    expect(h.etat.envoyes[0]!.texte).toMatch(/Reste à virer/);
    expect(h.etat.envoyes[0]!.boutons).toBeUndefined();
  });

  it("Oui alors qu'il reste à virer : suivi remis à vide (réannonce), annonce NON figée en « Payé »", async () => {
    const o = await cliquerPaye();
    Object.assign(h.etat.suivis[0]!, { annonceAt: NOW, rappelJ3At: NOW });
    h.marquerVerse.mockImplementation(async (_a: string, _n: Date, numero: string) => ({
      ok: true,
      numeros: [numero],
      totalCents: 75_000,
    })); // aFaire reste rempli : une ligne suspendue levée
    await traiterClic({ clicId: "c2", data: `o:${o}`, messageId: 501 }, ctx());
    expect(h.etat.suivis[0]).toMatchObject({ payeAt: null, annonceAt: null, rappelJ3At: null });
    expect(h.etat.editions.some((e) => /Payé le/.test(e.texte))).toBe(false);
    expect(h.etat.editions.at(-1)!.texte).toMatch(/Il reste un montant à virer/);
  });
});

describe("panne pendant l'enregistrement", () => {
  it("marquerVerse lève : message d'erreur, clic répondu, message figé, Sentry neutre", async () => {
    const o = await cliquerPaye();
    h.etat.marquerVerseLeve = true;
    await traiterClic({ clicId: "c2", data: `o:${o}`, messageId: 501 }, ctx());
    const msg = "Erreur : vérifie l'état dans la console avant de recommencer.";
    expect(h.etat.editions.at(-1)).toMatchObject({ messageId: 501, texte: msg });
    expect(h.etat.reponses.at(-1)).toBe(msg);
    expect(h.etat.suivis[0]!.payeAt).toBeNull();
    expect(h.etat.sentry).toHaveLength(1);
    const e = h.etat.sentry[0] as Error;
    expect(e.name).toBe("PanneBase");
    expect(JSON.stringify([e.message, e.stack])).not.toMatch(/ZQ47|IBAN|secret/);
  });

  it("panne après la saisie des 4 caractères : message neuf, valeur jamais renvoyée", async () => {
    h.etat.ibanActif = true;
    const o = await cliquerPaye();
    await traiterClic({ clicId: "c2", data: `o:${o}`, messageId: 501 }, ctx());
    const demande = h.etat.prochainMessage - 1;
    h.etat.marquerVerseLeve = true;
    await traiterReponse(
      { messageId: 900, repondAMessageId: demande, texte: "ZQ47", chatId: SALON },
      ctx(),
    );
    expect(h.etat.envoyes.at(-1)!.texte).toBe(
      "Erreur : vérifie l'état dans la console avant de recommencer.",
    );
    expect(JSON.stringify([h.etat.envoyes, h.etat.sentry])).not.toMatch(/ZQ47/i);
  });
});

describe("Oui / Non", () => {
  it("Oui : marquerVerse appelée avec les bons arguments, suivi noté, annonce éditée", async () => {
    const o = await cliquerPaye();
    await traiterClic({ clicId: "c2", data: `o:${o}`, messageId: 501 }, ctx());
    expect(h.marquerVerse).toHaveBeenCalledTimes(1);
    expect(h.marquerVerse).toHaveBeenCalledWith("APP1", NOW, NUMERO, {
      acteurId: ADMIN,
      montantAttenduCents: 75_000,
    });
    expect(h.etat.suivis[0]).toMatchObject({ payeVia: "telegram", payeParAdminId: ADMIN });
    expect(h.revalidatePath).toHaveBeenCalledTimes(1);
    expect(h.etat.editions.find((e) => e.messageId === 10)!.texte).toBe(
      "✅ Payé le 10/12 par Will",
    );
  });

  it("double clic Oui (et rejeu) : un seul marquerVerse", async () => {
    const o = await cliquerPaye();
    await traiterClic({ clicId: "c2", data: `o:${o}`, messageId: 501 }, ctx());
    await traiterClic({ clicId: "c3", data: `o:${o}`, messageId: 501 }, ctx());
    expect(h.marquerVerse).toHaveBeenCalledTimes(1);
    expect(h.etat.reponses.at(-1)).toBe("Bouton expiré ou déjà utilisé");
  });

  it("Oui cliqué par une autre personne → rien, le jeton reste utilisable par le bon", async () => {
    const o = await cliquerPaye();
    await traiterClic({ clicId: "c2", data: `o:${o}`, messageId: 501 }, ctx({ fromId: "222" }));
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.jetons.find((l) => l.action === "confirmer")!.consommeAt).toBeNull();
  });

  it("Oui avec un jeton d'annonce (p) ou une action inattendue → rien", async () => {
    const j = await annonce();
    await traiterClic({ clicId: "c2", data: `o:${j}`, messageId: 501 }, ctx());
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });

  it("Oui sur un jeton expiré → rien", async () => {
    const o = await cliquerPaye();
    await traiterClic(
      { clicId: "c2", data: `o:${o}`, messageId: 501 },
      ctx({ now: new Date(NOW.getTime() + 6 * 60_000) }),
    );
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });

  it("déjà payé entre-temps (console) → « Déjà traité », pas de marquerVerse", async () => {
    const o = await cliquerPaye();
    h.etat.suivis[0]!.payeAt = NOW;
    h.etat.aFaire = [];
    await traiterClic({ clicId: "c2", data: `o:${o}`, messageId: 501 }, ctx());
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.editions.at(-1)!.texte).toBe("Déjà traité");
  });

  it("refus de marquerVerse (ex. montant différent) : rien n'est noté payé", async () => {
    const o = await cliquerPaye();
    h.etat.marquerVerseRefus = "Le montant à virer a changé depuis l'annonce.";
    await traiterClic({ clicId: "c2", data: `o:${o}`, messageId: 501 }, ctx());
    expect(h.etat.suivis[0]!.payeAt).toBeNull();
    expect(h.etat.editions.at(-1)!.texte).toMatch(/Refusé/);
  });

  it("Non : n'écrit rien, édite « Annulé », puis Oui est mort", async () => {
    const o = await cliquerPaye();
    await traiterClic({ clicId: "c2", data: `n:${o}`, messageId: 501 }, ctx());
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.suivis[0]!.payeAt).toBeNull();
    expect(h.etat.editions.at(-1)!.texte).toBe("Annulé");
    await traiterClic({ clicId: "c3", data: `o:${o}`, messageId: 501 }, ctx());
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });
});

describe("étape des 4 caractères", () => {
  async function jusquALaDemande(): Promise<number> {
    h.etat.ibanActif = true;
    const o = await cliquerPaye();
    await traiterClic({ clicId: "c2", data: `o:${o}`, messageId: 501 }, ctx());
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.forceReply).toHaveLength(1);
    return h.etat.prochainMessage - 1; // message du bot qui demande la saisie
  }
  const rep = (texte: string, demande: number) => ({
    messageId: 900,
    repondAMessageId: demande,
    texte,
    chatId: SALON,
  });

  it("réponse hors demande, suppression ratée par la route : « Supprime ton message », rien d'enregistré", async () => {
    await traiterReponse(
      {
        messageId: 901,
        repondAMessageId: 424242,
        texte: "ZQ47",
        chatId: SALON,
        dejaSupprime: false,
      },
      ctx(),
    );
    expect(h.etat.envoyes.at(-1)!.texte).toMatch(/^Supprime ton message/);
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(JSON.stringify(h.etat.envoyes)).not.toMatch(/ZQ47/);
  });

  it("réponse hors demande, message supprimé par la route : rien à dire", async () => {
    const avant = h.etat.envoyes.length;
    await traiterReponse(
      {
        messageId: 902,
        repondAMessageId: 424242,
        texte: "ZQ47",
        chatId: SALON,
        dejaSupprime: true,
      },
      ctx(),
    );
    expect(h.etat.envoyes).toHaveLength(avant);
  });

  it("bonne saisie : marquerVerse reçoit fin4Lue, message supprimé, jamais renvoyé en texte", async () => {
    const demande = await jusquALaDemande();
    await traiterReponse(rep("zq47", demande), ctx());
    expect(h.marquerVerse).toHaveBeenCalledWith("APP1", NOW, NUMERO, {
      acteurId: ADMIN,
      montantAttenduCents: 75_000,
      fin4Lue: "ZQ47",
    });
    expect(h.etat.suppressions).toContain(900);
    const tout = JSON.stringify([
      h.etat.envoyes,
      h.etat.editions,
      h.etat.reponses,
      h.etat.forceReply,
      h.etat.sentry,
      h.etat.jetons,
    ]);
    expect(tout).not.toMatch(/ZQ47/i);
    expect(h.etat.suivis[0]).toMatchObject({ payeVia: "telegram" });
  });

  it("mauvaise saisie : refus, message supprimé, rien noté payé, valeur absente des textes", async () => {
    const demande = await jusquALaDemande();
    h.etat.marquerVerseRefus = "Le RIB ouvert ne correspond pas au compte attendu.";
    await traiterReponse(rep("ZZ99", demande), ctx());
    expect(h.etat.suppressions).toContain(900);
    expect(h.etat.suivis[0]!.payeAt).toBeNull();
    expect(h.etat.envoyes.at(-1)!.texte).toMatch(/Refusé/);
    expect(JSON.stringify([h.etat.envoyes, h.etat.editions, h.etat.sentry])).not.toMatch(/ZZ99/i);
  });

  it("saisie mal formée (3 caractères) : refus sans appeler marquerVerse, message supprimé", async () => {
    const demande = await jusquALaDemande();
    await traiterReponse(rep("AB1", demande), ctx());
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.suppressions).toContain(900);
  });

  it("rejeu de la réponse : un seul marquerVerse", async () => {
    const demande = await jusquALaDemande();
    await traiterReponse(rep("ZQ47", demande), ctx());
    await traiterReponse(rep("ZQ47", demande), ctx());
    expect(h.marquerVerse).toHaveBeenCalledTimes(1);
  });

  it("suppression impossible : rien n'est enregistré, message « Supprime ton message »", async () => {
    const demande = await jusquALaDemande();
    h.etat.suppressionEchoue = true;
    await traiterReponse(rep("ZQ47", demande), ctx());
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.envoyes.at(-1)!.texte).toMatch(
      /^Supprime ton message : contrôle impossible, à faire dans la console/,
    );
    expect(JSON.stringify([h.etat.envoyes, h.etat.sentry])).not.toMatch(/ZQ47/i);
    expect(h.etat.suivis[0]!.payeAt).toBeNull();
  });

  it("déjà supprimée par la route : la suppression n'est pas refaite et la saisie est traitée", async () => {
    const demande = await jusquALaDemande();
    await traiterReponse({ ...rep("zq47", demande), dejaSupprime: true }, ctx());
    expect(h.etat.suppressions).not.toContain(900);
    expect(h.marquerVerse).toHaveBeenCalledTimes(1);
  });

  it("déjà supprimée par la route mais échec : rien enregistré", async () => {
    const demande = await jusquALaDemande();
    await traiterReponse({ ...rep("zq47", demande), dejaSupprime: false }, ctx());
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });

  it("déjà supprimée par la route en échec, réponse d'une autre personne : « Supprime ton message »", async () => {
    const demande = await jusquALaDemande();
    await traiterReponse({ ...rep("ZQ47", demande), dejaSupprime: false }, ctx({ fromId: "222" }));
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.envoyes.at(-1)!.texte).toMatch(/^Supprime ton message/);
  });

  it("réponse d'une autre personne : message supprimé, rien enregistré", async () => {
    const demande = await jusquALaDemande();
    await traiterReponse(rep("ZQ47", demande), ctx({ fromId: "222" }));
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.suppressions).toContain(900);
  });

  it("réponse expirée : rien enregistré", async () => {
    const demande = await jusquALaDemande();
    await traiterReponse(rep("ZQ47", demande), ctx({ now: new Date(NOW.getTime() + 6 * 60_000) }));
    expect(h.marquerVerse).not.toHaveBeenCalled();
  });

  it("réponse à un autre message : ignorée, pas supprimée", async () => {
    await jusquALaDemande();
    await traiterReponse(rep("ZQ47", 12345), ctx());
    expect(h.marquerVerse).not.toHaveBeenCalled();
    expect(h.etat.suppressions).toHaveLength(0);
  });
});
