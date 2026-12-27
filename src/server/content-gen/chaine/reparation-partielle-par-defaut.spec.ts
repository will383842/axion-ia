/** Réparation mécanique : défaut par défaut ; ce qui ne peut pas partir est gardé et signalé. */
import { describe, expect, it } from "vitest";

import { reparerDefautsDuVerificateur } from "./reparation-fond";
import type { Correction } from "./roles/commun";
import type { ArticleRedige, EntreeRedaction } from "./roles/redacteur";

const URL_FAIT = "https://www.insee.fr/fr/statistiques/1";
const EXTRAIT = "En 2025, 37 % des entreprises utilisent un outil de rangement.";
const faits = [
  {
    enonce: "Des entreprises utilisent un outil.",
    url: URL_FAIT,
    editeur: "Insee",
    datePublication: "2026-03-01",
    extrait: EXTRAIT,
    valeur: "37 %",
  },
];
const structure = {
  h1: "Comment gagner du temps au bureau ?",
  lecteur: { profil: "pme", metier: "services" },
  faitsACollecter: ["q"],
  planHn: [
    { type: "reponse", intitule: "Gagner du temps au bureau" },
    { type: "reponse", intitule: "Choisir une méthode de rangement" },
  ],
  gabaritCible: "guide",
  liensInternes: [],
  fourchetteMots: { min: 10, max: 3000 },
  faqPrevue: [],
  angleUnique: "a",
};
const brief = { motCle: "gagner du temps", intention: "information", questions: [] };
const e = {
  brief,
  structure,
  faits,
  maintenant: new Date("2026-12-26T00:00:00Z"),
} as unknown as EntreeRedaction;

const phrase =
  "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher et répond plus vite à ses clients. ";
const remplissage = phrase.repeat(6).trim();
const FAUX = "La loi oblige chaque entreprise à ranger ses dossiers papier.";
const corps = (s0 = "", s1 = "") =>
  `<h2>Gagner du temps au bureau</h2><p>${remplissage}</p><p>${remplissage} ${s0}</p>` +
  `<h2>Choisir une méthode de rangement</h2><p>${remplissage} ${s1}</p>`;
const article = (s0 = "", autre: Partial<ArticleRedige> = {}): ArticleRedige => ({
  directAnswer: phrase.repeat(2).trim(),
  bodyHtml: corps(s0),
  faq: [],
  h1DansSortieBrute: false,
  ...autre,
});
const nonConfirmee = (
  affirmation: string,
  section: Correction["section"] = 0,
  motif = "jugement_modele",
): Correction => ({
  section,
  probleme: `affirmation non confirmée : « ${affirmation} »`,
  attendu: "Retirer l'affirmation",
  verification: { affirmation, motif },
});
const AUTRE = "Chaque dossier papier doit porter une étiquette rouge officielle.";
const bon = (a: ArticleRedige, c: Correction[]) => {
  const r = reparerDefautsDuVerificateur(e, a, c);
  if (!r.ok) throw new Error(r.raison);
  return r;
};

describe("un défaut intouchable n'empêche pas les autres", () => {
  it.each([
    ["dans un tableau", `<table><tr><td>${AUTRE}</td></tr></table>`, "tableau"],
    ["dans un intertitre", `<h3>${AUTRE}</h3><p>Une suite simple et claire.</p>`, "intertitre"],
    [
      "dans un bloc d'exemple",
      `<p>Hypothèses de calcul :</p><ul><li>${AUTRE}</li></ul>`,
      "bloc d'hypothèses",
    ],
  ])("phrase %s : gardée et signalée, l'autre part", (_n, ajout, motif) => {
    const avant = article(FAUX, {});
    const a = { ...avant, bodyHtml: avant.bodyHtml + ajout };
    const r = bon(a, [nonConfirmee(FAUX), nonConfirmee(AUTRE, 1)]);
    expect(r.article.bodyHtml).not.toContain(FAUX);
    expect(r.article.bodyHtml).toContain(AUTRE);
    expect(r.gardes).toEqual([
      expect.objectContaining({ phrase: AUTRE, motif: expect.stringContaining(motif) }),
    ]);
  });

  it("phrase introuvable ou ambiguë : signalée, l'autre part", () => {
    const a = article(`${FAUX} ${AUTRE} ${AUTRE}`);
    const r = bon(a, [
      nonConfirmee(FAUX),
      nonConfirmee(AUTRE),
      nonConfirmee("Rien de tel n'est écrit ici."),
    ]);
    expect(r.article.bodyHtml).not.toContain(FAUX);
    expect(r.gardes.map((g) => g.motif).join(" ")).toMatch(/introuvable|ambiguë/);
    expect(r.gardes).toHaveLength(2);
  });

  it.each([
    ["un bloc qui deviendrait vide", `<h3>Un titre</h3><p>${AUTRE}</p>`, "vide"],
    [
      "une liste privée de son annonce",
      `<p>Une suite simple. Voici la liste des obligations de rangement :</p><ul><li>Trier.</li></ul>`,
      "annonce",
    ],
    [
      "un chiffre séparé de sa source",
      `<p>Une part de 58 % est observée. Selon le grand observatoire du rangement.</p>`,
      "source",
    ],
  ])("pas de retrait qui laisse %s", (_n, ajout, motif) => {
    const cible = ajout.includes("observatoire")
      ? "Selon le grand observatoire du rangement."
      : ajout.includes("Voici")
        ? "Voici la liste des obligations de rangement :"
        : AUTRE;
    const avant = article(FAUX);
    const a = { ...avant, bodyHtml: avant.bodyHtml + ajout };
    const r = bon(a, [nonConfirmee(FAUX), nonConfirmee(cible, 1)]);
    expect(r.article.bodyHtml).toContain(ajout);
    expect(r.gardes.map((g) => g.motif).join(" ")).toContain(motif);
  });

  it("aucune réponse de FAQ vide : la phrase est gardée et signalée", () => {
    const faq = Array.from({ length: 5 }, (_, i) => ({
      question: `Comment ranger le dossier ${"ABCDE"[i]} ?`,
      answer: i === 0 ? AUTRE : remplissage,
    }));
    const a = article(FAUX, { faq });
    const r = bon(a, [nonConfirmee(FAUX), nonConfirmee(AUTRE, "faq")]);
    expect(r.article.faq).toEqual(faq);
    expect(r.gardes).toEqual([expect.objectContaining({ phrase: AUTRE })]);
  });
});
