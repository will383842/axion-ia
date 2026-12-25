import { describe, it, expect } from "vitest";
import {
  PLAFOND_QUOTIDIEN,
  appliquerBing,
  appliquerEnvoi,
  appliquerRetirees,
  choisirUrlsAEnvoyer,
  etatVide,
  jourUtc,
  lireEtat,
  nombrePourBing,
  preparerBing,
  type EtatEnvois,
  type UrlSitemap,
} from "../indexnow-delta";

const NOW = new Date("2026-12-07T02:00:00.000Z");
const iso = (heuresAvant: number) => new Date(NOW.getTime() - heuresAvant * 3600_000).toISOString();
const u = (n: number, h: number): UrlSitemap => ({
  loc: `https://axion-ia.com/fr/p${n}`,
  lastmod: iso(h),
});

describe("choisirUrlsAEnvoyer", () => {
  it("amorçage (pas d'état) : seules les pages modifiées dans les 26 h partent, jamais tout le sitemap", () => {
    const tout = [u(1, 2), u(2, 100), u(3, 5000), { loc: "https://axion-ia.com/fr/sans-date" }];
    const c = choisirUrlsAEnvoyer(tout, null, NOW);
    expect(c.amorcage).toBe(true);
    expect(c.aEnvoyer.map((x) => x.loc)).toEqual(["https://axion-ia.com/fr/p1"]);
    expect(c.tropAnciennes).toBe(2);
    expect(c.sansDate).toBe(1);
  });

  it("une page déjà signalée avec le même lastmod ne repart PAS le lendemain", () => {
    const page = u(1, 30);
    const etat0 = etatVide();
    const apres = appliquerEnvoi(
      etat0,
      [page],
      choisirUrlsAEnvoyer([page], etat0, NOW),
      "yandex",
      NOW,
    );
    const demain = new Date(NOW.getTime() + 24 * 3600_000);
    const c = choisirUrlsAEnvoyer([page], apres, demain);
    expect(c.aEnvoyer).toHaveLength(0);
    expect(c.dejaSignalees).toBe(1);
  });

  it("une page dont le lastmod change repart, une seule fois", () => {
    const v1 = u(1, 30);
    const etat0 = etatVide();
    const etat = appliquerEnvoi(etat0, [v1], choisirUrlsAEnvoyer([v1], etat0, NOW), "yandex", NOW);
    const v2 = u(1, 1);
    const c = choisirUrlsAEnvoyer([v2], etat, NOW);
    expect(c.aEnvoyer).toHaveLength(1);
    const etat2 = appliquerEnvoi(etat, [v2], c, "yandex", NOW);
    expect(choisirUrlsAEnvoyer([v2], etat2, NOW).aEnvoyer).toHaveLength(0);
  });

  it("dates réelles (K8) : sur tout un plan, seule la page dont la date a changé repart", () => {
    const plan = Array.from({ length: 40 }, (_, i) => u(i, 48 + i));
    const etat = appliquerEnvoi(
      etatVide(),
      plan,
      choisirUrlsAEnvoyer(plan, etatVide(), NOW),
      "yandex",
      NOW,
    );
    const demain = new Date(NOW.getTime() + 24 * 3600_000);
    const change = { loc: plan[7]!.loc, lastmod: iso(1) };
    const c = choisirUrlsAEnvoyer(
      plan.map((p) => (p.loc === change.loc ? change : p)),
      etat,
      demain,
    );
    expect(c.aEnvoyer).toEqual([change]);
    expect(c.dejaSignalees).toBe(39);
  });

  it("lastmod dans le futur : jamais un signal", () => {
    const futur = {
      loc: "https://axion-ia.com/fr/f",
      lastmod: new Date(NOW.getTime() + 86_400_000).toISOString(),
    };
    expect(choisirUrlsAEnvoyer([futur], etatVide(), NOW).aEnvoyer).toHaveLength(0);
  });

  it("plafond quotidien : l'excédent est reporté, les plus récentes partent d'abord", () => {
    const beaucoup = Array.from({ length: PLAFOND_QUOTIDIEN + 50 }, (_, i) => u(i, 1 + i / 1000));
    const c = choisirUrlsAEnvoyer(beaucoup, etatVide(), NOW);
    expect(c.aEnvoyer).toHaveLength(PLAFOND_QUOTIDIEN);
    expect(c.plafonnees).toBe(50);
    expect(c.aEnvoyer[0]!.loc).toBe("https://axion-ia.com/fr/p0");
  });

  it("le quota déjà consommé aujourd'hui est déduit du plafond", () => {
    const etat = { ...etatVide(), quota: { [jourUtc(NOW)]: PLAFOND_QUOTIDIEN - 2 } };
    const c = choisirUrlsAEnvoyer([u(1, 1), u(2, 2), u(3, 3)], etat, NOW);
    expect(c.aEnvoyer).toHaveLength(2);
    expect(c.plafonnees).toBe(1);
  });

  it("lot refusé : rien n'est enregistré pour les URLs envoyées (elles repartiront demain)", () => {
    const page = u(1, 2);
    const c = choisirUrlsAEnvoyer([page], etatVide(), NOW);
    const apres = appliquerEnvoi(etatVide(), [page], c, null, NOW);
    expect(apres.empreintes[page.loc]).toBeUndefined();
    expect(apres.quota[jourUtc(NOW)]).toBe(0);
  });
});

describe("appliquerEnvoi", () => {
  it("amorçage : les pages anciennes sont enregistrées sans être envoyées", () => {
    const vieille = u(2, 5000);
    const c = choisirUrlsAEnvoyer([vieille], null, NOW);
    const etat = appliquerEnvoi(null, [vieille], c, null, NOW);
    expect(etat.empreintes[vieille.loc]).toBe(vieille.lastmod);
    expect(etat.journal).toHaveLength(1);
    expect(etat.journal[0]!.envoyees).toBe(0);
  });

  it("le journal est borné", () => {
    let etat = etatVide();
    for (let i = 0; i < 100; i += 1) {
      etat = appliquerEnvoi(etat, [], choisirUrlsAEnvoyer([], etat, NOW), null, NOW);
    }
    expect(etat.journal.length).toBeLessThanOrEqual(60);
  });
});

describe("lireEtat", () => {
  it("forme inattendue ou JSON cassé : null, jamais d'exception", () => {
    expect(lireEtat("{pas du json")).toBeNull();
    expect(lireEtat('{"version":2}')).toBeNull();
    expect(lireEtat(null)).toBeNull();
    expect(lireEtat(JSON.stringify(etatVide()))).not.toBeNull();
  });
});

describe("file propre à l'API Bing directe", () => {
  const A = "https://axion-ia.com/fr";
  const j = (jours: number) => iso(24 * jours);
  const p = (chemin: string, lastmod?: string): UrlSitemap => ({
    loc: `${A}${chemin}`,
    ...(lastmod ? { lastmod } : {}),
  });
  const serie = (famille: string, n: number, lastmod: string) =>
    Array.from({ length: n }, (_, i) => p(`/${famille}/${String(i).padStart(4, "0")}`, lastmod));
  const etatBing = (urls: ReadonlyArray<UrlSitemap>): EtatEnvois =>
    appliquerBing(etatVide(), {}, urls);
  const file = (
    etat: EtatEnvois | null,
    urls: ReadonlyArray<UrlSitemap>,
    maintenant = NOW,
    strategiques: string[] = [],
  ) => preparerBing(etat, urls, maintenant, strategiques).file.map((x) => x.loc.slice(A.length));

  it("ancien état sans le champ : valide, champ absent ; champ abîmé : absent, le reste est gardé", () => {
    const ancien = { version: 1, empreintes: { a: "x" }, quota: {}, journal: [] };
    expect(lireEtat(JSON.stringify(ancien))?.empreintesBing).toBeUndefined();
    for (const abime of [[], null, "x", 3]) {
      const e = lireEtat(JSON.stringify({ ...ancien, empreintesBing: abime }));
      expect(e?.empreintes).toEqual({ a: "x" });
      expect(e?.empreintesBing).toBeUndefined();
    }
    const e = lireEtat(JSON.stringify({ ...ancien, empreintesBing: { u: "d", v: 4 } }));
    expect(e?.empreintesBing).toEqual({ u: "d" });
  });

  it("`appliquerEnvoi` et `appliquerRetirees` conservent le champ, accepté ou refusé", () => {
    const etat = etatBing([u(1, 30)]);
    for (const acceptee of ["yandex", null]) {
      const choix = choisirUrlsAEnvoyer([u(2, 1)], etat, NOW);
      const apres = appliquerEnvoi(etat, [u(2, 1)], choix, acceptee, NOW);
      expect(apres.empreintesBing).toEqual(etat.empreintesBing);
      const fin = appliquerRetirees(apres, [u(2, 1).loc], [], false, false, NOW);
      expect(fin.empreintesBing).toEqual(etat.empreintesBing);
    }
  });

  it("premier passage : plus de 14 jours = connues, le reste attend, rien n'est perdu ensuite", () => {
    const urls = [p("/a", j(15)), p("/b", j(13)), p("/c", j(1))];
    for (const depart of [null, etatVide()]) {
      const r = preparerBing(depart, urls, NOW, []);
      expect(r.premierPassage).toBe(true);
      expect(r.file.map((x) => x.loc)).toEqual([`${A}/c`, `${A}/b`]);
      // Rien d'envoyé pendant 40 jours : elles attendent toujours.
      const etat = appliquerBing(etatVide(), r.empreintes, []);
      const tard = new Date(NOW.getTime() + 40 * 86_400_000);
      expect(file(etat, urls, tard)).toEqual(["/c", "/b"]);
    }
  });

  it("après le premier passage, une page NEUVE part même si sa date est ancienne", () => {
    expect(file(etatBing([p("/a", j(100))]), [p("/a", j(100)), p("/neuve", j(60))])).toEqual([
      "/neuve",
    ]);
  });

  it("acceptée : ne repart pas ; remodifiée : repart ; même instant écrit autrement : non", () => {
    const etat = etatBing([p("/a", "2026-12-05")]);
    expect(file(etat, [p("/a", "2026-12-05")])).toEqual([]);
    expect(file(etat, [p("/a", "2026-12-05T00:00:00.000Z")])).toEqual([]);
    expect(file(etat, [p("/a", "2026-12-06")])).toEqual(["/a"]);
    // Date corrigée vers l'arrière : différente de l'empreinte, donc redonnée.
    expect(file(etat, [p("/a", "2026-12-04")])).toEqual(["/a"]);
  });

  it("sans date, date invalide ou future : ignorée sans être tenue pour connue, puis envoyée le jour venu", () => {
    const urls = [p("/sans"), p("/fausse", "bientôt"), p("/future", "2026-12-08")];
    const r = preparerBing(null, urls, NOW, []);
    expect(r.file).toEqual([]);
    expect(r.empreintes).toEqual({});
    const etat = appliquerBing(etatVide(), r.empreintes, []);
    expect(file(etat, urls, new Date("2026-12-08T02:00:00Z"))).toEqual(["/future"]);
  });

  it("stratégiques d'abord, dans leur ordre, même devant des pages neuves plus récentes", () => {
    const strat = [`${A}`, `${A}/audit`];
    const urls = [p("/cas-concrets/x", j(0)), p("/audit", j(2)), p("", j(3))];
    const etat = etatBing([p("/audit", j(90)), p("", j(90))]);
    expect(file(etat, urls, NOW, strat)).toEqual(["", "/audit", "/cas-concrets/x"]);
  });

  it("villes et galerie : une page par famille à chaque tour, la plus récente d'abord, ordre stable", () => {
    const urls = [
      ...serie("implantations", 1800, j(1)),
      p("/galerie/vieille", j(9)),
      p("/galerie/recente", j(2)),
    ];
    const f = file(etatBing([]), urls);
    expect(f.slice(0, 5)).toEqual([
      "/implantations/0000",
      "/galerie/recente",
      "/implantations/0001",
      "/galerie/vieille",
      "/implantations/0002",
    ]);
    expect(file(etatBing([]), [...urls].reverse())).toEqual(f);
    expect(f).toHaveLength(1802);
  });

  it("les neuves passent avant les modifiées, qui gardent une place sur quatre", () => {
    const villes = serie("implantations", 300, j(1));
    const glossaire = serie("glossaire", 50, j(1));
    const cas = serie("cas-concrets", 200, j(0));
    const etat = etatBing([...villes, ...glossaire].map((x) => ({ ...x, lastmod: j(90) })));
    const lot = file(etat, [...villes, ...glossaire, ...cas]).slice(0, 70);
    expect(lot.slice(0, 3).every((x) => x.startsWith("/cas-concrets/"))).toBe(true);
    const nb = (f: string) => lot.filter((x) => x.startsWith(`/${f}/`)).length;
    expect(nb("cas-concrets")).toBe(53);
    expect([nb("implantations"), nb("glossaire")]).toEqual([8, 9]);
  });

  it("40 cas neufs par jour pendant 10 jours : tous acceptés le lendemain, les villes avancent aussi", () => {
    const villes = serie("implantations", 300, j(1));
    let etat = etatBing(villes.map((x) => ({ ...x, lastmod: j(90) })));
    const plan: UrlSitemap[] = [...villes];
    for (let jour = 0; jour < 10; jour++) {
      const maintenant = new Date(NOW.getTime() + jour * 86_400_000);
      const date = maintenant.toISOString().slice(0, 10);
      plan.push(...serie(`cas-concrets/j${jour}`, 40, date));
      const r = preparerBing(etat, plan, maintenant, []);
      const n = nombrePourBing({ dailyQuota: 100, monthlyQuota: 5000 }) ?? 0;
      etat = appliquerBing(etat, r.empreintes, r.file.slice(0, n));
      const reste = preparerBing(etat, plan, maintenant, []).file;
      expect(reste.filter((x) => x.loc.includes("cas-concrets"))).toEqual([]);
    }
    expect(villes.filter((v) => etat.empreintesBing?.[v.loc] === v.lastmod)).toHaveLength(300);
  });

  it.each([
    [100, 5000, 70],
    [31, 5000, 1],
    [30, 5000, 0],
    [0, 5000, 0],
    [100, 12, 12],
    [100, 0, 0],
    [null, 5000, null],
    [100, null, null],
  ])("restant du jour %s, du mois %s : %s page(s)", (dailyQuota, monthlyQuota, attendu) => {
    expect(nombrePourBing({ dailyQuota, monthlyQuota })).toBe(attendu);
  });
});
