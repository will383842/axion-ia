/**
 * Train 16 : titres et questions en français, toutes les sources d'une même adresse, l'offre de la
 * maison n'est pas un apport. Sans appel de modèle réel ; textes inventés.
 */
import { describe, expect, it } from "vitest";
import {
  CONDITION_GARANTIE,
  GARANTIE_PHRASE,
  ZONE_LANGUES_JOURNEE_IA,
} from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER } from "@/content/pricing";
import essai from "./__fixtures__/essai-10-c575.json";
import { reparerDefautsDeFond } from "./reparation-fond";
import { CompteurCout, type AppelModele, type SourceLue } from "./roles/commun";
import type { FaitSource } from "./roles/collecteur-faits";
import { estAutonome } from "./roles/question-autonome";
import {
  PROMPT_REDACTEUR_SYSTEME,
  analyserArticle,
  type ArticleRedige,
  type EntreeRedaction,
} from "./roles/redacteur";
import { strategeBrief, SYSTEM_STRATEG, type EntreeStrateg } from "./roles/strateg-brief";
import { motCleBrut, motCleRemplacable, verifierTitres } from "./roles/structure-hn";
import { verifierFaits, type EntreeVerification } from "./roles/verificateur-faits";

// ── A. Titres et questions en français ──────────────────────────────────────────────────────────

describe("A1. la consigne du stratège : le mot-clé est une requête, pas une phrase", () => {
  it("demande les articles et prépositions du français", () => {
    expect(SYSTEM_STRATEG).toContain(
      "Le mot-clé est une requête, pas une phrase : dans le H1, les H2 et les questions, emploie ses mots avec les articles et prépositions du français.",
    );
  });
});

const titres = (intitule: string, motCle: string) =>
  verifierTitres({
    h1: "Comment réduire les rebuts dans un atelier de pièces ?",
    motCle,
    plan: [{ type: "informatif", intitule, question: null, blocAttendu: null }],
    gabarit: "analyse",
  });

describe("A2. mot-clé recopié brut dans un titre", () => {
  it.each([
    [
      "Que change l'IA plasturgie non-conformité pour votre atelier ?",
      "IA plasturgie non-conformité",
    ],
    ["Comment préparer l'IA décolletage devis en atelier ?", "IA décolletage devis"],
  ])("signalé : %s", (titre, motCle) => {
    expect(titres(titre, motCle)).toContain("motcle_brut");
  });

  it.each([
    ["Que change l'IA en plasturgie pour chaque non-conformité ?", "IA plasturgie non-conformité"],
    ["IA décolletage devis : que peut préparer l'outil ?", "IA décolletage devis"],
    ["IA, plasturgie, non-conformité : où se situe le gain ?", "IA plasturgie non-conformité"],
    ["Comment fixer le délai de paiement des factures ?", "délai de paiement des factures"],
    ["Comment préparer un devis IA plus vite ?", "devis IA"],
  ])("admis : %s", (titre, motCle) => {
    expect(titres(titre, motCle)).not.toContain("motcle_brut");
  });
});

const texte = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");
const PRINCIPALE = "Comment réduire les non-conformités dans un atelier de plasturgie ?";
const REELLE = "Quels défauts noter en premier à l'atelier ?";
const PAGES: SourceLue[] = [1, 2, 3].map((i) => ({
  url: `https://p${i}.fr/a`,
  titre: `P${i}`,
  texte: texte(1200 + i),
}));

const brief = async (o: {
  intitules: string[];
  liees?: Array<number | null>;
  questions?: string[];
  faqPrevue?: number[];
  h1?: string;
  principale?: string;
  types?: string[];
}) => {
  const principale = o.principale ?? PRINCIPALE;
  const toutes = [principale, ...(o.questions ?? [REELLE])];
  const q = (question: string) => ({
    question,
    origine: "search-console" as const,
    reference: "requête",
  });
  const entree: EntreeStrateg = {
    besoin: { question: principale, origine: "plan-editorial", reference: "plan 1" },
    noteTerrain:
      "Un atelier de 40 salariés note ses défauts sur papier et perd la cause d'un lot à l'autre.",
    questionsConnues: toutes.map(q),
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    donneePropreDisponible: false,
    urlSite: "https://axion-ia.com",
  };
  const sortie = {
    verdict: "brief",
    raison: "angle",
    intention: "informational",
    gabaritCible: "analyse",
    motCle: "IA plasturgie non-conformité",
    h1: o.h1 ?? PRINCIPALE,
    lecteur: { profil: "pme", metier: "dirigeant d'un atelier de plasturgie" },
    angleUnique: "Relier le défaut au moule et au lot, ce que les pages lues ne disent pas.",
    lacunesConcurrents: ["aucune ne relie au moule"],
    pagesLues: PAGES.map((p) => ({ url: p.url, format: "analyse" })),
    questions: toutes.map((question, i) => ({ ...q(question), principale: i === 0 })),
    faitsACollecter: ["Que demande la norme ISO 9001 pour traiter une non-conformité ?"],
    planHn: o.intitules.map((intitule, i) => ({
      type: o.types?.[i] ?? "informatif",
      intitule,
      question: o.liees?.[i] ?? null,
      blocAttendu: "liste",
    })),
    faqPrevue: o.faqPrevue ?? [],
    apportsReserves: [
      { type: "B", description: "Part des ateliers qui suivent leurs rebuts (Insee)" },
      { type: "C", description: "Exigences françaises des donneurs d'ordre" },
    ],
    appelAction: "diagnostic",
    liensInternes: ["/fr/contact"],
    cluster: "/fr/contact",
    requetesSecondaires: ["suivi des défauts"],
    champSemantique: ["moule"],
    entites: ["PME"],
  };
  let appels = 0;
  const r = await strategeBrief(
    entree,
    async () => {
      appels += 1;
      return { texte: JSON.stringify(sortie), coutUsd: 0.1, sources: PAGES };
    },
    new CompteurCout(),
  );
  if (r.verdict !== "brief_pret") throw new Error(JSON.stringify(r));
  const faq = r.structure.faqPrevue.map((i) => r.brief.questions[i]!.question);
  return { r, appels, faq, h2: r.structure.planHn.map((p) => p.intitule) };
};

const BRUT = "Que change l'IA plasturgie non-conformité pour votre atelier ?";
const SAINS = [
  "Comment relier un défaut au moule ?",
  "Qui valide la correction dans l'atelier ?",
  "Comment former l'équipe au suivi ?",
];

const ETIQUETTE = "IA plasturgie non-conformité : ce que cela change pour votre entreprise";
const AVEC_MOT_CLE = "Où l'IA suit-elle les non-conformités en plasturgie ?";
const AUTRES = [
  "Qui saisit les rebuts dans l'atelier ?",
  "Comment relire un lot refusé par le client ?",
  "Quand faut-il arrêter une presse ?",
];

describe("A2. correction au brief, sans appel de plus", () => {
  it("le H2 fautif prend la question réelle à laquelle il répond", async () => {
    const b = await brief({ intitules: [BRUT, AVEC_MOT_CLE, ...SAINS], liees: [1] });
    expect(b.h2).toEqual([REELLE, AVEC_MOT_CLE, ...SAINS]);
    expect(b.appels).toBe(1);
    expect(b.r.avertissements).not.toContain("motcle_brut");
  });

  it("sans question pour le remplacer : gardé, simple avertissement", async () => {
    const b = await brief({ intitules: [BRUT, ...SAINS], types: ["etape"] });
    expect(b.h2).toEqual([BRUT, ...SAINS]);
    expect(b.appels).toBe(1);
    expect(b.r.avertissements).toContain("motcle_brut");
  });
});

describe("A3. une question de FAQ porte un verbe", () => {
  it.each([
    "De quel problème à quelle solution IA ?",
    "Quelle solution IA pour quel problème ?",
    "Quel outil pour quel atelier ?",
  ])("écartée : %s", (q) => expect(estAutonome(q)).toBe(false));

  it.each([
    "Comment détecter une dérive le plus tôt possible ?",
    "Combien coûte une formation ?",
    "Quel est le délai de paiement ?",
    "Qui signe le devis ?",
    "Que change la norme pour un atelier ?",
    "Comment les PME calculent leurs marges ?",
    "Pourquoi un devis reste sans réponse ?",
  ])("admise : %s", (q) => expect(estAutonome(q)).toBe(true));
});

describe("A4. forme étiquette, mot-clé gardé, pas de doublon en FAQ", () => {
  it("question liée principale sans « ? » : le mot-clé passe en étiquette", async () => {
    const b = await brief({
      principale: "Réduire les non-conformités dans un atelier de plasturgie",
      h1: "IA plasturgie non-conformité : comment les suivre à Oyonnax ?",
      intitules: [BRUT, ...SAINS],
      liees: [0],
    });
    expect(b.h2).toEqual([ETIQUETTE, ...SAINS]);
    expect(b.r.avertissements).not.toContain("motcle_brut");
    expect(b.r.avertissements).not.toContain("mot_cle_absent_h2");
    expect(b.appels).toBe(1);
  });

  it("une seule étiquette par plan : le second H2 brut reste, signalé", async () => {
    const second = "Comment préparer l'IA plasturgie non-conformité en atelier ?";
    const b = await brief({ intitules: [BRUT, second, ...SAINS] });
    expect(b.h2).toEqual([ETIQUETTE, second, ...SAINS]);
    expect(b.r.avertissements).toContain("motcle_brut");
  });

  it("la question ferait perdre le dernier H2 au mot-clé : étiquette", async () => {
    const b = await brief({
      intitules: [BRUT, ...SAINS],
      liees: [1],
      questions: [REELLE, ...AUTRES],
    });
    expect(b.h2).toEqual([ETIQUETTE, ...SAINS]);
    expect(b.r.avertissements).not.toContain("mot_cle_absent_h2");
  });

  it("titre aussi retenu en FAQ, 3 questions restent : retiré de la FAQ", async () => {
    const principale = "Quels défauts suivre dans un atelier de plasturgie ?";
    const b = await brief({
      principale,
      intitules: [BRUT, AVEC_MOT_CLE, ...SAINS],
      liees: [0],
      questions: AUTRES,
      faqPrevue: [0, 1, 2, 3],
    });
    expect(b.h2[0]).toBe(principale);
    expect(b.faq).toEqual(AUTRES);
  });

  it("titre aussi retenu en FAQ, moins de 3 questions sinon : étiquette", async () => {
    const b = await brief({
      intitules: [BRUT, AVEC_MOT_CLE, ...SAINS],
      liees: [1],
      faqPrevue: [1],
    });
    expect(b.h2).toEqual([ETIQUETTE, AVEC_MOT_CLE, ...SAINS]);
    expect(b.faq).toContain(REELLE);
  });
});

describe("A5. sûr de signaler n'est pas sûr de remplacer", () => {
  it.each([
    ["ERP ou MES", false, false],
    ["suivre sa marge chaque mois", false, false],
    ["GMAO petite entreprise", true, false],
    ["appels manqués garage", true, false],
    ["assistant virtuel mairie", true, false],
    ["budget prévisionnel entreprise", true, false],
    ["charte IA école", true, false],
    ["audit IA gratuit", true, false],
    ["IA décolletage devis", true, true],
  ])("%s : signalé %s, remplaçable %s", (motCle, signale, remplacable) => {
    const titre = `Comment aborder ${motCle} cette année ?`;
    expect(motCleBrut(titre, motCle)).toBe(signale);
    expect(motCleBrut(titre, motCle) && motCleRemplacable(motCle)).toBe(remplacable);
  });
});

describe("A6. une question en majuscules n'est pas refusée faute de verbe", () => {
  it.each(["COMMENT SUIVRE LES REBUTS ?", "QUEL LOGICIEL CONVIENT À UNE MAIRIE ?"])(
    "admise : %s",
    (q) => expect(estAutonome(q)).toBe(true),
  );
});

// ── B. Toutes les sources d'une même adresse ────────────────────────────────────────────────────

const URL_A = "https://exemple.gouv.fr/a";
const URL_B = "https://exemple.gouv.fr/b";
const PREMIER = "Le délai de paiement est de soixante jours.";
const SECOND = "Les parties fixent librement la date de facturation.";
const fait = (url: string, extrait: string): FaitSource => ({
  enonce: extrait,
  valeur: "",
  extrait,
  url,
  editeur: "Ministère",
  datePublication: "2026-03-10",
  confiance: "haute",
  texteReference: false,
});

const juger = async (faits: FaitSource[], cite: string, relue?: string) => {
  const phrase = "Le délai de paiement est de 60 jours.";
  const entree: EntreeVerification = {
    directAnswer: "Une réponse courte sans rien à vérifier ici.",
    bodyHtml: `<h2>Quel délai ?</h2><p>${phrase}</p>`,
    faq: [],
    faits,
    testerLien: async (url) => ({ statut: 200, urlFinale: url }),
  };
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({
      affirmations: [
        { affirmation: phrase, section: 0, verdict: "confirme", sourceUrl: URL_A, extrait: cite },
      ],
    }),
    coutUsd: 0.1,
    sources: relue === undefined ? [] : [{ url: URL_A, titre: "A", texte: relue }],
  });
  const r = await verifierFaits(entree, appel, new CompteurCout());
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r.verdict;
};

describe("B1. deux faits à la même adresse", () => {
  it("nombre dans le premier extrait seulement : admis", async () => {
    expect(await juger([fait(URL_A, PREMIER), fait(URL_A, SECOND)], PREMIER)).toBe("verifie");
  });
  it("page relue contraire à l'ancien extrait : refusé", async () => {
    const relue = "Le délai de paiement est de trente jours.";
    expect(await juger([fait(URL_A, PREMIER)], PREMIER, relue)).toBe("a_corriger");
  });
  it("dans aucun des deux : refusé", async () => {
    const autre = "Le délai court à compter de la facture.";
    expect(await juger([fait(URL_A, autre), fait(URL_A, SECOND)], autre)).toBe("a_corriger");
  });
  it("nombre présent seulement à une autre adresse : refusé", async () => {
    expect(await juger([fait(URL_B, PREMIER), fait(URL_A, SECOND)], SECOND)).toBe("a_corriger");
  });
});

describe("B2. « le même cabinet » après retrait de sa phrase", () => {
  const ENTREE = {
    brief: essai.brief,
    structure: essai.structure,
    faits: essai.faits,
    maintenant: new Date(essai.maintenant),
  } as unknown as EntreeRedaction;
  const ARTICLE = essai.article as ArticleRedige;

  it("la phrase qui le reprend part avec la première", () => {
    const partie = "Un cabinet chiffre la pièce à 412 € en atelier.";
    const reprise = "Le même cabinet indique que le relevé aide le chef.";
    let i = -1;
    const bodyHtml = ARTICLE.bodyHtml
      .split(/(?=<h2[\s>])/)
      .map((m) =>
        m.startsWith("<h2") && ++i === 2
          ? `${m}<p>Comparez vos lots. ${partie}</p><p>${reprise} Notez ensuite le résultat.</p>`
          : m,
      )
      .join("");
    const a = { ...ARTICLE, bodyHtml };
    const r = reparerDefautsDeFond(ENTREE, a, analyserArticle(ENTREE, a));
    if (!r.ok) throw new Error(r.raison);
    expect(r.retraits.map((x) => x.texte)).toEqual([partie, reprise]);
  });
});

// ── C. L'offre n'est pas un apport ──────────────────────────────────────────────────────────────

describe("C1. l'apport français ne parle pas de l'offre de la maison", () => {
  it("la consigne du rédacteur le dit", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(
      "L'apport C ne parle jamais de l'offre de la maison (Journée IA, ses langues, son prix, ses garanties) : un fait français utile au lecteur, ou rien.",
    );
  });
});

describe("C2. le vérificateur reçoit les faits de la maison", () => {
  it("langues, durée et remboursement, sans prix", async () => {
    let user = "";
    const entree: EntreeVerification = {
      directAnswer: "Une réponse courte.",
      bodyHtml: "<h2>Quoi ?</h2><p>Comparez vos lots.</p>",
      faq: [],
      faits: [],
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    };
    await verifierFaits(
      entree,
      async (requete) => {
        user = requete.user;
        return { texte: JSON.stringify({ affirmations: [] }), coutUsd: 0.1, sources: [] };
      },
      new CompteurCout(),
    );
    const bloc = user.slice(user.indexOf("faits-maison"), user.indexOf("dossier-de-preuves"));
    for (const fait of [
      ZONE_LANGUES_JOURNEE_IA,
      JOURNEE_IA_TIER.durationFr,
      GARANTIE_PHRASE,
      CONDITION_GARANTIE,
    ]) {
      expect(bloc).toContain(fait);
    }
    expect(bloc).not.toContain(String(JOURNEE_IA_TIER.priceFlat));
  });
});
