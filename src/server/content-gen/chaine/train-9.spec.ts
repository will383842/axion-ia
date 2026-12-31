/** Train 9 : lois entières, questions claires, pages en anglais, étiquettes de tableau. */
import { describe, expect, it } from "vitest";
import { phrasesDe } from "./reparation-fond";
import { LOI, phrases } from "./roles/phrases-verifiables";
import { decouperEnPhrases } from "./roles/abreviations";
import { estAutonome } from "./roles/question-autonome";
import { estPageEnAnglais, traductionFidele } from "./roles/page-etrangere";
import { questionDeLaPage } from "./roles/question-de-page";
import { strategeBrief, type EntreeStrateg } from "./roles/strateg-brief";
import { verifierFaits, type EntreeVerification } from "./roles/verificateur-faits";
import { questionsFactuellesDepot, type ArticleDepose } from "./orchestrateur";
import { CompteurCout, type AppelModele, type SourceLue } from "./roles/commun";

const LOI_REELLE =
  "En France, le III de l'article L. 441-1 du code de commerce oblige à communiquer ses conditions générales de vente.";

describe("A : abréviations de loi", () => {
  it.each([phrases, phrasesDe])("la phrase reste entière (%o)", (decoupe) => {
    for (const t of [LOI_REELLE, LOI_REELLE.replace("L. ", "L.\u00a0")]) {
      expect(decoupe(`Avant. ${t} Ensuite.`)).toEqual(["Avant.", t, "Ensuite."]);
    }
    for (const a of ["R.", "D.", "A.", "LP."]) {
      const t = `Voir l'article ${a} 442-1 du code.`;
      expect(decoupe(t)).toEqual([t]);
    }
  });

  it("la phrase entière est reconnue comme un texte de loi", () => {
    expect(phrases(LOI_REELLE).filter((p) => LOI.test(p))).toEqual([LOI_REELLE]);
  });

  it("une vraie fin de phrase reste une fin de phrase", () => {
    for (const decoupe of [phrases, phrasesDe]) {
      expect(decoupe("Voici le plan A. Ensuite, on chiffre.")).toHaveLength(2);
    }
    expect(phrases("Comptez 30 min. Le devis part.")).toHaveLength(2);
    expect(phrases("Comptez 30 max. Le devis part.")).toHaveLength(2);
    // La réparation garde son comportement.
    expect(phrasesDe("Comptez 30 min. Le devis part.")).toHaveLength(1);
    expect(phrases("Voir M. Dupont et l'art. 5 du contrat.")).toHaveLength(1);
  });

  it("garde l'espace d'origine", () => {
    expect(decouperEnPhrases("l'art.\u00a05. Fin.", /(?<=[.!?])\s+/)).toEqual([
      "l'art.\u00a05.",
      "Fin.",
    ]);
  });

  it("voie dépôt : la loi n'est pas coupée", () => {
    const depose = {
      titre: "T",
      sourcesDeclarees: [],
      article: { directAnswer: LOI_REELLE, bodyHtml: "", faq: [] },
      structure: { faitsACollecter: [] },
    } as unknown as ArticleDepose;
    expect(questionsFactuellesDepot(depose)).toEqual([
      `Trouver une source primaire datée pour : ${LOI_REELLE}`,
    ]);
  });
});

describe("B : questions compréhensibles seules", () => {
  it.each([
    "Ne peuvent-elles pas y arriver avec des outils d'IA générative ?",
    "Des entreprises développent des outils de chiffrage en interne ?",
    "Comment peuvent-elles s'y prendre ?",
    "Et pour les petites structures, que faut-il prévoir ?",
    "Mais comment faire ?",
    "Cela suffit-il à une PME ?",
    "Ceci est-il obligatoire ?",
    "Doit-il signer le devis ?",
  ])("écartée : %s", (q) => expect(estAutonome(q)).toBe(false));

  it.each([
    "Comment l'IA capitalise-t-elle l'expérience des devis ?",
    "Une réclamation est-elle toujours une non-conformité ?",
    "Quelles erreurs les auditeurs relèvent-ils le plus souvent ?",
    "Faut-il ouvrir une action corrective ?",
    "Est-il possible de chiffrer sans logiciel ?",
    "Existe-t-il des aides ?",
    "Y a-t-il un délai légal ?",
    "Suffit-il d'un tableur ?",
    "Est-il obligatoire de signer un devis ?",
    "Qu'est-ce qu'une non-conformité ?",
    "Est-ce que le devis engage l'artisan ?",
    "Combien coûte un logiciel de devis ?",
    "Un devis engage-t-il l'artisan ?",
    "Les PME doivent-elles archiver leurs devis ?",
  ])("gardée : %s", (q) => expect(estAutonome(q)).toBe(true));

  it("la page ne remplace jamais par une formulation incompréhensible seule", () => {
    const page = "Peuvent-elles vendre avec une version anglaise ?";
    expect(
      questionDeLaPage("Les PME peuvent-elles vendre en 2027 avec une version anglaise ?", page),
    ).toBeNull();
  });
});

const PAGE_ANGLAISE = [
  "## Corrective and preventive action",
  "This guide explains what a nonconformity is and how the auditors look at your records.",
  "Is a customer complaint always a nonconformity? Not always, but you need to record it and decide.",
  "In ISO 9001:2026 the clause on corrective action is the one that most of the teams get wrong.",
  "The mistakes that auditors find are often about the root cause, which is not the same as the fix.",
  "You can use this list with your team for the next audit and check that the action is effective.",
  "A correction is the immediate fix and a corrective action is what you do so that it does not happen again.",
  "An SME can use AI to sort the complaints that are received by email or by phone from your customers.",
].join("\n");

const QUESTIONS_TRADUITES = [
  "Une réclamation client est-elle toujours une non-conformité ?",
  "Faut-il ouvrir une action corrective pour chaque non-conformité ?",
  "Qu'est-ce qui a changé pour les non-conformités dans l'ISO 9001:2026 ?",
  "Quelles erreurs les auditeurs relèvent-ils le plus souvent sur les actions correctives ?",
];

describe("C : page en anglais", () => {
  it("langue : anglaise seulement quand c'est net", () => {
    expect(estPageEnAnglais(PAGE_ANGLAISE)).toBe(true);
    expect(estPageEnAnglais("")).toBe(false);
    expect(estPageEnAnglais("The guide of the team.")).toBe(false);
    const francais =
      "Voici ce qu'il faut regarder pour la qualité dans une entreprise et les erreurs que les auditeurs relèvent. ".repeat(
        10,
      );
    expect(estPageEnAnglais(francais)).toBe(false);
    expect(estPageEnAnglais(`${francais} ${PAGE_ANGLAISE}`)).toBe(false);
  });

  it.each([...QUESTIONS_TRADUITES, "Comment une PME peut-elle trier ses réclamations avec l'IA ?"])(
    "traduction fidèle : %s",
    (q) => expect(traductionFidele(q, PAGE_ANGLAISE)).toBe(true),
  );

  it.each([
    "Qu'est-ce qui a changé dans l'ISO 14001 ?",
    "Faut-il revoir ses actions correctives avant 2030 ?",
    "Comment l'AFNOR traite-t-elle les non-conformités ?",
    "La loi impose-t-elle une action corrective ?",
    "Une action corrective est-elle obligatoire ?",
    "Quelle amende risque une entreprise sans registre ?",
  ])("ajout refusé : %s", (q) => expect(traductionFidele(q, PAGE_ANGLAISE)).toBe(false));
});

const texte = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");
const BESOIN = "Comment traiter les non-conformités dans une PME ?";

async function brief(autres: string[], page = PAGE_ANGLAISE) {
  const sources: SourceLue[] = [
    { url: "https://a.com/1", titre: "A", texte: page },
    { url: "https://b.fr/2", titre: "B", texte: texte(1400) },
    { url: "https://c.fr/3", titre: "C", texte: texte(1600) },
  ];
  const entree: EntreeStrateg = {
    besoin: { question: BESOIN, origine: "plan-editorial", reference: "plan n° 1" },
    noteTerrain: "Une PME de 40 salariés suit ses réclamations dans un tableur.",
    questionsConnues: [{ question: BESOIN, origine: "plan-editorial", reference: "plan n° 1" }],
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    donneePropreDisponible: false,
    urlSite: "https://axion-ia.com",
  };
  const appel: AppelModele = async () => ({
    coutUsd: 0.3,
    sources,
    texte: JSON.stringify({
      verdict: "brief",
      raison: "angle trouvé",
      intention: "informational",
      gabaritCible: "analyse",
      motCle: "non-conformité",
      h1: BESOIN,
      lecteur: { profil: "pme", metier: "dirigeant" },
      angleUnique: "Distinguer la correction de l'action corrective.",
      lacunesConcurrents: [],
      pagesLues: [{ url: "https://a.com/1", format: "analyse" }],
      questions: [
        { question: BESOIN, origine: "plan-editorial", reference: "plan n° 1", principale: true },
        ...autres.map((question) => ({
          question,
          origine: "autre-source",
          reference: "https://a.com/1",
        })),
      ],
      faitsACollecter: ["q"],
      planHn: [1, 2, 3, 4].map((n) => ({
        type: "informatif",
        intitule: `Comment suivre une non-conformité, étape ${n} ?`,
        question: null,
        blocAttendu: null,
      })),
      faqPrevue: [],
      apportsReserves: [
        { type: "B", description: "Donnée sourcée" },
        { type: "C", description: "Angle PME française" },
      ],
      appelAction: "diagnostic",
      liensInternes: ["/fr/contact"],
      cluster: "/fr/contact",
      requetesSecondaires: ["réclamation client", "action corrective", "auditeur"],
      champSemantique: ["réclamation", "erreur", "correction", "audit", "outil", "chiffrage"],
      entites: ["ISO 9001"],
    }),
  });
  const r = await strategeBrief(entree, appel, new CompteurCout());
  if (r.verdict !== "brief_pret") throw new Error(JSON.stringify(r));
  return r;
}
const faqDe = (r: Awaited<ReturnType<typeof brief>>) =>
  r.structure.faqPrevue.map((i) => r.brief.questions[i]!.question);

describe("B et C dans le brief", () => {
  it("page anglaise : les questions traduites sont gardées, sans rapprochement d'intertitre", async () => {
    const q = "Quelle différence entre correction et action corrective ?";
    const r = await brief([...QUESTIONS_TRADUITES, q, q]);
    expect(r.structure.questionsEcartees).toEqual([]);
    expect(r.brief.questions.map((x) => x.question)).toEqual(
      expect.arrayContaining([...QUESTIONS_TRADUITES, q]),
    );
    expect(r.brief.questions).toHaveLength(6);
    expect(faqDe(r).length).toBeGreaterThanOrEqual(4);
    expect(r.avertissements).toContain(
      `question traduite d'une page en langue étrangère : « ${q} »`,
    );
    expect(r.avertissements?.join()).not.toContain("question reformulée");
  });

  it("page vide : rien n'est validé", async () => {
    const r = await brief(QUESTIONS_TRADUITES, "");
    expect(r.structure.questionsEcartees).toHaveLength(4);
  });

  const INCOMPRISE = "Des entreprises développent des outils de chiffrage en interne ?";
  const HORS_SUJET = "Quelle recette de cuisine préparer ce soir ?";
  const BONNES = [
    "Comment suivre une réclamation client ?",
    "Qui valide une action corrective ?",
    "Que vérifie un auditeur en premier ?",
    "Quand clore une non-conformité ?",
  ];
  const page = (qs: string[]) => `${texte(300)}\n${qs.join("\n")}`;

  it("question incompréhensible écartée de la FAQ, avec avertissement", async () => {
    const qs = [...BONNES, INCOMPRISE];
    const r = await brief(qs, page(qs));
    expect(faqDe(r)).not.toContain(INCOMPRISE);
    expect(r.avertissements).toContain(
      `faq : questions incompréhensibles seules écartées (« ${INCOMPRISE} »)`,
    );
  });

  it("sous le minimum : les hors sujet reviennent d'abord, l'incompréhensible reste dehors", async () => {
    const qs = [...BONNES.slice(0, 2), HORS_SUJET, INCOMPRISE];
    const r = await brief(qs, page(qs));
    expect(faqDe(r)).toContain(HORS_SUJET);
    expect(faqDe(r)).not.toContain(INCOMPRISE);
    expect(r.avertissements?.join()).not.toContain("hors sujet écartées");
    expect(r.avertissements?.join()).toContain("incompréhensibles seules écartées");
  });

  it("dernier recours : l'incompréhensible revient", async () => {
    const qs = [...BONNES.slice(0, 1), HORS_SUJET, INCOMPRISE];
    const r = await brief(qs, page(qs));
    expect(faqDe(r)).toContain(INCOMPRISE);
    expect(r.avertissements?.join()).not.toContain("écartées");
  });
});

const TABLEAU =
  "<h2>Exemple</h2><table><tr><th>Poste</th><td>Coût total</td></tr><tr><td>Aide URSSAF</td><td>Résultat garanti</td></tr><tr><td>Total 40 heures</td><td>Une cellule de plus de quatre mots ici</td></tr></table><p>Le reste suit.</p>";

async function verifier(affirmation: string, verdict: string, bodyHtml = TABLEAU) {
  const entree: EntreeVerification = {
    directAnswer: "Un exemple suit.",
    bodyHtml,
    faq: [],
    faits: [],
    testerLien: async (url) => ({ statut: 200, urlFinale: url }),
  };
  const appel: AppelModele = async () => ({
    coutUsd: 0.3,
    sources: [],
    texte: JSON.stringify({ affirmations: [{ affirmation, section: 0, verdict }] }),
  });
  const r = await verifierFaits(entree, appel, new CompteurCout());
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r;
}

describe("D : étiquette de tableau", () => {
  it.each(["a_retirer", "a_nuancer"])("« Coût total » (%s) : simple note", async (verdict) => {
    const r = await verifier("Coût total", verdict);
    expect(r).toMatchObject({ verdict: "verifie", corrections: [], codeRefus: null });
    expect(r.avertissements?.map((c) => c.probleme)).toContain(
      "etiquette_de_tableau : « Coût total »",
    );
  });

  it.each([
    "Total 40 heures",
    "Aide URSSAF",
    "Résultat garanti",
    "Une cellule de plus de quatre mots ici",
    "Le reste suit",
  ])("reste bloquant : %s", async (affirmation) => {
    const r = await verifier(affirmation, "a_retirer");
    expect(r.verdict).toBe("a_corriger");
  });
});
