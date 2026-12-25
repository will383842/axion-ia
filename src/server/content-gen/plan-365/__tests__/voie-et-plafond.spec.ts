import { construireInstantane, lireInstantane } from "../instantane-drapeaux";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lireReglageChaine } from "../../chaine/journee";
import { chaineDoitTraiter } from "../../chaine/branchement/selection";
import {
  cleIdempotenceEssaiPlan2027,
  MARQUEUR_ESSAI_PLAN_2027,
  PREFIXE_CLE_ESSAI_PLAN_2027,
} from "../reglages-console";
import { PREFIXE_CLE_PLAN_365, chargeUtilePlan365, cadencePlan365 } from "../plan-365";
import {
  generationEffectivePlan,
  relectureBrideLePlan,
  parJourEnvHorsBornes,
  parJourEnvValide,
  plafondEffectifPlan,
  reglageChaineModifie,
  validerContenusApi,
  voieSuivie,
  type EntreesPlafondEffectif,
} from "../voie-et-plafond";

const TOUT = {
  CONTENT_CHAINE_EDITORIALE: "true",
  CONTENT_CHAINE_ROLE_STRATEG: "true",
  CONTENT_CHAINE_ROLE_COLLECTEUR: "true",
  CONTENT_CHAINE_ROLE_REDACTEUR: "true",
  CONTENT_CHAINE_ROLE_EXPERT: "true",
  CONTENT_CHAINE_ROLE_VERIFICATEUR: "true",
  CONTENT_CHAINE_ROLE_EDITEUR: "true",
};
const ALLUME = lireReglageChaine({ actif: true, sujetsParJour: 3 });
const ETEINT = lireReglageChaine(null);

describe("voie suivie : chaîne ou ancien générateur", () => {
  it("serveur éteint : ancien générateur", () => {
    expect(voieSuivie({}, ALLUME)).toMatchObject({
      voie: "ancien_generateur",
      raison: "serveur_eteint",
    });
  });
  it("console éteinte : ancien générateur", () => {
    expect(voieSuivie(TOUT, ETEINT)).toMatchObject({
      voie: "ancien_generateur",
      raison: "console_eteinte",
    });
  });
  it("un rôle éteint : ancien générateur, et le rôle est nommé", () => {
    const v = voieSuivie({ ...TOUT, CONTENT_CHAINE_ROLE_EXPERT: "false" }, ALLUME);
    expect(v).toMatchObject({ voie: "ancien_generateur", raison: "role_eteint" });
    expect(v.message).toContain("CONTENT_CHAINE_ROLE_EXPERT");
  });
  it("tout allumé : chaîne", () => {
    expect(voieSuivie(TOUT, ALLUME).voie).toBe("chaine");
  });
});

describe("réglage de la chaîne : on ne change que ce qui est demandé", () => {
  it("garde sujetsParJour et contenusApiParJour", () => {
    const avant = lireReglageChaine({ actif: false, sujetsParJour: 7, contenusApiParJour: 4 });
    expect(reglageChaineModifie(avant, { actif: true })).toEqual({
      actif: true,
      sujetsParJour: 7,
      contenusApiParJour: 4,
    });
    expect(reglageChaineModifie(avant, { contenusApiParJour: 1 })).toEqual({
      actif: false,
      sujetsParJour: 7,
      contenusApiParJour: 1,
    });
  });
  it("sans contenusApiParJour stocké, il reste absent (défaut du code)", () => {
    expect(reglageChaineModifie(ETEINT, { actif: true })).toEqual({
      actif: true,
      sujetsParJour: 3,
    });
  });
  it("le résultat est relu tel quel par la lecture de la chaîne", () => {
    const r = reglageChaineModifie(ETEINT, { actif: true, contenusApiParJour: 20 });
    expect(lireReglageChaine(r)).toEqual(r);
  });
  it("0 à 20 accepté ; le reste refusé avec un message", () => {
    for (const v of [0, 2, 20, "5"]) expect(validerContenusApi(v).ok).toBe(true);
    for (const v of [21, -1, 2.5, "", "x", null, undefined]) {
      const r = validerContenusApi(v);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toContain("Rien n'a été enregistré");
    }
  });
});

function entrees(sur: Partial<EntreesPlafondEffectif> = {}): EntreesPlafondEffectif {
  return {
    parJourPlan: 5,
    generation: 20,
    budgetUsd: 30,
    relectureObligatoire: false,
    articlesMaxJourSousRelecture: 3,
    voie: voieSuivie({}, ETEINT),
    reglageChaine: ETEINT,
    enAttenteRelecture: 0,
    publicationAutoAllumee: false,
    publicationParJour: null,
    ...sur,
  };
}

describe("plafond effectif : nommé, jamais un « 5 » en dur", () => {
  it("la cadence bride quand c'est la plus basse", () => {
    const p = plafondEffectifPlan(entrees({ parJourPlan: 4 }));
    expect(p.effectif).toBe(4);
    expect(p.bridePar).toEqual(["Cadence du plan (sujets par jour)"]);
  });
  it("monter la cadence à 20 ne donne pas 20 si autre chose bride", () => {
    const p = plafondEffectifPlan(
      entrees({ parJourPlan: 20, relectureObligatoire: true, articlesMaxJourSousRelecture: 3 }),
    );
    expect(p.effectif).toBe(3);
    expect(p.bridePar).toEqual(["Relecture obligatoire"]);
  });
  it("budget de la chaîne : 9 places à 3 $, 3 places quand un contenu peut coûter 8 $", () => {
    const r = lireReglageChaine({ actif: true, sujetsParJour: 3, contenusApiParJour: 20 });
    const e = entrees({ parJourPlan: 20, voie: voieSuivie(TOUT, r), reglageChaine: r });
    const budget = (x: EntreesPlafondEffectif) =>
      plafondEffectifPlan(x).limites.find((l) => l.nom === "Budget par jour");
    expect(budget(e)?.valeur).toBe(9);
    expect(budget({ ...e, coutMaxParContenuUsd: 8 })?.valeur).toBe(3);
    expect(budget({ ...e, coutMaxParContenuUsd: 8 })?.detail).toContain("à 8 $ maximum");
  });
  it("voie API : ne bride que si la chaîne est la voie suivie", () => {
    const api = lireReglageChaine({ actif: true, sujetsParJour: 3, contenusApiParJour: 1 });
    const chaine = plafondEffectifPlan(
      entrees({ parJourPlan: 10, voie: voieSuivie(TOUT, api), reglageChaine: api }),
    );
    expect(chaine.effectif).toBe(1);
    expect(chaine.bridePar).toEqual(["Voie API de la chaîne"]);
    const ancien = plafondEffectifPlan(entrees({ parJourPlan: 10, reglageChaine: api }));
    expect(ancien.effectif).toBe(10); // hors chaîne, la formule de la chaîne ne s'applique pas
    expect(ancien.limites.find((l) => l.nom === "Voie API de la chaîne")?.valeur).toBeNull();
  });
  it("file de relecture presque pleine bride, et le détail dit combien", () => {
    const p = plafondEffectifPlan(entrees({ parJourPlan: 10, enAttenteRelecture: 8 }));
    expect(p.effectif).toBe(2);
    expect(p.bridePar).toContain("File de relecture");
  });
  it("budget : (budget − 2 $ de pilotage) / 3 $ par contenu", () => {
    const api = lireReglageChaine({ actif: true, sujetsParJour: 3, contenusApiParJour: 20 });
    const p = plafondEffectifPlan(
      entrees({ parJourPlan: 20, budgetUsd: 8, voie: voieSuivie(TOUT, api), reglageChaine: api }),
    );
    expect(p.effectif).toBe(2);
    expect(p.bridePar).toEqual(["Budget par jour"]);
  });
  it("MAX_PUBLISH_PER_DAY ne bride qu'avec la publication automatique", () => {
    const sans = plafondEffectifPlan(entrees({ parJourPlan: 4, publicationParJour: 1 }));
    expect(sans.effectif).toBe(4);
    const avec = plafondEffectifPlan(
      entrees({ parJourPlan: 4, publicationParJour: 1, publicationAutoAllumee: true }),
    );
    expect(avec.effectif).toBe(1);
    expect(avec.bridePar).toEqual(["Publication par jour (MAX_PUBLISH_PER_DAY)"]);
  });
  it("à égalité, toutes les limites égales sont nommées", () => {
    const p = plafondEffectifPlan(entrees({ parJourPlan: 4, generation: 4 }));
    expect(p.bridePar).toEqual([
      "Cadence du plan (sujets par jour)",
      "Plafond général de génération",
    ]);
  });
  it("plafond de génération illisible (null) : ignoré, pas de NaN", () => {
    expect(plafondEffectifPlan(entrees({ generation: null })).effectif).toBe(5);
  });
});

describe("nombre par jour : variable d'environnement en repli, hors bornes signalé", () => {
  it("valide", () => {
    for (const v of ["1", "5", "20", " 7 "]) expect(parJourEnvValide(v)).toBe(true);
  });
  it.each(["0", "21", "-3", "abc", "2.5"])("%j est hors bornes et rendu pour l'écran", (v) => {
    expect(parJourEnvValide(v)).toBe(false);
    expect(parJourEnvHorsBornes(v)).toBe(v);
    expect(cadencePlan365({ CONTENT_PLAN_365_PAR_JOUR: v }).parJour).toBe(5); // ignorée par le tick
  });
  it("absente ou vide : rien à signaler", () => {
    expect(parJourEnvHorsBornes(undefined)).toBeNull();
    expect(parJourEnvHorsBornes("  ")).toBeNull();
  });
});

describe("article test : clé distincte, hors voie API (constat 10)", () => {
  const payloadPlan = chargeUtilePlan365({
    n: 1,
    jourCible: "2026-12-01",
    id: "C492",
    question: "Titre ?",
    motCle: "mot",
    intention: "information",
    modele: "guide",
    cta: "diagnostic",
    cible: "PME",
    secteurSlug: null,
    activiteSlug: null,
    titreDate: false,
  }).inputPayload;

  it("la clé de l'essai n'a pas le préfixe compté par le plan", () => {
    const cle = cleIdempotenceEssaiPlan2027("C492");
    expect(cle).toBe("plan365-essai:v1:C492");
    expect(cle.startsWith(PREFIXE_CLE_PLAN_365)).toBe(false);
    expect(PREFIXE_CLE_ESSAI_PLAN_2027.startsWith(PREFIXE_CLE_PLAN_365)).toBe(false);
  });
  it("C24 : un sujet du plan prend la chaîne ; le même avec la marque d'essai la prend aussi (allumée), et pas éteinte", () => {
    const essai = { ...payloadPlan, [MARQUEUR_ESSAI_PLAN_2027]: true };
    expect(chaineDoitTraiter(payloadPlan, TOUT)).toBe(true);
    expect(chaineDoitTraiter(essai, TOUT)).toBe(true);
    expect(chaineDoitTraiter(essai, {})).toBe(false);
    expect(chaineDoitTraiter(essai, { ...TOUT, CONTENT_CHAINE_EDITORIALE: "false" })).toBe(false);
  });
});

describe("workflow coolify-drapeau : variables posables (constat 7)", () => {
  const yml = readFileSync(join(process.cwd(), ".github/workflows/coolify-drapeau.yml"), "utf8");
  it.each([
    "CONTENT_CHAINE_ROLE_ALT",
    "CONTENT_PLAN_365_PAR_JOUR",
    "CONTENT_PLAN_365_AVANCE_JOURS",
  ])("%s est dans la liste des choix ET posée sur « worker » seulement", (cle) => {
    expect(yml).toContain(`- "${cle}"`);
    const garde = yml.split("\n").find((l) => l.includes(cle) && l.includes("=~"));
    expect(garde).toBeDefined();
    expect(garde).toContain('"$CIBLE" != "worker"');
  });
});

describe("plafond de génération du plan : la bride de 3 suit PUBLICATION_AUTO", () => {
  it("bride 3 sans publication auto, levée avec (comme le worker)", () => {
    expect(generationEffectivePlan(15, {}, false)).toBe(3);
    expect(generationEffectivePlan(15, {}, true)).toBe(15);
    expect(generationEffectivePlan(null, {}, true)).toBe(20);
    expect(relectureBrideLePlan({}, false)).toBe(true);
    expect(relectureBrideLePlan({}, true)).toBe(false);
  });
  it("l'écran n'affiche plus « bridé par Relecture obligatoire » quand la publication auto est allumée", () => {
    const base = { parJourPlan: 10, budgetUsd: 100, reglageChaine: ETEINT };
    const sans = plafondEffectifPlan(
      entrees({
        ...base,
        generation: generationEffectivePlan(15, {}, false),
        relectureObligatoire: relectureBrideLePlan({}, false),
      }),
    );
    const avec = plafondEffectifPlan(
      entrees({
        ...base,
        generation: generationEffectivePlan(15, {}, true),
        relectureObligatoire: relectureBrideLePlan({}, true),
      }),
    );
    expect(sans.effectif).toBe(3);
    expect(sans.bridePar).toContain("Relecture obligatoire");
    expect(avec.effectif).toBeGreaterThan(3);
    expect(avec.bridePar).not.toContain("Relecture obligatoire");
  });
  it("budget par jour : formule de la chaîne seulement si la chaîne est la voie, sinon budget restant", () => {
    const horsChaine = plafondEffectifPlan(
      entrees({
        parJourPlan: 20,
        budgetUsd: 100,
        budgetRestant: { resteJourUsd: 3, resteMoisUsd: 50 },
      }),
    );
    // 3 $ restants à 3 $ estimés par article (COUT_ARTICLE_ESTIME_USD) = 1 article.
    expect(horsChaine.limites.find((l) => l.nom === "Budget par jour")?.valeur).toBe(1);
    const illisible = plafondEffectifPlan(entrees({ parJourPlan: 20, budgetRestant: null }));
    expect(illisible.limites.find((l) => l.nom === "Budget par jour")?.valeur).toBe(0);
  });
});

describe("instantané du worker : plafond propre à la vérification", () => {
  it("recopié « true » ou « false », relu par la console", () => {
    const cle = "CONTENU_PLAFOND_VERIFICATION_V1";
    const maintenant = new Date("2026-12-25T10:00:00Z");
    const lu = (v?: string) => {
      const l = lireInstantane(construireInstantane({ [cle]: v }, maintenant), maintenant);
      return l.connu ? l.env[cle] : undefined;
    };
    expect(lu("true")).toBe("true");
    expect(lu("1")).toBe("false");
    expect(lu()).toBe("false");
  });
});
