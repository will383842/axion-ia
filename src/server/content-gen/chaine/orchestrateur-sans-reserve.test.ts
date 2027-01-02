/** Défaut 8 : la chaîne écrit « sans réserve » seulement quand rien n'est à signaler. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("./roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import { lancerContenu, type Besoin, type PortsChaine } from "./orchestrateur";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle } from "./roles/redacteur";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import type { ResultatCritere, SortiePorte } from "./contrat-porte";
import { CRITERES_BLOQUANTS } from "./codes-refus";

const phrase = "<p>Une phrase simple qui explique une seule chose au lecteur.</p>";
const article = {
  directAnswer: "Réponse directe en une phrase.",
  // Un article « propre » lie deux sources de son dossier : sans elles, B11 le refuserait.
  bodyHtml: `<h2>A</h2>${phrase.repeat(40)}<p>Voir <a href="https://www.site1.gouv.fr/page">la première page</a> et <a href="https://www.site2.gouv.fr/page">la seconde</a>.</p>`,
  faq: [],
  h1DansSortieBrute: false,
};
const fait = (i: number) => ({
  enonce: `Fait ${i}`,
  extrait: `Extrait ${i}`,
  url: `https://www.site${i}.gouv.fr/page`,
  editeur: `Éditeur ${i}`,
  datePublication: "2026-10-01",
});
const besoin = { contenuId: "c1", sujetSensible: false, strateg: {} } as unknown as Besoin;

/** Sortie de la porte RÉELLE à la rédaction : B17 n'y figure jamais. */
function porte(ecarts: ReadonlyArray<ResultatCritere> = [], note = 95): SortiePorte {
  const ids = new Set(ecarts.map((e) => e.id));
  return {
    versionPorte: "v1",
    verdict: ecarts.length > 0 ? "a_corriger" : "publiable",
    note,
    criteres: [
      ...ecarts,
      ...CRITERES_BLOQUANTS.filter((b) => b !== "B17" && !ids.has(b)).map(
        (id) => ({ id, etat: "ok", preuve: "", raison: "" }) as ResultatCritere,
      ),
    ],
  };
}

function preparer(options: { journee?: boolean; verif?: object } = {}) {
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief: { motCle: "kw", intention: "information" },
    structure: {
      h1: "Titre",
      lecteur: { profil: "pme", metier: "services" },
      faitsACollecter: ["q"],
      planHn: [{ type: "reponse" }],
      gabaritCible: "guide",
    },
    relectureHumaineObligatoire: options.journee === true,
  } as never);
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_complet",
    faits: [1, 2, 3, 4, 5, 6].map(fait),
    ecartes: [],
    raison: null,
  } as never);
  vi.mocked(redigerArticle).mockResolvedValue({
    verdict: "redige",
    article,
    problemes: [],
  } as never);
  vi.mocked(verifierFaits).mockResolvedValue({
    verdict: "verifie",
    tableau: [],
    corrections: [],
    liensMorts: [],
    codeRefus: null,
    ...options.verif,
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

async function lancer(sortie: SortiePorte) {
  const p = {
    appel: vi.fn(async () => ({
      texte: JSON.stringify({
        verdict: "ok",
        notes: { q1: 4, q2: 4, q3: 4, q4: 4, q5: 4, q6: 4, q7: 4 },
        corrections: [],
      }),
      coutUsd: 0.01,
    })),
    maintenant: () => new Date("2026-11-28T10:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte: async () => ({ etat: "ok", sortie }),
    enregistrerRefus: async () => undefined,
    journaliser: async () => undefined,
    deposerEnRelecture: async () => undefined,
  } as unknown as PortsChaine;
  const r = await lancerContenu(besoin, p);
  if (r.issue !== "a_relire") throw new Error(`issue inattendue : ${r.issue}`);
  return r.contenu;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"]) {
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  }
});
afterEach(() => vi.unstubAllEnvs());

const ecart = (id: string, etat: string) =>
  ({ id, etat, preuve: "", raison: "raison", section: "global" }) as ResultatCritere;

describe("preuve « sans réserve »", () => {
  it("article propre : preuve écrite, et la marque de relecture reste posée comme avant", async () => {
    preparer();
    const c = await lancer(porte());
    expect(c.sansReserve).toBe(true);
    expect(c.relectureObligatoire).toBe(true);
  });
  it("défaut de forme seul : preuve écrite", async () => {
    preparer();
    expect((await lancer(porte([ecart("B08", "echec")], 90))).sansReserve).toBe(true);
  });
  it("défaut de fond : pas de preuve", async () => {
    preparer();
    expect((await lancer(porte([ecart("B01", "echec")], 90))).sansReserve).toBeUndefined();
  });
  it("contrôle non évalué, de fond ou de forme : pas de preuve", async () => {
    for (const id of ["B06", "B13", "B04"]) {
      preparer();
      expect((await lancer(porte([ecart(id, "non_evalue")]))).sansReserve).toBeUndefined();
    }
  });
  it("offre Journée IA : une personne relit toujours", async () => {
    preparer({ journee: true });
    expect((await lancer(porte())).sansReserve).toBeUndefined();
  });
  it("doute noté par le vérificateur : pas de preuve", async () => {
    preparer({ verif: { verdict: "illisible", raison: "réponse coupée" } });
    expect((await lancer(porte())).sansReserve).toBeUndefined();
  });
});
