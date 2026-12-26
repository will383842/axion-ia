/**
 * Pilotage SEO — chaque action serveur d'ÉCRITURE refuse un compte sans droit d'écriture qui
 * l'appelle directement (POST forgé : aucun bouton, aucune page), AVANT toute lecture ou écriture.
 *
 * `pilotage-decider.spec.ts` couvre Valider / Refuser / Annuler (proposition). Ce fichier couvre
 * les quatre autres écritures de l'écran : mises à jour d'articles (valider, refuser), dépôt de la
 * lecture mensuelle et annulation directe d'un changement publié.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const decider = vi.fn();
const deposer = vi.fn();
const transaction = vi.fn();
const ajouter = vi.fn();
const rateLimit = vi.fn();

vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => rateLimit(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (...a: unknown[]) => transaction(...a) },
}));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
}));
vi.mock("@/server/queue/queues", () => ({
  majArticlesQueue: { add: (...a: unknown[]) => ajouter(...a) },
}));
vi.mock("@/server/seo-pilotage/maj-propositions/stockage", async (orig) => ({
  ...(await orig<object>()),
  decider: (...a: unknown[]) => decider(...a),
}));
vi.mock("@/server/seo-pilotage/ecran/lecture-manuelle-stockage", async (orig) => ({
  ...(await orig<object>()),
  deposerFiche: (...a: unknown[]) => deposer(...a),
}));

import { annulerModificationSeo } from "../pilotage-annuler";
import { deposerLectureMensuelleSeo } from "../pilotage-lecture-mensuelle";
import { refuserMajArticle, validerMajArticle } from "../pilotage-maj-articles";

const formulaire = (): FormData => {
  const f = new FormData();
  f.set("semaine", "2026-W49");
  f.set("slug", "un-article");
  return f;
};

const ACTIONS: ReadonlyArray<readonly [string, () => Promise<unknown>]> = [
  ["validerMajArticle", () => validerMajArticle(formulaire())],
  ["refuserMajArticle", () => refuserMajArticle(formulaire())],
  ["deposerLectureMensuelleSeo", () => deposerLectureMensuelleSeo(null, formulaire())],
  ["annulerModificationSeo", () => annulerModificationSeo("m1")],
];

function rienNEstAppele(): void {
  expect(decider).not.toHaveBeenCalled();
  expect(deposer).not.toHaveBeenCalled();
  expect(transaction).not.toHaveBeenCalled();
  expect(ajouter).not.toHaveBeenCalled();
  expect(rateLimit).not.toHaveBeenCalled();
}

describe("pilotage SEO : écritures refusées sans droit d'écriture", () => {
  beforeEach(() => {
    for (const m of [auth, decider, deposer, transaction, ajouter, rateLimit]) m.mockReset();
    rateLimit.mockResolvedValue({ allowed: true, count: 1 });
    process.env.MAJ_ARTICLES_ACTIVE = "true";
    process.env.MAJ_ARTICLES_OPPORTUNITES = "true";
  });

  it.each(ACTIONS)("%s : sans session, refus et rien n'est appelé", async (nom, action) => {
    auth.mockResolvedValue(null);
    if (nom === "deposerLectureMensuelleSeo") {
      // Refus rendu à l'écran avec la saisie (RELECTURE-407) : toujours sans rien écrire.
      await expect(action()).resolves.toMatchObject({ refus: "session_expiree" });
    } else {
      await expect(action()).rejects.toThrow("unauthorized");
    }
    rienNEstAppele();
  });

  it.each(ACTIONS)(
    "%s : compte en lecture seule (reader), refus et rien n'est appelé",
    async (_n, action) => {
      auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role: "reader" } });
      await expect(action()).rejects.toThrow("forbidden");
      rienNEstAppele();
    },
  );

  it.each(ACTIONS)("%s : rôle absent de la session = lecture seule, refus", async (_n, action) => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c" } });
    await expect(action()).rejects.toThrow("forbidden");
    rienNEstAppele();
  });

  it.each(ACTIONS)("%s : rôle inconnu, refus", async (_n, action) => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role: "viewer" } });
    await expect(action()).rejects.toThrow("forbidden");
    rienNEstAppele();
  });

  it("réécriture payante : un éditeur est refusé avec un message, rien n'est écrit ni posé", async () => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role: "editor" } });
    await expect(validerMajArticle(formulaire())).rejects.toThrow("resultat=maj_interdit");
    expect(decider).not.toHaveBeenCalled();
    expect(ajouter).not.toHaveBeenCalled();
    // Refuser ne coûte rien : il garde ce geste.
    decider.mockResolvedValue("ok");
    await expect(refuserMajArticle(formulaire())).rejects.toThrow("resultat=maj_refusee");
  });

  it.each(["admin", "super_admin"])("réécriture payante : %s peut la programmer", async (role) => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role } });
    decider.mockResolvedValue("ok");
    await expect(validerMajArticle(formulaire())).rejects.toThrow("resultat=maj_validee");
    expect(ajouter).toHaveBeenCalledOnce();
  });

  it("témoin positif : un administrateur passe la garde (les refus ci-dessus ne sont pas vides)", async () => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role: "admin" } });
    decider.mockResolvedValue("ok");
    deposer.mockResolvedValue({ ok: true });
    transaction.mockResolvedValue({ ok: true, cheminsARevalider: [] });
    await expect(refuserMajArticle(formulaire())).rejects.toThrow("NEXT_REDIRECT");
    expect(decider).toHaveBeenCalledOnce();
    await expect(deposerLectureMensuelleSeo(null, formulaire())).rejects.toThrow("NEXT_REDIRECT");
    expect(deposer).toHaveBeenCalledOnce();
    await annulerModificationSeo("m1");
    expect(transaction).toHaveBeenCalledOnce();
  });
});
