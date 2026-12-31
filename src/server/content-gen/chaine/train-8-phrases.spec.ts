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

async function relever(
  phrase: string,
  verdict = "a_retirer",
  corps = `<p>${phrase}</p>`,
  remarque?: string,
) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({
      affirmations: [{ affirmation: phrase, section: 0, verdict, remarque }],
    }),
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
    for (const verdict of ["a_retirer", "a_nuancer"]) {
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

  it.each([
    "L'exemple porte sur un atelier que nous avons accompagné.",
    "L'exemple porte sur un atelier réel.",
    "L'exemple porte sur un cas vécu.",
    "Le calcul repose sur des temps constatés chez des plombiers.",
    "Le calcul repose sur des temps mesurés.",
    "Le calcul repose sur des temps observés.",
    "Le calcul prévoit une productivité doublée.",
    "Le calcul prévoit une baisse des charges de personnel.",
    "Le calcul prévoit une hausse de notre chiffre.",
    "Le calcul compte deux relances par dossier.",
    "Le calcul compte nos relances.",
    "Le calcul prévoit un temps divisé par la moitié.",
    "Le calcul prévoit un travail rapide.",
    "Le tableau repose sur un barème officiel.",
  ])("faux client, mesure, promesse ou nombre : reste contrôlée (%s)", async (p) => {
    expect(sensibles(await nuance(p))).toHaveLength(1);
  });

  it.each([
    "Le tableau compte pourtant 2 heures.",
    "Ne correspond pas aux hypothèses.",
    "Contraire au tableau.",
  ])("remarque du vérificateur « %s » : le reproche reste", async (remarque) => {
    const p = "Le calcul ne suppose aucune commande en plus.";
    const r = await relever(p, "a_nuancer", `${EXEMPLE}<p>${p}</p>`, remarque);
    expect(sensibles(r)).toHaveLength(1);
  });

  it("remarque qui ne dit que l'absence de source : simple note", async () => {
    const p = "Le calcul ne suppose aucune commande en plus.";
    const r = await relever(p, "a_nuancer", `${EXEMPLE}<p>${p}</p>`, "Aucune source au dossier.");
    expect(sensibles(r)).toEqual([]);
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

  /** La phrase fautive part ; celle qui la reprend reste et est notée à relire. */
  const retireeEtNotee = (section: string, fautive: string, suite: string) => {
    const { r, corps } = reparer(article(section), fautive);
    expect(r.ok).toBe(true);
    expect(corps).not.toContain(fautive);
    expect(corps).toContain(suite);
    expect(r.gardes.filter((g) => g.probleme === "reprise_orpheline").map((g) => g.phrase)).toEqual(
      [suite],
    );
  };

  it("reprise seule dans son paragraphe : la fautive part, la reprise est notée à relire", () => {
    retireeEtNotee(`<p>${remplissage} ${P1}</p><p>${P2}</p>`, P1, P2);
  });

  it("reprise qui porte aussi l'annonce d'une liste : la fautive part, l'annonce est notée", () => {
    const annonce = "Ce texte de la CNIL impose les points suivants :";
    retireeEtNotee(
      `<p>${remplissage} ${P1} ${annonce}</p><ul><li>Un registre.</li></ul>`,
      P1,
      annonce,
    );
  });

  it.each([
    [
      "paragraphe suivant qui annonce une liste",
      "Ce texte de la CNIL demande :",
      (s: string) => `<p>${s}</p><ul><li>Un registre.</li></ul>`,
    ],
    [
      "paragraphe suivant dans un tableau",
      "Ce cadre vient de la CNIL.",
      (s: string) => `<table><tbody><tr><td><p>${s}</p></td></tr></tbody></table>`,
    ],
  ])("%s : la fautive part, la reprise est notée", (_n, suite, bloc) => {
    retireeEtNotee(`<p>${remplissage} ${P1}</p>${bloc(suite)}`, P1, suite);
  });

  const LOI = "La loi impose aussi un classement par couleur dans chaque bureau.";
  const PART = "Les bureaux perdent 58 % de leur temps à chercher.";
  it.each([
    [LOI, "Ces articles de bureau se rangent dans un bac."],
    [PART, "Mais une règle simple aide chaque équipe."],
    [LOI, "Cette règle de rangement aide l'équipe."],
    [LOI, "Cette règle de rangement s'exporte en PDF."],
    [LOI, "Ces normes internes restent dans le guide."],
    [PART, "Cette règle demande :"],
  ])(
    "sans organisme nommé, au paragraphe suivant : « %s » part, « %s » reste",
    (fautive, suite) => {
      const { corps } = reparer(
        article(`<p>${remplissage} ${fautive}</p><p>${suite}</p><ul><li>Un bac.</li></ul>`),
        fautive,
      );
      expect(corps).not.toContain(fautive);
      expect(corps).toContain(suite);
    },
  );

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
