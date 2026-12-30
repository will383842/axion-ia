import { afterEach, describe, expect, it, vi } from "vitest";
import { sansRegleRemboursement } from "@/content/__tests__/helpers-regle-remboursement";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import {
  avecConsigneConviction,
  CONSIGNE_CONVICTION,
  CONSIGNE_CONVICTION_COURTE,
  guideConvictionActif,
  MARQUEUR_GUIDE_CONVICTION,
} from "../guide-conviction";
import { BV_MANON_CONSULTANTE, injectBrandVoice } from "../brand-voice";
import { avecConsigneLisibiliteV2 } from "../consigne-lisibilite";
import { formulesRefuseesTrouvees } from "../formules-refusees";
import { GARANTIE_PHRASE } from "@/content/journee-ia-commun";

const ALLUME = { CONTENU_GUIDE_CONVICTION_V1: "true" };

function occurrences(texte: string, motif: string): number {
  return texte.split(motif).length - 1;
}

describe("guide de conviction : interrupteur", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("n'est actif que pour la valeur exacte « true »", () => {
    expect(guideConvictionActif({})).toBe(false);
    expect(guideConvictionActif({ CONTENU_GUIDE_CONVICTION_V1: "1" })).toBe(false);
    expect(guideConvictionActif({ CONTENU_GUIDE_CONVICTION_V1: "TRUE" })).toBe(false);
    expect(guideConvictionActif(ALLUME)).toBe(true);
  });

  it("éteint, le prompt est rendu tel quel", () => {
    expect(avecConsigneConviction("prompt de base", {})).toBe("prompt de base");
  });

  describe("éteint, injectBrandVoice rend exactement la sortie d'avant la couche", () => {
    const types = [undefined, "blog_article", "comparison", "guide_pilier", "qa_derived"];
    const etats: Array<[string, string | undefined]> = [
      ["absente", undefined],
      ["vide", ""],
      ["false", "false"],
      ["1", "1"],
    ];
    for (const lisibilite of [undefined, "true"]) {
      for (const [libelle, valeur] of etats) {
        it(`variable ${libelle}, lisibilité ${lisibilite ?? "absente"}`, () => {
          vi.stubEnv("CONTENU_LISIBILITE_V2", lisibilite);
          vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", valeur);
          if (valeur === undefined) delete process.env.CONTENU_GUIDE_CONVICTION_V1;
          for (const type of types) {
            for (const portee of ["article", "section"] as const) {
              const attendu = avecConsigneLisibiliteV2(
                `Système\n\n${BV_MANON_CONSULTANTE}`,
                type,
                process.env,
                portee,
              );
              const sortie = injectBrandVoice("Système", type, portee);
              expect(sortie).toBe(attendu);
              expect(sortie).not.toContain(MARQUEUR_GUIDE_CONVICTION);
              // Prompt contenant déjà la persona.
              const avecPersona = "Base\n\n## PERSONA & BRAND VOICE — déjà là";
              expect(injectBrandVoice(avecPersona, type, portee)).toBe(
                avecConsigneLisibiliteV2(avecPersona, type, process.env, portee),
              );
            }
          }
        });
      }
    }
  });

  it("allumé, injectBrandVoice ajoute le bloc une seule fois, même rappelé", () => {
    vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", "true");
    const une = injectBrandVoice("Système", "blog_article");
    const deux = injectBrandVoice(une, "blog_article");
    expect(occurrences(une, MARQUEUR_GUIDE_CONVICTION)).toBe(1);
    expect(occurrences(deux, MARQUEUR_GUIDE_CONVICTION)).toBe(1);
    expect(deux).toBe(une);
  });

  it("allumé, le bloc vient après la lisibilité et la persona", () => {
    vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", "true");
    vi.stubEnv("CONTENU_LISIBILITE_V2", "true");
    const sortie = injectBrandVoice("Système", "blog_article");
    expect(sortie.indexOf("LISIBILITÉ ET VALEUR (V2)")).toBeGreaterThan(-1);
    expect(sortie.indexOf(MARQUEUR_GUIDE_CONVICTION)).toBeGreaterThan(
      sortie.indexOf("LISIBILITÉ ET VALEUR (V2)"),
    );
  });

  it("allumé, ajoute le bloc une seule fois, même après deux appels", () => {
    const une = avecConsigneConviction("base", ALLUME);
    expect(occurrences(avecConsigneConviction(une, ALLUME), MARQUEUR_GUIDE_CONVICTION)).toBe(1);
  });
});

describe("guide de conviction : contenu de la consigne", () => {
  it("ne contient aucun motif interdit de publication", () => {
    expect(
      detecterInterdits(CONSIGNE_CONVICTION, {
        actualite: false,
        financementPublicAutorise: false,
      }),
    ).toEqual([]);
  });

  it("reste courte (5 950 caractères au plus ; relevé de 5 000 le 22/12 pour le Guide de conviction v2)", () => {
    expect(CONSIGNE_CONVICTION.length).toBeLessThanOrEqual(5950);
  });

  it.each(["Grenoble", "indépendant", "freelance", "générée par IA", "obligatoire", "cabinet"])(
    "ne contient pas « %s »",
    (mot) => {
      expect(CONSIGNE_CONVICTION.toLowerCase()).not.toContain(mot.toLowerCase());
    },
  );

  it("ne ferme aucun public voulu : TPE, PME, associations, collectivités, administrations", () => {
    for (const motif of [/PME seulement/i, /uniquement les PME/i, /d['’]abord les PME/i]) {
      expect(CONSIGNE_CONVICTION).not.toMatch(motif);
    }
    for (const p of [
      "TPE",
      "PME",
      "associations",
      "fédérations",
      "collectivités",
      "administrations",
    ]) {
      expect(CONSIGNE_CONVICTION).toContain(p);
    }
  });

  it("n'écrit aucun montant en chiffres : le prix passe par le jeton", () => {
    // Le seul montant admis est le seuil de la règle de remboursement (GARANTIE_PHRASE, mot pour mot).
    expect(sansRegleRemboursement(CONSIGNE_CONVICTION)).not.toMatch(
      /\d[\d\s\u202f\u00a0]*(€|EUR|euros)/i,
    );
    expect(CONSIGNE_CONVICTION).toContain("{{price:journee-ia|flat}}");
  });

  it("ne contient rien d'interne (concurrents, absence de client, dépôt de plans)", () => {
    for (const motif of [
      /Will\b/,
      /aucun client/i,
      /concurrent\b.*relev/i,
      /\bplans?-prive\b/i,
      /guide\//,
    ]) {
      expect(CONSIGNE_CONVICTION).not.toMatch(motif);
    }
  });

  it("contient la garantie et sa condition mot pour mot, sans interdit", () => {
    expect(CONSIGNE_CONVICTION).toContain(GARANTIE_PHRASE);
    expect(CONSIGNE_CONVICTION).toContain("Condition : le décideur");
    expect(
      detecterInterdits(CONSIGNE_CONVICTION, {
        actualite: false,
        financementPublicAutorise: false,
      }),
    ).toEqual([]);
  });

  it("écrit toujours « Axion-IA.com »", () => {
    expect(CONSIGNE_CONVICTION).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("fixe la priorité sur le public visé et le vocabulaire", () => {
    expect(CONSIGNE_CONVICTION).toContain("ces règles priment");
  });
});

describe("guide de conviction : point 0, transformer les entreprises (20/12)", () => {
  it("pose « TRANSFORMER LES ENTREPRISES » avant tout autre point numéroté", () => {
    const pos = CONSIGNE_CONVICTION.indexOf("TRANSFORMER LES ENTREPRISES");
    expect(pos).toBeGreaterThan(-1);
    const premier = CONSIGNE_CONVICTION.search(/^\d+\.\s/m);
    expect(CONSIGNE_CONVICTION.slice(premier, premier + 2)).toBe("0.");
    expect(pos).toBeLessThan(CONSIGNE_CONVICTION.search(/^(?:0 bis|[1-9]\d*)\.\s/m));
  });

  it("ne dit jamais « suppression de postes » ni « réduire les effectifs »", () => {
    // Elle ne peut citer la suppression de postes que pour l'interdire.
    expect(CONSIGNE_CONVICTION.match(/suppression de postes/g)).toHaveLength(1);
    expect(CONSIGNE_CONVICTION).toContain("Jamais de suppression de postes");
    expect(CONSIGNE_CONVICTION).not.toContain("réduire les effectifs");
  });
});

describe("guide de conviction : l'IA est un moyen, des mots variés (20/12)", () => {
  it("pose le moyen avant la fin, et le chiffre d'affaires", () => {
    expect(CONSIGNE_CONVICTION).toContain("L'IA EST UN MOYEN, PAS UNE FIN");
    expect(CONSIGNE_CONVICTION).toContain("chiffre d'affaires");
    expect(CONSIGNE_CONVICTION).toContain("productivité");
    expect(CONSIGNE_CONVICTION).toContain("DES MOTS VARIÉS");
    expect(CONSIGNE_CONVICTION.indexOf("0 bis. L'IA")).toBeLessThan(
      CONSIGNE_CONVICTION.indexOf("1. L'ORDRE"),
    );
  });

  it("« rendre du temps » n'est pas interdit ; « temps perdu » et « heures perdues » le sont (22/12)", () => {
    const f = CONSIGNE_CONVICTION.split("\n").find((l) => l.startsWith("12. FORMULES"))!;
    expect(f).not.toMatch(/rendre du temps/);
    for (const x of ["temps perdu", "heures perdues", "interlocuteur unique", "date de création"]) {
      expect(f).toContain(x);
    }
  });

  it("le détecteur ne signale plus « temps perdu » mais l'angle administratif", () => {
    expect(formulesRefuseesTrouvees("Du temps perdu sur la saisie.")).toEqual([]);
    expect(
      formulesRefuseesTrouvees("Du temps perdu en tâches administratives.").map(
        (x) => x.formule.formule,
      ),
    ).toEqual(["temps perdu en tâches administratives"]);
  });

  it("avec graine, ajoute des pistes ; sans graine, sortie inchangée", () => {
    const sans = avecConsigneConviction("P", ALLUME);
    expect(sans).toBe(`P\n\n${CONSIGNE_CONVICTION}`);
    const avec = avecConsigneConviction("P", ALLUME, "Mon titre");
    expect(avec.startsWith(sans)).toBe(true);
    expect(avec).toContain("Pistes pour ce texte : ");
  });
});

describe("guide de conviction : règle de titre unique", () => {
  it("ne demande plus de titres « à la troisième personne » ; le vouvoiement reste", () => {
    expect(CONSIGNE_CONVICTION).not.toContain("troisième personne");
    expect(CONSIGNE_CONVICTION).not.toContain("Titres courts");
    expect(CONSIGNE_CONVICTION).toContain("VOUVOIEMENT");
    expect(CONSIGNE_CONVICTION.toLowerCase()).toContain("vous");
    // Le reste de la règle 11 est intact.
    expect(CONSIGNE_CONVICTION).toContain("Axion-IA.com est une entreprise avec des équipes.");
  });
});

describe("guide de conviction : positionnement v2 (22/12, fiche 1)", () => {
  const sansRegleInterdit = (re: RegExp) =>
    CONSIGNE_CONVICTION.split("\n").filter((l) => re.test(l));

  it("vise les TPE et les PME ; ETI et grands groupes ne sont cités que dans la règle qui interdit d'écrire pour eux", () => {
    expect(CONSIGNE_CONVICTION).toContain("TPE");
    expect(CONSIGNE_CONVICTION).toContain("PME");
    const lignes = sansRegleInterdit(/\bETI\b|grands groupes/);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatch(/^4\. PUBLIC/);
    expect(lignes[0]).toMatch(/N'écrivez aucun texte pour les ETI ni pour les grands groupes/);
    expect(CONSIGNE_CONVICTION).not.toMatch(/toute taille|TOUS LES PUBLICS|services de l'État/i);
  });

  it("n'écrit jamais qu'on écarte quelqu'un, et demande un exemple de PME structurée", () => {
    expect(CONSIGNE_CONVICTION).toContain(
      "n'écrivez jamais qu'on ne s'en occupe pas ni qu'on refuse quelqu'un",
    );
    expect(CONSIGNE_CONVICTION).toContain("PME structurée");
    expect(CONSIGNE_CONVICTION).toContain("petit commerce");
  });

  it("ne contient aucun seuil de taille chiffré", () => {
    const sansGarantie = sansRegleRemboursement(CONSIGNE_CONVICTION);
    expect(sansGarantie).not.toMatch(
      /\d[\d\s\u202f\u00a0]*(M€|millions?|salariés|personnes|collaborateurs)/i,
    );
    expect(sansGarantie).not.toMatch(/\b(?:jusqu['’]à|moins de|plus de|de \d+ à)\s+\d/i);
  });

  it("pose les cinq gains en premier, comme un but", () => {
    const l = CONSIGNE_CONVICTION;
    for (const g of [
      "marges",
      "charges de personnel",
      "chiffre d'affaires",
      "productivité",
      "rentabilité",
    ]) {
      expect(l).toContain(g);
    }
    expect(l).toContain("jamais comme un résultat acquis");
    expect(l.indexOf("0 bis.")).toBeLessThan(l.indexOf("1. L'ORDRE"));
  });

  it("charges de personnel : deux idées, jamais de suppression de postes, hors associations et administrations", () => {
    expect(CONSIGNE_CONVICTION).toContain("« à effectif égal » est permis");
    expect(CONSIGNE_CONVICTION).toContain("Jamais de suppression de postes");
    expect(CONSIGNE_CONVICTION).toContain("« remplacer un salarié »");
    expect(CONSIGNE_CONVICTION).toContain("budget tenu, délais, service rendu");
  });

  it("les situations d'entrée, les comptes et l'avertissement sur les entreprises en difficulté", () => {
    for (const x of [
      "trésorerie tendue",
      "clients qui partent",
      "clients qui paient mal",
      "ce qui rentre, ce qui sort, ce qui reste",
      "aucune promesse de redressement",
      "éviter la faillite",
    ]) {
      expect(CONSIGNE_CONVICTION).toContain(x);
    }
  });

  it("offres : chacune se vend seule ; audit approfondi sur devis ; interdits « abonnement » et « Diagnostic IA »", () => {
    expect(CONSIGNE_CONVICTION).toContain("chacune se vend seule");
    expect(CONSIGNE_CONVICTION).toContain("audit IA approfondi");
    expect(CONSIGNE_CONVICTION).toContain("sur devis, après un échange");
    expect(CONSIGNE_CONVICTION).toMatch(/Jamais « abonnement »/);
    expect(CONSIGNE_CONVICTION).toContain("jamais « Diagnostic IA »");
    expect(CONSIGNE_CONVICTION).toContain("réservée à la Journée IA");
    expect(CONSIGNE_CONVICTION).toContain("Exemple type, non tiré d'un client réel.");
  });

  it("ne reprend plus l'ancien positionnement", () => {
    for (const x of [
      "organisations de toute taille",
      "TOUS LES PUBLICS",
      "Pour une grande organisation",
      "sans répéter la facture fournisseur ni « à effectif égal »",
    ]) {
      expect(CONSIGNE_CONVICTION).not.toContain(x);
    }
  });
});

describe("guide de conviction : v2.1", () => {
  it.each([
    ["longue", CONSIGNE_CONVICTION],
    ["courte", CONSIGNE_CONVICTION_COURTE],
  ])("forme %s : vision globale, trésorerie et slogan, sans « 3 à 5 »", (_, consigne) => {
    expect(consigne.toLowerCase()).toContain("toute l'entreprise, service par service");
    expect(consigne).toContain("(la trésorerie)");
    expect(consigne).toContain("« Nous transformons votre entreprise. L'IA est le moyen. »");
    expect(consigne).not.toContain("3 à 5");
  });

  it("la forme longue écrit « TOUTE l'entreprise, service par service »", () => {
    expect(CONSIGNE_CONVICTION).toContain("TOUTE l'entreprise, service par service");
  });

  it("la forme courte reste sans interdit de publication", () => {
    expect(
      detecterInterdits(CONSIGNE_CONVICTION_COURTE, {
        actualite: false,
        financementPublicAutorise: false,
      }),
    ).toEqual([]);
  });
});
