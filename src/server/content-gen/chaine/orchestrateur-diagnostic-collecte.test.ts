/** Essai C44 : le diagnostic de la collecte arrive dans la preuve du refus et dans le journal. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));

import { lancerContenu, type Besoin, type PortsChaine } from "./orchestrateur";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle } from "./roles/redacteur";
import { strategeBrief } from "./roles/strateg-brief";

beforeEach(() => {
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR"])
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief: {},
    structure: { h1: "Titre", faitsACollecter: ["q"] },
  } as never);
});
afterEach(() => vi.unstubAllEnvs());

async function lancer() {
  const refus: Array<{ role: string; code?: string; raison?: string; preuve?: string }> = [];
  const journal: string[] = [];
  const ports = {
    appel: vi.fn(),
    maintenant: () => new Date("2026-12-25T10:00:00Z"),
    urlSite: "https://exemple.example",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    enregistrerRefus: async (l: { role: string; preuve?: string }) => void refus.push(l),
    journaliser: async (e: { etat: string; detail?: string }) =>
      void journal.push(`${e.etat} ${e.detail ?? ""}`),
  } as unknown as PortsChaine;
  const besoin = {
    contenuId: "c1",
    sujetSensible: false,
    strateg: { besoin: { question: "q" } },
  } as unknown as Besoin;
  const issue = await lancerContenu(besoin, ports);
  return { issue, refus, journal };
}

it("collecteur illisible : le diagnostic est écrit dans la preuve du refus", async () => {
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_insuffisant",
    illisible: true,
    faits: [],
    ecartes: [],
    raison: "Pas assez de faits",
    diagnostic: "collecte : 4 fait(s) proposé(s), 0 retenu(s)",
  });
  const { issue, refus } = await lancer();
  expect(issue).toMatchObject({ issue: "abandonne", code: "dossier_insuffisant" });
  expect(refus).toMatchObject([
    { role: "collecteur", preuve: "collecte : 4 fait(s) proposé(s), 0 retenu(s)" },
  ]);
});

it("dossier complet : le bilan court est écrit au journal", async () => {
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_complet",
    faits: [],
    ecartes: [],
    raison: null,
    bilan: "collecte : 5 fait(s) proposé(s), 4 retenu(s)",
  });
  vi.mocked(redigerArticle).mockRejectedValue(new Error("fin du test"));
  const { journal } = await lancer();
  expect(journal).toContain("faits collecte : 5 fait(s) proposé(s), 4 retenu(s)");
});

it("panne pendant la relance : le motif la nomme et le bilan est écrit au journal", async () => {
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_insuffisant",
    faits: [],
    ecartes: [],
    raison: "Pas assez de faits",
    panne: "Panne de l'API pendant la relance de collecte (HTTP 529)",
    bilan: "collecte : pages lues avec texte 1",
  });
  const { issue, refus, journal } = await lancer();
  expect(issue).toMatchObject({ issue: "abandonne", code: "panne_api" });
  expect(refus).toMatchObject([{ role: "collecteur", code: "panne_api" }]);
  expect(journal).toContain("faits collecte : pages lues avec texte 1");
  expect(journal).toContain(
    "abandonne panne_api : Panne de l'API pendant la relance de collecte (HTTP 529)",
  );
});
