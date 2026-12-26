import { describe, expect, it, vi } from "vitest";
import {
  CLE_REGISTRE_DISPARUES,
  REGISTRE_MAX,
  SEUIL_CHUTE,
  majRegistreDisparues,
  reamorcerRegistreDisparues,
  type RegistreDisparues,
} from "../registre-disparues";

const J1 = new Date("2026-12-10T00:00:00.000Z");
const J2 = new Date("2026-12-11T00:00:00.000Z");
const J3 = new Date("2026-12-12T00:00:00.000Z");
const B = "https://axion-ia.com";
const u = (n: number) => `${B}/fr/p${n}`;
const plan = (n: number) => Array.from({ length: n }, (_, i) => u(i));

/** Registre déjà amorcé : un total de référence existe (sinon premier passage). */
const reference = (n: number): RegistreDisparues => ({
  version: 1,
  dernierTotal: n,
  dernierJour: "2026-12-09",
  enAttente: null,
  dernierPassage: { jour: "2026-12-09", issue: "fait" },
  disparues: {},
});

interface Opts {
  vus: Array<
    string | { adresse: string; famille?: string; siteRouteId?: string | null; vuPlanLe?: Date }
  >;
  config?: unknown;
  routes?: Array<{
    id: string;
    removedAt: Date | null;
    status: string;
    isIndexable: boolean;
  }>;
}

/** Faux Prisma : `vus` = adresses déjà vues au plan un jour précédent ; `config` = valeur stockée. */
function faux(opts: Opts) {
  let config: unknown = opts.config;
  const ecritures: unknown[] = [];
  const prisma = {
    seoUrlConnue: {
      // Le faux respecte `where.vuPlanLe` (not: null, gte: date).
      findMany: vi.fn(async (a?: { where?: { vuPlanLe?: { not?: null; gte?: Date } } }) => {
        const w = a?.where?.vuPlanLe;
        return opts.vus
          .map((v) => {
            const o = typeof v === "string" ? { adresse: v } : v;
            return {
              adresse: o.adresse,
              vuPlanLe: ("vuPlanLe" in o && o.vuPlanLe) || J1,
              famille: "famille" in o ? o.famille : "au_plan",
              siteRouteId: "siteRouteId" in o ? o.siteRouteId : null,
            };
          })
          .filter(
            (r) =>
              !w ||
              ((w.not === undefined || r.vuPlanLe !== null) &&
                (w.gte === undefined || r.vuPlanLe >= w.gte)),
          );
      }),
      deleteMany: vi.fn(),
    },
    siteRoute: { findMany: vi.fn(async () => opts.routes ?? []) },
    contentGenConfig: {
      findUnique: vi.fn(async () => (config === undefined ? null : { value: config })),
      upsert: vi.fn(async (a: { update: { value: unknown } }) => {
        config = a.update.value;
        ecritures.push(a.update.value);
        return {};
      }),
      delete: vi.fn(),
    },
  };
  return {
    prisma: prisma as never,
    brut: prisma,
    lire: () => config as RegistreDisparues,
    ecritures,
  };
}

describe("registre des URL disparues du plan", () => {
  it("note une URL vue hier et absente aujourd'hui, avec sa date", async () => {
    const f = faux({ vus: plan(10), config: reference(10) });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J2 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 1, revenues: 0 });
    expect(f.lire().disparues[u(9)]).toMatchObject({ le: "2026-12-11", vuLe: "2026-12-10" });
    expect(CLE_REGISTRE_DISPARUES).toBe("seo_registre_urls_disparues");
  });

  it("garde la première date de disparition aux passages suivants (idempotent)", async () => {
    const f = faux({ vus: plan(10), config: reference(10) });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J2 });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J3 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 0 });
    expect(f.lire().disparues[u(9)]?.le).toBe("2026-12-11");
  });

  it("retire du registre une URL qui revient au plan", async () => {
    const f = faux({ vus: plan(10), config: reference(10) });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J2 });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(10), jour: J3 });
    expect(r).toMatchObject({ issue: "fait", revenues: 1 });
    expect(f.lire().disparues[u(9)]).toBeUndefined();
  });

  it("plan illisible (null) : saute, ne touche ni la référence ni la liste, note l'échec", async () => {
    const f = faux({ vus: plan(10), config: reference(10) });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: null, jour: J2 });
    expect(r).toEqual({ issue: "saute", motif: "plan_illisible" });
    expect(f.lire().dernierTotal).toBe(10);
    expect(f.lire().disparues).toEqual({});
    expect(f.lire().dernierPassage).toEqual({ jour: "2026-12-11", issue: "plan_illisible" });
  });

  it("plan vide : ne déclare jamais tout disparu", async () => {
    const f = faux({ vus: plan(10), config: reference(10) });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: [], jour: J2 });
    expect(r).toEqual({ issue: "saute", motif: "plan_vide" });
    expect(f.lire().disparues).toEqual({});
  });

  it("le seuil de chute est de 20 %", () => {
    expect(SEUIL_CHUTE).toBe(0.2);
  });

  it("chute de 25 % : zéro retrait, la référence ne bouge pas", async () => {
    const f = faux({ vus: plan(100), config: reference(100) });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(75), jour: J2 });
    expect(r).toEqual({ issue: "saute", motif: "plan_tronque" });
    expect(Object.keys(f.lire().disparues)).toHaveLength(0);
    expect(f.lire().dernierTotal).toBe(100);
  });

  it("chute de 15 % : acceptée (sous le seuil)", async () => {
    const f = faux({ vus: plan(100), config: reference(100) });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(85), jour: J2 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 15 });
    expect(f.lire().dernierTotal).toBe(85);
  });

  it("un plan refusé ne devient jamais la référence, même répété à l'identique", async () => {
    const f = faux({ vus: plan(100), config: reference(100) });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(30), jour: J2 });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(30), jour: J3 });
    expect(r).toEqual({ issue: "saute", motif: "plan_tronque" });
    expect(f.lire().dernierTotal).toBe(100);
    expect(Object.keys(f.lire().disparues)).toHaveLength(0);
  });

  it("premier passage (aucun total de référence) : rien n'est inscrit comme disparu", async () => {
    const f = faux({ vus: plan(100) });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(10), jour: J1 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 0, premierPassage: true });
    expect(Object.keys(f.lire().disparues)).toHaveLength(0);
    expect(f.lire().dernierTotal).toBe(10);
  });

  it("premier passage sur un plan incomplet : aucune référence posée", async () => {
    const f = faux({ vus: plan(100) });
    const r = await majRegistreDisparues(f.prisma, {
      adressesPlan: plan(10),
      jour: J1,
      planComplet: false,
    });
    expect(r).toEqual({ issue: "saute", motif: "plan_incomplet" });
    expect(f.lire()?.dernierTotal ?? 0).toBe(0);
  });

  it("premier passage sur un plan illisible : aucune référence posée", async () => {
    const f = faux({ vus: plan(100) });
    await majRegistreDisparues(f.prisma, { adressesPlan: null, jour: J1 });
    expect(f.lire().dernierTotal).toBe(0);
    expect(f.lire().disparues).toEqual({});
  });

  it("cause présumée (liste complète, plan sain)", async () => {
    const vus = [
      { adresse: `${B}/fr/x1`, siteRouteId: "r1" },
      { adresse: `${B}/fr/x2`, siteRouteId: "r2" },
      { adresse: `${B}/fr/x3`, siteRouteId: "r3" },
      { adresse: `${B}/en/about`, famille: "en" },
      { adresse: `${B}/fr/x5` },
    ];
    const f = faux({
      vus: [...plan(100).map((adresse) => ({ adresse })), ...vus],
      config: reference(105),
      routes: [
        { id: "r1", removedAt: J1, status: "live", isIndexable: true },
        { id: "r2", removedAt: null, status: "live", isIndexable: false },
        { id: "r3", removedAt: null, status: "live", isIndexable: true },
      ],
    });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(100), jour: J2, env: {} });
    const d = f.lire().disparues;
    expect(d[`${B}/fr/x1`]?.cause).toBe("retrait_base");
    expect(d[`${B}/fr/x2`]?.cause).toBe("noindex");
    expect(d[`${B}/fr/x3`]?.cause).toBe("inconnue");
    expect(d[`${B}/en/about`]?.cause).toBe("interrupteur");
    expect(d[`${B}/fr/x5`]?.cause).toBe("inconnue");
  });

  it("département sorti parce qu'il n'a plus rien : sortie voulue, cause dite", async () => {
    const d35 = `${B}/fr/implantations/bretagne/departement/35`;
    const d56 = `${B}/fr/implantations/bretagne/departement/56`;
    const f = faux({ vus: [...plan(100), d35, d56], config: reference(102) });
    await majRegistreDisparues(f.prisma, {
      adressesPlan: plan(100),
      jour: J2,
      departementsSansContenu: async () => new Set(["35"]),
    });
    expect(f.lire().disparues[d35]?.cause).toBe("departement_sans_contenu");
    // Un département qui a du contenu et sort quand même n'est pas excusé.
    expect(f.lire().disparues[d56]?.cause).toBe("inconnue");
  });

  it("l'interrupteur EN ouvert n'explique plus la sortie d'une page anglaise", async () => {
    const f = faux({
      vus: [
        ...plan(100).map((adresse) => ({ adresse })),
        { adresse: `${B}/en/about`, famille: "en" },
      ],
      config: reference(101),
    });
    await majRegistreDisparues(f.prisma, {
      adressesPlan: plan(100),
      jour: J2,
      env: { EN_LOCALE_ENABLED: "true" },
    });
    expect(f.lire().disparues[`${B}/en/about`]?.cause).toBe("inconnue");
  });

  it("une sortie ancienne (vue avant le dernier relevé sain) n'est pas datée d'aujourd'hui", async () => {
    const f = faux({
      vus: [
        ...plan(10).map((adresse) => ({ adresse })),
        { adresse: `${B}/fr/ancienne`, vuPlanLe: new Date("2026-11-01T00:00:00.000Z") },
      ],
      config: reference(10),
    });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(10), jour: J2 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 0 });
    expect(f.lire().disparues[`${B}/fr/ancienne`]).toBeUndefined();
  });

  it("registre plein : les sorties ignorées sont comptées, incluses dans le nombre du jour et signalées", async () => {
    const pleines: Record<string, { le: string; vuLe: string | null }> = {};
    for (let i = 0; i < REGISTRE_MAX; i++)
      pleines[`${B}/fr/old${i}`] = { le: "2026-12-01", vuLe: null };
    const f = faux({
      vus: [...plan(10), `${B}/fr/s1`, `${B}/fr/s2`, `${B}/fr/s3`],
      config: { ...reference(10), disparues: pleines },
    });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(10), jour: J2 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 0, ignorees: 3 });
    expect(f.lire().ignoreesDuJour).toBe(3);
  });

  it("un second passage le même jour garde le compte des sorties ignorées", async () => {
    const pleines: Record<string, { le: string; vuLe: string | null }> = {};
    for (let i = 0; i < REGISTRE_MAX; i++)
      pleines[`${B}/fr/old${i}`] = { le: "2026-12-01", vuLe: null };
    const f = faux({
      vus: [...plan(10), `${B}/fr/s1`, `${B}/fr/s2`],
      config: { ...reference(10), disparues: pleines },
    });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(10), jour: J2 });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(10), jour: J2 });
    expect(f.lire().ignoreesDuJour).toBe(2);
    // Le lendemain repart de zéro.
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(10), jour: J3 });
    expect(f.lire().ignoreesDuJour).toBeUndefined();
  });

  it("réamorçage explicite : dernierTotal repart de zéro, la liste est gardée, le prochain plan sain devient la référence", async () => {
    const f = faux({
      vus: plan(100),
      config: {
        ...reference(100),
        enAttente: { total: 30, jour: "2026-12-10" },
        disparues: { [u(500)]: { le: "2026-12-01", vuLe: null } },
      },
    });
    expect((await majRegistreDisparues(f.prisma, { adressesPlan: plan(30), jour: J2 })).issue).toBe(
      "saute",
    );
    await reamorcerRegistreDisparues(f.prisma);
    expect(f.lire().dernierTotal).toBe(0);
    expect(f.lire().enAttente).toBeNull();
    expect(Object.keys(f.lire().disparues)).toEqual([u(500)]);
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(30), jour: J3 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 0, premierPassage: true });
    expect(f.lire().dernierTotal).toBe(30);
  });

  it("aucune suppression de données", async () => {
    const f = faux({ vus: plan(10), config: reference(10) });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J2 });
    expect(f.brut.seoUrlConnue.deleteMany).not.toHaveBeenCalled();
    expect(f.brut.contentGenConfig.delete).not.toHaveBeenCalled();
  });
});
