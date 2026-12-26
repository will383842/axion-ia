import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("./roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
vi.mock("./roles/verificateur-faits", () => ({ verifierFaits: vi.fn() }));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import { lancerContenu, type Besoin, type PortsChaine } from "./orchestrateur";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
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
  const refus: Array<{
    role: string;
    code: string;
    tentative: number;
    critere?: string | undefined;
    preuve?: string | undefined;
  }> = [];
  const deposes: unknown[] = [];
  const p: PortsChaine = {
    appel: vi.fn(),
    maintenant: () => new Date("2026-11-28T10:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte: porte,
    enregistrerRefus: async (l) =>
      void refus.push({
        role: l.role,
        code: l.code,
        tentative: l.tentative,
        critere: l.critere,
        preuve: l.preuve,
      }),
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

const avecProblemes = (problemes: unknown[]) =>
  ({ verdict: "redige", article, problemes }) as never;
const verif = (corrections: unknown[]) =>
  ({ verdict: "a_corriger", tableau: [], corrections, liensMorts: [], codeRefus: null }) as never;
const formeV = { section: 0, probleme: "meta_longueur", attendu: "Raccourcir la méta" };
const fondV = { section: 0, probleme: "chiffre_sans_source", attendu: "Retirer ou sourcer" };

describe("C48 : plafond de réécritures, meilleur jet et refus motivés", () => {
  it("premier jet renvoyé en réécriture pour la forme : ligne de refus tentative 1 avec critère et preuve", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValueOnce(verif([formeV]));
    const { p, refus } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    const ligne = refus.find((x) => x.tentative === 1);
    expect(ligne).toBeDefined();
    expect(ligne?.role).toBe("verificateur");
    expect(ligne?.critere).toBe("meta_longueur");
    expect(ligne?.preuve).toContain("Raccourcir");
  });

  it("plafond atteint sur de la forme seule : brouillon en relecture, défauts joints, pas d'abandon", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValue(verif([formeV]));
    const { p, deposes, refus } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(deposes).toHaveLength(1);
    expect(deposes[0]).toMatchObject({
      relectureObligatoire: true,
      correctionsARelire: [expect.objectContaining({ probleme: "meta_longueur" })],
    });
    const plafond = refus.find((x) => x.code === "plafond_atteint");
    expect(plafond?.critere).toBe("meta_longueur");
    expect(plafond?.preuve).toBeTruthy();
  });

  it("plafond atteint avec un défaut de fond : à relire, critère et preuve non vides", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValue(verif([fondV]));
    const { p, deposes, refus } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(deposes).toHaveLength(1);
    const plafond = refus.find((x) => x.code === "plafond_atteint");
    expect(plafond?.critere).toBe("chiffre_sans_source");
    expect(plafond?.preuve).toContain("Retirer ou sourcer");
  });

  it("vraie correction du vérificateur (texte libre) au plafond : FOND, à relire avec critère et preuve", async () => {
    const libre = {
      section: 0,
      probleme: "affirmation non confirmée : « 80 % des PME »",
      attendu: "Retirer l'affirmation",
    };
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValue(verif([libre]));
    const { p, deposes, refus } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(deposes).toHaveLength(1);
    const plafond = refus.find((x) => x.code === "plafond_atteint");
    expect(plafond?.critere).toBe("fait_non_source");
    expect(plafond?.preuve).toContain("Retirer");
  });

  it("jet 1 rejeté pour le fond, jet 2 de forme seule : le jet 2 est déposé", async () => {
    const jet1 = { ...article, directAnswer: "jet 1" };
    const jet2 = { ...article, directAnswer: "jet 2" };
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article: jet1,
      problemes: [],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: jet2,
      problemes: [],
    } as never);
    vi.mocked(verifierFaits)
      .mockResolvedValueOnce(
        verif([{ section: 0, probleme: "affirmation non confirmée : « x »", attendu: "Retirer" }]),
      )
      .mockResolvedValue(verif([formeV]));
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(deposes).toHaveLength(1);
    expect(deposes[0]).toMatchObject({
      article: expect.objectContaining({ directAnswer: "jet 2" }),
    });
  });

  it("panne d'écriture de la ligne de refus : le cycle continue, l'issue reste a_relire", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValue(verif([formeV]));
    const { p, deposes } = ports(async () => porteOk);
    (p as { enregistrerRefus: unknown }).enregistrerRefus = async () => {
      throw new Error("base indisponible");
    };
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(deposes).toHaveLength(1);
  });
  it("un jet antérieur noté par les mêmes contrôles avec strictement moins de défauts remplace le jet en cours", async () => {
    const jet1 = { ...article, directAnswer: "jet 1" };
    const jet2 = { ...article, directAnswer: "jet 2" };
    const forme2 = {
      section: 1,
      probleme: "h1_longueur",
      attendu: "Raccourcir le titre",
    };
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article: jet1,
      problemes: [],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: jet2,
      problemes: [],
    } as never);
    vi.mocked(verifierFaits)
      .mockResolvedValueOnce(verif([formeV]))
      .mockResolvedValue(verif([formeV, forme2]));
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(deposes).toHaveLength(1);
    expect(deposes[0]).toMatchObject({
      article: expect.objectContaining({ directAnswer: "jet 1" }),
    });
  });

  it("enregistrerRefus qui rejette avec une annulation de job : le job échoue, pas de dépôt", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(avecProblemes([]));
    vi.mocked(verifierFaits).mockResolvedValue(verif([formeV]));
    const { p, deposes } = ports(async () => porteOk);
    (p as { enregistrerRefus: unknown }).enregistrerRefus = async () => {
      const e = new Error("job annulé");
      e.name = "JobAnnuleError";
      throw e;
    };
    await expect(lancerContenu(besoin, p)).rejects.toSatisfy(
      (e: unknown) =>
        (e as { name?: string; origine?: { name?: string } }).name === "JobAnnuleError" ||
        (e as { origine?: { name?: string } }).origine?.name === "JobAnnuleError",
    );
    expect(deposes).toHaveLength(0);
  });
});
