/** Train 18, de bout en bout : règle de droit, contradiction, annonce, FAQ, reprise. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", async (original) => ({
  ...(await original<object>()),
  strategeBrief: vi.fn(),
}));
vi.mock("./roles/collecteur-faits", async (original) => ({
  ...(await original<object>()),
  collecterFaits: vi.fn(),
}));
vi.mock("./roles/redacteur", async (original) => ({
  ...(await original<object>()),
  redigerArticle: vi.fn(),
  reecrireSections: vi.fn(),
}));
vi.mock("./roles/expert-critique", async (original) => ({
  ...(await original<object>()),
  critiquerArticle: vi.fn(),
}));
vi.mock("./roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  type Besoin,
  type LigneRefusChaine,
  type PortsChaine,
} from "./orchestrateur";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections, type ArticleRedige } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import { CONSEIL_DE_VERIFICATION } from "../fact-check/regles-en-vigueur";
import type { ResultatAppelPorte } from "./contrat-porte";

const URL_FAIT = "https://www.insee.fr/fr/statistiques/1";
const faits = [
  {
    enonce: "Des entreprises utilisent un outil.",
    url: URL_FAIT,
    editeur: "Insee",
    datePublication: "2026-03-01",
    extrait: "37 % des entreprises utilisent un outil.",
    valeur: "37 %",
  },
];
const TVA = "Si la TVA due sur l'année est inférieure à 4 000 €, le paiement est trimestriel.";
const Q = "Faut-il recalculer son seuil chaque année ?";
const TITRES = ["Quoi noter ?", "Qui regarde ?", Q, "Quand compter ?", "Comment décider ?"];
const structure = {
  h1: "Comment suivre son seuil au bureau ?",
  lecteur: { profil: "pme", metier: "services" },
  faitsACollecter: ["q"],
  planHn: TITRES.map((intitule) => ({ type: "reponse", intitule })),
  gabaritCible: "analyse",
  liensInternes: ["/fr/audit"],
  fourchetteMots: { min: 10, max: 2000 },
  faqPrevue: [],
  angleUnique: "a",
};
const brief = { motCle: "suivre son seuil", intention: "information", questions: [] };
const pleine =
  "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher. Elle répond plus vite à ses clients.";
const article = (): ArticleRedige => ({
  directAnswer: pleine,
  bodyHtml: TITRES.map((t) =>
    t === Q ? `<h2>${t}</h2><p>${pleine} ${TVA}</p>` : `<h2>${t}</h2><p>${pleine}</p>`,
  ).join(""),
  faq: [{ question: "Quand payer ?", answer: `${pleine} ${TVA}` }],
  h1DansSortieBrute: false,
});

const porteOk: ResultatAppelPorte = {
  etat: "ok",
  sortie: {
    versionPorte: "v1",
    verdict: "publiable",
    note: 90,
    criteres: CRITERES_BLOQUANTS.map((id) => ({ id, etat: "ok", preuve: "", raison: "" }) as never),
  },
};

function ports() {
  const journal: string[] = [];
  const refus: LigneRefusChaine[] = [];
  const appel = vi.fn();
  const p: PortsChaine = {
    appel,
    maintenant: () => new Date("2027-01-02T00:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte: async () => porteOk,
    enregistrerRefus: async (l) => void refus.push(l),
    journaliser: async (e) => void journal.push(e.detail ?? e.etat),
    deposerEnRelecture: async () => undefined,
  };
  return { p, journal, refus, appel };
}

const besoin = { contenuId: "c1", sujetSensible: false, strateg: {} } as unknown as Besoin;

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"]) {
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  }
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief,
    structure,
    relectureHumaineObligatoire: false,
  } as never);
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_complet",
    faits,
    ecartes: [],
    raison: null,
  } as never);
  vi.mocked(critiquerArticle).mockResolvedValue({
    verdict: "ok",
    notes: {},
    corrections: [],
    codeRefus: null,
  } as never);
  vi.mocked(verifierFaits).mockResolvedValue({
    verdict: "verifie",
    tableau: [],
    corrections: [],
    liensMorts: [],
    codeRefus: null,
  } as never);
  vi.mocked(editerForme).mockImplementation(
    async (e) =>
      ({
        verdict: "inchange",
        article: e.article,
        motifRejet: null,
        renvoiR4: [],
        problemesResiduels: [],
        avertissements: [],
      }) as never,
  );
});
afterEach(() => vi.unstubAllEnvs());

const refus = (section: number | "faq") => ({
  section,
  probleme: `affirmation non confirmée : « ${TVA} »`,
  attendu: "Règle de droit sans source officielle",
  verification: { affirmation: TVA, motif: "regle_non_confirmee" },
});
const jet = (a: ArticleRedige, o: object = {}) =>
  ({ verdict: "redige", article: a, problemes: [], ...o }) as never;
async function lancer(extra: Partial<PortsChaine> = {}) {
  const x = ports();
  const jugees: string[] = [];
  const r = await lancerContenu(besoin, {
    ...x.p,
    ...extra,
    appelerPorte: async (e) => {
      jugees.push(e.corps);
      return porteOk;
    },
  });
  if (r.issue !== "a_relire") throw new Error(JSON.stringify(r));
  return { ...x, corps: jugees.at(-1)!, contenu: r.contenu, lu: x.journal.join("\n") };
}

describe("train 18 dans l'orchestrateur", () => {
  it("règle non confirmée seule : elle sort du corps et de la FAQ, sans réécriture payée", async () => {
    vi.mocked(redigerArticle).mockResolvedValue(jet(article()));
    vi.mocked(verifierFaits).mockResolvedValue({
      verdict: "a_corriger",
      tableau: [],
      corrections: [refus(2), refus("faq")],
      liensMorts: [],
      codeRefus: "chiffre_retire",
    } as never);
    const { corps, contenu } = await lancer();
    expect(corps).not.toContain("4 000");
    expect(corps).toContain("Quand payer ?");
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(critiquerArticle).toHaveBeenCalledTimes(1);
    expect(verifierFaits).toHaveBeenCalledTimes(1);
    expect(vi.mocked(verifierFaits).mock.calls[0]![0].maintenant).toBeInstanceOf(Date);
    // Une phrase retirée impose toujours la relecture humaine.
    expect(contenu.relectureObligatoire).toBe(true);
  });

  it("contradiction interne : un doute, donc une relecture humaine", async () => {
    vi.mocked(redigerArticle).mockResolvedValue(jet(article()));
    vi.mocked(verifierFaits).mockResolvedValue({
      verdict: "verifie",
      tableau: [],
      corrections: [],
      liensMorts: [],
      codeRefus: null,
      avertissements: [
        {
          section: 0,
          probleme: "contradiction_interne : deux passages se contredisent",
          attendu: "À trancher",
          verification: {
            motif: "contradiction_interne",
            affirmation: "Elle répond plus vite à ses clients.",
            autrePassage: TVA,
          },
        },
      ],
    } as never);
    const { contenu } = await lancer();
    expect(contenu.relectureObligatoire).toBe(true);
    expect(contenu.correctionsARelire).toContainEqual(
      expect.objectContaining({
        nature: "doute",
        probleme: expect.stringContaining("contradiction_interne"),
      }),
    );
  });

  it("annonce : signalée comme un point à lire, le texte n'est jamais corrigé (D3)", async () => {
    const a = article();
    vi.mocked(redigerArticle).mockResolvedValue(
      jet({
        ...a,
        bodyHtml: a.bodyHtml.replace(
          "<h2>Quoi noter ?</h2>",
          "<h2>Quoi noter ?</h2><p>Voici trois points :</p><ul><li>Un</li><li>Deux</li></ul>",
        ),
      }),
    );
    const { corps, contenu } = await lancer();
    expect(corps).toContain("Voici trois points :");
    const avis = contenu.correctionsARelire?.find((c) => c.probleme === "annonce_non_tenue");
    expect(avis?.attendu).toContain("Annonce 3 éléments");
    // Une note, pas un doute.
    expect(avis?.nature).toBeUndefined();
  });

  it("FAQ vide alors que le brief en prévoit trois : complétée avant la critique", async () => {
    const questions = [
      "Qui relit la facture ?",
      "Quel écart regarder ?",
      "Où ranger les relevés ?",
    ];
    vi.mocked(strategeBrief).mockResolvedValue({
      verdict: "brief_pret",
      brief: { ...brief, questions: questions.map((question) => ({ question })) },
      structure: { ...structure, faqPrevue: [0, 1, 2] },
      relectureHumaineObligatoire: false,
    } as never);
    vi.mocked(redigerArticle).mockResolvedValue(
      jet({ ...article(), faq: [] }, { bilanFaq: { prevues: 3, rendues: 0, reconnues: 0 } }),
    );
    const appel = vi.fn(async () => ({
      texte: JSON.stringify({
        faq: questions.map((question) => ({ question, answer: `${pleine} ${pleine}` })),
      }),
      coutUsd: 0.05,
    }));
    const { corps, lu } = await lancer({ appel });
    expect(appel).toHaveBeenCalledTimes(1);
    for (const q of questions) expect(corps).toContain(q);
    expect(lu).toContain("FAQ complétée");
  });

  it("appel de FAQ en panne : l'article continue, l'absence est notée", async () => {
    vi.mocked(redigerArticle).mockResolvedValue(
      jet({ ...article(), faq: [] }, { bilanFaq: { prevues: 3, rendues: 0, reconnues: 0 } }),
    );
    const { contenu, lu } = await lancer();
    expect(lu).toContain("FAQ non complétée");
    expect(contenu.correctionsARelire?.map((c) => c.probleme)).toContain("faq_absente");
  });

  it("dossier relu après le 1er janvier : la règle lue avant ne sert plus, le reste demeure", async () => {
    vi.mocked(redigerArticle).mockResolvedValue(jet(article()));
    const regle = {
      ...faits[0]!,
      enonce: TVA,
      extrait: TVA,
      url: "https://www.impots.gouv.fr/tva",
      lueLe: "2026-12-31",
    };
    await lancer({
      relireBrief: async () =>
        ({ verdict: "brief_pret", brief, structure, relectureHumaineObligatoire: false }) as never,
      relireFaits: async () => [...faits, regle] as never,
    });
    const transmis = vi.mocked(redigerArticle).mock.calls[0]![0].faits;
    expect(transmis.map((f) => f.url)).toEqual([URL_FAIT]);
  });

  it("article déjà écrit, repris après le 1er janvier : la règle sortie du dossier impose la relecture (D6)", async () => {
    const regle = {
      ...faits[0]!,
      enonce: TVA,
      extrait: TVA,
      url: "https://www.impots.gouv.fr/tva",
      lueLe: "2026-12-31",
    };
    const reprendre = (relus: unknown[]) =>
      lancer({
        relireBrief: async () =>
          ({
            verdict: "brief_pret",
            brief,
            structure,
            relectureHumaineObligatoire: false,
          }) as never,
        relireFaits: async () => relus as never,
        relireReprise: async () => ({ article: article(), reecritures: 0 }) as never,
      });
    const { contenu } = await reprendre([...faits, regle]);
    expect(redigerArticle).not.toHaveBeenCalled();
    expect(contenu.relectureObligatoire).toBe(true);
    const doutes = (contenu.correctionsARelire ?? []).filter((c) => c.nature === "doute");
    // La phrase exacte de l'article est nommée, dans le corps et dans la FAQ.
    expect(doutes.filter((c) => c.verification?.affirmation === TVA).map((c) => c.section)).toEqual(
      [2, "faq"],
    );
    // Aucune règle sortie : la reprise reste ce qu'elle était.
    const sans = (await reprendre([...faits])).contenu.correctionsARelire ?? [];
    expect(sans.filter((c) => c.verification?.affirmation === TVA)).toEqual([]);
  });

  it.each([
    [2, false],
    [3, true],
  ])("%i règles remplacées par le même conseil : doute = %s", async (n, attendu) => {
    const conseil = CONSEIL_DE_VERIFICATION.fiscal;
    const a = article();
    let reste = n;
    const bodyHtml = a.bodyHtml
      .replace(` ${TVA}`, "")
      .replace(/<\/p>/g, (x) => (reste-- > 0 ? ` ${conseil}</p>` : x));
    vi.mocked(redigerArticle).mockResolvedValue(
      jet({ ...a, bodyHtml, faq: [{ question: "Quand payer ?", answer: pleine }] }),
    );
    const { contenu } = await lancer();
    const doute = contenu.correctionsARelire?.find(
      (c) => c.probleme === "conseils_de_verification_repetes",
    );
    expect(doute?.nature === "doute").toBe(attendu);
    if (attendu) expect(contenu.relectureObligatoire).toBe(true);
  });
});
