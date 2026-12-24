import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tacheBingMedecin, type DepsMedecin } from "../medecin";
import {
  APPELS_TEMOIN_PAR_JOUR,
  CLE_TEMOIN_BING,
  resumerSuiviBing,
  suivreDemandesBing,
} from "../temoin";

const S = "https://axion-ia.com";

function monde() {
  const config = new Map<string, unknown>();
  const connues = new Set<string>();
  const semaines: Array<{ page: string; semaine: Date; impressions: number }> = [];
  const deps = {
    prisma: {
      contentGenConfig: {
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
          config.has(where.key) ? { value: structuredClone(config.get(where.key)) } : null,
        ),
        upsert: vi.fn(async ({ where, update }: { where: { key: string }; update: unknown }) => {
          config.set(where.key, structuredClone((update as { value: unknown }).value));
        }),
      },
      seoMotifJour: { upsert: vi.fn(async () => ({})) },
      bingPageSemaine: {
        findMany: vi.fn(async ({ where }: { where: { semaine: { gte: Date; lte: Date } } }) =>
          semaines.filter((l) => l.semaine >= where.semaine.gte && l.semaine <= where.semaine.lte),
        ),
      },
    },
    plansDuSite: vi.fn(async () => [{ plan: "/sitemap.xml", urls: [`${S}/fr/t`, `${S}/fr/x`] }]),
    plansBing: vi.fn(async () => []),
    infoUrl: vi.fn(async (u: string) => ({ explored: connues.has(u) })),
    pageSaine: vi.fn(async () => true),
    quota: vi.fn(async () => ({ dailyQuota: 100, monthlyQuota: 1000 })),
    debutQuota: vi.fn(async () => null),
    fetchUrl: vi.fn(async () => "ok" as const),
    soumettrePlan: vi.fn(async () => "ok" as const),
    estTemoin: (u: string) => u.endsWith("/t"),
  };
  return { deps, config, connues, semaines };
}

type Monde = ReturnType<typeof monde>;
const passer = (m: Monde, iso: string) =>
  tacheBingMedecin({
    ...(m.deps as unknown as DepsMedecin),
    maintenant: new Date(`${iso}T08:00:00Z`),
    site: S,
  });
const resume = (m: Monde) => resumerSuiviBing(m.config.get(CLE_TEMOIN_BING));
const ligne = (m: Monde, jour: number, groupe: string) =>
  resume(m).lignes.find((l) => l.jour === jour && l.groupe === groupe)!;

describe("témoin Bing (P-bing-6)", () => {
  beforeEach(() => vi.stubEnv("BING_MEDECIN_ENABLED", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("le témoin n'est pas demandé, puis l'est après sa réserve", async () => {
    const m = monde();
    await passer(m, "2027-01-04");
    await passer(m, "2027-01-05");
    await passer(m, "2027-01-20");
    expect(m.deps.fetchUrl.mock.calls).toEqual([[`${S}/fr/x`]]);
    expect(resume(m)).toMatchObject({ demandees: 1, temoins: 1 });
    await passer(m, "2027-02-15");
    expect(m.deps.fetchUrl.mock.calls).toContainEqual([`${S}/fr/t`]);
  });

  it("aucune demande partie : aucun témoin inscrit", async () => {
    const m = monde();
    m.deps.quota.mockResolvedValue({ dailyQuota: 0, monthlyQuota: 0 });
    await passer(m, "2027-01-04");
    await passer(m, "2027-01-05");
    expect(resume(m)).toMatchObject({ demandees: 0, temoins: 0 });
  });

  it("J+7, J+14, J+28 : connue et affichée, contre le témoin ; absent = non mesuré", async () => {
    const m = monde();
    await passer(m, "2027-01-04");
    await passer(m, "2027-01-05");
    expect(ligne(m, 7, "demandee")).toMatchObject({ connues: null, affichees: null });
    m.connues.add(`${S}/fr/x`);
    await passer(m, "2027-01-12");
    expect(ligne(m, 7, "demandee").connues).toEqual({ oui: 1, mesurees: 1 });
    expect(ligne(m, 7, "temoin").connues).toEqual({ oui: 0, mesurees: 1 });
    // Aucun relevé hebdomadaire ne couvre encore la période : jamais un « 0 sur 1 ».
    expect(ligne(m, 7, "demandee").affichees).toBeNull();
    // Le relevé arrive ensuite : complété sans appel de plus.
    m.semaines.push({ page: "/fr/x", semaine: new Date("2027-01-11T00:00:00Z"), impressions: 4 });
    m.deps.infoUrl.mockClear();
    await passer(m, "2027-01-13");
    expect(ligne(m, 7, "demandee").affichees).toEqual({ oui: 1, mesurees: 1 });
    expect(ligne(m, 7, "temoin").affichees).toEqual({ oui: 0, mesurees: 1 });
    expect(m.deps.infoUrl).not.toHaveBeenCalledWith(`${S}/fr/x`);
    // Page affichée : connue sans rien demander à Bing.
    m.deps.infoUrl.mockClear();
    await passer(m, "2027-01-19");
    expect(ligne(m, 14, "demandee").connues).toEqual({ oui: 1, mesurees: 1 });
    expect(m.deps.infoUrl).not.toHaveBeenCalledWith(`${S}/fr/x`);
    await passer(m, "2027-02-02");
    expect(ligne(m, 28, "temoin").connues).toEqual({ oui: 0, mesurees: 1 });
  });

  it("échéance manquée ou lecture illisible : reste non mesuré", async () => {
    const m = monde();
    await passer(m, "2027-01-04");
    await passer(m, "2027-01-05");
    m.deps.infoUrl.mockResolvedValue(null as never);
    await passer(m, "2027-01-12");
    expect(ligne(m, 7, "demandee").connues).toBeNull();
    m.deps.infoUrl.mockResolvedValue({ explored: true });
    await passer(m, "2027-01-20");
    expect(ligne(m, 7, "demandee").connues).toBeNull();
    expect(ligne(m, 14, "demandee").connues).toEqual({ oui: 1, mesurees: 1 });
  });

  it("page tirée au témoin sans jour de demande : demandée quand même après 35 jours", async () => {
    const m = monde();
    m.connues.add(`${S}/fr/x`); // la seule page inconnue est tirée au témoin
    await passer(m, "2027-01-04");
    await passer(m, "2027-01-05");
    expect(m.deps.fetchUrl).not.toHaveBeenCalled();
    await passer(m, "2027-02-09");
    expect(m.deps.fetchUrl.mock.calls).toEqual([[`${S}/fr/t`]]);
    expect(resume(m)).toMatchObject({ demandees: 1, temoins: 0 });
  });

  it("plafond d'appels par JOUR : un relevé rejoué ne le dépasse pas", async () => {
    const m = monde();
    const suivis = Array.from({ length: 100 }, (_, i) => ({
      url: `${S}/fr/s${i}`,
      groupe: "demandee",
      jour: "2027-01-05",
      releves: {},
    }));
    m.config.set(CLE_TEMOIN_BING, { suivis });
    const deps = m.deps as unknown as DepsMedecin;
    await suivreDemandesBing(deps, "2027-01-12", []);
    expect(m.deps.infoUrl).toHaveBeenCalledTimes(APPELS_TEMOIN_PAR_JOUR);
    await suivreDemandesBing(deps, "2027-01-12", []);
    expect(m.deps.infoUrl).toHaveBeenCalledTimes(APPELS_TEMOIN_PAR_JOUR);
    await suivreDemandesBing(deps, "2027-01-13", []);
    expect(m.deps.infoUrl).toHaveBeenCalledTimes(2 * APPELS_TEMOIN_PAR_JOUR);
  });

  it("adresse déjà demandée : jamais comptée ensuite comme témoin", async () => {
    const m = monde();
    const deps = m.deps as unknown as DepsMedecin;
    await suivreDemandesBing(deps, "2027-01-05", [{ url: `${S}/fr/t`, groupe: "demandee" }]);
    await suivreDemandesBing(deps, "2027-02-10", [{ url: `${S}/fr/t`, groupe: "temoin" }]);
    expect(resume(m)).toMatchObject({ demandees: 1, temoins: 0 });
  });

  it("plafond par jour : les lectures en échec comptent aussi", async () => {
    const m = monde();
    m.config.set(CLE_TEMOIN_BING, {
      suivis: [{ url: `${S}/fr/x`, groupe: "demandee", jour: "2027-01-05", releves: {} }],
      appels: { jour: "2027-01-12", nombre: APPELS_TEMOIN_PAR_JOUR - 1 },
    });
    m.deps.infoUrl.mockResolvedValue(null as never);
    const deps = m.deps as unknown as DepsMedecin;
    await suivreDemandesBing(deps, "2027-01-12", []);
    await suivreDemandesBing(deps, "2027-01-12", []);
    expect(m.deps.infoUrl).toHaveBeenCalledTimes(1);
  });
});
