// @vitest-environment node
/** API Bing directe : seules les pages modifiées partent, dans ce que le quota lu chez Bing permet. */
import { describe, expect, it, vi } from "vitest";
import {
  JOURS_REPERE,
  PETIT_LOT_SANS_QUOTA,
  budgetBing,
  etatBingVide,
  estRefusQuota,
  ligneRapportBing,
  lireEtatBing,
  passerBing,
  recenser,
  reserveArticles,
  type EtatBing,
} from "../bing-pages-modifiees";
import type { BingSubmitDetail } from "../bing-wmt-submit";
import type { UrlSitemap } from "../indexnow-delta";

const NOW = new Date("2026-12-24T02:00:00.000Z");
const DEMAIN = new Date("2026-12-25T02:00:00.000Z");
const HIER = "2026-12-23T10:00:00.000Z";
const VIEUX = "2026-06-08T00:00:00.000Z";
const p = (i: number | string) => `https://axion-ia.com/fr/p${i}`;
const plan = (n: number, lastmod = VIEUX): UrlSitemap[] =>
  Array.from({ length: n }, (_, i) => ({ loc: p(i), lastmod }));
const connu = (urls: UrlSitemap[]): EtatBing => ({
  ...etatBingVide(),
  reperes: Object.fromEntries(urls.map((u) => [u.loc, u.lastmod!])),
});

/** Faux Bing : quota décompté, refus en bloc quand le lot dépasse le restant. */
function fauxBing(restant: number) {
  const recues: string[] = [];
  const s = { restant, recues, lectures: 0, appels: 0 };
  return {
    s,
    lireQuota: vi.fn(async () => {
      s.lectures += 1;
      return { dailyQuota: s.restant, monthlyQuota: 10_000 };
    }),
    soumettre: vi.fn(async (urls: ReadonlyArray<string>): Promise<BingSubmitDetail> => {
      s.appels += 1;
      if (urls.length > s.restant)
        return refus(urls.length, 400, "ERROR!!! exceeded your daily url submission quota");
      s.restant -= urls.length;
      recues.push(...urls);
      return { configured: true, submitted: urls.length, failed: 0, echecs: [] };
    }),
  };
}
const refus = (n: number, statut: number | null, detail: string): BingSubmitDetail => ({
  configured: true,
  submitted: 0,
  failed: n,
  echecs: [{ statut, detail }],
});
const base = {
  profil: "quotidien" as const,
  complet: true,
  strategiques: [p("strat")],
  maintenant: NOW,
};

describe("pages modifiées vers Bing", () => {
  it("rien de changé : aucun appel, pas même la lecture du quota", async () => {
    const urls = plan(20);
    const b = fauxBing(100);
    const r = await passerBing({ ...base, etat: connu(urls), urls, ...b });
    expect(b.s).toMatchObject({ lectures: 0, appels: 0 });
    expect(r.rapport).toMatchObject({ statut: "rien", changees: 0, envoyees: 0 });
  });

  it("une page changée : elle seule part, puis plus rien au passage suivant", async () => {
    const urls = plan(20);
    const etat = connu(urls);
    const modifie = urls.map((u, i) => (i === 7 ? { ...u, lastmod: HIER } : u));
    const b = fauxBing(100);
    const r1 = await passerBing({ ...base, etat, urls: modifie, ...b });
    expect(b.s.recues).toEqual([p(7)]);
    expect(r1.rapport).toMatchObject({ statut: "envoye", changees: 1, acceptees: 1, reportees: 0 });
    const r2 = await passerBing({ ...base, etat: r1.etat, urls: modifie, ...b });
    expect(b.s.appels).toBe(1);
    expect(r2.rapport.statut).toBe("rien");
  });

  it("une date qui RECULE (plan pré-rendu au build, puis régénéré) n'est pas un changement", async () => {
    const etat = connu([{ loc: p(1), lastmod: HIER }]);
    const b = fauxBing(100);
    await passerBing({ ...base, etat, urls: [{ loc: p(1), lastmod: VIEUX }], ...b });
    await passerBing({
      ...base,
      etat,
      urls: [{ loc: p(1), lastmod: "2026-12-23T10:00:00Z" }],
      ...b,
    });
    expect(b.s.appels).toBe(0);
  });

  it("300 changées : le quota moins la réserve part, le reste suit les jours suivants, sans perte ni doublon", async () => {
    const urls = plan(300, HIER);
    let etat = connu(plan(300));
    const recues: string[] = [];
    for (let j = 0; j < 8; j++) {
      const b = fauxBing(100);
      const jour = new Date(NOW.getTime() + j * 86_400_000);
      const r = await passerBing({ ...base, etat, urls, maintenant: jour, ...b });
      expect(b.s.restant).toBeGreaterThanOrEqual(reserveArticles(100));
      etat = r.etat;
      recues.push(...b.s.recues);
    }
    expect(recues).toHaveLength(300);
    expect(new Set(recues).size).toBe(300);
    expect(Object.keys(etat.enAttente)).toHaveLength(0);
  });

  it("une page en attente depuis plus de 14 jours n'est jamais oubliée", async () => {
    const urls = [{ loc: p(1), lastmod: HIER }];
    const r = await passerBing({ ...base, etat: connu(plan(2)), urls, ...fauxBing(0) });
    const b = fauxBing(100);
    const tard = new Date(NOW.getTime() + 40 * 86_400_000);
    await passerBing({ ...base, etat: r.etat, urls, maintenant: tard, ...b });
    expect(b.s.recues).toEqual([p(1)]);
  });

  it("ordre : stratégiques, puis priorité du plan, puis plus anciennes en attente ; articles en dernier", async () => {
    const article = "https://axion-ia.com/fr/blog/un-article";
    const urls: UrlSitemap[] = [
      { loc: article, lastmod: HIER, priority: 0.9 },
      { loc: p("recente"), lastmod: HIER, priority: 0.6 },
      { loc: p("ancienne"), lastmod: HIER, priority: 0.6 },
      { loc: p("haute"), lastmod: HIER, priority: 0.8 },
      { loc: p("strat"), lastmod: HIER, priority: 0.8 },
    ];
    const etat: EtatBing = {
      ...etatBingVide(),
      enAttente: {
        [p("ancienne")]: { lastmod: HIER, depuis: "2026-12-10T02:00:00.000Z", essais: 0 },
      },
    };
    const b = fauxBing(100);
    await passerBing({ ...base, etat, urls, ...b });
    expect(b.s.recues).toEqual([p("strat"), p("haute"), p("ancienne"), p("recente"), article]);
  });

  it("quota à 0 : rien ne part, tout reste en attente", async () => {
    const b = fauxBing(0);
    const r = await passerBing({ ...base, etat: connu(plan(5)), urls: plan(5, HIER), ...b });
    expect(b.s.appels).toBe(0);
    expect(r.rapport).toMatchObject({ statut: "quota-epuise", reportees: 5, quotaRestant: 0 });
    expect(Object.keys(r.etat.enAttente)).toHaveLength(5);
  });

  it("quota illisible : un petit lot par jour, jamais tout", async () => {
    const b = { ...fauxBing(1000), lireQuota: vi.fn(async () => null) };
    const a = { ...base, urls: plan(300, HIER), ...b };
    const r = await passerBing({ ...a, etat: connu(plan(300)) });
    expect(b.s.recues).toHaveLength(PETIT_LOT_SANS_QUOTA);
    await passerBing({ ...a, etat: r.etat });
    expect(b.s.recues).toHaveLength(PETIT_LOT_SANS_QUOTA);
    await passerBing({ ...a, etat: r.etat, maintenant: DEMAIN });
    expect(b.s.recues).toHaveLength(2 * PETIT_LOT_SANS_QUOTA);
  });

  it("refus pour quota au milieu : arrêt du jour, seules les acceptées sont marquées, reprise le lendemain", async () => {
    const urls = plan(40, HIER);
    let n = 0;
    const soumettre = vi.fn(async (u: ReadonlyArray<string>) =>
      ++n === 1
        ? { configured: true, submitted: u.length, failed: 0, echecs: [] }
        : refus(u.length, 400, "daily quota exceeded"),
    );
    const lireQuota = async () => ({ dailyQuota: 100, monthlyQuota: null });
    const r = await passerBing({ ...base, etat: connu(plan(40)), urls, lireQuota, soumettre });
    expect(soumettre).toHaveBeenCalledTimes(2);
    expect(r.rapport).toMatchObject({ statut: "quota-epuise", acceptees: 10, reportees: 30 });
    const r2 = await passerBing({ ...base, etat: r.etat, urls, lireQuota, soumettre });
    expect(soumettre).toHaveBeenCalledTimes(2);
    expect(r2.rapport.statut).toBe("quota-epuise");
    await passerBing({ ...base, etat: r.etat, urls, maintenant: DEMAIN, lireQuota, soumettre });
    expect(soumettre.mock.calls.length).toBeGreaterThan(2);
  });

  it("un lot refusé pour une autre raison (adresse invalide) ne bloque pas les suivants et passe derrière", async () => {
    const urls = plan(15, HIER);
    const vus: string[][] = [];
    const soumettre = async (u: ReadonlyArray<string>) => {
      vus.push([...u]);
      return u.includes(p(0))
        ? refus(u.length, 400, "InvalidUrl")
        : { configured: true, submitted: u.length, failed: 0, echecs: [] };
    };
    const lireQuota = async () => ({ dailyQuota: 100, monthlyQuota: null });
    const r = await passerBing({ ...base, etat: connu(plan(15)), urls, lireQuota, soumettre });
    expect(r.rapport).toMatchObject({ statut: "envoye", acceptees: 5, reportees: 10 });
    expect(r.etat.enAttente[p(0)]?.essais).toBe(1);
  });

  it("panne réseau ou clé refusée : échec, arrêt au premier lot, rien de marqué", async () => {
    const urls = plan(30, HIER);
    const lireQuota = async () => ({ dailyQuota: 100, monthlyQuota: null });
    const soumettre = vi.fn(async (u: ReadonlyArray<string>) =>
      refus(u.length, null, "ECONNRESET"),
    );
    const r = await passerBing({ ...base, etat: connu(plan(30)), urls, lireQuota, soumettre });
    expect(soumettre).toHaveBeenCalledTimes(1);
    expect(r.rapport).toMatchObject({ statut: "echec", acceptees: 0, reportees: 30 });
    const r2 = await passerBing({
      ...base,
      etat: null,
      urls,
      lireQuota: async () => "refusee",
      soumettre,
    });
    expect(r2.rapport.statut).toBe("cle-refusee");
    expect(soumettre).toHaveBeenCalledTimes(1);
  });

  it("état perdu : seules les pages des derniers jours repartent, sous quota ; les autres servent de repère", async () => {
    const urls = [
      ...plan(300),
      ...Array.from({ length: 3 }, (_, i) => ({ loc: p(`n${i}`), lastmod: HIER })),
    ];
    const b = fauxBing(100);
    const r = await passerBing({ ...base, etat: null, urls, ...b });
    expect(b.s.recues).toHaveLength(3);
    expect(Object.keys(r.etat.reperes)).toHaveLength(303);
    expect(JOURS_REPERE).toBe(14);
  });

  it("clé absente : aucun appel, les changements restent en attente", async () => {
    const r = await passerBing({
      ...base,
      etat: connu(plan(3)),
      urls: plan(3, HIER),
      lireQuota: null,
      soumettre: null,
    });
    expect(r.rapport).toMatchObject({ statut: "cle-absente", reportees: 3 });
    expect(Object.keys(r.etat.enAttente)).toHaveLength(3);
  });

  it("mise en ligne : ne regarde que les stratégiques et ne touche pas l'attente des autres", async () => {
    const etat: EtatBing = {
      ...connu([{ loc: p("strat"), lastmod: VIEUX }]),
      enAttente: { [p(9)]: { lastmod: HIER, depuis: HIER, essais: 0 } },
    };
    const b = fauxBing(100);
    const r = await passerBing({
      ...base,
      profil: "mise-en-ligne",
      complet: false,
      etat,
      urls: [{ loc: p("strat"), lastmod: HIER }],
      ...b,
    });
    expect(b.s.recues).toEqual([p("strat")]);
    expect(r.etat.enAttente).toEqual(etat.enAttente);
  });
});

describe("recensement", () => {
  const etat: EtatBing = {
    ...etatBingVide(),
    enAttente: { [p(1)]: { lastmod: HIER, depuis: HIER, essais: 0 } },
  };
  it("plan lu en entier : une page disparue quitte l'attente ; plan partiel : elle y reste, sans partir", async () => {
    expect(recenser(etat, plan(1), NOW, true).etat.enAttente).toEqual({});
    const b = fauxBing(100);
    const r = await passerBing({ ...base, complet: false, etat, urls: plan(1), ...b });
    expect(r.etat.enAttente).toHaveProperty([p(1)]);
    expect(b.s.appels).toBe(0);
  });
  it("sans date ou date future : ignorée", () => {
    const r = recenser(
      etatBingVide(),
      [{ loc: p(1) }, { loc: p(2), lastmod: "2027-01-01T00:00:00Z" }],
      NOW,
      true,
    );
    expect(r.changees).toBe(0);
    expect(r.etat.reperes).toEqual({});
  });
});

describe("budget, réserve des articles, refus", () => {
  it("la réserve reste après le passage quotidien ET après une mise en ligne", () => {
    const e = etatBingVide();
    const q = (n: number) => ({ dailyQuota: n, monthlyQuota: null });
    expect(reserveArticles(100)).toBe(30);
    expect(budgetBing(q(100), e, NOW, "quotidien")).toBe(60);
    expect(budgetBing(q(100), e, NOW, "mise-en-ligne")).toBe(70);
    // Quota entamé : la réserve se calcule sur le plus haut restant vu, pas sur ce qui reste.
    const vu = { ...e, quotaVu: { "2026-12-23": 100 } };
    expect(budgetBing(q(40), vu, NOW, "quotidien")).toBe(0);
    expect(budgetBing(q(40), vu, NOW, "mise-en-ligne")).toBe(10);
    expect(budgetBing({ dailyQuota: 100, monthlyQuota: 35 }, vu, NOW, "quotidien")).toBe(0);
  });
  it("reconnaît un refus pour quota", () => {
    expect(estRefusQuota({ statut: 429, detail: "" })).toBe(true);
    expect(
      estRefusQuota({ statut: 400, detail: "You have exceeded your daily url submission Quota" }),
    ).toBe(true);
    expect(estRefusQuota({ statut: 400, detail: "InvalidUrl" })).toBe(false);
  });
});

describe("état et journal", () => {
  it("un état illisible vaut absence d'état ; un état écrit se relit à l'identique", () => {
    for (const brut of [null, "", "{", "[]", '{"version":2}', '{"version":1,"reperes":null}']) {
      expect(lireEtatBing(brut)).toBeNull();
    }
    const e = { ...connu(plan(2)), arretJour: "2026-12-24" };
    expect(lireEtatBing(JSON.stringify(e))).toEqual(e);
  });
  it("la ligne de journal porte les cinq nombres", async () => {
    const b = fauxBing(100);
    const r = await passerBing({ ...base, etat: connu(plan(2)), urls: plan(2, HIER), ...b });
    expect(ligneRapportBing(r.rapport)).toMatch(
      /changées 2 · envoyées 2 · acceptées 2 · reportées 0 · quota restant 98/,
    );
  });
});
