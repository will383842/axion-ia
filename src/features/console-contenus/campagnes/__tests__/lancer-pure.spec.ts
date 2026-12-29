import { describe, expect, it } from "vitest";

import { planifierLancement, type CampagneALancer } from "../lancer-pure";
import type { ContexteNouvelle } from "../nouvelle-pure";

const MAINTENANT = new Date("2026-12-20T10:00:00Z");

const ctx = (extra: Partial<ContexteNouvelle> = {}): ContexteNouvelle => ({
  maintenant: MAINTENANT,
  villes: [],
  plafondGenerationJour: 20,
  dejaUtiliseJour: 0,
  budgetJour: { valeur: 100, brideur: "test" },
  relectureObligatoire: true,
  ...extra,
});

const camp = (extra: Partial<CampagneALancer> = {}): CampagneALancer => ({
  id: "cabc0000000000000000000001",
  name: "Comptabilité · Guides · janvier 2027",
  status: "draft",
  dailyArticles: 3,
  totalTargetCount: 10,
  generatedCount: 0,
  nonEcrits: 0,
  durationMode: "fixed",
  startDate: null,
  startedAt: null,
  archivedAt: null,
  ...extra,
});

const recap = (c: CampagneALancer, k: Partial<ContexteNouvelle> = {}) => {
  const p = planifierLancement(c, ctx(k));
  if (!p.ok) throw new Error(p.message);
  return p.recap;
};
const refus = (c: CampagneALancer | null, k: Partial<ContexteNouvelle> = {}) => {
  const p = planifierLancement(c, ctx(k));
  if (p.ok) throw new Error("accepté");
  return p.message;
};

describe("planifierLancement", () => {
  it("coûts sur le RESTANT : travaux non écrits comptés (10 prévus, 10 en file, 6 non écrits)", () => {
    const r = recap(camp({ status: "paused", generatedCount: 10, nonEcrits: 6 }));
    expect(r.restant).toBe(6);
    expect(r.coutEstimeUsd).toBe(9);
    expect(r.coutMaxUsd).toBe(18);
  });

  it("rien à écrire : refus seulement si la somme est 0", () => {
    expect(refus(camp({ generatedCount: 10 }))).toBe("Cette campagne n'a plus d'article à écrire.");
    expect(recap(camp({ generatedCount: 12, nonEcrits: 1 })).restant).toBe(1);
  });

  it("rythme réduit par le plafond", () => {
    const r = recap(camp({ dailyArticles: 10 }), { dejaUtiliseJour: 17 });
    expect([r.rythmeDemande, r.rythmeReel, r.autres, r.plafond]).toEqual([10, 3, 17, 20]);
  });

  it("budget jamais refusé, à confirmer ; plafond épuisé refusé", () => {
    const r = recap(camp(), { budgetJour: { valeur: 6, brideur: "t" } });
    expect(r.rythmeReel).toBe(3);
    expect(r.avertissement).toMatchObject({ maxUsd: 30, resteJourUsd: 6 });
    expect(refus(camp(), { dejaUtiliseJour: 20 })).toMatch(/plafond commun de 20 par jour/);
  });

  it("statut inattendu, archivée, introuvable", () => {
    const attendu = "Cette campagne n'est plus un brouillon : elle ne peut pas être lancée d'ici.";
    for (const status of ["running", "completed", "cancelled"]) {
      expect(refus(camp({ status }))).toBe(attendu);
    }
    expect(refus(camp({ archivedAt: MAINTENANT }))).toBe(attendu);
    expect(refus(null)).toBe("Cette campagne n'existe plus.");
  });

  it("sans limite : pas de total ni de fin estimée", () => {
    const r = recap(camp({ durationMode: "unlimited", generatedCount: 40 }));
    expect([r.restant, r.coutEstimeUsd, r.coutMaxUsd, r.finEstimeeJour]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it("départ : tout de suite, ou à la date de début future ; fin au plus tôt", () => {
    const maintenant = recap(camp({ dailyArticles: 5 }));
    expect(maintenant.departImmediat).toBe(true);
    expect([maintenant.debutJour, maintenant.finEstimeeJour]).toEqual(["2026-12-20", "2026-12-21"]);
    const plusTard = recap(camp({ startDate: new Date("2027-01-04T08:00:00Z") }));
    expect([plusTard.departImmediat, plusTard.debutJour]).toEqual([false, "2027-01-04"]);
    const reprise = recap(
      camp({
        status: "paused",
        startDate: new Date("2027-01-04T08:00:00Z"),
        startedAt: new Date("2026-12-01T08:00:00Z"),
      }),
    );
    expect(reprise.departImmediat).toBe(true);
  });

  it("Journée IA : la relecture est toujours dite obligatoire", () => {
    expect(recap(camp(), { relectureObligatoire: false }).relectureObligatoire).toBe(false);
    expect(
      recap(camp({ name: "Journée IA · Guides · janvier 2027" }), { relectureObligatoire: false })
        .relectureObligatoire,
    ).toBe(true);
  });
});

describe("planifierLancement — campagne à titres", () => {
  const titre = (n: number) => `Journée IA : un sujet de travail très concret numéro ${n}`;
  const titres = (t: string[]) => ({
    etat: "ok" as const,
    liste: { offre: "Journée IA", titres: t },
  });
  const liste = [titre(1), titre(2)];

  it("liste valide : empreinte, vue modifiable en brouillon, relecture obligatoire", () => {
    const p = planifierLancement(
      camp({ totalTargetCount: 2, titres: titres(liste) }),
      ctx({ relectureObligatoire: false }),
    );
    expect(p.ok && p.recap.titresEmpreinte).toMatch(/^[0-9a-f]{16}$/);
    expect(p.ok && p.recap.relectureObligatoire).toBe(true);
    expect(p.titres).toMatchObject({ titres: liste, problemes: [], modifiable: true });
  });

  it("titre invalide : refus, la liste et la ligne fautive restent visibles", () => {
    const p = planifierLancement(
      camp({ totalTargetCount: 2, titres: titres([titre(1), "court"]) }),
      ctx(),
    );
    expect(p.ok).toBe(false);
    expect(!p.ok && p.message).toMatch(/liste de titres valide/);
    expect(p.titres?.problemes.map((x) => x.ligne)).toEqual([2]);
  });

  it("total différent du nombre de titres : refus ; en pause, plus modifiable", () => {
    const p = planifierLancement(
      camp({ status: "paused", totalTargetCount: 5, titres: titres(liste) }),
      ctx(),
    );
    expect(p.ok).toBe(false);
    expect(p.titres?.modifiable).toBe(false);
  });

  it("titres très proches : la paire est transmise à l'écran, sans bloquer", () => {
    const proches = [
      "Facturer sans ressaisie au bureau : par où commencer ?",
      "Facturer sans ressaisie au bureau : par où commencer !!",
      "Facturer sans ressaisies au bureau : par où commencer ?",
    ];
    const p = planifierLancement(camp({ totalTargetCount: 3, titres: titres(proches) }), ctx());
    expect(p.titres?.ressemblances?.map((r) => r.ligne)).toContain(3);
  });

  it("sans clé : comportement inchangé", () => {
    const p = planifierLancement(camp({ titres: { etat: "absente" } }), ctx());
    expect(p.ok && p.recap.titresEmpreinte).toBeNull();
    expect(p.titres).toBeUndefined();
  });
});

describe("planifierLancement — relectures", () => {
  it("coût décimal : maximum arrondi au centime", () => {
    const r = recap(camp({ totalTargetCount: 7 }), { coutMaxParContenuUsd: 1.1 });
    expect([r.coutMaxUsd, r.coutMaxParContenuUsd]).toEqual([7.7, 1.1]);
  });

  it("0 article par jour : refus clair, jamais « 1 par jour »", () => {
    expect(refus(camp({ dailyArticles: 0 }))).toMatch(/0 article par jour/);
  });

  it("date de fin passée : refus", () => {
    expect(refus(camp({ endDate: new Date("2026-12-19T00:00:00Z") }))).toMatch(
      /date de fin .* déjà passée/,
    );
    expect(refus(camp({ durationMode: "unlimited", endDate: MAINTENANT }))).toMatch(/déjà passée/);
  });

  it("date de fin avant le début programmé : refus", () => {
    expect(
      refus(
        camp({
          startDate: new Date("2027-01-10T08:00:00Z"),
          endDate: new Date("2027-01-05T08:00:00Z"),
        }),
      ),
    ).toMatch(/date de fin/);
  });

  it("la fin estimée ne dépasse jamais la date de fin", () => {
    const r = recap(camp({ dailyArticles: 1, endDate: new Date("2026-12-23T12:00:00Z") }));
    expect(r.finEstimeeJour).toBe("2026-12-23");
  });

  it("refus d'une reprise : textes de reprise, aucun « brouillon »", () => {
    const en_pause = (c: Partial<CampagneALancer>, k: Partial<ContexteNouvelle> = {}) => {
      const p = planifierLancement(camp({ status: "paused", ...c }), ctx(k));
      if (p.ok) throw new Error("accepté");
      expect(p.reprise).toBe(true);
      expect(p.message).not.toMatch(/brouillon|lancer|lancée/);
      return p.message;
    };
    en_pause({ archivedAt: MAINTENANT });
    en_pause({}, { dejaUtiliseJour: 20 });
    // Le budget ne refuse pas une reprise : il se confirme.
    const p = planifierLancement(
      camp({ status: "paused" }),
      ctx({ budgetJour: { valeur: 0, brideur: "t" } }),
    );
    if (!p.ok) throw new Error(p.message);
    expect(p.recap.avertissement?.phrases.join(" ")).not.toMatch(/brouillon|avant de lancer/);
    en_pause({ dailyArticles: 0 });
    en_pause({ endDate: new Date("2020-01-01T00:00:00Z") });
  });
});

describe("M4 : les « autres campagnes » ne comptent pas la campagne elle-même", () => {
  it("plafond 20, une seule campagne programmée à 5 par jour : 0 utilisé par les autres", () => {
    const r = recap(camp({ status: "scheduled", dailyArticles: 5 }), { dejaUtiliseJour: 5 });
    expect([r.autres, r.plafond, r.rythmeReel]).toEqual([0, 20, 5]);
  });
});
