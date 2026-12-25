/**
 * C37b : REJEU des 3 échecs réels vus en production sur le stratège (table `contenu_refus`).
 *
 * ⚠️ Les réponses ci-dessous sont RECONSTITUÉES d'après `contenu_refus` : les réponses brutes de
 * production n'ont pas été conservées. Zéro appel payant : faux modèle, vraie chaîne de lecture
 * (`strategeBrief` → `lireJsonAvecUneCorrection`), aucun port d'écriture.
 *
 * Le 3e refus vient d'un EXTRAIT RÉEL, tronqué à 2 000 caractères (« extrait réel tronqué ») : la fin
 * du JSON est complétée de façon plausible. Toutes ses erreurs sont de FORME : le code les répare ou
 * les fait réécrire, jamais un abandon.
 */
import { describe, expect, it } from "vitest";
import {
  CompteurCout,
  EXTRAIT_BRUT_MAX,
  lireJsonAvecUneCorrection,
  type AppelModele,
  type SourceLue,
} from "./commun";
import { schemaSortieStrateg, strategeBrief, type EntreeStrateg } from "./strateg-brief";

const mots = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");
const sources: SourceLue[] = [
  { url: "https://a.fr/1", titre: "A", texte: mots(1200) },
  { url: "https://b.fr/2", titre: "B", texte: mots(1400) },
  { url: "https://c.fr/3", titre: "C", texte: mots(1600) },
];
const QUESTION = "Seuil de rentabilité : comment le calculer pour savoir quand votre TPE gagne ?";
const besoin = { question: QUESTION, origine: "plan-editorial" as const, reference: "plan n° 7" };
const questionsConnues = [
  besoin,
  {
    question: "Comment intégrer la rémunération du dirigeant ?",
    origine: "search-console" as const,
    reference: "requête 1",
  },
  {
    question: "Comment convertir le seuil en date ?",
    origine: "search-console" as const,
    reference: "requête 2",
  },
];
const entree = (o: Partial<EntreeStrateg> = {}): EntreeStrateg => ({
  besoin,
  noteTerrain:
    "Une TPE de commerce de détail découvre que son seuil de rentabilité oublie la rémunération du dirigeant.",
  questionsConnues,
  urlCouvrante: () => null,
  pageProprietaire: () => null,
  donneePropreDisponible: false,
  urlSite: "https://axion-ia.com",
  ...o,
});
const entreePlan = () =>
  entree({
    besoin: { question: QUESTION, origine: "plan-editorial", reference: "plan365:v1:S01" },
    noteTerrain: null,
  });

// Un brief valide, base des réponses fautives (valeurs reprises de l'extrait réel du 3e refus).
const bon = (o: Record<string, unknown> = {}) => ({
  verdict: "brief",
  intention: "informational",
  sousIntention: "decision",
  gabaritCible: "guide",
  motCle: "seuil de rentabilité",
  h1: "Seuil de rentabilité : comment le calculer pour savoir quand votre TPE gagne de l'argent ?",
  metaTitre: "Seuil de rentabilité : le calcul en clair",
  lecteur: { profil: "tpe", metier: "dirigeant d'une TPE de commerce de détail" },
  angleUnique:
    "Les pages lues oublient la rémunération du dirigeant et la conversion du seuil en date.",
  lacunesConcurrents: ["Une page concurrente donne une formule erronée."],
  pagesLues: sources.map((s) => ({ url: s.url, format: "analyse" })),
  questions: questionsConnues.map((q, i) => ({ ...q, principale: i === 0 })),
  faitsACollecter: ["Taux de cotisation du dirigeant non salarié"],
  planHn: [
    {
      type: "informatif",
      intitule: "Quelle est la formule du seuil de rentabilité ?",
      question: 0,
      blocAttendu: "liste",
    },
    {
      type: "informatif",
      intitule: "Comment intégrer la rémunération du dirigeant ?",
      question: 1,
      blocAttendu: "liste",
    },
    {
      type: "informatif",
      intitule: "Comment convertir le seuil en date ?",
      question: 2,
      blocAttendu: "chiffre",
    },
    {
      type: "informatif",
      intitule: "Que change une hausse de prix ou une embauche ?",
      question: null,
      blocAttendu: null,
    },
  ],
  faqPrevue: [1, 2],
  apportsReserves: [
    { type: "B", description: "Part des TPE sans rémunération du dirigeant dans les charges" },
    { type: "C", description: "Cotisations du dirigeant non salarié : règles françaises" },
  ],
  appelAction: "diagnostic",
  liensInternes: ["/fr/contact"],
  cluster: "/fr/contact",
  requetesSecondaires: ["point mort"],
  champSemantique: ["charges fixes"],
  entites: ["TPE"],
  ...o,
});

/** Faux modèle : rejoue les réponses dans l'ordre (la dernière se répète) et garde les requêtes. */
function faux(
  reponses: Array<Record<string, unknown> | string>,
  arrets: Array<string | undefined> = [],
) {
  const requetes: Array<{ system: string; user: string; outils?: unknown }> = [];
  const appel: AppelModele = async (r) => {
    const i = requetes.length;
    requetes.push({ system: r.system, user: r.user, outils: r.outils });
    const rep = reponses[Math.min(i, reponses.length - 1)]!;
    const arret = arrets[Math.min(i, arrets.length - 1)];
    return {
      texte: typeof rep === "string" ? rep : JSON.stringify(rep),
      coutUsd: 0.1,
      sources,
      ...(arret !== undefined ? { arret } : {}),
    };
  };
  return { appel, requetes };
}

describe("C37b (1a) : intention « informationnelle » (synonymes français/anglais)", () => {
  it.each([
    "informationnelle",
    "Informationnelle",
    "informationnel",
    "information",
    "INFORMATIONAL",
  ])("« %s » est normalisée : brief prêt, un seul appel, jamais un abandon", async (v) => {
    const { appel, requetes } = faux([bon({ intention: v })]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(1);
    expect(r.verdict).toBe("brief_pret");
  });

  it("une valeur inconnue (« bizarre ») n'est PAS devinée : une seule correction, puis refus lisible", async () => {
    const { appel, requetes } = faux([bon({ intention: "bizarre" })]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2); // 1re réponse + UNE correction bornée
    expect(r.verdict).toBe("illisible");
  });
});

describe("C37b (1b) : pas_d_angle « Aucun angle que les concurrents ne disent pas. »", () => {
  const pasAngle = {
    verdict: "pas_d_angle",
    raison: "Aucun angle que les concurrents ne disent pas.",
  };

  it("titre du plan avec pages lues : UNE relance bornée avec consigne d'angle, sans outil web", async () => {
    const { appel, requetes } = faux([pasAngle, bon()]);
    const r = await strategeBrief(entreePlan(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2);
    expect(requetes[1]!.outils).toBeUndefined();
    expect(requetes[1]!.system).toMatch(/RELANCE/);
    expect(requetes[1]!.system).toMatch(/angle/i);
    expect(r.verdict).toBe("brief_pret");
  });

  it("toujours rien après la relance : refus pas_d_angle visible (jamais silencieux), diagnostic de la relance, pas de 2e relance", async () => {
    // Comportement documenté : le stratège n'a pas de verdict « a_relire » ; le refus reste inscrit
    // dans contenu_refus (code pas_d_angle) pour décision humaine, avec le diagnostic de la relance.
    const { appel, requetes } = faux([pasAngle]);
    const r = await strategeBrief(entreePlan(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2);
    expect(r).toMatchObject({ verdict: "pas_d_angle", codeRefus: "pas_d_angle" });
    if (r.verdict === "pas_d_angle") expect(r.diagnostic).toContain("relance ciblée");
  });
});

describe("C37b (1c) : 3e refus réel, pas_de_matiere au 1er passage", () => {
  // EXTRAIT RÉEL TRONQUÉ (2 000 caractères) : début de la réponse du stratège, copié de contenu_refus ;
  // la fin du JSON est COMPLÉTÉE de façon plausible. Erreurs de schéma d'origine (1re lecture) :
  //   lecteur.metier Required ; lecteur Unrecognized key(s) 'secteur', 'description' ;
  //   angleUnique > 500 ; pagesLues > 5 ; planHn.0/1/2/4.blocAttendu > 100 ; faqPrevue.0/.1 string.
  const angleReel =
    "Les pages lues donnent toutes la formule (charges fixes / taux de marge sur coûts variables), mais au moins une page en ligne en donne une version fausse : elle additionne charges fixes et variables. Ces pages oublient aussi deux étapes dont dépend le résultat dans une TPE française. La première consiste à intégrer la rémunération du dirigeant (et ses cotisations de non-salarié) dans les charges fixes. La seconde consiste à convertir le seuil en date (le point mort), selon la saisonnalité réelle plutôt qu'au prorata sur 360 jours. L'article déroule un exemple type chiffré et étiqueté comme tel. Il compare le seuil calculé avec et sans la rémunération du dirigeant, puis montre comment une simulation (hausse de prix, embauche) déplace le point mort. Ce sont des scénarios que l'on compare avant de décider, et c'est le dirigeant qui fixe les hypothèses et tranche.";
  const blocLong =
    "tableau comparatif détaillé des charges fixes, des charges variables et du taux de marge sur coûts variables par mois";
  const fautive = (lecteur: Record<string, unknown>, faq: unknown[] = ["0", "1"]) =>
    bon({
      lecteur,
      angleUnique: angleReel,
      // 6 pages lues (> 5) : la 6e est en trop.
      pagesLues: [
        ...sources,
        { url: "https://d.fr/4" },
        { url: "https://e.fr/5" },
        { url: "https://f.fr/6" },
      ].map((p) => ({
        url: p.url,
        format: "analyse",
      })),
      planHn: [
        {
          type: "informatif",
          intitule: "Quelle est la formule du seuil de rentabilité ?",
          question: 0,
          blocAttendu: blocLong,
        },
        {
          type: "informatif",
          intitule: "Comment intégrer la rémunération du dirigeant ?",
          question: 1,
          blocAttendu: blocLong,
        },
        {
          type: "informatif",
          intitule: "Comment convertir le seuil en date ?",
          question: 2,
          blocAttendu: blocLong,
        },
        {
          type: "informatif",
          intitule: "Que change une hausse de prix ?",
          question: null,
          blocAttendu: null,
        },
        {
          type: "informatif",
          intitule: "Que change une embauche ?",
          question: null,
          blocAttendu: blocLong,
        },
      ],
      faqPrevue: faq,
    });
  const reelle = {
    profil: "tpe",
    secteur: "commerce de détail et artisanat (boutique, atelier avec vente directe)",
    description:
      "Le dirigeant d'une TPE qui veut savoir à partir de quel chiffre d'affaires il cesse de perdre de l'argent.",
  };

  it("le rejeu complet : clés en trop ignorées, textes coupés, listes coupées, faqPrevue convertie : brief prêt, UN seul appel", async () => {
    const { appel, requetes } = faux([fautive(reelle)]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(1);
    expect(r.verdict).toBe("brief_pret");
    if (r.verdict !== "brief_pret") return;
    const s = r.structure;
    expect(s.lecteur.metier).toBe(reelle.secteur); // clés en trop ignorées, secteur devient le métier
    expect(s.angleUnique.length).toBeLessThanOrEqual(500);
    expect(s.pagesLues.length).toBeLessThanOrEqual(5);
    for (const p of s.planHn) expect((p.blocAttendu ?? "").length).toBeLessThanOrEqual(100);
    expect([...s.faqPrevue]).toEqual([0, 1]); // « 0 », « 1 » écrits en texte : convertis en nombres
  });

  it("faqPrevue écrite en QUESTIONS : convertie si elle correspond, ignorée (notée) sinon, jamais un abandon", async () => {
    const { appel, requetes } = faux([
      fautive(reelle, [
        "Comment intégrer la rémunération du dirigeant ?",
        "Question qui n'existe pas dans le brief",
      ]),
    ]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(1);
    expect(r.verdict).toBe("brief_pret");
    if (r.verdict === "brief_pret") expect([...r.structure.faqPrevue]).toEqual([1]);
  });

  it("champ obligatoire ABSENT (lecteur.metier, sans secteur ni description) : UNE relance avec la liste exacte des erreurs", async () => {
    const { appel, requetes } = faux([fautive({ profil: "tpe" }), bon()]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2);
    expect(requetes[1]!.user).toContain("lecteur.metier Required");
    expect(r.verdict).toBe("brief_pret");
  });

  it("le champ absent n'est toujours pas fourni après la relance : refus lisible, jamais une 2e relance", async () => {
    const { appel, requetes } = faux([fautive({ profil: "tpe" })]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2);
    expect(r.verdict).toBe("illisible");
    if (r.verdict === "illisible") expect(r.diagnostic).toContain("lecteur.metier Required");
  });

  it("texte encore trop long dans un champ jamais coupé par le code : la relance cite la limite chiffrée", async () => {
    // `url` n'est jamais coupée (changerait le fond) : le schéma la refuse, la relance donne la limite.
    const trop = bon({
      pagesLues: [{ url: `https://a.fr/${"x".repeat(1100)}`, format: "analyse" }],
    });
    const { appel, requetes } = faux([trop, bon()]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2);
    expect(requetes[1]!.user).toMatch(/at most 1000 character/);
    expect(r.verdict).toBe("brief_pret");
  });
});

describe("C37b : JSON TRONQUÉ (stop_reason max_tokens ou accolade jamais fermée)", () => {
  const complet = JSON.stringify(bon());
  const coupe = complet.slice(0, 600); // accolade jamais fermée

  it("max_tokens : UNE relance bornée demandant une réponse plus courte et complète, puis brief prêt", async () => {
    const { appel, requetes } = faux([coupe, bon()], ["max_tokens", "end_turn"]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2);
    expect(requetes[1]!.system).toMatch(/COUPÉE/);
    expect(requetes[1]!.system).toMatch(/PLUS COURTE/);
    expect(r.verdict).toBe("brief_pret");
  });

  it("accolade non fermée sans stop_reason : même relance unique", async () => {
    const { appel, requetes } = faux([coupe, bon()]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2);
    expect(r.verdict).toBe("brief_pret");
  });

  it("toujours tronquée après la relance : refus lisible avec le stop_reason, JAMAIS une 3e tentative", async () => {
    const { appel, requetes } = faux([coupe], ["max_tokens"]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2);
    expect(r.verdict).toBe("illisible");
    if (r.verdict === "illisible") expect(r.diagnostic).toContain("max_tokens");
  });

  it("le verdict lu dans la réponse COUPÉE ne peut pas être changé par la relance", async () => {
    const coupeAbandon = `{"verdict": "pas_d_angle", "raison": "Aucun angle que`;
    const { appel } = faux([coupeAbandon, bon()], ["max_tokens"]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(r.verdict).toBe("illisible");
    if (r.verdict === "illisible") expect(r.raison).toMatch(/illisible/i);
  });

  it("C37c : un objet COMPLET mais hors schéma n'est pas « tronqué » : correction normale, sans « PLUS COURTE »", async () => {
    const horsSchema = { ...bon(), intention: "bizarre" };
    const { appel, requetes } = faux([horsSchema, bon()], ["max_tokens", "end_turn"]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(2);
    expect(requetes[1]!.system).not.toMatch(/PLUS COURTE/);
    expect(r.verdict).toBe("brief_pret");
  });

  it("aucune accolade du tout (réponse vide ou prose) : rien à réparer, pas de relance payée", async () => {
    const { appel, requetes } = faux(["Je ne peux pas répondre."]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(requetes).toHaveLength(1);
    expect(r.verdict).toBe("illisible");
  });

  it("lireJsonAvecUneCorrection : la relance garde le même plafond de sortie que l'appel d'origine", async () => {
    const vus: number[] = [];
    const appel: AppelModele = async (r) => {
      vus.push(r.maxTokens ?? -1);
      return { texte: JSON.stringify(bon()), coutUsd: 0.1, sources };
    };
    const lu = await lireJsonAvecUneCorrection(
      appel,
      new CompteurCout(),
      "strateg",
      { texte: coupe, coutUsd: 0.1, arret: "max_tokens" },
      schemaSortieStrateg,
      7777,
    );
    expect(lu.ok).toBe(true);
    expect(vus).toEqual([7777]);
  });
});

describe("C37b (4) : un échec de schéma n'est plus aveugle (preuve du refus)", () => {
  it("la réponse brute est gardée jusqu'à 8 000 caractères, secrets masqués, avec l'erreur de schéma", async () => {
    const secret = "sk-ant-api03-ABCDEFGHIJKLMNOP";
    const long = `{"verdict":"brief","intention":"inconnue-xyz","angleUnique":"${secret} ${"a".repeat(9000)}"}`;
    const { appel } = faux([long]);
    const r = await strategeBrief(entree(), appel, new CompteurCout());
    expect(r.verdict).toBe("illisible");
    if (r.verdict !== "illisible") return;
    const d = r.diagnostic!;
    expect(EXTRAIT_BRUT_MAX).toBe(8000);
    expect(d).toContain("erreur de schéma (1re lecture) : JSON hors schéma");
    expect(d).not.toContain(secret);
    const extrait = d.split("caractères au plus) :\n")[1]!;
    expect(extrait.length).toBe(8000);
  });
});
