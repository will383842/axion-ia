import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("./roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
vi.mock("./roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  lancerRelecture,
  type ArticleDepose,
  type Besoin,
  type PortsChaine,
} from "./orchestrateur";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import type { ResultatAppelPorte, ResultatCritere, SortiePorte } from "./contrat-porte";
import { CRITERES_BLOQUANTS } from "./codes-refus";

const article = {
  directAnswer: "Réponse sur kw.",
  bodyHtml: "<h2>kw ?</h2><p>x</p><ul><li>a</li></ul>",
  faq: [],
  h1DansSortieBrute: false,
};
const structure = {
  h1: "Titre",
  lecteur: { profil: "pme", metier: "services" },
  faitsACollecter: ["q"],
  planHn: [{ type: "reponse" }],
  gabaritCible: "guide",
};
const besoin = { contenuId: "c1", sujetSensible: false, strateg: {} } as unknown as Besoin;

function sortie(
  verdict: SortiePorte["verdict"],
  note: number,
  echecs: ResultatCritere[] = [],
): SortiePorte {
  const ids = new Set(echecs.map((e) => e.id));
  const criteres: ResultatCritere[] = [
    ...echecs,
    ...CRITERES_BLOQUANTS.filter((b) => !ids.has(b)).map(
      (id) => ({ id, etat: "ok", preuve: "", raison: "" }) as ResultatCritere,
    ),
  ];
  return { versionPorte: "v1", verdict, note, criteres };
}
const porteOk: ResultatAppelPorte = { etat: "ok", sortie: sortie("publiable", 90) };

function ports(porte: PortsChaine["appelerPorte"]) {
  const journal: string[] = [];
  const refus: Array<{ role: string; code: string }> = [];
  const deposes: unknown[] = [];
  const p: PortsChaine = {
    appel: vi.fn(),
    maintenant: () => new Date("2026-11-28T10:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte: porte,
    enregistrerRefus: async (l) => void refus.push({ role: l.role, code: l.code }),
    journaliser: async (e) => void journal.push(e.etat),
    deposerEnRelecture: async (c) => void deposes.push(c),
  };
  return { p, journal, refus, deposes };
}

function cheminNominal() {
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief: { motCle: "kw", intention: "information" },
    structure,
    relectureHumaineObligatoire: false,
  } as never);
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_complet",
    faits: [],
    ecartes: [],
    raison: null,
  } as never);
  vi.mocked(redigerArticle).mockResolvedValue({
    verdict: "redige",
    article,
    problemes: [],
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
  vi.mocked(editerForme).mockResolvedValue({
    verdict: "inchange",
    article,
    motifRejet: null,
    renvoiR4: [],
    problemesResiduels: [],
    avertissements: [],
  } as never);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"]) {
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  }
  cheminNominal();
});
afterEach(() => vi.unstubAllEnvs());

const depose: ArticleDepose = {
  contenuId: "d1",
  titre: "Comment choisir un outil d'IA ?",
  motCle: "kw",
  article: {
    directAnswer: "Choisir un outil d'IA se fait selon votre besoin réel.",
    bodyHtml:
      "<h2>Comment choisir un outil d'IA ?</h2><p>Environ 60 % des PME testent un outil. Voyez le budget.</p><ul><li>Budget</li></ul>",
    faq: [{ question: "Combien ?", answer: "Entre 20 et 50 euros par mois." }],
    h1DansSortieBrute: false,
  },
  sourcesDeclarees: [{ url: "https://www.insee.fr/etude", titre: "Étude INSEE" }],
  structure: { ...structure, intention: "informational", faitsACollecter: [] } as never,
  sujetSensible: false,
};

const forme = { section: 0, probleme: "trop vague", attendu: "précis" };
const grave = { section: 0, probleme: "chiffre_sans_source", attendu: "Retirer ou sourcer" };
const avecProblemes = (problemes: unknown[]) =>
  ({ verdict: "redige", article, problemes }) as never;
const verifGrave = {
  verdict: "a_corriger",
  tableau: [],
  corrections: [grave],
  liensMorts: [],
  codeRefus: null,
} as never;

describe("Plafond de forme séparé (réécritures de forme et de fond)", () => {
  it("(a) deux réécritures de forme puis un défaut grave du vérificateur : la réécriture de fond a lieu, pas d'abandon", async () => {
    vi.mocked(redigerArticle).mockResolvedValue(avecProblemes([forme]));
    vi.mocked(reecrireSections)
      .mockResolvedValueOnce(avecProblemes([forme]))
      .mockResolvedValueOnce(avecProblemes([]))
      .mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValueOnce(verifGrave);
    const { p, refus } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).toHaveBeenCalledTimes(3);
    expect(refus.every((x) => x.code !== "plafond_atteint")).toBe(true);
  });

  it("(b) trois lots de forme : le troisième va en relecture humaine, jamais un abandon", async () => {
    vi.mocked(redigerArticle).mockResolvedValue(avecProblemes([forme]));
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([forme]));
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).toHaveBeenCalledTimes(2);
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ probleme: "trop vague" })],
    });
  });

  it("(c) trois défauts graves : abandon plafond_atteint, comme avant", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValue(verifGrave);
    const { p, deposes } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "abandonne",
      code: "plafond_atteint",
    });
    expect(reecrireSections).toHaveBeenCalledTimes(2);
    expect(deposes).toHaveLength(0);
  });

  it("voie de reprise : deux réécritures de forme puis un défaut grave : réécriture de fond, pas d'abandon", async () => {
    vi.mocked(reecrireSections)
      .mockResolvedValueOnce(avecProblemes([forme]))
      .mockResolvedValue(avecProblemes([]));
    vi.mocked(critiquerArticle).mockResolvedValueOnce({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [forme],
    } as never);
    vi.mocked(verifierFaits).mockResolvedValueOnce(verifGrave);
    const { p, refus } = ports(async () => porteOk);
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).toHaveBeenCalledTimes(3);
    expect(refus.every((x) => x.code !== "plafond_atteint")).toBe(true);
  });
});
