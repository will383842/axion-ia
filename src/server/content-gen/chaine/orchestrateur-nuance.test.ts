/**
 * C44 : l'avis « à nuancer » arrive jusqu'à la relecture (article déposé, fiche du job) sans réécriture
 * ni réparation. Le vérificateur est le VRAI ; les autres rôles sont simulés. Textes inventés.
 */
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
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  type Besoin,
  type EvenementJournal,
  type PortsChaine,
} from "./orchestrateur";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { editerForme } from "./roles/editeur-forme";

const PHRASE = "Une méthode de classement claire évite souvent les oublis au bureau.";
const article = {
  directAnswer: "Une réponse courte et simple.",
  bodyHtml: `<h2>Ranger ses dossiers</h2><p>${PHRASE}</p>`,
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

describe("avis « à nuancer » de bout en bout", () => {
  it("déposé avec l'avis, sans réécriture, journal avec la phrase", async () => {
    const journal: EvenementJournal[] = [];
    const p: PortsChaine = {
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
    const besoin = {
      contenuId: "c1",
      strateg: { question: "Comment ranger ses dossiers ?" },
    } as unknown as Besoin;
    const r = await lancerContenu(besoin, p);
    if (r.issue !== "a_relire") throw new Error(`issue ${JSON.stringify(r)}`);
    expect(r.contenu.correctionsARelire?.filter((c) => c.demandeePar === "verificateur")).toEqual([
      expect.objectContaining({
        demandeePar: "verificateur",
        probleme: `affirmation_a_nuancer : affirmation à nuancer « ${PHRASE} »`,
      }),
    ]);
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(journal.some((j) => j.detail?.includes(PHRASE))).toBe(true);
  });
});
