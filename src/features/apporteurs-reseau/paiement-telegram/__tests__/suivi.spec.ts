import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    suivis: [] as Record<string, unknown>[],
    jetons: [] as Record<string, unknown>[],
    absente: false,
    panne: false,
    aFaire: [] as { numero: string }[],
  };
  const sonde = () => {
    if (etat.absente) throw Object.assign(new Error("table absente"), { code: "P2021" });
    if (etat.panne) throw Object.assign(new Error("panne"), { code: "P1001" });
  };
  const correspond = (l: Record<string, unknown>, where: Record<string, unknown>) =>
    Object.entries(where).every(([k, v]) => {
      if (v !== null && typeof v === "object" && "gt" in (v as object))
        return (l[k] as Date) > (v as { gt: Date }).gt;
      return (l[k] ?? null) === v;
    });
  const modele = (lignes: Record<string, unknown>[], cle: string) => ({
    createMany: async ({ data }: { data: Record<string, unknown> }) => {
      sonde();
      if (lignes.some((l) => l[cle] === data[cle])) return { count: 0 };
      lignes.push({ consommeAt: null, ...data });
      return { count: 1 };
    },
    deleteMany: async ({ where }: { where: { expireAt: { lt: Date } } }) => {
      sonde();
      const sortis = lignes.filter((l) => (l.expireAt as Date) < where.expireAt.lt);
      for (const l of sortis) lignes.splice(lignes.indexOf(l), 1);
      return { count: sortis.length };
    },
    updateMany: async ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      sonde();
      const touchees = lignes.filter((l) => correspond(l, where));
      for (const l of touchees) Object.assign(l, data);
      return { count: touchees.length };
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

vi.mock("../../facturation", () => ({ lireVirementsAFaire: async () => h.aFaire }));

import {
  consommerJeton,
  creerJeton,
  creerSuiviSiAbsent,
  empreinteDuJeton,
  libererRappel,
  noterAnnonce,
  noterPaye,
  purgerJetonsExpires,
  reserverRappel,
} from "../suivi";

const NUM = "AXI-APT-2026-0001";
const MAINTENANT = new Date("2026-12-11T09:00:00Z");
const APRES = new Date("2026-12-11T09:05:00Z");
const jeton = (empreinte: string, expireAt: Date) => ({
  empreinte,
  action: "payer",
  numero: NUM,
  telegramUserId: null,
  montantCents: 12345,
  expireAt,
});

beforeEach(() => {
  h.suivis.length = 0;
  h.jetons.length = 0;
  h.absente = false;
  h.panne = false;
  h.aFaire.length = 0;
});

describe("suivi des paiements Telegram", () => {
  it("crée la ligne une seule fois", async () => {
    const e = { numero: NUM, apporteurId: "a1", chatId: "-100" };
    expect(await creerSuiviSiAbsent(e)).toBe("cree");
    expect(await creerSuiviSiAbsent(e)).toBe("existe");
    expect(h.suivis).toHaveLength(1);
  });

  it("réserve un rappel une seule fois, le libère, le réserve de nouveau", async () => {
    await creerSuiviSiAbsent({ numero: NUM, apporteurId: "a1", chatId: "-100" });
    expect(await reserverRappel(NUM, "j3", MAINTENANT)).toBe(true);
    expect(await reserverRappel(NUM, "j3", MAINTENANT)).toBe(false);
    expect(await reserverRappel(NUM, "j5", MAINTENANT)).toBe(true);
    await libererRappel(NUM, "j3");
    expect(await reserverRappel(NUM, "j3", MAINTENANT)).toBe(true);
  });

  it("note l'annonce, puis le paiement une seule fois", async () => {
    await creerSuiviSiAbsent({ numero: NUM, apporteurId: "a1", chatId: "-100" });
    expect(await noterAnnonce(NUM, 42, MAINTENANT)).toBe(true);
    expect(h.suivis[0]).toMatchObject({ messageId: 42, annonceAt: MAINTENANT });
    expect(await noterPaye(NUM, { via: "telegram", adminId: "ad1", now: MAINTENANT })).toBe(true);
    expect(await noterPaye(NUM, { via: "console", adminId: null, now: APRES })).toBe(false);
    expect(h.suivis[0]).toMatchObject({ payeVia: "telegram", payeParAdminId: "ad1" });
  });

  it("ne garde que l'empreinte sha256 du jeton", () => {
    const e = empreinteDuJeton("secret");
    expect(e).toBe(createHash("sha256").update("secret").digest("hex"));
    expect(e).toHaveLength(64);
  });

  it("jeton à usage unique : deux consommations, une seule réussit", async () => {
    const empreinte = empreinteDuJeton("j");
    await creerJeton(jeton(empreinte, APRES));
    const [a, b] = await Promise.all([
      consommerJeton(empreinte, MAINTENANT),
      consommerJeton(empreinte, MAINTENANT),
    ]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(h.jetons[0]?.consommeAt).toEqual(MAINTENANT);
  });

  it("jeton expiré ou inconnu : refusé", async () => {
    const empreinte = empreinteDuJeton("j");
    await creerJeton(jeton(empreinte, MAINTENANT));
    expect(await consommerJeton(empreinte, APRES)).toBe(false);
    expect(await consommerJeton("0".repeat(64), MAINTENANT)).toBe(false);
  });

  it("table absente (P2021) : résultat neutre, aucune exception", async () => {
    h.absente = true;
    expect(await creerSuiviSiAbsent({ numero: NUM, apporteurId: "a1", chatId: "c" })).toBe(
      "indisponible",
    );
    expect(await reserverRappel(NUM, "j0", MAINTENANT)).toBe(false);
    await expect(libererRappel(NUM, "j0")).resolves.toBeUndefined();
    expect(await noterAnnonce(NUM, 1, MAINTENANT)).toBe(false);
    expect(await noterPaye(NUM, { via: "telegram", adminId: null, now: MAINTENANT })).toBe(false);
    expect(await creerJeton(jeton("x".repeat(64), APRES))).toBe("indisponible");
    expect(await consommerJeton("x".repeat(64), MAINTENANT)).toBe(false);
  });

  it("une autre erreur que « table absente » est relancée", async () => {
    h.panne = true;
    await expect(reserverRappel(NUM, "j3", MAINTENANT)).rejects.toThrow("panne");
    await expect(consommerJeton("x".repeat(64), MAINTENANT)).rejects.toThrow("panne");
  });
});

describe("noterPaye et versement partiel", () => {
  it("numéro encore à virer : payeAt jamais posé, annonce et rappels remis à vide, rendu false", async () => {
    await creerSuiviSiAbsent({ numero: NUM, apporteurId: "a1", chatId: "-100" });
    await noterAnnonce(NUM, 42, MAINTENANT);
    await reserverRappel(NUM, "j3", MAINTENANT);
    await reserverRappel(NUM, "j5", MAINTENANT);
    h.aFaire.push({ numero: NUM });
    expect(await noterPaye(NUM, { via: "telegram", adminId: "ad1", now: APRES })).toBe(false);
    expect(h.suivis[0]).toMatchObject({
      annonceAt: null,
      rappelJ3At: null,
      rappelJ5At: null,
      rappelJ0At: null,
      payeAt: null,
    });
    // Plus à virer : le suivi est enfin noté payé.
    h.aFaire.length = 0;
    expect(await noterPaye(NUM, { via: "telegram", adminId: "ad1", now: APRES })).toBe(true);
    expect(h.suivis[0]).toMatchObject({ payeAt: APRES, payeVia: "telegram" });
  });
});

describe("noterPaye avec la liste déjà lue", () => {
  it("la liste fournie évite la lecture de la source ; numéro présent → suivi rouvert (payeVia compris)", async () => {
    await creerSuiviSiAbsent({ numero: NUM, apporteurId: "a1", chatId: "-100" });
    await noterAnnonce(NUM, 42, MAINTENANT);
    Object.assign(h.suivis[0]!, { payeAt: MAINTENANT, payeVia: "console", payeParAdminId: "ad1" });
    h.aFaire.push({ numero: "ne-doit-pas-etre-lu" });
    const base = { via: "telegram" as const, adminId: "ad1", now: APRES };
    expect(await noterPaye(NUM, { ...base, aVirer: [{ numero: NUM }] })).toBe(false);
    expect(h.suivis[0]).toMatchObject({
      annonceAt: null,
      payeAt: null,
      payeVia: null,
      payeParAdminId: null,
    });
    expect(await noterPaye(NUM, { ...base, aVirer: [] })).toBe(true);
  });
});

describe("purgerJetonsExpires", () => {
  it("supprime les jetons expirés depuis plus de 30 jours, garde les autres", async () => {
    const maintenant = new Date("2026-12-13T09:00:00Z");
    const jour = 24 * 3600 * 1000;
    await creerJeton(jeton("a".repeat(64), new Date(maintenant.getTime() - 31 * jour)));
    await creerJeton(jeton("b".repeat(64), new Date(maintenant.getTime() - 10 * jour)));
    await creerJeton(jeton("c".repeat(64), new Date(maintenant.getTime() + jour)));
    expect(await purgerJetonsExpires(maintenant)).toBe(1);
    expect(h.jetons.map((j) => j.empreinte)).toEqual(["b".repeat(64), "c".repeat(64)]);
  });

  it("table absente → 0 sans lever ; autre erreur relancée", async () => {
    h.absente = true;
    expect(await purgerJetonsExpires(new Date())).toBe(0);
    h.absente = false;
    h.panne = true;
    await expect(purgerJetonsExpires(new Date())).rejects.toThrow("panne");
  });
});
