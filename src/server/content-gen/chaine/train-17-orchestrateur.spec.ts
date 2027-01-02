/** Train 17 C, de bout en bout : une section vidée par la réparation ne reste pas sans réponse. */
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
import {
  analyserArticle,
  redigerArticle,
  reecrireSections,
  type ArticleRedige,
  type EntreeRedaction,
} from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import { CRITERES_BLOQUANTS } from "./codes-refus";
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
    t === Q
      ? `<h2>${t}</h2><p>Le dirigeant valide chaque hypothèse avant de décider. Cela représente 58 % des dossiers.</p>`
      : `<h2>${t}</h2><p>${pleine}</p>`,
  ).join(""),
  faq: [],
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
    maintenant: () => new Date("2026-12-26T00:00:00Z"),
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

describe("section vidée par la réparation mécanique", () => {
  it("est retirée avant la porte, et le retrait est journalisé", async () => {
    const analyse = (a: ArticleRedige) =>
      analyserArticle(
        {
          brief,
          structure,
          faits,
          maintenant: new Date("2026-12-26T00:00:00Z"),
        } as unknown as EntreeRedaction,
        a,
      );
    const jet = { verdict: "redige", article: article(), problemes: analyse(article()) } as never;
    vi.mocked(redigerArticle).mockResolvedValue(jet);
    vi.mocked(reecrireSections).mockResolvedValue(jet);
    const { p, journal } = ports();
    const jugees: string[] = [];
    await lancerContenu(besoin, {
      ...p,
      appelerPorte: async (e) => {
        jugees.push(e.corps);
        return porteOk;
      },
    });
    expect(jugees.at(-1)).toContain("Quand compter ?");
    expect(jugees.at(-1)).not.toContain(Q);
    expect(journal.join("\n")).toContain("question sans réponse retirée");
  });

  it("une réponse courte d'origine survit quand la phrase est retirée AILLEURS", async () => {
    const COURTE = "Le lendemain de l'échéance, puis chaque semaine.";
    const SEULE = "Le dirigeant valide chaque hypothèse avant de décider.";
    const texte = (): ArticleRedige => ({
      ...article(),
      bodyHtml: TITRES.map((t) => {
        if (t === "Quand compter ?") return `<h2>${t}</h2><p>${COURTE}</p>`;
        // Réponse faible, mais écrite ainsi dès l'origine : la réparation n'y a rien pris.
        if (t === Q) return `<h2>${t}</h2><p>${SEULE}</p>`;
        return t === "Qui regarde ?"
          ? `<h2>${t}</h2><p>${pleine} Cela représente 58 % des dossiers.</p>`
          : `<h2>${t}</h2><p>${pleine}</p>`;
      }).join(""),
    });
    const problemes = analyserArticle(
      {
        brief,
        structure,
        faits,
        maintenant: new Date("2026-12-26T00:00:00Z"),
      } as unknown as EntreeRedaction,
      texte(),
    );
    const jet = { verdict: "redige", article: texte(), problemes } as never;
    vi.mocked(redigerArticle).mockResolvedValue(jet);
    vi.mocked(reecrireSections).mockResolvedValue(jet);
    const { p, journal } = ports();
    const jugees: string[] = [];
    await lancerContenu(besoin, {
      ...p,
      appelerPorte: async (e) => {
        jugees.push(e.corps);
        return porteOk;
      },
    });
    expect(journal.join("\n")).toContain("phrase retirée");
    expect(jugees.at(-1)).not.toContain("58 %");
    expect(jugees.at(-1)).toContain(COURTE);
    expect(jugees.at(-1)).toContain(SEULE);
    expect(journal.join("\n")).not.toContain("question sans réponse");
  });
});

describe("sources : le manque se dit au dépôt, pas à l'approbation", () => {
  const URL_LOI = "https://www.legifrance.gouv.fr/loi";
  const PROUVEE = "Le délai maximal de paiement se compte à partir de la facture.";
  const dossier = [
    faits[0]!,
    { ...faits[0]!, url: URL_LOI, editeur: "Légifrance" },
    { ...faits[0]!, url: "https://www.cnil.fr/page", editeur: "Cnil" },
  ];
  const lancer = async (tableau: unknown[]) => {
    const texte: ArticleRedige = {
      ...article(),
      bodyHtml: TITRES.map((t, i) =>
        i === 0
          ? `<h2>${t}</h2><p>${pleine} ${PROUVEE} Voir <a href="${URL_FAIT}">la page</a>.</p>`
          : `<h2>${t}</h2><p>${pleine}</p>`,
      ).join(""),
    };
    vi.mocked(collecterFaits).mockResolvedValue({
      verdict: "dossier_complet",
      faits: dossier,
      ecartes: [],
      raison: null,
    } as never);
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article: texte,
      problemes: [],
    } as never);
    vi.mocked(verifierFaits).mockResolvedValue({
      verdict: "verifie",
      tableau,
      corrections: [],
      liensMorts: [],
      codeRefus: null,
    } as never);
    const memoriserArticle = vi.fn(async () => undefined);
    const issue = await lancerContenu(besoin, { ...ports().p, memoriserArticle });
    if (issue.issue !== "a_relire") throw new Error(issue.issue);
    return { contenu: issue.contenu, memoriserArticle };
  };

  it("une seule source liée sur trois : doute clair, relecture obligatoire", async () => {
    const { contenu } = await lancer([]);
    const d = contenu.correctionsARelire?.find((c) => c.probleme === "sources_insuffisantes");
    expect(d).toMatchObject({ nature: "doute", critere: "B11" });
    expect(d?.motif).toContain("1 sur 2");
    expect(contenu.relectureObligatoire).toBe(true);
    expect(contenu.sansReserve).toBeUndefined();
  });

  it("une phrase gardée prouvée par une deuxième source : plus de doute, et la preuve survit à une reprise", async () => {
    const { contenu, memoriserArticle } = await lancer([
      { affirmation: PROUVEE, section: 0, verdict: "confirme", sourceUrl: URL_LOI, motif: null },
    ]);
    expect(contenu.sourcesProuvees).toEqual([URL_LOI]);
    expect(
      contenu.correctionsARelire?.some((c) => c.probleme === "sources_insuffisantes") ?? false,
    ).toBe(false);
    expect((memoriserArticle.mock.calls[0] as unknown[])[5]).toEqual([
      { phrase: PROUVEE, url: URL_LOI },
    ]);
  });
});
