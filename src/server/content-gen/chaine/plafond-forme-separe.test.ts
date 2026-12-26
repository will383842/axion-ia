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
import type { CompteurCout } from "./roles/commun";

// Corps assez long : un article de quelques mots est désormais signalé « texte incomplet ».
const REMPLISSAGE = `<p>${"Un conseil simple à suivre pas à pas. ".repeat(40)}</p>`;
const article = {
  directAnswer: "Réponse sur kw.",
  bodyHtml: `<h2>kw ?</h2><p>x</p>${REMPLISSAGE}<ul><li>a</li></ul>`,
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
    bodyHtml: `<h2>Comment choisir un outil d'IA ?</h2><p>Environ 60 % des PME testent un outil. Voyez le budget.</p>${REMPLISSAGE}<ul><li>Budget</li></ul>`,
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

describe("C44 : la forme ne coûte aucune réécriture ; le fond en a une seule", () => {
  it("(a) un défaut de forme n'appelle pas le modèle ; un défaut grave du vérificateur déclenche l'unique réécriture de fond", async () => {
    vi.mocked(redigerArticle).mockResolvedValue(avecProblemes([forme]));
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValueOnce(verifGrave);
    const { p, refus } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(refus.every((x) => x.code !== "plafond_atteint")).toBe(true);
  });

  it("(b) lots de forme : aucune réécriture, avertissement joint, jamais un abandon", async () => {
    vi.mocked(redigerArticle).mockResolvedValue(avecProblemes([forme]));
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([forme]));
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).toHaveBeenCalledTimes(0);
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ probleme: "trop vague" })],
    });
  });

  it("(c) deux défauts graves : une réécriture, puis relecture obligatoire (le fond bloque la publication)", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValue(verifGrave);
    const { p, deposes } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(deposes).toHaveLength(1);
  });

  it("voie de reprise : forme sans réécriture, défaut grave : une réécriture de fond, pas d'abandon", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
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
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(refus.every((x) => x.code !== "plafond_atteint")).toBe(true);
  });

  it("plafond de coût 1,5 $ atteint à la porte, FOND sans écart : l'article n'est pas abandonné (déposé avec ses avertissements de forme)", async () => {
    const echecForme = { id: "B10", etat: "echec", preuve: "p", raison: "appel", section: "fin" };
    const { p, deposes } = ports(async () => ({
      etat: "ok",
      sortie: sortie("a_corriger", 78, [echecForme as ResultatCritere]),
      coutUsd: 1.6,
    }));
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(deposes).toHaveLength(1);
    expect(deposes[0]).toMatchObject({
      relectureObligatoire: false,
      correctionsARelire: [expect.objectContaining({ probleme: expect.stringContaining("B10") })],
    });
  });
});

describe("C44 : plafond de coût et FOND non corrigé", () => {
  const gravePrix = {
    section: 0,
    probleme: "chiffre_hors_dossier",
    attendu: "Retirer ce chiffre",
  };

  it("correction grave du vérificateur au plafond : relecture obligatoire, jamais publiable seul", async () => {
    vi.mocked(verifierFaits).mockImplementationOnce((async (
      _e: unknown,
      _a: unknown,
      c: CompteurCout,
    ) => {
      c.ajouterExterne(1.6);
      return {
        verdict: "a_corriger",
        tableau: [],
        corrections: [gravePrix],
        liensMorts: [],
        codeRefus: "fait_non_source",
      };
    }) as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(deposes[0]).toMatchObject({
      relectureObligatoire: true,
      correctionsARelire: [expect.objectContaining({ probleme: "chiffre_hors_dossier" })],
    });
  });

  it("demande du rédacteur au plafond : la critique et le vérificateur passent encore (jamais auPorte)", async () => {
    vi.mocked(redigerArticle).mockImplementation((async (
      _e: unknown,
      _a: unknown,
      c: CompteurCout,
    ) => {
      c.ajouterExterne(1.6);
      return {
        verdict: "redige",
        article,
        problemes: [{ section: 0, probleme: "lien_non_autorise", attendu: "Retirer le lien" }],
      };
    }) as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(deposes[0]).toMatchObject({ relectureObligatoire: true });
    expect(critiquerArticle).toHaveBeenCalled();
    expect(verifierFaits).toHaveBeenCalled();
  });
});

describe("C44 : expert, abandon fond sur q3 faible ou conseil faire seul", () => {
  it("q3 < 3 : à relire, même quand la question la plus faible est de forme (code generique)", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: { q1: 1, q3: 1 },
      corrections: [{ section: "global", probleme: "note insuffisante", attendu: "x" }],
      codeRefus: "generique",
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });

  it("conseil_faire_seul : à relire (doctrine)", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: { q3: 4 },
      corrections: [{ section: 0, probleme: "conseil_faire_seul", attendu: "x" }],
      codeRefus: "generique",
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });

  it("autre correction de l'expert : avertissement, pas d'abandon", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: { q3: 4 },
      corrections: [{ section: "global", probleme: "style", attendu: "x" }],
      codeRefus: "generique",
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({ issue: "a_relire" });
  });
});

describe("C44 : éditeur illisible, la marque est normalisée sur l'article gardé", () => {
  it("« Axion IA » devient « Axion-IA.com »", async () => {
    const fautif = { ...article, directAnswer: "Axion IA répond à kw." };
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article: fautif,
      problemes: [],
    } as never);
    vi.mocked(editerForme).mockResolvedValue({ verdict: "illisible", raison: "x" } as never);
    const { p, deposes } = ports(async () => porteOk);
    await lancerContenu(besoin, p);
    expect(JSON.stringify(deposes[0])).toContain("Axion-IA.com répond");
    expect(JSON.stringify(deposes[0])).not.toContain("Axion IA répond");
  });
});
