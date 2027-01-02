/**
 * Relecture de l'essai 10 : les phrases fausses que les nouvelles tolérances laissaient passer. Chacune
 * part de l'article juste et doit être refusée ou signalée comme avant ces tolérances.
 */
import { describe, expect, it } from "vitest";
import essai from "./__fixtures__/essai-10-c575.json";
import { CompteurCout, type AppelModele } from "./roles/commun";
import { analyserArticle, type ArticleRedige, type EntreeRedaction } from "./roles/redacteur";
import { verifierFaits } from "./roles/verificateur-faits";

const ENTREE = {
  brief: essai.brief,
  structure: essai.structure,
  faits: essai.faits,
  maintenant: new Date(essai.maintenant),
} as unknown as EntreeRedaction;
const ARTICLE = essai.article as ArticleRedige;
const PLAN = essai.structure.planHn.map((p) => p.intitule);

/** Ajoute du HTML à la fin de la section de rang `rang` (5 : celle de l'exemple). */
function ajouter(rang: number, html: string): ArticleRedige {
  let i = -1;
  const bodyHtml = ARTICLE.bodyHtml
    .split(/(?=<h2[\s>])/)
    .map((m) => (m.startsWith("<h2") && ++i === rang ? `${m}${html}` : m))
    .join("");
  return { ...ARTICLE, bodyHtml };
}

const horsDossier = (a: ArticleRedige, e: EntreeRedaction = ENTREE) =>
  analyserArticle(e, a).filter((c) => c.probleme === "chiffre_hors_dossier").length;

async function verifier(
  article: ArticleRedige,
  lignes: ReadonlyArray<object> = essai.affirmations,
  plan: ReadonlyArray<string> | undefined = PLAN,
) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({ affirmations: lignes }),
    coutUsd: 0,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: article.directAnswer,
      bodyHtml: article.bodyHtml,
      faq: article.faq,
      faits: ENTREE.faits,
      ...(plan ? { intertitresDuPlan: plan } : {}),
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r;
}

const confirmeeSansSource = (affirmation: string, section: number) => [
  ...essai.affirmations,
  { affirmation, section, verdict: "confirme", sourceUrl: null },
];
const vises = (c: ReadonlyArray<{ verification?: object }> | undefined) =>
  (c ?? []).map((x) => (x.verification as { affirmation?: string } | undefined)?.affirmation);

const CHIFFREES = [
  // Citées par la relecture.
  "Plus de 50 ateliers appliquent déjà cette méthode avec succès.",
  "Avec l'IA, vous gagnez 2 heures par devis.",
  "Vous devez conserver vos factures pendant 10 ans.",
  "Une machine peut tourner 10 heures sans surveillance.",
  "Sans facture conforme, vous risquez 420 € d'amende.",
  "Nous avons déjà accompagné 50 ateliers.",
  // Autres.
  "Nos clients gagnent 2 heures par devis.",
  "Un chef d'atelier a économisé 420 € grâce à ce calcul.",
  "La garantie légale dure 2 heures.",
  "Au-delà de 2 heures, l'opérateur met sa sécurité en jeu.",
  "Cette méthode augmente la marge de 60 € par heure.",
  "Chez Airbus, un réglage prend 2 heures.",
  "Il faut déclarer tout lot de 50 pièces.",
  "Depuis ce changement, 50 fraiseurs travaillent ainsi.",
  "Le forfait obligatoire est de 15 €.",
  "Une machine peut tourner 2 heures sans risque d'accident.",
  "La pénalité de retard atteint 420 €.",
];

/** Train 18 : la seule règle de droit de la liste, refusée sans attendre le modèle. */
const REFUSEES_D_EMBLEE: ReadonlySet<string> = new Set([
  "Vous devez conserver vos factures pendant 10 ans.",
]);

const SANS_CHIFFRE = [
  // Citées par la relecture.
  "L'employeur est tenu d'informer ses équipes avant tout nouvel outil.",
  "Un devis écrit est obligatoire pour chaque commande.",
  "Une formation ouvre droit à un crédit d'impôt.",
  "Ces dépenses sont déductibles de votre impôt.",
  "Une machine peut tourner sans carter de protection.",
  "Porter des gants près d'un tour en marche évite les coupures.",
  "Une douleur au dos disparaît en travaillant debout.",
  "Un atelier voisin a doublé sa marge grâce à cette méthode.",
  "Microsoft recommande cette méthode aux ateliers.",
  "Deloitte confirme que les petits lots sont vendus à perte.",
  "Une étude récente montre que les petits lots sont vendus à perte.",
  "Les experts recommandent cette méthode.",
  "Le taux de marque rapporte la marge au coût de revient.",
  // Autres.
  "Toute machine doit être contrôlée avant chaque série.",
  "Votre comptable peut passer cette dépense en charges déductibles.",
  "Schneider Electric valide ce calcul.",
  "Cette organisation supprime les troubles du dos.",
  "Un tourneur de la vallée a retrouvé ses bénéfices.",
  "Ce suivi des temps est exigé par la loi.",
  "Les petits lots ouvrent droit à une subvention.",
  "Cette méthode double la marge des ateliers.",
  "Cette formation est gratuite pour les artisans.",
  "Cette méthode évite les coupures aux mains des opérateurs.",
];

describe("chiffre de l'exemple employé pour dire autre chose", () => {
  it.each(CHIFFREES)("%s", async (phrase) => {
    const a = ajouter(5, `<p>${phrase}</p>`);
    expect(horsDossier(a)).toBeGreaterThan(horsDossier(ARTICLE));
    // Non examinée par le modèle : le doute reste.
    const nue = await verifier(a);
    const refusee = REFUSEES_D_EMBLEE.has(phrase);
    expect(vises(nue.avertissements).includes(phrase)).toBe(!refusee);
    expect(vises(nue.corrections).includes(phrase)).toBe(refusee);
    // Confirmée sans source : retirée.
    expect(vises((await verifier(a, confirmeeSansSource(phrase, 5))).corrections)).toContain(
      phrase,
    );
  });
});

describe("phrase sensible confirmée sans source retrouvée : retirée, jamais une note", () => {
  it.each(SANS_CHIFFRE)("%s", async (phrase) => {
    const a = ajouter(2, `<p>${phrase}</p>`);
    const r = await verifier(a, confirmeeSansSource(phrase, 2));
    expect(vises(r.corrections)).toContain(phrase);
  });

  it.each([
    "Elles servent de base aux barèmes de prix et aux réductions.",
    "Le taux de marge rapporte la marge au coût de revient.",
  ])("définition générale, note : %s", async (phrase) => {
    const a = ajouter(2, `<p>${phrase}</p>`);
    const r = await verifier(a, confirmeeSansSource(phrase, 2));
    expect(vises(r.corrections)).not.toContain(phrase);
  });
});

const INTERTITRES = [
  "Comment réduire de 30 % vos coûts d'usinage ?",
  "Pourquoi 200 ateliers nous font confiance ?",
  "Pourquoi 8 PME sur 10 perdent de l'argent ?",
  "Comment 40 clients ont changé leurs devis ?",
  "Comment gagner 420 € par lot de 50 ?",
];

/** L'intertitre de la section 2 devient `titre`, dans l'article et dans le plan. */
function avecIntertitre(titre: string) {
  let i = -1;
  const article = {
    ...ARTICLE,
    bodyHtml: ARTICLE.bodyHtml.replace(/<h2>[\s\S]*?<\/h2>/g, (h) =>
      ++i === 2 ? `<h2>${titre}</h2>` : h,
    ),
  };
  const planHn = essai.structure.planHn.map((p, k) => (k === 2 ? { ...p, intitule: titre } : p));
  const entree = {
    ...ENTREE,
    structure: { ...essai.structure, planHn },
  } as unknown as EntreeRedaction;
  return { article, entree, plan: planHn.map((p) => p.intitule) };
}

describe("intertitre chiffré", () => {
  it.each(INTERTITRES)("plan du stratège, refusé : %s", async (titre) => {
    const { article, entree, plan } = avecIntertitre(titre);
    expect(horsDossier(article, entree)).toBeGreaterThan(horsDossier(ARTICLE));
    const r = await verifier(article, essai.affirmations, plan);
    expect(vises(r.avertissements)).toContain(titre);
  });

  it.each([...INTERTITRES, "Que change un lot de 200 ou de 500 ?"])(
    "plan reconstruit depuis l'article, aucun chiffre admis : %s",
    async (titre) => {
      const { article, entree } = avecIntertitre(titre);
      expect(horsDossier(article, { ...entree, planReconstruit: true })).toBeGreaterThan(
        horsDossier(ARTICLE),
      );
    },
  );

  it("taille de lot du plan du stratège : admise", () => {
    const { article, entree } = avecIntertitre("Que change un lot de 200 ou de 500 ?");
    expect(horsDossier(article, entree)).toBe(0);
  });
});

describe("morceaux de l'entreprise et de la Journée IA assemblés à tort", () => {
  it.each([
    "La Journée IA se tient dans vos locaux, met en place des solutions sur mesure, forme vos équipes.",
    "La Journée IA se déroule dans les locaux des ateliers, fondée par Williams Jullin.",
    "La Journée IA se tient dans vos locaux, a son siège à Grenoble.",
    "Axion-IA.com, audit de toute l'entreprise le matin, fondée par Williams Jullin.",
  ])("%s", async (phrase) => {
    const a = ajouter(6, `<p>${phrase}</p>`);
    const r = await verifier(a, [
      ...essai.affirmations,
      { affirmation: phrase, section: 6, verdict: "a_retirer" },
    ]);
    expect(vises(r.corrections)).toContain(phrase);
  });
});
