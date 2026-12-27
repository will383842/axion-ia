import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("./roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
vi.mock("./roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import { lancerContenu, type Besoin, type PortsChaine } from "./orchestrateur";
import { strategeBrief } from "./roles/strateg-brief";
import { MARQUE_DESACCORD } from "./desaccord";
import { collecterFaits, type FaitSource } from "./roles/collecteur-faits";
import { redigerArticle } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import type { ResultatAppelPorte, ResultatCritere, SortiePorte } from "./contrat-porte";
import { CRITERES_BLOQUANTS } from "./codes-refus";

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

const fait = (enonce: string): FaitSource => ({
  enonce,
  valeur: null,
  extrait: "extrait",
  url: "https://www.insee.fr/a",
  editeur: "Insee",
  datePublication: "2026-01-10",
  confiance: "haute",
  texteReference: false,
});

function montage() {
  const m = ports(async () => porteOk);
  const lignes: string[] = [];
  const contenus: Array<{ relectureObligatoire: boolean }> = [];
  const p: PortsChaine = {
    ...m.p,
    journaliser: async (e) => void lignes.push(`${e.etat} ${String(e.detail ?? "")}`),
    deposerEnRelecture: async (c) => void contenus.push(c),
  };
  return { p, lignes, contenus };
}

describe("lancerContenu : sources en désaccord", () => {
  it("sans marque : pas de relecture forcée", async () => {
    vi.mocked(collecterFaits).mockResolvedValue({
      verdict: "dossier_complet",
      faits: [fait("Un fait.")],
      ecartes: [],
      raison: null,
    });
    const { p, contenus } = montage();
    await lancerContenu(besoin, p);
    expect(contenus[0]!.relectureObligatoire).toBe(false);
  });

  it("fait marqué : relecture humaine obligatoire et ligne au journal, jamais d'abandon", async () => {
    vi.mocked(collecterFaits).mockResolvedValue({
      verdict: "dossier_complet",
      faits: [fait(`${MARQUE_DESACCORD}Un fait.`)],
      ecartes: [],
      raison: null,
    });
    const { p, lignes, contenus } = montage();
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(contenus[0]!.relectureObligatoire).toBe(true);
    expect(lignes.some((l) => /désaccord/i.test(l))).toBe(true);
  });

  it("reprise : les faits relus gardent la marque et forcent la relecture", async () => {
    const { p, contenus } = montage();
    await lancerContenu(besoin, {
      ...p,
      relireBrief: async () =>
        ({
          verdict: "brief_pret",
          brief: { motCle: "kw", intention: "information" },
          structure: structure as never,
          relectureHumaineObligatoire: false,
        }) as never,
      relireFaits: async () => [fait(`${MARQUE_DESACCORD}Un fait.`)],
    });
    expect(collecterFaits).not.toHaveBeenCalled();
    expect(contenus[0]!.relectureObligatoire).toBe(true);
  });
});
