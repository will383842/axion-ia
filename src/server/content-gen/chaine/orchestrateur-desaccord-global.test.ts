import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("./roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import { lancerContenu, type Besoin, type ContenuARelire, type PortsChaine } from "./orchestrateur";
import { strategeBrief } from "./roles/strateg-brief";
import { MARQUE_DESACCORD } from "./desaccord";
import { collecterFaits, type FaitSource } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { editerForme } from "./roles/editeur-forme";
import type { ResultatAppelPorte, ResultatCritere, SortiePorte } from "./contrat-porte";
import type { AppelModele } from "./roles/commun";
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

const phrase = "En 2025, le délai est de 30 jours selon l'un et de 60 jours selon l'autre.";
const fait = (marque: string, jours: number, hote: string): FaitSource => ({
  enonce: `${marque}Le délai est de ${jours} jours.`,
  valeur: `${jours} jours`,
  extrait: `En 2025, le délai est de ${jours} jours.`,
  url: `https://www.${hote}.fr/a`,
  editeur: hote,
  datePublication: "2026-01-10",
  confiance: "haute",
  texteReference: false,
});

/** Le VRAI vérificateur : le modèle « confirme » avec une source, le code retire la phrase. */
const appelVerificateur: AppelModele = async () => ({
  texte: JSON.stringify({
    affirmations: [
      {
        affirmation: phrase,
        section: "global",
        verdict: "confirme",
        sourceUrl: "https://www.insee.fr/a",
        extrait: "En 2025, le délai est de 30 jours.",
      },
    ],
  }),
  coutUsd: 0.01,
  sources: [],
});

function montage(marque: string, porte: ResultatAppelPorte = porteOk) {
  const faits = [fait(marque, 30, "insee"), fait(marque, 60, "economie")];
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_complet",
    faits,
    ecartes: [],
    raison: null,
  });
  const redige = {
    verdict: "redige",
    article: { ...article, bodyHtml: `<p>${phrase}</p><h2>kw ?</h2><p>x</p>` },
    problemes: [],
  } as never;
  vi.mocked(redigerArticle).mockResolvedValue(redige);
  vi.mocked(reecrireSections).mockResolvedValue(redige);
  const m = ports(async () => porte);
  const contenus: ContenuARelire[] = [];
  const p: PortsChaine = {
    ...m.p,
    appel: appelVerificateur,
    testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    deposerEnRelecture: async (c) => void contenus.push(c),
  };
  return { p, contenus, journal: m.journal };
}

const porteReecrire: ResultatAppelPorte = {
  etat: "ok",
  sortie: sortie("a_corriger", 60, [
    { id: "B02", etat: "echec", preuve: "p", raison: "chiffre sans source", section: "0" },
  ]),
};

describe("désaccord : phrase hors section réécrivable (avant le premier intertitre)", () => {
  it("témoin sans marque : la phrase hors section est déposée à relire", async () => {
    const { p, contenus } = montage("");
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire", contenu: { relectureObligatoire: true } });
    expect(contenus).toHaveLength(1);
  });

  it("désaccord marqué : dépôt en relecture, correction du vérificateur listée une fois", async () => {
    const { p, contenus, journal } = montage(MARQUE_DESACCORD);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(contenus[0]!.relectureObligatoire).toBe(true);
    const listees = contenus[0]!.correctionsARelire?.filter(
      (c) => c.demandeePar === "verificateur",
    );
    expect(listees).toHaveLength(1);
    expect(listees![0]!.section).toBe("global");
    expect(listees![0]!.probleme).toContain(phrase);
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(editerForme).not.toHaveBeenCalled();
    expect(journal).toContain("porte");
  });

  it("désaccord marqué et porte en échec : la chaîne se termine, tours bornés", async () => {
    const { p, contenus, journal } = montage(MARQUE_DESACCORD, porteReecrire);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(contenus[0]!.relectureObligatoire).toBe(true);
    expect(journal.filter((e) => e === "porte").length).toBeLessThanOrEqual(8);
    expect(vi.mocked(reecrireSections).mock.calls.length).toBeLessThanOrEqual(2);
    const listees = contenus[0]!.correctionsARelire?.filter(
      (c) => c.demandeePar === "verificateur",
    );
    expect(listees).toHaveLength(1);
  });
});
