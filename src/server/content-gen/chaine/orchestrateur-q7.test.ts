import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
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
  const details: string[] = [];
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
    journaliser: async (e) => {
      journal.push(e.etat);
      if (e.detail !== undefined) details.push(e.detail);
    },
    deposerEnRelecture: async (c) => void deposes.push(c),
  };
  return { p, journal, details, refus, deposes };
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

  it("q7 seule : reecrireSections reçoit directAnswer ET des sections du corps", async () => {
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    let appels = 0;
    const { p } = ports(async () => porteOk);
    const appel = vi.fn(async () => ({
      texte: JSON.stringify({
        verdict: "ok",
        notes: { ...notes, q7: appels++ === 0 ? 1 : 4 },
        corrections: [],
      }),
      coutUsd: 0.1,
    }));
    await lancerContenu(besoin, { ...p, appel, consignes });
    const passees = vi.mocked(reecrireSections).mock.calls[0]![2].map((c) => c.section);
    expect(passees).toContain("directAnswer");
    expect(passees.some((s) => typeof s === "number")).toBe(true);
    expect(passees).not.toEqual(["directAnswer"]);
  });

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

const depose: ArticleDepose = {
  contenuId: "d1",
  titre: "Comment choisir un outil d'IA ?",
  article,
  sourcesDeclarees: [],
  structure: { ...structure, intention: "informational", faitsACollecter: [] } as never,
  sujetSensible: false,
};

const consignes = { conviction: true, registre: "direct" } as const;
const notesBonnes = { q1: 4, q2: 4, q3: 4, q4: 4, q5: 4, q6: 4 };
const correctionLocale = { section: 0, probleme: "p", attendu: "a" };

type Voie = "contenu" | "relecture";
const voies: Voie[] = ["contenu", "relecture"];

describe.each(voies)("q7 et plafond de réécritures (%s)", (voie) => {
  function lancer(
    reponseExpert: (n: number) => object,
    porte: PortsChaine["appelerPorte"] = async () => porteOk,
  ) {
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const f = ports(porte);
    let n = 0;
    const appel = vi.fn(async () => ({
      texte: JSON.stringify(reponseExpert(n++)),
      coutUsd: 0.1,
    }));
    const p = { ...f.p, appel, consignes };
    const r = voie === "contenu" ? lancerContenu(besoin, p) : lancerRelecture(depose, p);
    return { r, ...f };
  }

  it("q7 >= 3 : aucune réécriture", async () => {
    const { r } = lancer(() => ({
      verdict: "ok",
      notes: { ...notesBonnes, q7: 3 },
      corrections: [],
    }));
    expect(await r).toMatchObject({ issue: "a_relire" });
    expect(reecrireSections).not.toHaveBeenCalled();
  });

  it("q7 reste à 1 sur toutes les critiques : plafond atteint, pas d'abandon, avertissement q7_basse", async () => {
    const { r, refus, details } = lancer(() => ({
      verdict: "ok",
      notes: { ...notesBonnes, q7: 1 },
      corrections: [],
    }));
    const res = await r;
    expect(res).toMatchObject({ issue: "a_relire" });
    expect(reecrireSections).toHaveBeenCalledTimes(2);
    expect(refus).toEqual([]);
    expect(details.some((d) => d.includes("q7_basse"))).toBe(true);
  });

  it("autre cause + q7 basse après le plafond : a_relire avec les corrections listées (les deux voies)", async () => {
    const { r } = lancer(() => ({
      verdict: "reecrire",
      notes: { ...notesBonnes, q2: 1, q7: 1 },
      corrections: [correctionLocale],
    }));
    // Lot porte : voie API = relecture avec avertissements ; voie dépôt inchangée.
    // C37d : la voie de reprise suit la voie principale, jamais d'abandon pour un défaut non grave.
    expect(await r).toMatchObject({ issue: "a_relire" });
    expect(reecrireSections).toHaveBeenCalledTimes(2);
  });

  it("correction du modèle + q7 basse seule note faible : le plafond envoie en relecture, sans abandon", async () => {
    const { r } = lancer(() => ({
      verdict: "reecrire",
      notes: { ...notesBonnes, q7: 1 },
      corrections: [correctionLocale],
    }));
    // C37d : la voie de reprise suit la voie principale, jamais d'abandon pour un défaut non grave.
    expect(await r).toMatchObject({ issue: "a_relire" });
  });
});
