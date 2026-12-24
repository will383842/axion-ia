import { beforeEach, describe, expect, it, vi } from "vitest";

const verdicts = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("../../actions/verdict-recette", () => ({ lireVerdictsParRecette: verdicts.lire }));

import { CLE_DISJONCTEUR } from "../../equipe/disjoncteur";
import { CLE_ECART_PLAN } from "../../inventaire/ecart-plan";
import { CLE_FUSION_AUTO, jetonFusion, traiterFusion } from "../journal";

const NOW = new Date("2026-12-24T12:00:00.000Z");
const SHA = "a".repeat(40);
const reserver = (o: object = {}) => ({
  action: "reserver",
  pr: 5,
  sha: SHA,
  recette: "absente_du_plan",
  chemins: ["/fr/une-page"],
  run_id: "77",
  ...o,
});

function base() {
  const lignes = new Map<string, { value: unknown; updatedAt: Date }>();
  let version = 0;
  const poser = (key: string, value: unknown) =>
    lignes.set(key, { value: structuredClone(value), updatedAt: new Date(++version) });
  poser(CLE_ECART_PLAN, {
    jour: "2026-12-24",
    horsPlan: { total: 2, chemins: ["/fr/autre", "/fr/une-page"] },
    retireesAuPlan: { total: 0, chemins: [] },
  });
  const prisma = {
    contentGenConfig: {
      findUnique: async (a: { where: { key: string } }) =>
        structuredClone(lignes.get(a.where.key) ?? null),
      upsert: async () => undefined,
      create: async (a: { data: { key: string; value: unknown } }) => {
        if (lignes.has(a.data.key)) throw Object.assign(new Error("x"), { code: "P2002" });
        poser(a.data.key, a.data.value);
      },
      updateMany: async (a: {
        where: { key: string; updatedAt: Date };
        data: { value: unknown };
      }) => {
        if (lignes.get(a.where.key)?.updatedAt.getTime() !== a.where.updatedAt.getTime())
          return { count: 0 };
        poser(a.where.key, a.data.value);
        return { count: 1 };
      },
    },
    seoModification: { findMany: async () => [] },
    $queryRaw: async () => [{ passage: "0", jour: "0", semaine: "0", mois: "0" }],
  };
  const appeler = async (corps: unknown, maintenant = NOW, jeton = "bon") => {
    const r = await traiterFusion(
      new Request("https://x.test/", {
        method: corps === undefined ? "GET" : "POST",
        headers: { authorization: `Bearer ${jeton}` },
        ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
      }),
      {
        prisma: prisma as never,
        jeton: "bon",
        maintenant,
        plafonds: { passage: 10, jour: 10, semaine: 20, mois: 30 },
        env: {},
      },
    );
    return { status: r.status, corps: r.status === 404 ? null : await r.json() };
  };
  return { poser, appeler, journal: () => lignes.get(CLE_FUSION_AUTO)?.value as never };
}
const plusTard = (min: number) => new Date(NOW.getTime() + min * 60_000);
const conclure = (o: object = {}) => ({
  action: "conclure",
  pr: 5,
  sha: SHA,
  etat: "fusionnee",
  run_id: "77",
  ...o,
});

beforeEach(() => {
  verdicts.lire.mockReset().mockResolvedValue([
    { recette: "absente_du_plan", typePage: "autre", verdict: "efficace" },
    { recette: "redirection", typePage: "autre", verdict: "efficace" },
  ]);
});

describe("réservation", () => {
  it("accordée, tracée, puis conclue", async () => {
    const b = base();
    expect(await b.appeler(reserver())).toEqual({ status: 200, corps: { ok: true } });
    expect((await b.appeler(undefined)).corps.en_cours).toEqual({
      pr: 5,
      sha: SHA,
      perimee: false,
    });
    expect((await b.appeler(conclure())).corps).toEqual({ ok: true });
    expect(b.journal()).toMatchObject({ fusions: [{ pr: 5, etat: "fusionnee", pages: 1 }] });
  });

  it("deux réservations en même temps : une seule gagne", async () => {
    for (const amorcee of [false, true]) {
      const b = base();
      if (amorcee) b.poser(CLE_FUSION_AUTO, { fusions: [], refus: [] });
      const r = await Promise.all([
        b.appeler(reserver()),
        b.appeler(reserver({ pr: 6, run_id: "78" })),
      ]);
      expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
      expect((b.journal() as { fusions: unknown[] }).fusions).toHaveLength(1);
    }
  });

  it("une fusion par 24 heures glissantes ; un commit déjà tenté ne se rejoue pas", async () => {
    const b = base();
    await b.appeler(reserver());
    expect((await b.appeler(reserver({ pr: 6 }))).corps.motif).toBe("fusion_en_cours");
    await b.appeler(conclure());
    expect((await b.appeler(reserver({ pr: 6 }), plusTard(23 * 60))).corps.motif).toBe(
      "plafond_24h",
    );
    expect((await b.appeler(reserver({ pr: 6 }), plusTard(24 * 60))).status).toBe(200);
    await b.appeler(conclure({ pr: 6, etat: "echouee" }), plusTard(24 * 60));
    expect((await b.appeler(reserver({ pr: 6 }), plusTard(24 * 60))).corps.motif).toBe(
      "deja_tentee",
    );
  });

  it("seul le passage qui a réservé conclut, ou un autre après 30 minutes", async () => {
    const b = base();
    await b.appeler(reserver());
    expect((await b.appeler(conclure({ run_id: "78" }), plusTard(29))).status).toBe(409);
    expect((await b.appeler(undefined, plusTard(30))).corps.en_cours.perimee).toBe(true);
    expect((await b.appeler(conclure({ run_id: "78" }), plusTard(30))).status).toBe(200);
  });
});

describe("refus de fond, tracés", () => {
  it("disjoncteur déclenché", async () => {
    const b = base();
    b.poser(CLE_DISJONCTEUR, { raison: "nuisibles", depuis: NOW.toISOString() });
    expect((await b.appeler(reserver())).corps.motif).toBe("disjoncteur");
    expect(b.journal()).toMatchObject({ fusions: [], refus: [{ pr: 5, motif: "disjoncteur" }] });
  });

  it("recette jamais prouvée, ou page sans le défaut", async () => {
    const b = base();
    expect((await b.appeler(reserver({ chemins: ["/fr/inconnue"] }))).corps.motif).toBe(
      "page_non_concernee",
    );
    verdicts.lire.mockResolvedValue([]);
    expect((await b.appeler(reserver())).corps.motif).toBe("recette_non_eprouvee");
  });

  it("recette hors liste, verdicts illisibles, journal illisible", async () => {
    const b = base();
    expect((await b.appeler(reserver({ recette: "titre_absent" }))).corps.motif).toBe("recette");
    verdicts.lire.mockRejectedValue(new Error("base en panne"));
    expect(await b.appeler(reserver())).toEqual({
      status: 503,
      corps: { ok: false, motif: "indisponible" },
    });
    const c = base();
    c.poser(CLE_FUSION_AUTO, { n: 1 });
    verdicts.lire.mockResolvedValue([
      { recette: "absente_du_plan", typePage: "autre", verdict: "efficace" },
    ]);
    expect((await c.appeler(reserver())).corps.motif).toBe("journal_illisible");
  });

  it("classe B : refusée, même recette éprouvée et page vraiment redirigée", async () => {
    const b = base();
    expect((await b.appeler(reserver({ recette: "redirection" }))).corps.motif).toBe("recette");
    expect(b.journal()).toBeUndefined();
  });
});

describe("route", () => {
  it("jeton propre à la route : celui de l'équipe ne l'ouvre jamais, absent = route éteinte", async () => {
    const jeton = "f".repeat(32);
    expect(jetonFusion({ SEO_FUSION_JETON: jeton, SEO_EQUIPE_JETON: "equipe" })).toBe(jeton);
    expect(jetonFusion({ SEO_EQUIPE_JETON: "equipe" })).toBeUndefined();
    expect(jetonFusion({ SEO_FUSION_JETON: "" })).toBeUndefined();
    expect(jetonFusion({ SEO_FUSION_JETON: "trop-court" })).toBeUndefined();
    expect(jetonFusion({ SEO_FUSION_JETON: jeton, SEO_EQUIPE_JETON: jeton })).toBeUndefined();

    // Éteinte : 404 avant toute lecture ou écriture en base (le faux client n'a aucune table).
    vi.stubEnv("SEO_EQUIPE_JETON", "equipe");
    vi.stubEnv("SEO_FUSION_JETON", "");
    const r = await traiterFusion(
      new Request("https://x.test/", { headers: { authorization: "Bearer equipe" } }),
      { prisma: {} as never },
    );
    vi.unstubAllEnvs();
    expect(r.status).toBe(404);
  });

  it("jeton faux : 404 ; corps inattendu : 400", async () => {
    const b = base();
    expect((await b.appeler(reserver(), NOW, "faux")).status).toBe(404);
    for (const c of [
      {},
      reserver({ x: 1 }),
      reserver({ sha: "x" }),
      reserver({ chemins: ["/en/a"] }),
    ])
      expect((await b.appeler(c)).status).toBe(400);
  });

  it("un même refus n'est gardé qu'une fois", async () => {
    const b = base();
    const refus = { action: "refus", pr: 5, sha: SHA, motif: "ci_rouge" };
    await b.appeler(refus);
    await b.appeler(refus);
    expect(b.journal()).toMatchObject({ refus: [{ motif: "ci_rouge" }] });
    expect((b.journal() as { refus: unknown[] }).refus).toHaveLength(1);
  });
});
