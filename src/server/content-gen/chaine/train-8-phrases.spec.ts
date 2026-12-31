/** Train 8 : faits maison reconnus, phrases orphelines, phrase sur l'exemple chiffré. */
import { describe, expect, it } from "vitest";
import { reparerDefautsDuVerificateur } from "./reparation-fond";
import { CompteurCout, type AppelModele, type Correction } from "./roles/commun";
import { estIdentite } from "./roles/lecture-verification";
import { MOTIF_NUANCE_SENSIBLE } from "./roles/natures-sensibles";
import type { ArticleRedige, EntreeRedaction } from "./roles/redacteur";
import { verifierFaits } from "./roles/verificateur-faits";

const RAPPORTEES = [
  "Axion-IA.com, entreprise française avec ses équipes, fondée par Williams Jullin, intervient dans vos locaux partout en France, depuis son siège de Grenoble.",
  "Axion-IA.com intervient dans vos locaux, partout en France, et forme vos équipes sur leurs tâches réelles.",
];

async function relever(phrase: string, verdict = "a_retirer", corps = `<p>${phrase}</p>`) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({ affirmations: [{ affirmation: phrase, section: 0, verdict }] }),
    coutUsd: 0.3,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: "Une réponse courte et simple.",
      bodyHtml: `<h2>Qui sommes-nous ?</h2>${corps}`,
      faq: [],
      faits: [],
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r;
}

describe("point 2 : faits maison reconnus avant le renvoi en réécriture", () => {
  it.each([
    ...RAPPORTEES,
    "Axion-IA.com intervient partout en France dans vos locaux.",
    "Axion-IA.com forme vos équipes sur leurs tâches.",
    "Axion-IA.com forme les équipes sur leurs tâches réelles.",
    "Axion-IA.com forme vos équipes sur leurs propres tâches.",
  ])("%s", async (p) => {
    expect(estIdentite(p)).toBe(true);
    for (const verdict of ["a_retirer", "a_nuancer", "confirme"]) {
      const r = await relever(p, verdict);
      expect(r.corrections).toEqual([]);
      expect(r.codeRefus).toBeNull();
    }
  });

  it.each([
    "Axion-IA.com intervient dans vos locaux partout en France avec 40 consultants.",
    "Axion-IA.com forme les équipes de Dupont Frères sur leurs tâches réelles.",
    "Axion-IA.com, organisme certifié, forme vos équipes sur leurs tâches réelles.",
    "Axion-IA.com intervient dans vos locaux partout en France, depuis son siège de Lyon.",
    "Axion-IA.com, la meilleure entreprise française, forme vos équipes sur leurs tâches réelles.",
    "Axion-IA.com forme vos équipes sur leurs tâches réelles et double leur productivité.",
  ])("reste contrôlée : %s", async (p) => {
    expect(estIdentite(p)).toBe(false);
    expect((await relever(p)).corrections).toHaveLength(1);
  });
});

const EXEMPLE =
  "<p>Exemple type, non tiré d'un client réel.</p><p>Hypothèses de calcul :</p><ul><li>12 devis par mois.</li><li>2 heures par devis.</li></ul>";
const nuance = (p: string, exemple = EXEMPLE) => relever(p, "a_nuancer", `${exemple}<p>${p}</p>`);
const sensibles = (r: Awaited<ReturnType<typeof relever>>) =>
  (r.avertissements ?? []).filter((c) => c.verification?.motif === MOTIF_NUANCE_SENSIBLE);

describe("point 4 : phrase sur l'exemple chiffré de la section", () => {
  it.each([
    "Le calcul ne suppose aucune commande en plus.",
    "Ce calcul ne compte aucune embauche.",
    "Le tableau ne tient pas compte des congés.",
  ])("simple note : %s", async (p) => {
    const r = await nuance(p);
    expect(r.corrections).toEqual([]);
    expect(sensibles(r)).toEqual([]);
    expect(r.avertissements?.map((c) => c.verification?.motif)).toEqual(["affirmation_a_nuancer"]);
  });

  it.each([
    "Ce calcul montre que toutes les PME y gagnent.",
    "Le tableau prouve un gain garanti.",
    "Le calcul suppose que l'Insee a raison.",
    "Le calcul ne suppose aucune commande en plus pour les artisans.",
  ])("reste contrôlée : %s", async (p) => {
    expect(sensibles(await nuance(p))).toHaveLength(1);
  });

  it("sans bloc d'exemple dans la section, reste contrôlée", async () => {
    expect(
      sensibles(await nuance("Le calcul ne suppose aucune commande en plus.", "")),
    ).toHaveLength(1);
  });

  it("un verdict a_retirer reste appliqué", async () => {
    const p = "Le calcul ne suppose aucune commande en plus.";
    expect((await relever(p, "a_retirer", `${EXEMPLE}<p>${p}</p>`)).corrections).toHaveLength(1);
  });
});

const e = {
  brief: { motCle: "suivre les non-conformités", intention: "information", questions: [] },
  structure: {
    h1: "Comment suivre les non-conformités ?",
    lecteur: { profil: "pme", metier: "industrie" },
    faitsACollecter: ["q"],
    planHn: [{ type: "reponse", intitule: "Encadrer l'outil" }],
    gabaritCible: "guide",
    liensInternes: [],
    fourchetteMots: { min: 10, max: 3000 },
    faqPrevue: [],
    angleUnique: "a",
  },
  faits: [],
  maintenant: new Date("2026-12-31T00:00:00Z"),
} as unknown as EntreeRedaction;

const remplissage =
  "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher et répond plus vite à ses clients. "
    .repeat(8)
    .trim();
const P1 =
  "En France, la CNIL demande qu'un système d'IA exploitant des données personnelles ait une finalité bien définie, ce qui oblige à écrire d'abord que l'outil sert au suivi des non-conformités et à rien d'autre.";
const P2 = "Ce cadre vient des recommandations publiées par la CNIL (2025).";
const P3 = "La même CNIL (2025) rappelle qu'une base légale doit autoriser ce traitement.";
const article = (section: string, directAnswer = remplissage): ArticleRedige => ({
  directAnswer,
  bodyHtml: `<h2>Encadrer l'outil</h2><p>${remplissage}</p>${section}<p>${remplissage}</p>`,
  faq: [],
  h1DansSortieBrute: false,
});
const reparer = (a: ArticleRedige, affirmation = P1) => {
  const c: Correction = {
    section: 0,
    probleme: `affirmation non confirmée : « ${affirmation} »`,
    attendu: "Retirer l'affirmation",
    verification: { affirmation, motif: "jugement_modele" },
  };
  const r = reparerDefautsDuVerificateur(e, a, [c]);
  return { r, corps: r.ok ? r.article.bodyHtml : a.bodyHtml };
};
/** Jamais une reprise sans ce qu'elle reprend : les deux partent, ou les deux restent. */
const ensemble = (corps: string, ...phrases: string[]) =>
  new Set(phrases.map((p) => corps.includes(p))).size === 1;

describe("point 3 : une reprise qui attribue ne reste jamais seule", () => {
  it.each([
    ["même paragraphe", `<p>${remplissage} ${P1} ${P2} ${P3}</p>`],
    [
      "reprise au paragraphe suivant",
      `<p>${remplissage} ${P1}</p><p>${P2} ${P3} ${remplissage}</p>`,
    ],
    [
      "la même CNIL au paragraphe suivant",
      `<p>${remplissage} ${P1} ${P2}</p><p>${P3} ${remplissage}</p>`,
    ],
  ])("%s : les trois partent", (_n, section) => {
    const { corps } = reparer(article(section));
    for (const p of [P1, P2, P3]) expect(corps).not.toContain(p);
    expect(corps).toContain(remplissage);
  });

  it("reprise seule dans son paragraphe : impossible de la retirer, les deux restent, doute noté", () => {
    const { r, corps } = reparer(article(`<p>${remplissage} ${P1}</p><p>${P2}</p>`));
    expect(ensemble(corps, P1, P2)).toBe(true);
    expect(corps).toContain(P2);
    expect(r.gardes.map((g) => g.phrase)).toContain(P1);
  });

  it("reprise qui porte aussi l'annonce d'une liste : les deux restent", () => {
    const annonce = "Ce texte de la CNIL impose les points suivants :";
    const { corps } = reparer(
      article(`<p>${remplissage} ${P1} ${annonce}</p><ul><li>Un registre.</li></ul>`),
    );
    expect(corps).toContain(P1);
  });

  it.each([
    "Le même organisme demande de tenir un registre.",
    "Selon la même source, un registre reste utile.",
  ])("%s ne renvoie jamais à rien", (suite) => {
    const { corps } = reparer(article(`<p>${remplissage} ${P1} ${suite}</p>`));
    expect(ensemble(corps, P1, suite)).toBe(true);
    expect(corps).not.toContain(suite);
  });

  it("la même CNIL reste quand la CNIL est déjà nommée plus haut", () => {
    const tot = "La CNIL publie des repères pour les entreprises.";
    const { corps } = reparer(article(`<p>${tot} ${remplissage} ${P1} ${remplissage} ${P3}</p>`));
    expect(corps).not.toContain(P1);
    expect(corps).toContain(P3);
  });
});
