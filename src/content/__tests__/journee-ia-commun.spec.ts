/**
 * Module commun de La Journée IA : aucun montant écrit, jetons résolus depuis
 * `pricing.ts`, règle unique de remboursement (seuil fixe de gains, décision du 11/12/2026).
 */

import { describe, it, expect } from "vitest";

import {
  CONDITION_GARANTIE,
  DEDUCTION_JOURNEE_IA,
  DELAI_RAPPORT_JOURS_OUVRES,
  DATE_MISE_A_JOUR_JOURNEE_IA,
  DESCRIPTION_SERVICE_JOURNEE_IA,
  EN_BREF_ACCUEIL,
  EN_BREF_JOURNEE_IA,
  EN_BREF_JOURNEE_IA_PARAGRAPHES,
  EXEMPLE_TYPE,
  GARANTIE,
  GARANTIE_PHRASE,
  JETON_PRIX,
  REGLE_REMBOURSEMENT,
  SEUIL_REMBOURSEMENT_EUR,
  MENTION_DECLARATION_OF,
  NUMERO_DECLARATION_ACTIVITE,
  RAPPORT_COMPLET,
  SEUIL_DEVIS_DEDUCTION_EUR,
  gainExempleEur,
  remplacerJetons,
  seuilGarantieEur,
} from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatAmount, formatTierPrice } from "@/content/pricing";

/** Le littéral attendu : le rapport, puis la règle de l'affiche Journée IA (10 000 € HT de gains par an), « intégralement » défini et renvoi à l'art. 47.10 (relecture #3576, A5). */
const GARANTIE_ACTUELLE = `Vous recevez ensuite votre rapport complet : vos gains chiffrés en heures et en euros, ce qui peut vous rapporter plus, et votre plan d’action sur 90 jours. Si les gains identifiés dans votre rapport n’atteignent pas ${formatAmount(10000, "fr", { compact: true })} HT par an, la journée vous est remboursée intégralement (hors heures de dépassement ; conditions : CGV art. 47.10), sur demande écrite.`;

/** Les deux textes qui portent la règle de remboursement : leur seul montant est le seuil. */
const TEXTES_DE_LA_REGLE = ["GARANTIE", "GARANTIE_PHRASE"];

const TEXTES_AVEC_JETONS = {
  EN_BREF_ACCUEIL,
  EN_BREF_JOURNEE_IA,
  DESCRIPTION_SERVICE_JOURNEE_IA,
};

const TOUS_LES_TEXTES: Record<string, string> = {
  ...TEXTES_AVEC_JETONS,
  GARANTIE,
  GARANTIE_PHRASE,
  CONDITION_GARANTIE,
  RAPPORT_COMPLET,
  MENTION_DECLARATION_OF,
  ...Object.fromEntries(
    EN_BREF_JOURNEE_IA_PARAGRAPHES.map((p, i) => [`EN_BREF_PARAGRAPHE_${i}`, p]),
  ),
};

describe("journee-ia-commun : aucun montant écrit à la main", () => {
  it.each(Object.entries(TOUS_LES_TEXTES).filter(([nom]) => !TEXTES_DE_LA_REGLE.includes(nom)))(
    "%s : ni « € », ni « euro », ni 1 490",
    (_nom, texte) => {
      expect(texte).not.toMatch(/€/);
      // « en euros » (sans chiffre devant) est un mot, pas un montant : on cherche un nombre + euro(s).
      expect(texte).not.toMatch(/\d[\s  ]*euros?\b/i);
      expect(texte).not.toMatch(/1[\s  .]?490/);
    },
  );

  it.each(TEXTES_DE_LA_REGLE)("%s : le seul montant est le seuil de remboursement", (nom) => {
    const texte = TOUS_LES_TEXTES[nom]!;
    const sansSeuil = texte.replace(
      formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true }),
      "",
    );
    expect(sansSeuil).not.toMatch(/€/);
    expect(sansSeuil).not.toMatch(/\d[\s  ]*euros?\b/i);
    expect(sansSeuil).not.toMatch(/1[\s  .]?490/);
  });

  it("les textes à prix portent le jeton, jamais le montant", () => {
    expect(EN_BREF_ACCUEIL).toContain(JETON_PRIX);
    expect(EN_BREF_JOURNEE_IA).toContain(JETON_PRIX);
    expect(DESCRIPTION_SERVICE_JOURNEE_IA).toContain(JETON_PRIX);
  });
});

describe("déduction : pas de « HT HT »", () => {
  it("le texte résolu ne double pas HT", () => {
    expect(remplacerJetons(DEDUCTION_JOURNEE_IA)).not.toContain("HT HT");
  });
});

describe("remplacerJetons", () => {
  it("résout tout et met le prix de pricing.ts à la place du jeton", () => {
    for (const [nom, texte] of Object.entries(TEXTES_AVEC_JETONS)) {
      const resolu = remplacerJetons(texte);
      expect(resolu, nom).not.toContain("{{");
      expect(resolu, nom).toContain(formatTierPrice(JOURNEE_IA_TIER, "fr"));
    }
  });

  it("résout les jetons de l'exemple chiffré", () => {
    const resolu = remplacerJetons("{{GAIN_EXEMPLE}} | {{TAUX_HORAIRE}} | {{HEURES_EXEMPLE}}");
    const gain = formatAmount(gainExempleEur(), "fr", { compact: true });
    const taux = formatAmount(EXEMPLE_TYPE.tauxHoraireEur, "fr", { compact: true });
    expect(resolu).toBe(`${gain} | ${taux} | 6 h`);
  });

  it("lève une erreur si un jeton inconnu subsiste", () => {
    expect(() => remplacerJetons("Bonjour {{INCONNU}}")).toThrow(/INCONNU/);
  });

  it("un texte sans jeton passe inchangé", () => {
    expect(remplacerJetons("Rien à remplacer.")).toBe("Rien à remplacer.");
  });
});

describe("l'exemple chiffré", () => {
  it("6 h × 45 semaines × 35 € de l'heure = 9 450, calculé", () => {
    expect(EXEMPLE_TYPE).toStrictEqual({
      heuresParSemaine: 6,
      semainesTravaillees: 45,
      tauxHoraireEur: 35,
    });
    expect(gainExempleEur()).toBe(9450);
  });
});

describe("la garantie", () => {
  it("GARANTIE égale le littéral actuel, caractère pour caractère", () => {
    expect(GARANTIE).toBe(GARANTIE_ACTUELLE);
  });

  it("GARANTIE finit par GARANTIE_PHRASE, qui est la phrase de remboursement", () => {
    expect(GARANTIE.endsWith(GARANTIE_PHRASE)).toBe(true);
    expect(GARANTIE_PHRASE).toBe(REGLE_REMBOURSEMENT.phrase);
    expect(GARANTIE_PHRASE).toContain(
      formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true }),
    );
    expect(GARANTIE_PHRASE).not.toMatch(/fois le prix/);
  });

  it("GARANTIE et GARANTIE_PHRASE : « n'atteignent pas », ni « ne dépassent pas » ni « sans discussion »", () => {
    for (const t of [GARANTIE, GARANTIE_PHRASE]) {
      expect(t).toContain("n’atteignent pas");
      expect(t).not.toContain("ne dépassent pas");
      expect(t).not.toContain("sans discussion");
    }
  });

  it("GARANTIE annonce le rapport sans délai et le remboursement sur demande écrite", () => {
    expect(DELAI_RAPPORT_JOURS_OUVRES).toBe(10); // valeur contractuelle (CGV 47.1 c), jamais écrite en public
    expect(GARANTIE).not.toMatch(/jours ouvrés/);
    expect(GARANTIE_PHRASE).toContain("dans votre rapport n’atteignent pas");
    expect(GARANTIE_PHRASE).toContain("sur demande écrite");
    for (const t of [GARANTIE, GARANTIE_PHRASE]) {
      expect(t).not.toContain("À la fin de la journée");
      expect(t).not.toContain("nous vous remboursons");
    }
  });

  it("CONDITION_GARANTIE n'exige ni chiffres ni questionnaire", () => {
    expect(CONDITION_GARANTIE).not.toContain("chiffres");
    expect(CONDITION_GARANTIE).not.toContain("questionnaire");
  });

  it("la condition et le rapport sont ceux décidés", () => {
    expect(CONDITION_GARANTIE).toBe(
      "Condition : le décideur et les personnes prévues sont présents pendant l’audit.",
    );
    expect(RAPPORT_COMPLET.startsWith("Vous recevez ensuite votre rapport complet")).toBe(true);
    expect(RAPPORT_COMPLET).not.toMatch(/jours ouvrés/);
  });
});

describe("mention de déclaration d'activité et date", () => {
  it("dit « enregistré », jamais « préfet »", () => {
    expect(NUMERO_DECLARATION_ACTIVITE).toBe("84381100438");
    expect(MENTION_DECLARATION_OF).toBe(
      "Enregistré sous le numéro 84381100438. Cet enregistrement ne vaut pas agrément de l’État.",
    );
    expect(MENTION_DECLARATION_OF).not.toMatch(/préfet/i);
  });

  it("la date de mise à jour est une date ISO", () => {
    expect(DATE_MISE_A_JOUR_JOURNEE_IA).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("textes publics : mots interdits", () => {
  it.each(Object.entries(TOUS_LES_TEXTES))("%s", (_nom, texte) => {
    expect(texte).not.toMatch(
      /conforme|certifi|qualiopi|\bCPF\b|\bOPCO\b|offert|\bETI\b|TPE\/PME|financement|amende|valeur de|satisfait|intégrateur|SaaS|no-code|Grenoble|même prix pour tous|rembours\S* automatiquement|3 à 4\s?h/i,
    );
  });
});

describe("le seuil de remboursement (CGV art. 47.10, règle de l'affiche)", () => {
  it("le seuil décidé est 10 000 euros HT de gains par an, un montant fixe", () => {
    expect(SEUIL_REMBOURSEMENT_EUR).toBe(10000);
    expect(REGLE_REMBOURSEMENT.seuilGainsEur).toBe(10000);
  });

  it("le seuil ne dépend plus du prix de la journée", () => {
    expect(seuilGarantieEur()).toBe(SEUIL_REMBOURSEMENT_EUR);
    expect(seuilGarantieEur()).not.toBe(3 * JOURNEE_IA_TIER.priceFlat!);
  });

  it("les délais de la règle sont ceux des CGV : demande 30 jours, réponse 15, virement 30", () => {
    expect(REGLE_REMBOURSEMENT.delaiDemandeJours).toBe(30);
    expect(REGLE_REMBOURSEMENT.delaiReponseJours).toBe(15);
    expect(REGLE_REMBOURSEMENT.delaiVirementJours).toBe(30);
  });

  it("la règle n'emploie pas le mot « garantie »", () => {
    expect(JSON.stringify(REGLE_REMBOURSEMENT)).not.toMatch(/garanti/i);
  });

  it("le devis minimum qui ouvre la déduction est 5 000 euros HT (art. 47.7)", () => {
    expect(SEUIL_DEVIS_DEDUCTION_EUR).toBe(5000);
  });
});
