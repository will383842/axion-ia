import { describe, expect, it } from "vitest";
import { CAMPAIGN_EXCLUDED_CONTENT_TYPES } from "@/server/content-gen/generators/registered-types";
import { buildWeightedSequence } from "@/server/content-gen/scheduler/type-sequence";
import { coutAfficheUsd } from "@/server/content-gen/shared/cout-affiche";
import { RESERVATION_PAR_CONTENU_USD } from "@/server/content-gen/chaine/journee";
import { WIZARD_CONTENT_TYPES } from "@/server/actions/content-gen/campaign-wizard-constants";
import {
  THEMES,
  POIDS_GUIDES,
  POIDS_VILLES,
  assainirChamps,
  choisirVilles,
  COUT_MAX_PAR_CONTENU_USD,
  refusBudget,
  reservationJourUsd,
  rythmeSimultaneDuPlan,
  debutParDefaut,
  lireEntrees,
  planifierNouvelle,
  repartitionParType,
  type ContexteNouvelle,
  type EntreesNouvelle,
  type VilleCandidate,
} from "../nouvelle-pure";

const MAINTENANT = new Date("2026-12-20T17:30:00Z"); // dimanche 20/12/2026 à Paris
const somme = (o: Readonly<Record<string, number>>): number =>
  Object.values(o).reduce((s, v) => s + v, 0);

const VILLES: VilleCandidate[] = [
  { slug: "rennes", region: "bretagne", population: 220, articles: 0 },
  { slug: "brest", region: "bretagne", population: 140, articles: 0 },
  { slug: "quimper", region: "bretagne", population: 63, articles: 0 },
  { slug: "lorient", region: "bretagne", population: 57, articles: 0 },
  { slug: "vannes", region: "bretagne", population: 54, articles: 0 },
  { slug: "saint-malo", region: "bretagne", population: 46, articles: 2 },
  { slug: "lyon", region: "auvergne-rhone-alpes", population: 520, articles: 1 },
  { slug: "grenoble", region: "auvergne-rhone-alpes", population: 158, articles: 0 },
  { slug: "paris", region: "ile-de-france", population: 2100, articles: 0 },
];

function ctx(sur: Partial<ContexteNouvelle> = {}): ContexteNouvelle {
  return {
    maintenant: MAINTENANT,
    villes: VILLES,
    plafondGenerationJour: 3,
    dejaUtiliseJour: 0,
    budgetJour: { valeur: 15, brideur: "la valeur par défaut" },
    relectureObligatoire: true,
    ...sur,
  };
}

function entrees(sur: Partial<EntreesNouvelle> = {}): EntreesNouvelle {
  return {
    theme: "secteur:comptabilite_finance",
    familles: ["guides"],
    region: null,
    nombre: 20,
    rythme: 1,
    debut: "2026-12-28",
    ...sur,
  };
}

describe("poids des familles", () => {
  it("chaque famille somme 100", () => {
    expect(somme(POIDS_GUIDES)).toBe(100);
    expect(somme(POIDS_VILLES)).toBe(100);
  });
  it("aucun type exclu des campagnes, tous connus de l'assistant", () => {
    for (const t of [...Object.keys(POIDS_GUIDES), ...Object.keys(POIDS_VILLES)]) {
      expect(CAMPAIGN_EXCLUDED_CONTENT_TYPES).not.toContain(t);
      expect(WIZARD_CONTENT_TYPES as readonly string[]).toContain(t);
    }
  });
  it("aucun type local dans Guides", () => {
    for (const t of ["case_study_local", "faq_geo", "how_to_x_in_y"]) {
      expect(POIDS_GUIDES).not.toHaveProperty(t);
    }
  });
});

describe("thèmes", () => {
  it("activités : l'activité choisie ; secteur et public : audits par défaut, clé unique", () => {
    for (const t of THEMES) {
      expect(t.champs.serviceSector).toBeTruthy();
      if (t.groupe === "secteur" || t.groupe === "public") {
        expect(t.champs.serviceSector).toBe("audits");
      }
      for (const m of [t.champs.targetSecteurWeights, t.champs.audienceMix]) {
        if (m && t.groupe !== "offre") expect(Object.keys(m)).toHaveLength(1);
      }
    }
    expect(THEMES.filter((t) => t.groupe === "activite")).toHaveLength(6);
    expect(THEMES.filter((t) => t.groupe === "secteur")).toHaveLength(10);
    expect(THEMES.filter((t) => t.groupe === "public")).toHaveLength(4);
    expect(THEMES.filter((t) => t.groupe === "offre").map((t) => t.id)).toEqual([
      "offre:journee-ia",
    ]);
  });
  it("associations et collectivités : types d'organisation valides", () => {
    const p = (id: string) => THEMES.find((t) => t.id === id)!.champs;
    expect(p("public:associations").audienceMix).toEqual({ "PME:association": 100 });
    expect(p("public:collectivites").audienceMix).toEqual({ "PME:collectivite": 100 });
    expect(p("public:collectivites").targetSecteurWeights).toEqual({ collectivites_public: 100 });
    expect(p("public:tpe").audienceMix).toEqual({ "TPE:entreprise_privee": 100 });
  });
});

describe("lireEntrees", () => {
  it("défauts : 20, 1 par jour, lundi prochain ; thème vide refusé", () => {
    const r = lireEntrees({}, MAINTENANT);
    expect(r.ok).toBe(false);
    const ok = lireEntrees({ theme: "secteur:juridique", famille: ["guides"] }, MAINTENANT);
    expect(ok).toMatchObject({
      ok: true,
      entrees: { familles: ["guides"], nombre: 20, rythme: 1, debut: "2026-12-21", region: null },
    });
  });
  it("lundi prochain est strictement après aujourd'hui", () => {
    expect(debutParDefaut(new Date("2026-12-20T17:30:00Z"))).toBe("2026-12-21");
    expect(debutParDefaut(new Date("2026-12-21T09:00:00Z"))).toBe("2026-12-28");
  });
  it("bornes du nombre : 1 à 450", () => {
    const base = { theme: "activite:audits", famille: ["guides"] };
    expect(lireEntrees({ ...base, nombre: "1" }, MAINTENANT).ok).toBe(true);
    expect(lireEntrees({ ...base, nombre: "450" }, MAINTENANT).ok).toBe(true);
    for (const n of ["0", "451", "-3", "abc", "1.5"]) {
      expect(lireEntrees({ ...base, nombre: n }, MAINTENANT).ok).toBe(false);
    }
  });
  it("rythme de 1 à 3 seulement", () => {
    const base = { theme: "activite:audits", famille: ["guides"] };
    for (const r of ["1", "2", "3"])
      expect(lireEntrees({ ...base, rythme: r }, MAINTENANT).ok).toBe(true);
    for (const r of ["0", "4", "x"])
      expect(lireEntrees({ ...base, rythme: r }, MAINTENANT).ok).toBe(false);
  });
  it("début : d'aujourd'hui à +365 jours, date réelle", () => {
    const base = { theme: "activite:audits", famille: ["guides"] };
    expect(lireEntrees({ ...base, debut: "2026-12-20" }, MAINTENANT).ok).toBe(true);
    expect(lireEntrees({ ...base, debut: "2027-12-20" }, MAINTENANT).ok).toBe(true);
    expect(lireEntrees({ ...base, debut: "2026-12-19" }, MAINTENANT).ok).toBe(false);
    expect(lireEntrees({ ...base, debut: "2027-12-21" }, MAINTENANT).ok).toBe(false);
    expect(lireEntrees({ ...base, debut: "2027-02-31" }, MAINTENANT).ok).toBe(false);
  });
  it("thème forgé refusé", () => {
    expect(lireEntrees({ theme: "secteur:inconnu" }, MAINTENANT).ok).toBe(false);
  });
  it("Actualités cochée (URL forgée) : refusée proprement", () => {
    const r = lireEntrees({ theme: "activite:audits", famille: ["actus"] }, MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs.join(" ")).toContain("actualités");
    const m = lireEntrees({ theme: "activite:audits", famille: ["guides", "actus"] }, MAINTENANT);
    expect(m.ok).toBe(false);
  });
  it("région inconnue refusée ; « toute » = null", () => {
    expect(
      lireEntrees(
        { theme: "activite:audits", famille: ["guides"], region: "atlantide" },
        MAINTENANT,
      ).ok,
    ).toBe(false);
    const r = lireEntrees(
      { theme: "activite:audits", famille: ["guides"], region: "toute" },
      MAINTENANT,
    );
    expect(r).toMatchObject({ ok: true, entrees: { region: null } });
  });
});

describe("choisirVilles", () => {
  it("sans article d'abord, puis par population ; Grenoble peut être choisie", () => {
    const s = choisirVilles(VILLES, null).map((v) => v.slug);
    expect(s).toContain("grenoble");
    expect(s.slice(0, 3)).toEqual(["paris", "rennes", "grenoble"]);
    expect(s.indexOf("lyon")).toBeGreaterThan(s.indexOf("vannes"));
    expect(s.indexOf("saint-malo")).toBeGreaterThan(s.indexOf("vannes"));
  });
  it("filtre par région", () => {
    expect(choisirVilles(VILLES, "bretagne").every((v) => v.region === "bretagne")).toBe(true);
  });
});

describe("planifierNouvelle — Guides seul", () => {
  const p = planifierNouvelle(entrees(), ctx());
  it("une campagne nationale, 20 articles, 1 par jour", () => {
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.campagnes).toHaveLength(1);
    const c = p.campagnes[0]!;
    expect(c.input).toMatchObject({
      villeScopeMode: "global_queue",
      customVilleSlugs: [],
      totalTargetCount: 20,
      dailyArticles: 1,
      mixMode: "percentage",
      durationMode: "fixed",
      villeSurroundingMode: "none",
      targetPerCity: 1,
      serviceSector: "audits",
      targetSecteurWeights: { comptabilite_finance: 100 },
    });
    expect(c.input.name).toBe("Comptabilité & finance · Guides · décembre 2026");
    expect(c.input).not.toHaveProperty("action");
  });
  it("début à 00:00 heure de Paris, hiver", () => {
    if (!p.ok) throw new Error();
    expect(p.campagnes[0]!.input.startDate).toBe("2026-12-27T23:00:00.000Z");
  });
  it("début à 00:00 heure de Paris, été", () => {
    const e = planifierNouvelle(
      entrees({ debut: "2027-07-05" }),
      ctx({ maintenant: new Date("2027-07-01T10:00:00Z") }),
    );
    if (!e.ok) throw new Error();
    expect(e.campagnes[0]!.input.startDate).toBe("2027-07-04T22:00:00.000Z");
  });
  it("coût = N × 1,5 $ et maximum = N × 3 $", () => {
    if (!p.ok) throw new Error();
    expect(p.recap.coutEstimeUsd).toBe(30);
    expect(p.recap.coutMaxUsd).toBe(60);
    const un = planifierNouvelle(entrees({ nombre: 7 }), ctx());
    if (!un.ok) throw new Error();
    expect(un.recap.coutEstimeUsd).toBe(10.5);
    expect(un.recap.coutMaxUsd).toBe(21);
  });
  it("parType égal au comptage de buildWeightedSequence", () => {
    if (!p.ok) throw new Error();
    const seq = buildWeightedSequence({ ...POIDS_GUIDES }, 20);
    for (const l of p.campagnes[0]!.parType) {
      expect(l.nombre).toBe(seq.filter((t) => t === l.type).length);
    }
    expect(p.campagnes[0]!.parType.reduce((s, l) => s + l.nombre, 0)).toBe(20);
    expect(repartitionParType(POIDS_GUIDES, 20)[0]).toMatchObject({
      type: "pain_point_solution",
      nombre: 6,
    });
  });
  it("durée et fin estimée : dernier jour = début + 19 jours, mention relecture", () => {
    if (!p.ok) throw new Error();
    expect(p.recap.finEstimeeJour).toBe("2027-01-16");
    expect(p.recap.relectureObligatoire).toBe(true);
    expect(p.recap.finAuPlusTot).toBe(false);
  });
});

describe("planifierNouvelle — Villes", () => {
  it("Villes seul : villes de la région, un article par ville", () => {
    const p = planifierNouvelle(
      entrees({ familles: ["villes"], region: "bretagne", nombre: 5 }),
      ctx(),
    );
    if (!p.ok) throw new Error(p.message);
    const c = p.campagnes[0]!;
    expect(c.input.villeScopeMode).toBe("custom_subset");
    expect(c.input.customVilleSlugs).toEqual(["rennes", "brest", "quimper", "lorient", "vannes"]);
    expect(c.input.customVilleSlugs.length).toBe(c.nombre);
    expect(c.input.contentTypeWeights).toEqual(POIDS_VILLES);
    expect(p.recap.finAuPlusTot).toBe(false);
    expect(p.recap.alertes.join(" ")).not.toContain("l'une après l'autre");
  });
  it("Villes seul au-delà des villes disponibles : refus clair", () => {
    const p = planifierNouvelle(
      entrees({ familles: ["villes"], region: "bretagne", nombre: 10 }),
      ctx(),
    );
    expect(p).toMatchObject({ ok: false });
    if (!p.ok) expect(p.message).toContain("Seulement 5 villes sans article");
    if (!p.ok) expect(p.message).toContain("maximum possible est 5");
  });
  it("région sans ville : refus", () => {
    const p = planifierNouvelle(entrees({ familles: ["villes"], region: "corse" }), ctx());
    expect(p).toMatchObject({ ok: false });
  });
});

describe("planifierNouvelle — Guides et Villes : deux campagnes", () => {
  it("20 articles : 15 guides + 5 villes ; à la suite au rythme 1", () => {
    const p = planifierNouvelle(
      entrees({ familles: ["guides", "villes"], region: "bretagne" }),
      ctx(),
    );
    if (!p.ok) throw new Error(p.message);
    expect(p.campagnes.map((c) => [c.famille, c.nombre])).toEqual([
      ["guides", 15],
      ["villes", 5],
    ]);
    const [g, v] = p.campagnes;
    expect(g!.input.customVilleSlugs).toEqual([]);
    expect(g!.input.villeScopeMode).toBe("global_queue");
    expect(v!.debutJour).toBe("2027-01-12");
    expect(v!.input.startDate).toBe("2027-01-11T23:00:00.000Z");
    expect(p.recap.finEstimeeJour).toBe("2027-01-16");
    expect(p.recap.resume).toBe("20 articles · 15 guides + 5 villes (2 campagnes)");
    expect(p.recap.coutEstimeUsd).toBe(30);
  });
  it("rythme 2 : en parallèle, 1 par jour chacune", () => {
    const p = planifierNouvelle(
      entrees({ familles: ["guides", "villes"], rythme: 2 }),
      ctx({ plafondGenerationJour: 3 }),
    );
    if (!p.ok) throw new Error();
    const [g, v] = p.campagnes;
    expect([g!.rythme, v!.rythme]).toEqual([1, 1]);
    expect(v!.debutJour).toBe(g!.debutJour);
    expect(p.recap.finEstimeeJour).toBe("2027-01-11"); // max(15, 5) jours, dernier jour inclus
  });
  it("rythme 3 : Guides 2 et Villes 1", () => {
    const p = planifierNouvelle(entrees({ familles: ["guides", "villes"], rythme: 3 }), ctx());
    if (!p.ok) throw new Error();
    expect(p.campagnes.map((c) => c.rythme)).toEqual([2, 1]);
    expect(p.campagnes[0]!.dureeJours).toBe(8);
  });
  it("villes déjà couvertes en trop : refus avec le maximum possible, pas une simple alerte", () => {
    const peu = VILLES.filter((v) => v.region === "ile-de-france"); // 1 ville sans article
    const p = planifierNouvelle(
      entrees({ familles: ["guides", "villes"], nombre: 20 }),
      ctx({ villes: peu }),
    );
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.message).toContain("maximum possible avec Guides et Villes est 5 articles");
    const ok = planifierNouvelle(
      entrees({ familles: ["guides", "villes"], nombre: 5 }),
      ctx({ villes: peu }),
    );
    expect(ok.ok).toBe(true);
  });
  it("Villes seul : toutes déjà couvertes, ou trop peu de libres : refus", () => {
    const couvertes = VILLES.map((v) => ({ ...v, articles: 1 }));
    const p = planifierNouvelle(
      entrees({ familles: ["villes"], nombre: 3 }),
      ctx({ villes: couvertes }),
    );
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.message).toContain("ont déjà un article");
    const bretagne = planifierNouvelle(
      entrees({ familles: ["villes"], region: "bretagne", nombre: 6 }),
      ctx(),
    );
    expect(bretagne.ok).toBe(false); // saint-malo a déjà 2 articles : 5 villes libres seulement
  });
  it("1 article pour deux familles : refus", () => {
    expect(
      planifierNouvelle(entrees({ familles: ["guides", "villes"], nombre: 1 }), ctx()),
    ).toMatchObject({ ok: false });
  });
  it("jamais deux fois la même ville", () => {
    const p = planifierNouvelle(entrees({ familles: ["guides", "villes"], nombre: 28 }), ctx());
    if (!p.ok) throw new Error(p.message);
    const slugs = p.campagnes[1]!.input.customVilleSlugs;
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

describe("planifierNouvelle — plafonds, budget, relecture", () => {
  it("rythme réel = reste du plafond commun, au moins 1", () => {
    const p = planifierNouvelle(entrees({ rythme: 3 }), ctx({ dejaUtiliseJour: 1 }));
    if (!p.ok) throw new Error();
    expect(p.recap.rythmeReel).toBe(2);
    expect(p.recap.finAuPlusTot).toBe(true);
    expect(p.recap.alertes.join(" ")).toContain("Rythme réduit à 2");
    const plein = planifierNouvelle(entrees({ rythme: 3 }), ctx({ dejaUtiliseJour: 5 }));
    if (!plein.ok) throw new Error();
    expect(plein.recap.rythmeReel).toBe(1);
  });
  it("alerte de budget quand rythme × 3 $ dépasse le budget du jour", () => {
    const p = planifierNouvelle(
      entrees({ rythme: 3 }),
      ctx({ budgetJour: { valeur: 6, brideur: "votre réglage de la console" } }),
    );
    if (!p.ok) throw new Error();
    expect(p.recap.alertes.join(" ")).toContain("Budget du jour");
    const sans = planifierNouvelle(entrees({ rythme: 3 }), ctx());
    if (!sans.ok) throw new Error();
    expect(sans.recap.alertes.join(" ")).not.toContain("Budget du jour");
  });
  it("mention de relecture conditionnelle", () => {
    const p = planifierNouvelle(entrees(), ctx({ relectureObligatoire: false }));
    if (!p.ok) throw new Error();
    expect(p.recap.relectureObligatoire).toBe(false);
  });
});

describe("lireEntrees — aucune famille", () => {
  it("liste vide : refusée par le schéma, jamais remplacée par « guides »", () => {
    const r = lireEntrees({ theme: "activite:audits", famille: [] }, MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs.join(" ")).toContain("Cochez au moins une famille");
    expect(lireEntrees({ theme: "activite:audits" }, MAINTENANT).ok).toBe(false);
  });
});

describe("planifierNouvelle — budget en mode lancer", () => {
  const budget = (valeur: number) => ({ valeur, brideur: "votre réglage de la console" });
  it("refuse de lancer si (déjà engagé + rythme) × 3 $ dépasse le budget du jour", () => {
    const c = ctx({ budgetJour: budget(6), plafondGenerationJour: 5 });
    const p = planifierNouvelle(entrees({ rythme: 3 }), c, { lancer: true });
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.message).toContain("Budget du jour");
    expect(planifierNouvelle(entrees({ rythme: 3 }), c).ok).toBe(true); // brouillon : alerte seulement
  });
  it("compte ce que les autres campagnes engagent déjà", () => {
    const c = ctx({ budgetJour: budget(6), dejaUtiliseJour: 2, plafondGenerationJour: 5 });
    expect(planifierNouvelle(entrees({ rythme: 1 }), c, { lancer: true }).ok).toBe(false);
    expect(refusBudget(c, 1)).toContain("Budget du jour");
    expect(refusBudget({ ...c, dejaUtiliseJour: 1 }, 1)).toBeNull();
  });
  it("alerte (brouillon) : (déjà utilisé + rythme) × 3 $ contre le budget", () => {
    const p = planifierNouvelle(
      entrees({ rythme: 1 }),
      ctx({ budgetJour: budget(6), dejaUtiliseJour: 2, plafondGenerationJour: 5 }),
    );
    if (!p.ok) throw new Error();
    expect(p.recap.alertes.join(" ")).toContain("Budget du jour");
  });
  it("coût par contenu du contexte : maximum, réservation du jour et refus le suivent", () => {
    const c = ctx({ budgetJour: budget(6), coutMaxParContenuUsd: 8 });
    const p = planifierNouvelle(entrees({ nombre: 2, rythme: 1 }), c);
    if (!p.ok) throw new Error(p.message);
    expect(p.recap.coutMaxParContenuUsd).toBe(8);
    expect(p.recap.coutMaxUsd).toBe(16);
    expect(reservationJourUsd({ dejaUtiliseJour: 1, coutMaxParContenuUsd: 8 }, 1)).toBe(16);
    expect(refusBudget({ ...c, dejaUtiliseJour: 0 }, 1)).toContain("Budget du jour");
    expect(refusBudget({ budgetJour: budget(6), dejaUtiliseJour: 0 }, 1)).toBeNull();
  });
  it("le plafond par contenu est la constante de la chaîne", () => {
    expect(COUT_MAX_PAR_CONTENU_USD).toBe(RESERVATION_PAR_CONTENU_USD);
  });
});

describe("estimatedCostUsd et URL de retour", () => {
  it("chaque entrée envoyée porte estimatedCostUsd = N × 1,5 $", () => {
    const p = planifierNouvelle(entrees({ familles: ["guides", "villes"], nombre: 8 }), ctx());
    if (!p.ok) throw new Error(p.message);
    for (const c of p.campagnes) {
      expect((c.input as { estimatedCostUsd?: number }).estimatedCostUsd).toBe(c.coutEstimeUsd);
    }
  });
  it("assainirChamps : bornes, liste blanche et 2 familles au plus", () => {
    const s = assainirChamps({
      theme: "x".repeat(500),
      famille: ["guides", "villes", "guides", "pirate", "a", "b"],
      region: "<script>",
      nombre: "9".repeat(200),
      rythme: "7",
      debut: "pas une date",
    });
    expect(s.theme).toBeUndefined();
    expect(s.famille).toEqual(["guides", "villes"]);
    expect(s.region).toBeUndefined();
    expect(s.nombre).toBeUndefined();
    expect(s.rythme).toBeUndefined();
    expect(s.debut).toBeUndefined();
    expect(
      assainirChamps({ theme: "activite:audits", rythme: "2", nombre: "12", debut: "2027-01-05" }),
    ).toMatchObject({ theme: "activite:audits", rythme: "2", nombre: "12", debut: "2027-01-05" });
  });
});

describe("F159 — budget : une formule pour le blocage et l'alerte", () => {
  const budget = (valeur: number | null) => ({ valeur, brideur: "votre réglage" });
  it("budget = (déjà + rythme) × 3 $ pile : passe ; un cent de moins : refuse", () => {
    expect(refusBudget({ dejaUtiliseJour: 2, budgetJour: budget(9) }, 1)).toBeNull();
    expect(refusBudget({ dejaUtiliseJour: 2, budgetJour: budget(8.99) }, 1)).toContain(
      "Budget du jour",
    );
  });
  it("budget absent, nul ou négatif : bloque, jamais « sans limite »", () => {
    for (const v of [null, 0, -1, Number.NaN]) {
      expect(refusBudget({ dejaUtiliseJour: 0, budgetJour: budget(v) }, 1)).toContain("non réglé");
    }
    expect(refusBudget({ dejaUtiliseJour: 0, budgetJour: null }, 1)).toContain("non réglé");
  });
  it("Guides puis Villes à la suite (rythme 1) : rythme simultané 1, pas la somme", () => {
    const p = planifierNouvelle(
      entrees({ familles: ["guides", "villes"], region: "bretagne" }),
      ctx(),
    );
    if (!p.ok) throw new Error();
    expect(p.campagnes.map((c) => c.rythme)).toEqual([1, 1]);
    expect(rythmeSimultaneDuPlan(p.campagnes)).toBe(1);
    expect(reservationJourUsd({ dejaUtiliseJour: 1 }, 1)).toBe(6);
  });
  it("en parallèle (rythmes 2 et 3) : les rythmes s'additionnent", () => {
    for (const rythme of [2, 3] as const) {
      const p = planifierNouvelle(
        entrees({ familles: ["guides", "villes"], region: "bretagne", rythme }),
        ctx(),
      );
      if (!p.ok) throw new Error();
      expect(rythmeSimultaneDuPlan(p.campagnes)).toBe(rythme);
    }
  });
  it("rythmeSimultaneDuPlan : chevauchement partiel compté jour par jour", () => {
    const camps = [
      { rythme: 2, debutJour: "2027-01-01", dureeJours: 5 },
      { rythme: 1, debutJour: "2027-01-04", dureeJours: 5 },
      { rythme: 4, debutJour: "2027-01-06", dureeJours: 1 },
    ];
    expect(rythmeSimultaneDuPlan(camps)).toBe(5); // le 06 : 1 + 4 (la 1re est finie)
    expect(rythmeSimultaneDuPlan([])).toBe(0);
  });
  it("lancer : refusé au-dessus du budget ; brouillon : plan accepté avec la MÊME phrase en alerte", () => {
    const c = ctx({ budgetJour: budget(5) });
    const e = entrees({ familles: ["guides", "villes"], region: "bretagne", rythme: 2 });
    const lancer = planifierNouvelle(e, c, { lancer: true }); // 2 × 3 = 6 $ > 5 $
    expect(lancer).toMatchObject({ ok: false });
    const brouillon = planifierNouvelle(e, c);
    if (!brouillon.ok) throw new Error();
    if (!lancer.ok) expect(brouillon.recap.alertes.join(" ")).toContain(lancer.message);
  });
  it("budget absent : lancer refusé, brouillon avec alerte", () => {
    const c = ctx({ budgetJour: null });
    expect(planifierNouvelle(entrees(), c, { lancer: true })).toMatchObject({ ok: false });
    const b = planifierNouvelle(entrees(), c);
    if (!b.ok) throw new Error();
    expect(b.recap.alertes.join(" ")).toContain("non réglé");
  });
  it("plafond commun épuisé : lancer refusé, brouillon avec alerte", () => {
    const c = ctx({ dejaUtiliseJour: 3, plafondGenerationJour: 3 });
    const l = planifierNouvelle(entrees(), c, { lancer: true });
    expect(l).toMatchObject({ ok: false });
    if (!l.ok) expect(l.message).toContain("déjà épuisé");
    const b = planifierNouvelle(entrees(), c);
    if (!b.ok) throw new Error();
    expect(b.recap.alertes.join(" ")).toContain("déjà épuisé");
  });
});

describe("C32 — jusqu'à 15 articles par jour", () => {
  const lire = (sur: Record<string, string>) =>
    lireEntrees(
      { theme: "activite:audits", famille: ["guides"], debut: "2026-12-28", ...sur },
      MAINTENANT,
    );

  it("rythme 15 accepté, 16 refusé, défaut inchangé", () => {
    expect(lire({ rythme: "15" }).ok).toBe(true);
    expect(lire({ rythme: "16" }).ok).toBe(false);
    for (const r of ["1", "2", "3", "5", "10"]) expect(lire({ rythme: r }).ok).toBe(true);
    const defaut = lire({});
    expect(defaut.ok && defaut.entrees.rythme).toBe(1);
  });

  it("nombre 450 accepté, 451 refusé", () => {
    expect(lire({ nombre: "450" }).ok).toBe(true);
    expect(lire({ nombre: "451" }).ok).toBe(false);
  });

  it("l'URL de retour garde les rythmes 5, 10 et 15", () => {
    for (const r of ["5", "10", "15"]) {
      expect(assainirChamps({ rythme: r, nombre: "450" }).rythme).toBe(r);
    }
    expect(assainirChamps({ rythme: "16" }).rythme).toBeUndefined();
  });

  it("coût du récapitulatif = 15 × coût affiché par jour (30 jours)", () => {
    const p = planifierNouvelle(
      entrees({ nombre: 450, rythme: 15 }),
      ctx({ plafondGenerationJour: 20 }),
    );
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.recap.rythmeReel).toBe(15);
    expect(p.recap.coutEstimeUsd).toBeCloseTo(30 * 15 * coutAfficheUsd(1));
    expect(p.recap.coutMaxUsd).toBe(450 * COUT_MAX_PAR_CONTENU_USD);
    expect(p.recap.finEstimeeJour).toBe("2027-01-26");
    expect(p.recap.alertes.join(" ")).not.toContain("daily_generation_cap");
  });

  it("Guides + Villes à 15 par jour : 11 + 4, en parallèle, part des villes inchangée", () => {
    const villes: VilleCandidate[] = Array.from({ length: 200 }, (_, i) => ({
      slug: `v${i}`,
      region: "bretagne",
      population: 1000 - i,
      articles: 0,
    }));
    const p = planifierNouvelle(
      entrees({ familles: ["guides", "villes"], nombre: 400, rythme: 15 }),
      ctx({ villes, plafondGenerationJour: 20 }),
    );
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const [g, v] = p.campagnes;
    expect(g!.rythme + v!.rythme).toBe(15);
    expect([g!.rythme, v!.rythme]).toEqual([11, 4]);
    expect(g!.nombre + v!.nombre).toBe(400);
    expect(v!.nombre).toBe(Math.round(400 * 0.25));
    expect(g!.debutJour).toBe(v!.debutJour);
    expect(rythmeSimultaneDuPlan(p.campagnes)).toBe(15);
  });

  it("5 et 10 par jour en deux familles : la somme des rythmes vaut le rythme", () => {
    for (const r of [5, 10] as const) {
      const p = planifierNouvelle(
        entrees({ familles: ["guides", "villes"], nombre: 12, rythme: r }),
        ctx({ plafondGenerationJour: 20 }),
      );
      expect(p.ok).toBe(true);
      if (p.ok) expect(p.campagnes[0]!.rythme + p.campagnes[1]!.rythme).toBe(r);
    }
  });

  it("avertit quand le rythme dépasse le plafond global lu", () => {
    const p = planifierNouvelle(
      entrees({ nombre: 45, rythme: 15 }),
      ctx({ plafondGenerationJour: 10 }),
    );
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(p.recap.alertes.join(" ")).toContain("daily_generation_cap");
      expect(p.recap.rythmeReel).toBe(10);
    }
  });

  it("« Toutes les activités » : cinq activités à poids égal", () => {
    const t = THEMES.find((x) => x.id === "activite:toutes");
    expect(t).toBeDefined();
    const w = t!.champs.serviceSectorWeights as Record<string, number>;
    expect(Object.keys(w)).toHaveLength(5);
    expect(new Set(Object.values(w)).size).toBe(1);
    const p = planifierNouvelle(entrees({ theme: "activite:toutes" }), ctx());
    expect(p.ok && p.campagnes[0]!.input.serviceSectorWeights).toEqual(w);
  });
});
