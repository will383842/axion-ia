/** P-autonomie-10 — disjoncteur global : il arrête, il ne repart jamais seul, un doute arrête. */
import { describe, expect, it, vi } from "vitest";

import {
  CLE_DISJONCTEUR,
  dateRearmement,
  lireDisjoncteur,
  VARIABLE_REARMEMENT,
} from "../disjoncteur";
import { traiterDepense, traiterVerrou } from "../routes";

const NOW = new Date("2026-12-20T10:00:00Z");
const ilYA = (jours: number) => new Date(NOW.getTime() - jours * 24 * 3_600_000).toISOString();
// Plafonds de TEST injectés (les vrais sont des variables d'environnement, hors dépôt).
const PLAFONDS = { passage: 10, jour: 10, semaine: 20, mois: 30 };
const nuisible = (jours: number, retour?: string) => ({
  mesureApres: {
    final: true,
    verdict: "degradation_confirmee",
    mesureeLe: ilYA(jours),
    ...(retour ? { retour } : {}),
  },
});

function monter(
  o: {
    nuisibles?: unknown[];
    cumuls?: { jour?: string; semaine?: string; mois?: string };
    retenu?: unknown;
    rearme?: string;
  } = {},
) {
  const lignes = new Map<string, { value: unknown }>();
  if (o.retenu !== undefined) lignes.set(CLE_DISJONCTEUR, { value: o.retenu });
  const findMany = vi.fn(async (_a: unknown) => o.nuisibles ?? []);
  const $queryRaw = vi.fn(async () => [
    { passage: "0", jour: "0", semaine: "0", mois: "0", ...o.cumuls },
  ]);
  const prisma = {
    contentGenConfig: {
      findUnique: vi.fn(async (a: { where: { key: string } }) => lignes.get(a.where.key) ?? null),
      upsert: vi.fn(async (a: { where: { key: string }; update: { value: unknown } }) => {
        lignes.set(a.where.key, { value: a.update.value });
      }),
      create: vi.fn(async () => ({})),
    },
    seoModification: { findMany },
    $queryRaw,
    $transaction: vi.fn(),
  };
  const alerter = vi.fn(async () => undefined);
  const deps = {
    prisma: prisma as never,
    maintenant: NOW,
    plafonds: PLAFONDS,
    env: o.rearme ? { [VARIABLE_REARMEMENT]: o.rearme } : {},
    alerter,
  };
  return { prisma, lignes, alerter, deps };
}

describe("déclenchement", () => {
  it("rien à signaler : armé, rien n'est écrit", async () => {
    const m = monter();
    expect(await lireDisjoncteur(m.deps)).toEqual({ declenche: false });
    expect(m.prisma.contentGenConfig.upsert).not.toHaveBeenCalled();
    expect(m.alerter).not.toHaveBeenCalled();
  });

  it("1 nuisible : rien ; 2 nuisibles en 31 jours : arrêt retenu et alerte unique", async () => {
    expect((await lireDisjoncteur(monter({ nuisibles: [nuisible(1)] }).deps)).declenche).toBe(
      false,
    );
    const m = monter({ nuisibles: [nuisible(1), nuisible(30, "annulee")] });
    expect(await lireDisjoncteur(m.deps)).toEqual({ declenche: true, raison: "nuisibles" });
    expect(await lireDisjoncteur(m.deps)).toEqual({ declenche: true, raison: "nuisibles" });
    expect(m.alerter).toHaveBeenCalledTimes(1);
  });

  it("un verdict de plus de 31 jours ne compte plus ; un verdict sans date compte", async () => {
    const vieux = monter({ nuisibles: [nuisible(1), nuisible(32)] });
    expect((await lireDisjoncteur(vieux.deps)).declenche).toBe(false);
    const sansDate = { mesureApres: { final: true, verdict: "degradation_confirmee" } };
    const m = monter({ nuisibles: [nuisible(1), sansDate] });
    expect((await lireDisjoncteur(m.deps)).declenche).toBe(true);
  });

  it("la requête ne lit que les dégradations confirmées et finales", async () => {
    const m = monter();
    await lireDisjoncteur(m.deps);
    expect(m.prisma.seoModification.findMany.mock.calls[0]![0]).toMatchObject({
      // Sans ces colonnes, le regroupement par correction ne se ferait jamais en base réelle.
      select: { mesureApres: true, cibleType: true, prNumero: true, recette: true },
      where: {
        AND: [
          { mesureApres: { path: ["final"], equals: true } },
          { mesureApres: { path: ["verdict"], equals: "degradation_confirmee" } },
        ],
      },
    });
  });

  it("1 retour arrière raté suffit ; un retour réussi ou « à revenir » n'en est pas un", async () => {
    for (const r of ["erreur", "conflit", "avant_absent"])
      expect(await lireDisjoncteur(monter({ nuisibles: [nuisible(1, r)] }).deps)).toEqual({
        declenche: true,
        raison: "retour_rate",
      });
    for (const r of ["annulee", "deja_traitee", "a_revenir"])
      expect((await lireDisjoncteur(monter({ nuisibles: [nuisible(1, r)] }).deps)).declenche).toBe(
        false,
      );
  });

  it("registre des recettes : une correction ratée compte UNE fois, deux corrections arrêtent", async () => {
    const page = (prNumero: number | null, recette: string | null, retour = "a_revenir") => ({
      ...nuisible(1, retour),
      cibleType: "page_corrigee",
      prNumero,
      recette,
    });
    const lire = async (nuisibles: unknown[]) => lireDisjoncteur(monter({ nuisibles }).deps);
    const A = page(5001, "absente_du_plan");
    expect(await lire([A, A, A])).toEqual({ declenche: false });
    const arret = { declenche: true, raison: "nuisibles" };
    // Autre PR, autre cause, autre type : une seconde perte, donc l'arrêt.
    expect(await lire([A, page(5002, "absente_du_plan")])).toEqual(arret);
    expect(await lire([A, page(5001, "page_orpheline")])).toEqual(arret);
    expect(await lire([A, A, nuisible(1)])).toEqual(arret);
    // Correction inconnue : chaque ligne compte.
    expect(await lire([page(null, "absente_du_plan"), page(null, "absente_du_plan")])).toEqual(
      arret,
    );
    expect(await lire([page(5001, null), page(5001, null)])).toEqual(arret);
    // Un retour raté arrête toujours, même au sein d'une seule correction.
    expect(await lire([A, page(5001, "absente_du_plan", "erreur")])).toEqual({
      declenche: true,
      raison: "retour_rate",
    });
  });

  it("les autres types ne sont jamais regroupés, même avec la même PR et la même recette", async () => {
    for (const cibleType of ["article", "page_statique", "redirection_301", "pr", undefined]) {
      const l = { ...nuisible(1), cibleType, prNumero: 5001, recette: "absente_du_plan" };
      expect((await lireDisjoncteur(monter({ nuisibles: [l, l] }).deps)).declenche).toBe(true);
    }
  });

  it("dépense au plafond : rien ; au-delà, sur le jour, la semaine ou le mois : arrêt", async () => {
    const pile = { jour: "100000", semaine: "200000", mois: "300000" };
    expect((await lireDisjoncteur(monter({ cumuls: pile }).deps)).declenche).toBe(false);
    for (const c of [{ jour: "100001" }, { semaine: "200001" }, { mois: "300001" }])
      expect(await lireDisjoncteur(monter({ cumuls: c }).deps)).toEqual({
        declenche: true,
        raison: "cout_depasse",
      });
  });
});

describe("le doute arrête (échec fermé)", () => {
  it("état, journal ou registre de dépense illisible", async () => {
    const etat = monter();
    etat.prisma.contentGenConfig.findUnique.mockRejectedValue(new Error("base"));
    const journal = monter();
    journal.prisma.seoModification.findMany.mockRejectedValue(new Error("base"));
    const registre = monter();
    registre.prisma.$queryRaw.mockRejectedValue(new Error("base"));
    const incompris = monter({ retenu: { raison: "autre" } });
    for (const m of [etat, journal, registre, incompris]) {
      expect(await lireDisjoncteur(m.deps)).toEqual({ declenche: true, raison: "illisible" });
      expect(m.prisma.contentGenConfig.upsert).not.toHaveBeenCalled();
    }
  });

  it("enregistrement ou alerte en échec : l'arrêt vaut quand même", async () => {
    const m = monter({ nuisibles: [nuisible(1), nuisible(2)] });
    m.prisma.contentGenConfig.upsert.mockRejectedValue(new Error("base"));
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    expect((await lireDisjoncteur(m.deps)).declenche).toBe(true);
  });
});

describe("réarmement", () => {
  const retenu = { raison: "nuisibles", depuis: ilYA(40) };

  it("sans variable, l'arrêt dure même quand les faits ont disparu", async () => {
    expect((await lireDisjoncteur(monter({ retenu }).deps)).declenche).toBe(true);
  });

  it("une date postérieure au déclenchement réarme et oublie les faits antérieurs", async () => {
    const m = monter({ retenu, rearme: ilYA(1), nuisibles: [nuisible(2), nuisible(3)] });
    expect((await lireDisjoncteur(m.deps)).declenche).toBe(false);
  });

  it("de nouveaux faits après le réarmement redéclenchent, et l'arrêt est de nouveau retenu", async () => {
    const m = monter({ retenu, rearme: ilYA(5), nuisibles: [nuisible(1), nuisible(2)] });
    expect((await lireDisjoncteur(m.deps)).declenche).toBe(true);
    m.prisma.seoModification.findMany.mockResolvedValue([]);
    expect((await lireDisjoncteur(m.deps)).declenche).toBe(true);
  });

  it("date antérieure, invalide ou future : l'arrêt reste", async () => {
    for (const rearme of [ilYA(41), "oui", "true", "2026-13-45", ilYA(-1)])
      expect((await lireDisjoncteur(monter({ retenu, rearme }).deps)).declenche).toBe(true);
    expect(dateRearmement({ [VARIABLE_REARMEMENT]: "2026-12-19" }, NOW)?.toISOString()).toBe(
      "2026-12-19T00:00:00.000Z",
    );
  });
});

describe("routes de l'équipe", () => {
  const req = (corps: unknown) =>
    new Request("http://x/api/admin/seo-equipe", {
      method: "POST",
      headers: { authorization: "Bearer s" },
      body: JSON.stringify(corps),
    });
  const retenu = { raison: "nuisibles", depuis: ilYA(1) };

  it("déclenché : verrou refusé (409), aucun verrou posé", async () => {
    const m = monter({ retenu });
    const r = await traiterVerrou(req({ semaine: "2026-S51", mode: "secours", etat: "pris" }), {
      ...m.deps,
      jeton: "s",
    });
    expect(r.status).toBe(409);
    // Le workflow lit « déjà prise » comme un verrou resté pris : ce message ne doit pas l'imiter.
    expect((await r.json()).message).not.toMatch(/déjà prise/);
    expect(m.prisma.contentGenConfig.create).not.toHaveBeenCalled();
  });

  it("déclenché : conclure un verrou n'est pas bloqué par le disjoncteur", async () => {
    const m = monter({ retenu });
    await traiterVerrou(req({ semaine: "2026-S51", mode: "secours", etat: "echoue" }), {
      ...m.deps,
      jeton: "s",
    });
    const cles = m.prisma.contentGenConfig.findUnique.mock.calls.map((c) => c[0].where.key);
    expect(cles).not.toContain(CLE_DISJONCTEUR);
  });

  it("déclenché : réservation refusée, comptes payés et forfait, code sans chiffre", async () => {
    for (const compte of ["A", "forfait"]) {
      const m = monter({ retenu });
      const r = await traiterDepense(
        req({
          action: "reserver",
          semaine: "2026-S51",
          mode: "routine",
          compte,
          demande_usd: 8,
          cle_idem: "1-1-A",
          run_id: "1",
        }),
        { ...m.deps, jeton: "s" },
      );
      expect(r.status).toBe(409);
      expect((await r.json()).refus).toMatch(/^disjoncteur_[a-z_]+$/);
      expect(m.prisma.$transaction).not.toHaveBeenCalled();
    }
  });
});
