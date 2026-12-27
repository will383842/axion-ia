/**
 * C44 : la note de relecture dit « avis à nuancer » seulement quand l'avis est le seul motif ; un
 * défaut de fond garde sa note. Voie dépôt : l'avis est joint. Textes inventés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock("@/lib/prisma", () => ({ prisma }));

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
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  lancerRelecture,
  type ArticleDepose,
  type ContenuARelire,
  type Besoin,
  type EvenementJournal,
  type PortsChaine,
} from "./orchestrateur";
import {
  creerPortsChaine,
  NOTE_RELECTURE_AVIS,
  NOTE_RELECTURE_OBLIGATOIRE,
  repriseDepuisJson,
} from "./branchement/ports-io";
import { MARQUE_DESACCORD } from "./roles/collecteur-faits";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { editerForme } from "./roles/editeur-forme";

const PHRASE = "Il est utile de relire le texte avant de l'envoyer.";
// Corps assez long : un article de quelques mots est désormais signalé « texte incomplet ».
const REMPLISSAGE = `<p>${"Un conseil simple à suivre pas à pas. ".repeat(40)}</p>`;
const article = {
  directAnswer: "Une réponse courte et simple.",
  bodyHtml: `<h2>Ranger ses dossiers</h2><p>${PHRASE}</p>${REMPLISSAGE}`,
  faq: [],
  h1DansSortieBrute: false,
};

beforeEach(() => {
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"])
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief: { motCle: "classement", intention: "information", questions: [] },
    structure: {
      h1: "Comment ranger ses dossiers ?",
      lecteur: { profil: "pme", metier: "services" },
      faitsACollecter: [],
      planHn: [{ type: "reponse", intitule: "Ranger ses dossiers" }],
      gabaritCible: "guide",
      liensInternes: [],
      fourchetteMots: { min: 1, max: 3000 },
      faqPrevue: [],
      angleUnique: "a",
    },
    relectureHumaineObligatoire: false,
  } as never);
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_complet",
    faits: [],
  } as never);
  vi.mocked(redigerArticle).mockResolvedValue({
    verdict: "redige",
    article,
    problemes: [],
  } as never);
  vi.mocked(critiquerArticle).mockResolvedValue({
    verdict: "ok",
    corrections: [],
    notes: { q3: 5 },
  } as never);
  vi.mocked(editerForme).mockImplementation(
    async (e: { article: unknown }) =>
      ({ verdict: "edite", article: e.article, renvoiR4: [], problemesResiduels: [] }) as never,
  );
});
afterEach(() => vi.unstubAllEnvs());

const besoin = {
  contenuId: "c1",
  strateg: { question: "Comment ranger ses dossiers ?" },
} as unknown as Besoin;

function ports(journal: EvenementJournal[]): PortsChaine {
  return {
    appel: async () => ({
      texte: JSON.stringify({
        affirmations: [{ affirmation: PHRASE, section: 0, verdict: "a_nuancer" }],
      }),
      coutUsd: 0.1,
      sources: [],
    }),
    maintenant: () => new Date("2026-12-26T00:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    appelerPorte: async () => ({
      etat: "ok",
      coutUsd: 0,
      sortie: {
        versionPorte: "t",
        verdict: "publiable",
        note: 95,
        criteres: CRITERES_BLOQUANTS.map(
          (id) => ({ id, etat: "ok", preuve: "", raison: "" }) as never,
        ),
      },
    }),
    enregistrerRefus: async () => undefined,
    journaliser: async (e) => {
      journal.push(e);
    },
    deposerEnRelecture: async () => undefined,
  };
}

const porteEnEchec: PortsChaine["appelerPorte"] = async () => ({
  etat: "ok",
  coutUsd: 0,
  sortie: {
    versionPorte: "t",
    verdict: "a_corriger",
    note: 95,
    criteres: CRITERES_BLOQUANTS.map(
      (id) => ({ id, etat: id === "B04" ? "non_evalue" : "ok", preuve: "", raison: "" }) as never,
    ),
  },
});
const desaccord = {
  verdict: "dossier_complet",
  faits: [
    {
      enonce: `${MARQUE_DESACCORD} Deux sources se contredisent.`,
      url: "https://exemple.gouv.fr/page",
      editeur: "Exemple",
      datePublication: "2026-03-01",
      extrait: "Un extrait.",
    },
  ],
};
const relu = async (p: PortsChaine): Promise<ContenuARelire> => {
  const r = await lancerContenu(besoin, p);
  if (r.issue !== "a_relire") throw new Error(`issue ${JSON.stringify(r)}`);
  return r.contenu;
};
const avisVisible = (c: ContenuARelire) =>
  c.correctionsARelire?.some((x) => x.probleme.startsWith("affirmation_a_nuancer :"));

describe("motif de relecture", () => {
  it("avis seul : motif « avis à nuancer »", async () => {
    const c = await relu(ports([]));
    expect(c.relectureObligatoire).toBe(true);
    expect(c.motifRelecture).toBe("avis_a_nuancer");
  });

  it("défaut de fond et avis : note de fond, avis visible", async () => {
    vi.mocked(collecterFaits).mockResolvedValue(desaccord as never);
    const c = await relu(ports([]));
    expect(c.relectureObligatoire).toBe(true);
    expect(c.motifRelecture).toBeUndefined();
    expect(avisVisible(c)).toBe(true);
  });

  it("reprise : le défaut de fond mémorisé garde la relecture et sa note", async () => {
    vi.mocked(collecterFaits).mockResolvedValue(desaccord as never);
    let memorise: unknown;
    await relu({
      ...ports([]),
      memoriserArticle: async (_id, a, reecritures, avis, autreMotif) => {
        memorise = { version: 1, article: a, reecritures, avis, autreMotif };
      },
    });
    const reprise = repriseDepuisJson({ reprise: memorise });
    expect(reprise?.autreMotif).toBe(true);
    const brief = await vi.mocked(strategeBrief).mock.results[0]!.value;
    const c = await relu({
      ...ports([]),
      relireBrief: async () => brief,
      // Faits relus SANS marque de désaccord : seul le motif mémorisé peut tenir la relecture.
      relireFaits: async () => [{ ...desaccord.faits[0]!, enonce: "Un fait." } as never],
      relireReprise: async () => reprise,
    });
    expect(c.relectureObligatoire).toBe(true);
    expect(c.motifRelecture).toBeUndefined();
    expect(avisVisible(c)).toBe(true);
  });

  it("porte qui n'autorise pas la publication : note de fond", async () => {
    const c = await relu({ ...ports([]), appelerPorte: porteEnEchec });
    expect(c.relectureObligatoire).toBe(true);
    expect(c.motifRelecture).toBeUndefined();
    expect(reecrireSections).not.toHaveBeenCalled();
  });
});

describe("note de la fiche de relecture", () => {
  it.each([
    ["avis seul", "avis_a_nuancer", NOTE_RELECTURE_AVIS],
    ["fond", undefined, NOTE_RELECTURE_OBLIGATOIRE],
  ])("%s", async (_nom, motifRelecture, note) => {
    const upsert = vi.fn(async () => ({}));
    Object.assign(prisma, {
      contenuBrief: { updateMany: vi.fn(async () => ({ count: 1 })) },
      reviewQueue: { upsert },
    });
    const p = await creerPortsChaine("j1", "blog_article");
    await p.deposerEnRelecture({ relectureObligatoire: true, motifRelecture } as never);
    expect(upsert).toHaveBeenCalledWith({
      where: { jobId: "j1" },
      create: { jobId: "j1", status: "pending", reviewNotes: note },
      update: { reviewNotes: note },
    });
  });

  it("la note de l'avis ne parle pas d'un fond non corrigé", () => {
    expect(NOTE_RELECTURE_AVIS).toContain("à nuancer");
    expect(NOTE_RELECTURE_AVIS).not.toContain("fond");
  });
});

describe("voie dépôt", () => {
  it("l'avis « à nuancer » est joint à l'article déposé, relecture obligatoire", async () => {
    const depose = {
      contenuId: "d1",
      titre: "Comment ranger ses dossiers ?",
      motCle: "classement",
      article,
      sourcesDeclarees: [],
      structure: {
        h1: "Comment ranger ses dossiers ?",
        lecteur: { profil: "pme", metier: "services" },
        faitsACollecter: [],
        planHn: [{ type: "reponse", intitule: "Ranger ses dossiers" }],
        gabaritCible: "guide",
        liensInternes: [],
      },
      sujetSensible: false,
    } as unknown as ArticleDepose;
    const r = await lancerRelecture(depose, ports([]));
    if (r.issue !== "a_relire") throw new Error(`issue ${JSON.stringify(r)}`);
    expect(r.contenu.relectureObligatoire).toBe(true);
    expect(avisVisible(r.contenu)).toBe(true);
  });
});
