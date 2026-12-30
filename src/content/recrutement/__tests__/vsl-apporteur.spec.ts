/**
 * Le TEXTE de la page VSL apporteurs respecte les règles du plan
 * (`03-MESSAGES-ET-DECISIONS.md` R7/R8, décisions 3 et 11).
 *
 * On lit le texte SERVI : tout ce que `vsl-apporteur.ts` exporte (chaînes,
 * tableaux, objets) et la FAQ construite avec un montant. Une règle qui ne lirait
 * que le source passerait à côté d'un mot arrivé par une valeur calculée.
 */
import { describe, expect, it } from "vitest";
import * as enBref from "../en-bref-apporteurs";
import * as tunnelFacebook from "../tunnel-facebook";
import * as contenu from "../vsl-apporteur";
import * as contenuClient from "../vsl-apporteur-client";
import * as contenuMerci from "../vsl-apporteur-merci";
import { AFFICHER_BLOC_COMMISSION, commissionVsl, faqVsl } from "../vsl-apporteur";
import { VSL_CONSENT_TEXTE } from "@/lib/commercial-application/vsl-apporteur";
import { COMMISSION_FORMATION_PAR_JOURNEE_EUR } from "@/content/pricing";

/** Toutes les chaînes que le module exporte, à plat (fonctions exclues). */
function chaines(valeur: unknown, acc: string[] = []): string[] {
  if (typeof valeur === "string") acc.push(valeur);
  else if (Array.isArray(valeur)) valeur.forEach((v) => chaines(v, acc));
  else if (valeur && typeof valeur === "object")
    Object.values(valeur as Record<string, unknown>).forEach((v) => chaines(v, acc));
  return acc;
}

const TOUT_LE_TEXTE = [
  // `VSL_ANCRE` (« candidater ») est un identifiant d'URL, jamais lu : on l'écarte.
  ...chaines(
    Object.values(contenu).filter((v) => typeof v !== "function" && v !== contenu.VSL_ANCRE),
  ),
  // La FAQ prend une somme en paramètre : on la lit avec un montant factice.
  ...chaines(faqVsl("MONTANT", "TAUX")),
  // Le bloc commission prend, lui aussi, sa somme en paramètre.
  ...chaines(commissionVsl("MONTANT")),
  contenu.VSL_FORMULAIRE.annonceEtape(1),
]
  .join("\n")
  .replace(VSL_CONSENT_TEXTE, ""); // texte versionné (v6) : sa propre garde

describe("le texte de la page VSL apporteurs", () => {
  it("témoin : on lit bien un texte conséquent", () => {
    expect(TOUT_LE_TEXTE.length).toBeGreaterThan(1500);
  });

  it.each([
    ["Qualiopi", /qualiopi/i],
    ["parrainage", /parrain/i],
    ["vendre", /vendre|vendu|vente\s+d'/i],
    ["commercial", /commercial/i],
    ["recrutement", /recrut/i],
    ["entretien", /entretien/i],
    ["poste", /\bposte\b/i],
    ["revenu / salaire à gagner", /revenu|gagner de l'argent|liberté financière|sans effort/i],
    ["facebook dans le texte", /facebook/i],
    // 2026-10-10 (décision de Will) : « Devenir apporteur », « votre demande ».
    ["candidature / candidater", /candidat/i],
    ["inscription / s'inscrire", /inscri/i],
  ])("aucun mot interdit : %s", (_nom, motif) => {
    expect(TOUT_LE_TEXTE).not.toMatch(motif);
  });

  it("le texte de la case de consentement (v6) ne dit ni « candidature » ni « inscription »", () => {
    expect(VSL_CONSENT_TEXTE).not.toMatch(/candidat|inscri/i);
    expect(VSL_CONSENT_TEXTE).toContain("si je ne termine pas ma demande");
  });

  it("le texte de la case nomme « Axion-IA.com » en entier, jamais « Axion-IA » seul", () => {
    expect(VSL_CONSENT_TEXTE).toContain("Axion-IA.com");
    expect(VSL_CONSENT_TEXTE).not.toMatch(/Axion-IA(?!\.com)/i);
  });

  it("l'ancre technique `#candidater` est gardée : aucun lien déjà publié ne casse", () => {
    expect(contenu.VSL_ANCRE).toBe("candidater");
  });

  it("aucun numéro de téléphone", () => {
    // Suites de chiffres groupés (06 12 34 56 78, +33…, 04.76…).
    expect(TOUT_LE_TEXTE).not.toMatch(/(?:\+33|0)\s?[1-9](?:[\s.-]?\d{2}){4}/);
    expect(TOUT_LE_TEXTE).not.toMatch(/\d{2}[\s.]\d{2}[\s.]\d{2}[\s.]\d{2}/);
  });

  it("aucun montant en dur : la seule somme entre par le paramètre de la FAQ", () => {
    expect(TOUT_LE_TEXTE).not.toMatch(/€|\beuros?\b/i);
    expect(TOUT_LE_TEXTE).not.toMatch(/\d[\d\s .,]*\s?(?:€|euros?|k€)/i);
  });

  it("la FAQ place la somme « à titre indicatif » dans la même phrase, et vient de pricing.ts", () => {
    const gains = faqVsl("500 €", "12 %").find((q) => q.id === "gains");
    expect(gains?.answer).toMatch(/à titre indicatif[^.]*500 €/i);
    // « HT », comme le contrat (2026-10-10), sans « jusqu'à ».
    expect(gains?.answer).toMatch(/500 €\u00a0HT par Journée IA payée/);
    expect(gains?.answer).not.toMatch(/jusqu/i);
    // Les deux commissions, comme partout ; le taux entre aussi par paramètre.
    expect(gains?.answer).toMatch(
      / et 12 % du montant HT des frais de mise en service payés, selon/,
    );
    expect(faqVsl("500 €", null).find((q) => q.id === "gains")?.answer).not.toMatch(/mise en/);
    expect(faqVsl("500 €", null).find((q) => q.id === "gains")?.answer).toContain("client, selon");
  });

  it("rien ne contredit le contrat : ni « sur la facture », ni « chaque mission », SIREN dit", () => {
    const tout = [
      TOUT_LE_TEXTE,
      ...chaines(commissionVsl(null)),
      ...chaines(faqVsl(null, null)),
    ].join(" ");
    expect(tout).not.toMatch(/calculée sur la facture|chaque mission/i);
    expect(tout).toContain("SIREN actif");
    // La page l'alimente avec `COMMISSION_FORMATION_PAR_JOURNEE_EUR`, pas avec un littéral.
    expect(COMMISSION_FORMATION_PAR_JOURNEE_EUR).toBeGreaterThan(0);
  });

  it("aucun gain, aucune somme en tête de page", () => {
    const tete = chaines(contenu.VSL_HERO).join(" ");
    expect(tete).not.toMatch(/\d\s?€|gagn|commission/i);
  });

  it("vouvoiement partout : aucun tutoiement", () => {
    const trouve = TOUT_LE_TEXTE.match(/(?<![\p{L}'])(?:tu|toi|ton|ta|tes|te|t')(?![\p{L}])/giu);
    expect(trouve).toBeNull();
  });

  it("les réponses de l'étape 2 sont exactement celles du contrat serveur", () => {
    expect(contenu.VSL_REPONSES.map((r) => r.id)).toEqual(["moins-5", "5-20", "20-50", "plus-50"]);
  });

  it("aucun délai promis, aucune rareté", () => {
    expect(TOUT_LE_TEXTE).not.toMatch(
      /sous\s+\d+\s?h|24\s?h|48\s?h|places?\s+limitée|plus que\s+\d+/i,
    );
  });

  it("les adresses : sous le segment apporteur-affaires, sans « facebook »", () => {
    expect(contenu.VSL_PATH).toBe("/apporteur-affaires/video");
    expect(contenu.VSL_MERCI_PATH).toBe("/apporteur-affaires/video/merci");
    expect(`${contenu.VSL_PATH}${contenu.VSL_MERCI_PATH}`).not.toMatch(/facebook/i);
  });
});

describe("le bloc « Votre commission »", () => {
  const c = commissionVsl("500 €");

  it("un interrupteur, actif par défaut : retirer le bloc se fait en un commit", () => {
    expect(typeof AFFICHER_BLOC_COMMISSION).toBe("boolean");
    expect(AFFICHER_BLOC_COMMISSION).toBe(true);
  });

  it("titre, grand chiffre « … par Journée IA payée par le client », sous-ligne obligatoire", () => {
    expect(c.titre).toBe("Votre commission");
    expect(`${c.montant} ${c.apres}`).toBe("500 €\u00a0HT par Journée IA payée par le client");
    expect(c.sousLigne).toBe(
      "Règle de calcul du contrat, pas une promesse de gain. Versée quand l'entreprise a payé à 100 %.",
    );
  });

  it("« à titre indicatif » accompagne le chiffre (garde jur:remuneration-indicative)", () => {
    expect(c.indicatif).toMatch(/à titre indicatif/i);
  });

  it("le montant entre par PARAMÈTRE : rien n'est écrit en dur dans le texte", () => {
    const sansMontant = chaines(commissionVsl("MONTANT")).join(" ");
    expect(sansMontant).toContain("MONTANT");
    expect(sansMontant).not.toMatch(/\d\s?€|\beuros?\b|\b500\b/);
  });

  it("aucun exemple cumulé, aucune promesse de revenu, vouvoiement", () => {
    const t = chaines(c).join(" ");
    expect(t).not.toMatch(/revenu|complémentaire|sans effort|garanti|\d\s?jours?\s?=|cumul/i);
    expect(t).not.toMatch(/(?<![\p{L}'])(?:tu|toi|ton|ta|tes|te|t')(?![\p{L}])/iu);
  });
});

/**
 * Règle du dirigeant : on n'écrit JAMAIS la durée d'un échange dans un texte public.
 * Restent permises les durées d'un FORMULAIRE ou d'un film, listées une à une ci-dessous.
 */
describe("aucune durée d'échange dans les textes apporteurs", () => {
  const DUREES_PERMISES = [
    /dossier de 3 minutes/gi,
    /Trois minutes, sans CV/g,
    /Devenir apporteur en 2 minutes/g, // le formulaire VSL
    /2 minutes · sans engagement/g, // le formulaire VSL, sous le bouton
    /^1 min 20$/gm, // la durée du film
  ];
  const DUREE =
    /(?:\d+|\b(?:deux|trois|cinq|dix|quinze|vingt|trente|quarante|quarante-cinq|(?:quin|ving|tren)taine de))[\s\u00a0\u202f-]*(?:min\b|minutes?\b|mn\b)|quart d['’]heure|demi-heure/i;
  const sansPermises = (t: string) => DUREES_PERMISES.reduce((acc, m) => acc.replace(m, ""), t);

  const FICHIERS: readonly (readonly [string, string[]])[] = [
    ["en-bref-apporteurs", chaines(Object.values(enBref))],
    ["tunnel-facebook", chaines(Object.values(tunnelFacebook))],
    ["vsl-apporteur-client", chaines(Object.values(contenuClient))],
    ["vsl-apporteur-merci", chaines(Object.values(contenuMerci))],
    [
      "vsl-apporteur",
      [
        ...chaines(Object.values(contenu)),
        ...chaines(faqVsl("MONTANT", "TAUX")),
        ...chaines(commissionVsl("MONTANT")),
      ],
    ],
  ];

  it.each(FICHIERS)("%s", (_nom, textes) => {
    expect(textes.length).toBeGreaterThan(0);
    expect(textes.filter((t) => DUREE.test(sansPermises(t)))).toEqual([]);
  });

  it("témoin : la garde voit une durée d'échange et laisse passer celle du dossier", () => {
    for (const t of [
      "Un échange de 15 minutes.",
      "un créneau de 45 min",
      "un échange de 3 minutes",
      "Un quart d'heure suffit.",
      "un dossier de 3 minutes, puis un échange de 15 minutes",
    ]) {
      expect(sansPermises(t)).toMatch(DUREE);
    }
    expect(sansPermises("Un dossier de 3 minutes, sans CV.")).not.toMatch(DUREE);
  });
});
