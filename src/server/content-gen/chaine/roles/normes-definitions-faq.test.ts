/** Normes, définitions de métier, offre maison, FAQ hors sujet, énoncés du collecteur. */
import { describe, expect, it } from "vitest";
import { collecterFaits, SYSTEM_COLLECTEUR } from "./collecteur-faits";
import { CompteurCout, type AppelModele, type SourceLue } from "./commun";
import { estIdentite } from "./lecture-verification";
import { masquerNormes } from "./noms-de-normes";
import { estVerifiable } from "./phrases-verifiables";
import { creerControleChiffres } from "./redacteur";
import { SYSTEM_STRATEG, horsSujet, strategeBrief } from "./strateg-brief";
import { SYSTEM_VERIFICATEUR, verifierFaits } from "./verificateur-faits";

const MAINTENANT = new Date("2026-12-20T10:00:00Z");

describe("noms de normes", () => {
  const controler = creerControleChiffres({ faits: [], maintenant: MAINTENANT } as never);
  const signales = (t: string) => controler(t, `<p>${t}</p>`).map((d) => d.attendu);

  it.each([
    "Comment l'IA s'inscrit-elle dans une démarche ISO 9001 ?",
    "La version ISO 9001:2015 reste la référence.",
    "Le référentiel IATF 16949 vise l'automobile.",
    "La norme EN 9100 vise l'aéronautique.",
    "L'article 83 du RGPD est cité.",
    "Voir le RGPD, art. 83.",
    "La norme ISO\u00a014001 est connue.",
  ])("« %s » : ni chiffre à sourcer ni phrase vérifiable", (t) => {
    expect(signales(t)).toEqual([]);
    expect(estVerifiable(t)).toBe(false);
    expect(masquerNormes(t)).toHaveLength(t.length);
  });

  it.each([
    ["1 200 entreprises certifiées ISO 9001.", "1200"],
    ["Il a produit 9001 pièces.", "9001"],
    ["La norme ISO 9999 existe.", "9999"],
    ["Comptez 16949 € en tout.", "16949€"],
    ["IATF 16949 € par site.", "16949€"],
    ["Depuis ISO 9001, 40 % des sites changent.", "40%"],
  ])("« %s » reste contrôlé", (t, chiffre) => {
    expect(signales(t).join(" ")).toContain(`« ${chiffre} »`);
    expect(estVerifiable(t)).toBe(true);
  });
});

const BAVURE = "Une bavure est un excès de matière qui déborde au plan de joint du moule.";
const DEFINITIONS = [
  BAVURE,
  "Une retassure est un creux en surface, né du retrait de la matière pendant le refroidissement.",
  "Une bulle d'air, ou vacuole, reste à l'intérieur de la pièce : c'est un vide piégé ou un gaz.",
];

async function juger(phrase: string, remarque: string) {
  const r = await verifierFaits(
    {
      directAnswer: "Voici les défauts que les ateliers rencontrent.",
      bodyHtml: `<h2>Quels défauts ?</h2><p>${phrase}</p>`,
      faq: [],
      faits: [],
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    async () => ({
      texte: JSON.stringify({
        affirmations: [{ affirmation: phrase, section: 0, verdict: "a_retirer", remarque }],
      }),
      coutUsd: 0.1,
      sources: [],
    }),
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r;
}

describe("définitions de métier", () => {
  it.each(DEFINITIONS)("gardée en note : « %s »", async (phrase) => {
    const r = await juger(phrase, "Aucune source du dossier.");
    expect(r.verdict).toBe("verifie");
    expect(r.tableau[0]).toMatchObject({ verdict: "a_nuancer" });
    expect(r.avertissements?.[0]).toMatchObject({
      verification: { motif: "affirmation_a_nuancer" },
    });
  });

  it.each([
    [BAVURE, "définition fausse"],
    [BAVURE, "Aucune source, et c'est inexact."],
    [BAVURE, "Le dossier contredit cette définition."],
    [BAVURE, ""],
    ["Une bavure est un excès de matière de 3 millimètres au plan de joint.", "Aucune source."],
    ["Une bavure est un défaut que la loi interdit de livrer.", "Aucune source."],
    ["Une bavure est un défaut que l'atelier doit déclarer.", "Aucune source."],
  ])("retirée : « %s » (%s)", async (phrase, remarque) => {
    const r = await juger(phrase, remarque);
    expect(r.verdict).toBe("a_corriger");
    expect(r.tableau[0]).toMatchObject({ verdict: "a_retirer" });
  });

  it("la consigne le dit au vérificateur", () => {
    expect(SYSTEM_VERIFICATEUR).toContain("définition de métier d'usage courant");
  });
});

describe("offre maison", () => {
  const OFFRE =
    "La Journée IA, dans vos locaux, partout en France, réunit l'audit de toute l'entreprise le matin, la formation des équipes sur leurs tâches l'après-midi, et un rapport chiffré en heures et en euros.";

  it("la phrase entière est reconnue", () => expect(estIdentite(OFFRE)).toBe(true));

  it.each([
    OFFRE.replace("en heures et en euros", "à 50 000 €"),
    OFFRE.replace(/\.$/, ", pour des centaines de clients."),
  ])("non reconnue : « %s »", (t) => expect(estIdentite(t)).toBe(false));
});

// ── FAQ hors sujet ──────────────────────────────────────────────────────────

const H1 =
  "Décolletage dans la vallée de l'Arve : répondre plus vite aux demandes de devis avec l'IA";
const SECONDAIRES = [
  "chiffrage décolletage intelligence artificielle",
  "accélérer réponse demande de devis industrie",
  "devis sous-traitance mécanique IA",
  "décolleteur vallée de l'Arve devis rapide",
  "outil IA chiffrage pièces sur plan",
];
const CHAMP = [
  "chiffreur",
  "plan 2D",
  "modèle 3D",
  "tolérances",
  "nuance matière",
  "quantités annuelles",
  "temps de cycle",
  "historique des devis",
  "accord de confidentialité",
  "donneur d'ordre",
  "marge",
];
const ENTITES = [
  "vallée de l'Arve",
  "Cluses",
  "Haute-Savoie",
  "SNDEC",
  "CNIL",
  "règlement européen sur l'IA",
  "Auvergne-Rhône-Alpes",
];
const QUESTIONS = [
  H1,
  "Comment structurer la demande de chiffrage ?",
  "Quel est votre délai de réponse pour les devis ?",
  "Comment reconnaître un bon premier cas d'usage ?",
  "Où vont mes données, et puis-je faire confiance aux réponses ?",
  "Quels contrôles qualité et quelles finitions prévoir pour les pièces ?",
  "Faut-il une version anglaise ?",
  "Quels documents proposer au téléchargement ?",
  "Faut-il afficher le nom de ses clients ?",
  "Quels critères techniques prendre en compte pour le décolletage ?",
];

describe("FAQ hors sujet", () => {
  it("écarte les questions d'un autre sujet et complète avec les autres", async () => {
    const page = `${QUESTIONS.join("\n")}\n${"mot ".repeat(900)}`;
    const sources: SourceLue[] = ["a", "b", "c"].map((h) => ({
      url: `https://${h}.fr/1`,
      titre: h,
      texte: page,
    }));
    const principale = { question: H1, origine: "plan-editorial" as const, reference: "plan n° 1" };
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({
        verdict: "brief",
        intention: "informational",
        gabaritCible: "analyse",
        motCle: "IA décolletage devis",
        h1: H1,
        lecteur: { profil: "pme", metier: "dirigeant d'un atelier de décolletage" },
        angleUnique: "Les pages lues oublient la préparation du chiffrage.",
        questions: QUESTIONS.map((question, i) =>
          i === 0
            ? { ...principale, principale: true }
            : { question, origine: "autre-source", reference: "https://a.fr/1" },
        ),
        planHn: [
          "Par où commencer le chiffrage ?",
          "Quelles pièces confier à l'IA ?",
          "Comment préparer les plans ?",
          "Qui relit chaque devis ?",
        ].map((intitule) => ({
          type: "informatif",
          intitule,
          question: null,
          blocAttendu: null,
        })),
        faqPrevue: [5, 6, 7, 8, 2],
        apportsReserves: [
          { type: "A", description: "Exemple étiqueté de chiffrage" },
          { type: "C", description: "Cadre français de la sous-traitance" },
        ],
        requetesSecondaires: SECONDAIRES,
        champSemantique: CHAMP,
        entites: ENTITES,
      }),
      coutUsd: 0.3,
      sources,
    });
    const r = await strategeBrief(
      {
        besoin: principale,
        noteTerrain: "Un atelier de décolletage répond trop tard aux demandes de chiffrage reçues.",
        questionsConnues: [principale],
        urlCouvrante: () => null,
        pageProprietaire: () => null,
        donneePropreDisponible: false,
        urlSite: "https://axion-ia.com",
      },
      appel,
      new CompteurCout(),
    );
    if (r.verdict !== "brief_pret") throw new Error(JSON.stringify(r));
    expect(r.structure.faqPrevue).toEqual([5, 1, 3, 4, 9]);
    expect(r.avertissements?.join(" ")).toContain("questions hors sujet écartées");
  });

  it("garde les questions de plasturgie", () => {
    const termes = [
      "Plasturgie à Oyonnax : mieux traiter les non-conformités avec l'IA",
      "retassure",
      "bavure",
      "moule",
      "presse",
      "rebut",
      "régleur",
      "contrôle qualité",
    ];
    for (const q of [
      "L'IA de contrôle qualité fonctionne-t-elle pour tous les types de pièces ?",
      "Quel ROI attendre d'un projet IA en plasturgie ?",
      "Quels procédés de plasturgie sont concernés par l'IA ?",
      "Quelle est la différence fondamentale entre une retassure et une bulle d'air ?",
      "Faut-il remplacer les opérateurs qualité par l'IA ?",
    ]) {
      expect(horsSujet(q, termes), q).toBe(false);
    }
  });

  it("la consigne le dit au stratège", () => {
    expect(SYSTEM_STRATEG).toContain("sur CE sujet, jamais sur la création d'un site");
  });
});

// ── Énoncés du collecteur ───────────────────────────────────────────────────

const EXTRAIT =
  "Le devis est plafonné à 10 000 € HT. Après la subvention de 40 %, financée par France 2030, il reste 6 000 € HT à votre charge.";
const DIAG =
  "Le Diag Data IA de Bpifrance est plafonné à 10 000 € HT et subventionné à 40 % par France 2030. Il reste donc 6 000 € HT à la charge de l'entreprise.";

async function collecter(enonce: string, extrait = EXTRAIT) {
  const url = "https://www.bpifrance.fr/diag";
  return collecterFaits(
    {
      sujet: "Financer un projet d'IA",
      questionsFactuelles: ["Quelle aide ?"],
      sujetSensible: false,
      maintenant: MAINTENANT,
    },
    async () => ({
      texte: JSON.stringify({
        faits: [
          {
            enonce,
            extrait,
            url,
            editeur: "Bpifrance",
            datePublication: "2026-10-22",
            confiance: "haute",
          },
        ],
      }),
      coutUsd: 0.1,
      sources: [{ url, titre: "Diag", texte: `${extrait} Mis à jour en 2026.` }],
    }),
    new CompteurCout(),
  );
}

describe("énoncé du collecteur", () => {
  it("retire le commentaire de source dont les chiffres manquent à l'extrait", async () => {
    const r = await collecter(
      `${DIAG} Source secondaire qui reprend les pages Bpifrance au 22 octobre 2026.`,
    );
    expect(r.faits.map((f) => f.enonce)).toEqual([DIAG]);
  });

  it.each([
    ["ancienneté", `${DIAG} Le barème date de janvier 2023.`],
    ["ancienneté sans « date »", `${DIAG} Les montants portent sur 2019.`],
    ["donnée trop ancienne", `${DIAG} Cette page de 2022 est trop ancienne.`],
    ["restriction", `${DIAG} Il est réservé aux entreprises de 49 salariés au plus.`],
    ["seuil « à partir de »", `${DIAG} La règle vaut à partir de 50 salariés.`],
    ["seuil « dès »", `${DIAG} Il est ouvert dès 10 salariés.`],
    ["seuil « supérieur à »", `${DIAG} Il vise un effectif supérieur à 50 personnes.`],
    ["fourchette", `${DIAG} Il vise les entreprises entre 10 et 249 personnes.`],
    ["une seule phrase", "Le devis est plafonné à 12 500 € HT."],
    ["aucune phrase vraie", "Le devis vaut 12 500 € HT. Il reste 7 500 € HT."],
  ])("reste rejeté : %s", async (_, enonce) => {
    const r = await collecter(enonce);
    expect(r.faits).toEqual([]);
    expect(r.ecartes.map((e) => e.raison)).toContain("enonce_hors_extrait");
  });

  it("reste rejeté : la phrase restante échoue encore aux contrôles", async () => {
    const r = await collecter(
      "Le prêt Boost IA va de 5 000 à 100 000 €, sur 3 à 5 ans, sans garantie. Il s'adresse aux entreprises de plus de 3 ans et de 49 salariés au plus.",
      "Le prêt Boost IA finance jusqu'à 100 000 € les projets des petites entreprises.",
    );
    expect(r.faits).toEqual([]);
  });

  it("la consigne écarte tout commentaire sur la date", () => {
    expect(SYSTEM_COLLECTEUR).toContain("la date va dans datePublication");
  });
});
