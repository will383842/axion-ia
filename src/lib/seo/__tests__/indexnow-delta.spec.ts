import { describe, it, expect } from "vitest";
import {
  PLAFOND_QUOTIDIEN,
  appliquerEnvoi,
  choisirUrlsAEnvoyer,
  etatVide,
  jourUtc,
  lireEtat,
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
