import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("./roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import { lancerContenu, type Besoin, type PortsChaine } from "./orchestrateur";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import type { ResultatAppelPorte, ResultatCritere, SortiePorte } from "./contrat-porte";
import { CRITERES_BLOQUANTS } from "./codes-refus";

const article = {
  directAnswer: "Réponse.",
  bodyHtml: "<h2>A</h2><p>x</p>",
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

describe("lancerContenu : q7 seule, expert réel (LOT 3)", () => {
  const consignes = { conviction: true, registre: "direct" } as const;
  const notes = { q1: 4, q2: 4, q3: 4, q4: 4, q5: 4, q6: 4 };

  it("q7 = 1 sans correction : réécriture (une), jamais Abandon", async () => {
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    let appels = 0;
    const { p, refus } = ports(async () => porteOk);
    const appel = vi.fn(async () => ({
      texte: JSON.stringify({
        verdict: "ok",
        notes: { ...notes, q7: appels++ === 0 ? 1 : 4 },
        corrections: [],
      }),
      coutUsd: 0.1,
    }));
    const r = await lancerContenu(besoin, { ...p, appel, consignes });
    expect(r).toMatchObject({ issue: "a_relire", contenu: { reecrituresFaites: 1 } });
    expect(refus).toEqual([]);
    expect(reecrireSections).toHaveBeenCalledTimes(1);
  });
});
