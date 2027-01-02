/**
 * Train 14, changement 1 : ne plus fabriquer le défaut en amont (sans appel de modèle réel).
 * Textes inventés.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CompteurCout,
  REGLES_MARQUE_PROMPT,
  type AppelModele,
  type SourceLue,
} from "./roles/commun";
import type { FaitSource } from "./roles/collecteur-faits";
import { lirePhrases, sansNumeroDActeProuve } from "./roles/lecture-verification";
import { PROMPT_REDACTEUR_SYSTEME } from "./roles/redacteur";
import { strategeBrief, type EntreeStrateg } from "./roles/strateg-brief";
import { verifierFaits, type EntreeVerification } from "./roles/verificateur-faits";
import { verifierPhrasesCiblees } from "./roles/verification-ciblee";

const ACTE = "https://eur-lex.europa.eu/eli/reg/2026/1744/oj";
const EXTRAIT =
  "Les déployeurs prennent des mesures pour favoriser la maîtrise de l'IA par leur personnel.";
const fait = (o: Partial<FaitSource> = {}): FaitSource => ({
  enonce: "Les entreprises favorisent la maîtrise de l'IA par leur personnel.",
  valeur: "",
  extrait: EXTRAIT,
  url: ACTE,
  editeur: "Journal officiel",
  datePublication: "2026-07-24",
  confiance: "haute",
  texteReference: true,
  ...o,
});

const verifier = (
  phrase: string,
  o: { statut?: number; faits?: FaitSource[]; lien?: string } = {},
) => {
  const lien = o.lien ?? ACTE;
  const faits = o.faits ?? [fait()];
  const entree: EntreeVerification = {
    directAnswer: "Une réponse courte sans rien à vérifier ici.",
    bodyHtml: `<h2>Que faire ?</h2><p>${phrase} <a href="${lien}">Le texte</a>.</p>`,
    faq: [],
    faits,
    testerLien: async (url) => ({ statut: o.statut ?? 200, urlFinale: url }),
    accepterLiensNonTestables: true,
  };
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({
      affirmations: [
        {
          affirmation: phrase,
          section: 0,
          verdict: "confirme",
          sourceUrl: ACTE,
          extrait: EXTRAIT,
        },
      ],
    }),
    coutUsd: 0.01,
  });
  return verifierFaits(entree, appel, new CompteurCout());
};

const motifs = (r: Awaited<ReturnType<typeof verifier>>) =>
  r.verdict === "illisible"
    ? ["illisible"]
    : r.corrections.map((c) => (c.verification as { motif: string }).motif);
const notes = (r: Awaited<ReturnType<typeof verifier>>) =>
  r.verdict === "illisible" ? [] : (r.avertissements ?? []).map((c) => c.probleme);

const PHRASE_SIMPLE = "Les déployeurs favorisent la maîtrise de l'IA par leur personnel.";

describe("a. 202 : site vivant qui refuse les robots, au dossier seulement", () => {
  it("202 sur une adresse du dossier : note « à ouvrir à la main », pas de lien mort", async () => {
    const r = await verifier(PHRASE_SIMPLE, { statut: 202 });
    expect(motifs(r)).toEqual([]);
    expect(notes(r)).toContain("lien_non_testable");
  });
  it("202 hors dossier : lien mort", async () => {
    const r = await verifier(PHRASE_SIMPLE, { statut: 202, lien: "https://exemple.fr/ailleurs" });
    expect(motifs(r)).toContain("non_testable_hors_dossier");
  });
  it("404 au dossier : lien mort", async () => {
    const r = await verifier(PHRASE_SIMPLE, { statut: 404 });
    expect(motifs(r)).toContain("statut_http");
  });
});

describe("b. numéro d'un acte prouvé par son adresse officielle", () => {
  const phrase = (n: string) =>
    `Le règlement (UE) ${n} demande aux déployeurs de favoriser la maîtrise de l'IA.`;

  it("le numéro de l'adresse est admis", async () => {
    const r = await verifier(phrase("2026/1744"));
    expect(r.verdict).toBe("verifie");
  });
  it.each([
    ["autre numéro", phrase("2026/1745")],
    ["date", "Depuis le 3 décembre 2027, les déployeurs favorisent la maîtrise de l'IA."],
    ["autre année", "En 2029, les déployeurs favorisent la maîtrise de l'IA."],
    ["montant", "Les déployeurs paient 1744 € pour favoriser la maîtrise de l'IA."],
    ["numéro et montant", `${phrase("2026/1744").slice(0, -1)} pour 1744 €.`],
  ])("refusé : %s", async (_n, p) => {
    // Train 18 : sur une règle de droit, le refus dit qu'aucune source officielle ne la confirme.
    const regle = p.startsWith("Le règlement (UE)");
    expect(motifs(await verifier(p))).toEqual([
      regle ? "regle_non_confirmee" : "extrait_introuvable",
    ]);
  });
  it("sans texte de référence à cette adresse, ou hors de l'adresse officielle : rien n'est prouvé", () => {
    const p = "Règlement (UE) 2026/1744.";
    expect(sansNumeroDActeProuve(p, [fait()], [ACTE])).not.toContain("1744");
    expect(sansNumeroDActeProuve(p, [fait({ texteReference: false })], [ACTE])).toBe(p);
    const copie = "https://exemple.fr/eli/reg/2026/1744/oj";
    expect(sansNumeroDActeProuve(p, [fait({ url: copie })], [copie])).toBe(p);
  });

  it("vérification ciblée : même règle", async () => {
    const juger = async (p: string) => {
      const appel: AppelModele = async () => ({
        texte: JSON.stringify({
          phrases: [{ phrase: p, verdict: "confirme", sourceUrl: ACTE, extrait: EXTRAIT }],
        }),
        coutUsd: 0.01,
      });
      return verifierPhrasesCiblees(
        { directAnswer: "", bodyHtml: `<p>${p}</p>`, faq: [], faits: [fait()] },
        [{ phrase: p, section: "global" }],
        appel,
        new CompteurCout(),
      );
    };
    const court = (n: string) =>
      `Règlement (UE) ${n} : les déployeurs prennent des mesures pour favoriser la maîtrise de l'IA par leur personnel.`;
    expect((await juger(court("2026/1744"))).validees).toHaveLength(1);
    expect((await juger(court("2026/1745"))).validees).toEqual([]);
  });
});

describe("d. un tableau ne se colle pas au paragraphe suivant", () => {
  const lire = (apres: string) =>
    lirePhrases({
      directAnswer: "",
      bodyHtml: `<h2>Qui fait quoi ?</h2><table><tr><td>Fiche</td><td>Photo</td></tr></table><p>${apres}</p>`,
      faq: [],
      faits: [],
    }).verifiables.map((p) => p.texte);

  it("la phrase qui suit le tableau est reconnue seule", () => {
    const p = "Le règlement (UE) 2026/1744 est en vigueur.";
    expect(lire(p)).toEqual([p]);
  });
  it("une phrase fausse après un tableau est toujours vue", () => {
    const p = "Les ateliers gagnent 40 % de marge.";
    expect(lire(p)).toEqual([p]);
  });
});

describe("e. arrondi de l'exemple chiffré", () => {
  it("au-dessus pour produire ou acheter, au-dessous pour gagner", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(
      "au-dessus pour ce qu'il faut produire ou acheter, au-dessous pour ce qu'on gagne",
    );
  });
});

// ── c. FAQ du brief ─────────────────────────────────────────────────────────────────────────────

const texte = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(" ");
const PAGES: SourceLue[] = [1, 2, 3].map((i) => ({
  url: `https://p${i}.fr/a`,
  titre: `P${i}`,
  texte: texte(1200 + i),
}));
const PRINCIPALE = "Comment suivre les défauts de pièces plastiques dans un atelier ?";
const OPCO = "La formation au suivi des défauts de pièces est-elle finançable par un OPCO ?";
const CHIFFRE = "Combien de pièces conformes en plus par 1 000 cycles sur notre moule ?";
const SAINES = [
  "Peut-on confier les plans des clients à un assistant pour les pièces ?",
  "Quels défauts de pièces une caméra peut-elle repérer dans un atelier ?",
  "Que faut-il mesurer sur la presse et le moule de l'atelier ?",
];
const FAIT_OPCO = "Quelles règles de prise en charge OPCO s'appliquent à la formation ?";
const FAIT_SAIN = "Que demande la norme ISO 9001 pour traiter une non-conformité ?";

const q = (question: string) => ({
  question,
  origine: "search-console" as const,
  reference: "requête",
});
const brief = async (questions: string[], faqPrevue: number[]) => {
  const toutes = [PRINCIPALE, ...questions];
  const entree: EntreeStrateg = {
    besoin: { question: PRINCIPALE, origine: "plan-editorial", reference: "plan 1" },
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
    motCle: "suivre les défauts de pièces",
    h1: PRINCIPALE,
    lecteur: { profil: "pme", metier: "dirigeant d'un atelier de plasturgie" },
    angleUnique: "Relier le défaut au moule et au lot, ce que les pages lues ne disent pas.",
    lacunesConcurrents: ["aucune ne relie au moule"],
    pagesLues: PAGES.map((p) => ({ url: p.url, format: "analyse" })),
    questions: toutes.map((question, i) => ({ ...q(question), principale: i === 0 })),
    faitsACollecter: [FAIT_SAIN, FAIT_OPCO],
    planHn: [
      "Quels défauts noter en premier ?",
      "Comment relier un défaut au moule ?",
      "Qui valide la correction dans l'atelier ?",
      "Comment former l'équipe au suivi ?",
    ].map((intitule) => ({ type: "informatif", intitule, question: null, blocAttendu: "liste" })),
    faqPrevue,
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
  const r = await strategeBrief(
    entree,
    async () => ({ texte: JSON.stringify(sortie), coutUsd: 0.1, sources: PAGES }),
    new CompteurCout(),
  );
  if (r.verdict !== "brief_pret") throw new Error(JSON.stringify(r));
  return {
    faq: r.structure.faqPrevue.map((i) => r.brief.questions[i]!.question),
    faits: r.structure.faitsACollecter,
  };
};

describe("c. la FAQ du brief sans financement public ni chiffre notable", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("trois questions restent, sans OPCO ni « 1 000 », et le fait OPCO n'est pas collecté", async () => {
    const r = await brief([...SAINES, OPCO, CHIFFRE], [1, 2, 3, 4, 5]);
    expect(r.faq).toEqual(SAINES);
    expect(r.faits).toContain(FAIT_SAIN);
    expect(r.faits.join(" ")).not.toContain("OPCO");
  });

  it("jamais reprise par le repli, même sous le minimum de 3", async () => {
    const r = await brief([SAINES[0]!, OPCO, CHIFFRE], [1, 2, 3]);
    expect(r.faq).toEqual([SAINES[0]]);
  });

  it("divulgation autorisée : la question OPCO est permise, comme à la porte", async () => {
    vi.stubEnv("OF_PUBLIC_DISCLOSURE_ENABLED", "true");
    const r = await brief([...SAINES.slice(0, 2), OPCO], [1, 2, 3]);
    expect(r.faq).toContain(OPCO);
    expect(r.faits).toContain(FAIT_OPCO);
  });

  it("les règles de marque des rôles portent l'interdit", () => {
    expect(REGLES_MARQUE_PROMPT).toContain("OPCO");
  });
});
