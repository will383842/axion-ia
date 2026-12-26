/**
 * C44 assoupli : dès qu'un texte existe, chaque issue le dépose en brouillon à relire. Le
 * vérificateur et la réparation sont simulés ou réels selon le cas ; aucun appel à un modèle.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", async (o) => ({
  ...(await o<object>()),
  strategeBrief: vi.fn(),
}));
vi.mock("./roles/collecteur-faits", async (o) => ({
  ...(await o<object>()),
  collecterFaits: vi.fn(),
}));
vi.mock("./roles/redacteur", async (o) => ({
  ...(await o<object>()),
  redigerArticle: vi.fn(),
  reecrireSections: vi.fn(),
}));
vi.mock("./roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
vi.mock("./roles/verificateur-faits", async (o) => ({
  ...(await o<object>()),
  verifierFaits: vi.fn(),
}));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  type Besoin,
  type PortsChaine,
  type ContenuARelire,
  type CorrectionARelire,
} from "./orchestrateur";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import type { ResultatAppelPorte, ResultatCritere, SortiePorte } from "./contrat-porte";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import { PlafondAtteintError } from "./roles/commun";

const long = `<p>${"Un conseil simple à suivre pas à pas. ".repeat(40)}</p>`;
const article = {
  directAnswer: "Une réponse courte et simple.",
  bodyHtml: `<h2>Ranger ses dossiers</h2>${long}<p>Une dernière phrase claire.</p>`,
  faq: [],
  h1DansSortieBrute: false,
};
const structure = {
  h1: "Comment ranger ses dossiers ?",
  lecteur: { profil: "pme", metier: "services" },
  faitsACollecter: ["q"],
  planHn: [{ type: "reponse", intitule: "Ranger ses dossiers" }],
  gabaritCible: "guide",
  liensInternes: [],
  fourchetteMots: { min: 1, max: 5000 },
  faqPrevue: [],
};
const besoin = {
  contenuId: "c1",
  sujetSensible: false,
  strateg: { besoin: {} },
} as unknown as Besoin;

function sortie(note = 90, echecs: ResultatCritere[] = []): SortiePorte {
  const ids = new Set(echecs.map((e) => e.id));
  return {
    versionPorte: "v1",
    verdict: echecs.length > 0 ? "a_corriger" : "publiable",
    note,
    criteres: [
      ...echecs,
      ...CRITERES_BLOQUANTS.filter((b) => !ids.has(b)).map(
        (id) => ({ id, etat: "ok", preuve: "", raison: "" }) as ResultatCritere,
      ),
    ],
  };
}
const porteOk: ResultatAppelPorte = { etat: "ok", sortie: sortie() };

function montage(porte: ResultatAppelPorte = porteOk) {
  const deposes: ContenuARelire[] = [];
  const appelerPorte = vi.fn(async () => porte);
  const p: PortsChaine = {
    appel: vi.fn(),
    maintenant: () => new Date("2026-12-26T10:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte,
    enregistrerRefus: async () => undefined,
    journaliser: async () => undefined,
    deposerEnRelecture: async (c) => void deposes.push(c),
  };
  return { p, deposes, appelerPorte };
}

const verifOk = {
  verdict: "verifie",
  tableau: [],
  corrections: [],
  liensMorts: [],
  codeRefus: null,
};
const grave = { section: 0, probleme: "chiffre_sans_source", attendu: "Retirer ou sourcer" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"]) {
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  }
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief: { motCle: "ranger", intention: "information", questions: [] },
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
  vi.mocked(reecrireSections).mockResolvedValue({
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
  vi.mocked(verifierFaits).mockResolvedValue(verifOk as never);
  vi.mocked(editerForme).mockResolvedValue({
    verdict: "inchange",
    article,
    motifRejet: null,
    renvoiR4: [],
    problemesResiduels: [],
    avertissements: [],
  } as never);
});
afterEach(() => vi.unstubAllEnvs());

/** Le texte est déposé une fois, entier, à relire, avec au moins un doute complet. */
async function attendreDepot(m: ReturnType<typeof montage>): Promise<CorrectionARelire[]> {
  const r = await lancerContenu(besoin, m.p);
  expect(r.issue).toBe("a_relire");
  expect(m.deposes).toHaveLength(1);
  const c = m.deposes[0]!;
  expect(c.article.bodyHtml).toContain("Une dernière phrase claire.");
  expect(c.titre).toBe(structure.h1);
  expect(c.relectureObligatoire).toBe(true);
  const doutes = (c.correctionsARelire ?? []).filter((x) => x.nature === "doute");
  expect(doutes.length).toBeGreaterThan(0);
  for (const d of doutes) {
    expect(d.motif).toBeTruthy();
    expect(d.critere).toMatch(/^B\d{2}/);
  }
  return doutes;
}

describe("chaque issue après rédaction dépose le texte", () => {
  it("plafond de réécritures sur un défaut de fond", async () => {
    vi.mocked(verifierFaits).mockResolvedValue({
      ...verifOk,
      verdict: "a_corriger",
      corrections: [grave],
    } as never);
    const d = await attendreDepot(montage());
    expect(d.some((x) => x.probleme === "chiffre_sans_source" && x.critere === "B02")).toBe(true);
    expect(reecrireSections).toHaveBeenCalledTimes(1);
  });

  it("plafond de dépense : plus aucun appel payant ensuite", async () => {
    vi.mocked(critiquerArticle).mockRejectedValue(
      new PlafondAtteintError("Plafond atteint ou dépassable : aucun appel", "expert"),
    );
    const m = montage();
    await attendreDepot(m);
    expect(critiquerArticle).toHaveBeenCalledTimes(1);
    expect(redigerArticle).toHaveBeenCalledTimes(1);
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(verifierFaits).not.toHaveBeenCalled();
    expect(editerForme).not.toHaveBeenCalled();
    expect(m.appelerPorte).not.toHaveBeenCalled();
    expect(m.p.appel).not.toHaveBeenCalled();
    expect(m.deposes[0]).toMatchObject({ note: 0, versionPorte: "porte_non_evaluee" });
  });

  it("correction globale de fond non localisable", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: { q3: 4 },
      corrections: [{ section: "global", probleme: "html_interdit", attendu: "x" }],
      codeRefus: null,
    } as never);
    const d = await attendreDepot(montage());
    expect(d.some((x) => x.probleme === "html_interdit" && x.critere === "B15")).toBe(true);
    expect(reecrireSections).not.toHaveBeenCalled();
  });

  it("critique qui juge le texte non sauvable", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "abandonner",
      notes: {},
      corrections: [],
      codeRefus: "fait_non_source",
    } as never);
    await attendreDepot(montage());
    expect(verifierFaits).toHaveBeenCalledTimes(1);
  });

  it("vérificateur illisible", async () => {
    vi.mocked(verifierFaits).mockResolvedValue({ verdict: "illisible", raison: "JSON" } as never);
    const d = await attendreDepot(montage());
    expect(d.some((x) => x.motif?.startsWith("Faits non vérifiés"))).toBe(true);
  });

  it("réécriture illisible : le jet précédent est gardé", async () => {
    vi.mocked(verifierFaits).mockResolvedValue({
      ...verifOk,
      verdict: "a_corriger",
      corrections: [grave],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "illisible",
      raison: "Réécriture illisible",
    } as never);
    const d = await attendreDepot(montage());
    expect(d.some((x) => x.probleme === "chiffre_sans_source")).toBe(true);
  });

  it.each(["B01", "B03", "B06", "B14", "B15"] as const)(
    "porte en échec sur %s : critère listé, jamais compté réussi",
    async (id) => {
      const echec: ResultatCritere = {
        id,
        etat: "echec",
        preuve: "extrait fautif",
        raison: "critère en défaut",
        section: "0",
      };
      const d = await attendreDepot(montage({ etat: "ok", sortie: sortie(78, [echec]) }));
      expect(d.some((x) => x.critere === id && x.phrase === "extrait fautif")).toBe(true);
    },
  );

  it("critère non évalué", async () => {
    const ne: ResultatCritere = { id: "B03", etat: "non_evalue", preuve: "", raison: "panne" };
    const d = await attendreDepot(montage({ etat: "ok", sortie: sortie(90, [ne]) }));
    expect(d.some((x) => x.critere === "B03")).toBe(true);
  });

  it("note de la porte inexploitable", async () => {
    const m = montage({ etat: "ok", sortie: sortie(Number.NaN) });
    await attendreDepot(m);
    expect(m.deposes[0]!.note).toBe(0);
  });

  it("erreur inattendue après la rédaction", async () => {
    vi.mocked(editerForme).mockRejectedValue(new Error("réseau coupé"));
    const d = await attendreDepot(montage());
    expect(d.some((x) => x.motif?.includes("réseau coupé"))).toBe(true);
  });

  it("texte tronqué : déposé avec le motif incomplet", async () => {
    const tronque = {
      ...article,
      bodyHtml: `<h2>Ranger</h2>${long}<p>Une dernière phrase claire. Et puis`,
    };
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "redige",
      article: tronque,
      problemes: [],
    } as never);
    vi.mocked(editerForme).mockResolvedValue({
      verdict: "illisible",
      raison: "coupé",
    } as never);
    const d = await attendreDepot(montage());
    expect(d.some((x) => x.probleme === "texte_incomplet")).toBe(true);
  });

  it("texte très court : déposé avec le motif incomplet", async () => {
    const court = { ...article, bodyHtml: "<p>Une dernière phrase claire.</p>" };
    vi.mocked(editerForme).mockResolvedValue({
      verdict: "inchange",
      article: court,
      renvoiR4: [],
      problemesResiduels: [],
    } as never);
    const d = await attendreDepot(montage());
    expect(d.some((x) => x.motif?.includes("très court"))).toBe(true);
  });

  it("sans aucun texte, l'abandon reste possible", async () => {
    vi.mocked(redigerArticle).mockResolvedValue({
      verdict: "illisible",
      raison: "rien",
    } as never);
    const m = montage();
    expect((await lancerContenu(besoin, m.p)).issue).toBe("abandonne");
    expect(m.deposes).toHaveLength(0);
  });
});

describe("second passage après un dépôt de secours", () => {
  it("le texte et ses doutes sont relus : rien n'est repayé ni effacé", async () => {
    let memoire: Parameters<NonNullable<PortsChaine["memoriserArticle"]>> | null = null;
    let brief: unknown = null;
    const fait = {
      enonce: "Un fait.",
      url: "https://www.insee.fr/a",
      extrait: "Un fait.",
      datePublication: "2026-01-01",
    };
    const m = montage();
    const p: PortsChaine = {
      ...m.p,
      memoriserBrief: async (_i, b) => void (brief = b),
      relireBrief: async () => brief as never,
      relireFaits: async () => (brief === null ? null : ([fait] as never)),
      memoriserArticle: async (...a) => void (memoire = a),
      relireReprise: async () =>
        memoire === null
          ? null
          : {
              article: memoire[1],
              reecritures: memoire[2],
              avis: memoire[3] ?? [],
              autreMotif: true,
            },
    };
    vi.mocked(editerForme).mockRejectedValueOnce(new Error("coupure"));
    await lancerContenu(besoin, p);
    await lancerContenu(besoin, p);
    expect(redigerArticle).toHaveBeenCalledTimes(1);
    expect(m.deposes).toHaveLength(2);
    expect(new Set(m.deposes.map((c) => c.contenuId))).toEqual(new Set(["c1"]));
    expect(m.deposes[1]!.relectureObligatoire).toBe(true);
    expect(m.deposes[1]!.correctionsARelire?.some((c) => c.motif?.includes("coupure"))).toBe(true);
  });
});
