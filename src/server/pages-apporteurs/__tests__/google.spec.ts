import { describe, expect, it, vi } from "vitest";

import type { MesureGoogle } from "@/features/pages-apporteurs/vagues/etat";

import { mesureDue, mesurerGoogle, type DepsMesure } from "../google";

const PAGES = Array.from({ length: 10 }, (_, i) => ({ slug: `p${i}`, url: `https://x/p${i}` }));
const MAINTENANT = new Date("2027-01-10T08:00:00Z");
const reponse = {
  etat: "ok" as const,
  resultat: { verdict: "PASS", dernierPassageRobot: new Date("2027-01-09T00:00:00Z") },
};
const deps = (p: Partial<DepsMesure> = {}): DepsMesure => ({
  pages: PAGES,
  precedente: null,
  reserver: async (n) => n,
  inspecter: async () => reponse as never,
  attendre: async () => undefined,
  maintenant: () => MAINTENANT,
  ...p,
});

describe("mesure Google", () => {
  it("réussie : verdict et passage par page", async () => {
    const m = await mesurerGoogle(deps());
    expect(m).toMatchObject({ etat: "ok", jour: "2027-01-10", derniereReussite: "2027-01-10" });
    expect(m.pages["p0"]).toEqual({ verdict: "PASS", passage: "2027-01-09T00:00:00.000Z" });
  });

  it.each(["quota", "identifiants_absents"])("%s : indisponible, arrêt immédiat", async (etat) => {
    const inspecter = vi.fn(async () => ({ etat }) as never);
    const m = await mesurerGoogle(deps({ inspecter }));
    expect(m).toMatchObject({ etat: "indisponible", derniereReussite: null, pages: {} });
    expect(inspecter).toHaveBeenCalledTimes(1);
  });

  it("moins de 80 % de réponses : indisponible ; 80 % : réussie", async () => {
    const avec = (ratees: number) => {
      let n = 0;
      return mesurerGoogle(
        deps({
          inspecter: async () =>
            n++ < ratees ? ({ etat: "erreur" } as never) : (reponse as never),
        }),
      );
    };
    expect((await avec(3)).etat).toBe("indisponible");
    expect((await avec(2)).etat).toBe("ok");
  });

  it("exception ou quota refusé : indisponible, la dernière réussite est gardée", async () => {
    const precedente = await mesurerGoogle(deps());
    const lendemain = () => new Date("2027-01-11T08:00:00Z");
    for (const p of [
      {
        inspecter: async () => {
          throw new Error("x");
        },
      },
      { reserver: async () => 0 },
    ]) {
      const m = await mesurerGoogle(deps({ precedente, maintenant: lendemain, ...p }));
      expect(m).toMatchObject({ etat: "indisponible", derniereReussite: "2027-01-10" });
    }
  });

  it("mesure coupée en route : les réponses reçues sont gardées, l'essai suivant finit le reste", async () => {
    const pages = Array.from({ length: 25 }, (_, i) => ({ slug: `p${i}`, url: `https://x/p${i}` }));
    const gardees: MesureGoogle[] = [];
    const enregistrer = async (m: MesureGoogle) => void gardees.push(m);
    const fin = await mesurerGoogle(deps({ pages, enregistrer }));
    expect(gardees.map((m) => Object.keys(m.pages).length)).toEqual([10, 20]);
    expect(gardees.every((m) => m.etat === "indisponible" && m.essais === 1)).toBe(true);
    expect(fin).toMatchObject({ etat: "ok", essais: 1 });

    const reserver = vi.fn(async (n: number) => n);
    const reprise = await mesurerGoogle(deps({ pages, reserver, precedente: gardees[1]! }));
    expect(reserver).toHaveBeenCalledWith(5);
    expect(reprise).toMatchObject({ etat: "ok", essais: 2 });
    expect(Object.keys(reprise.pages)).toHaveLength(25);
  });

  it("enregistrement en panne : la mesure va au bout", async () => {
    const enregistrer = async () => {
      throw new Error("base en panne");
    };
    expect((await mesurerGoogle(deps({ enregistrer }))).etat).toBe("ok");
  });

  it("nouvel essai le même jour : seulement les pages sans réponse", async () => {
    let n = 0;
    const premiere = await mesurerGoogle(
      deps({
        inspecter: async () => (n++ < 3 ? ({ etat: "erreur" } as never) : (reponse as never)),
      }),
    );
    const reserver = vi.fn(async (x: number) => x);
    const seconde = await mesurerGoogle(deps({ precedente: premiere, reserver }));
    expect(reserver).toHaveBeenCalledWith(3);
    expect(seconde).toMatchObject({ etat: "ok", essais: 2 });
  });

  it("à partir de 6 h, une fois par jour ; indisponible : toutes les heures, 3 fois au plus", async () => {
    expect(mesureDue(null, new Date("2027-01-10T04:59:00Z"))).toBe(false);
    expect(mesureDue(null, new Date("2027-01-10T05:00:00Z"))).toBe(true);
    const ok = await mesurerGoogle(deps());
    expect(mesureDue(ok, new Date("2027-01-10T12:00:00Z"))).toBe(false);
    expect(mesureDue(ok, new Date("2027-01-11T06:00:00Z"))).toBe(true);
    const ko = { ...ok, etat: "indisponible" as const, essais: 1 };
    expect(mesureDue(ko, new Date("2027-01-10T08:30:00Z"))).toBe(false);
    expect(mesureDue(ko, new Date("2027-01-10T09:00:00Z"))).toBe(true);
    expect(mesureDue({ ...ko, essais: 3 }, new Date("2027-01-10T12:00:00Z"))).toBe(false);
  });
});
