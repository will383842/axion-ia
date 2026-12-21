import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", () => ({ strategeBrief: vi.fn() }));
vi.mock("./roles/collecteur-faits", () => ({ collecterFaits: vi.fn() }));
vi.mock("./roles/redacteur", () => ({ redigerArticle: vi.fn(), reecrireSections: vi.fn() }));
vi.mock("./roles/expert-critique", () => ({ critiquerArticle: vi.fn() }));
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
import { critiquerArticle } from "./roles/expert-critique";
import { verifierFaits } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";
import type { ResultatAppelPorte, ResultatCritere, SortiePorte } from "./contrat-porte";
import { CRITERES_BLOQUANTS } from "./codes-refus";

const article = {
  directAnswer: "Réponse sur kw.",
  bodyHtml: "<h2>kw ?</h2><p>x</p><ul><li>a</li></ul>",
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

const depose: ArticleDepose = {
  contenuId: "d1",
  titre: "Comment choisir un outil d'IA ?",
  motCle: "kw",
  article: {
    directAnswer: "Choisir un outil d'IA se fait selon votre besoin réel.",
    bodyHtml:
      "<h2>Comment choisir un outil d'IA ?</h2><p>Environ 60 % des PME testent un outil. Voyez le budget.</p><ul><li>Budget</li></ul>",
    faq: [{ question: "Combien ?", answer: "Entre 20 et 50 euros par mois." }],
    h1DansSortieBrute: false,
  },
  sourcesDeclarees: [{ url: "https://www.insee.fr/etude", titre: "Étude INSEE" }],
  structure: { ...structure, intention: "informational", faitsACollecter: [] } as never,
  sujetSensible: false,
};

const CTA = {
  section: "global" as const,
  probleme: "regle_de_marque",
  attendu: "Retirer : cta_multiple (un seul appel à l'action dans tout le contenu)",
};
const longueur = {
  section: "global" as const,
  probleme: "longueur_hors_fourchette",
  attendu: "Entre 400 et 1200 mots (actuel : 1300)",
};
const echecB08: ResultatCritere = {
  id: "B08",
  etat: "echec",
  preuve: "p",
  raison: "r",
  section: "1",
};
const echecB08Page: ResultatCritere = { ...echecB08, section: "page" };
const echecDur: ResultatCritere = {
  id: "B01",
  etat: "echec",
  preuve: "p",
  raison: "r",
  section: "1",
};
const redigeSansProbleme = { verdict: "redige", article, problemes: [] } as never;

describe("C37e : porte de la voie de reprise (tolérables, comme la voie principale)", () => {
  it("plafond atteint + défaut corrigeable non grave + note ≥ 85 : a_relire, jamais plafond_atteint", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(redigeSansProbleme);
    const { p, deposes, refus } = ports(async () => ({
      etat: "ok",
      sortie: sortie("a_corriger", 88, [echecB08]),
    }));
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).toHaveBeenCalledTimes(2);
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ demandeePar: "porte" })],
    });
    expect(refus.every((x) => x.code !== "plafond_atteint")).toBe(true);
  });

  it("défaut de page entière non grave (note ≥ 85) : a_relire, jamais un abandon", async () => {
    const { p, deposes } = ports(async () => ({
      etat: "ok",
      sortie: sortie("a_corriger", 88, [echecB08Page]),
    }));
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ section: "global", demandeePar: "porte" })],
    });
  });

  it("un défaut GRAVE (critère dur) au plafond reste un abandon", async () => {
    vi.mocked(reecrireSections).mockResolvedValue(redigeSansProbleme);
    const { p, deposes } = ports(async () => ({
      etat: "ok",
      sortie: sortie("a_corriger", 90, [echecDur]),
    }));
    expect(await lancerRelecture(depose, p)).toMatchObject({
      issue: "abandonne",
      code: "plafond_atteint",
    });
    expect(deposes).toHaveLength(0);
  });
});

describe("C37e : grave perdu au repli (jamais silencieux)", () => {
  const corr = { section: 0, probleme: "trop vague", attendu: "précis" };
  const grave = { section: 0, probleme: "chiffre_sans_source", attendu: "Retirer ou sourcer" };

  it("voie de reprise : correction non grave puis chiffre sans source : signalé en a_relire", async () => {
    vi.mocked(critiquerArticle).mockResolvedValueOnce({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [corr],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [grave],
      gravesAvant: [grave],
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    expect(deposes[0]).toMatchObject({
      correctionsARelire: expect.arrayContaining([
        expect.objectContaining({ probleme: "trop vague" }),
        expect.objectContaining({ probleme: "chiffre_sans_source" }),
      ]),
    });
  });

  it("voie principale : idem, le défaut grave figure dans correctionsARelire", async () => {
    vi.mocked(critiquerArticle).mockResolvedValueOnce({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [corr],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [grave],
      gravesAvant: [grave],
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(deposes[0]).toMatchObject({
      correctionsARelire: expect.arrayContaining([
        expect.objectContaining({ probleme: "chiffre_sans_source" }),
      ]),
    });
  });
});

describe("C37e : appel à l'action seulement dans l'introduction", () => {
  const avecCtaIntro: ArticleDepose = {
    ...depose,
    article: {
      ...depose.article,
      bodyHtml: `<p><a href="/fr/contact">Contact</a></p>${depose.article.bodyHtml}`,
    },
  };
  const defautVerif = (probleme: string) =>
    ({
      verdict: "a_corriger",
      tableau: [],
      corrections: [{ section: 0, probleme, attendu: "corriger" }],
      liensMorts: [],
      codeRefus: null,
    }) as never;

  it("ne consomme aucune réécriture : deux corrections du vérificateur ensuite, pas de plafond_atteint", async () => {
    vi.mocked(critiquerArticle).mockResolvedValueOnce({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [CTA],
    } as never);
    vi.mocked(verifierFaits)
      .mockResolvedValueOnce(defautVerif("a"))
      .mockResolvedValueOnce(defautVerif("b"))
      .mockResolvedValue({
        verdict: "verifie",
        tableau: [],
        corrections: [],
        liensMorts: [],
        codeRefus: null,
      } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: avecCtaIntro.article,
      problemes: [],
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerRelecture(avecCtaIntro, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).toHaveBeenCalledTimes(2);
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ probleme: "regle_de_marque" })],
    });
  });
});

describe("C37e : voie de reprise, corrections mêlées et reprises", () => {
  it("longueur + chiffre sans source : seul le grave est réécrit, la longueur part en a_relire", async () => {
    const grave = { section: 0, probleme: "chiffre_sans_source", attendu: "Retirer" };
    vi.mocked(critiquerArticle).mockResolvedValueOnce({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [longueur, grave],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue(redigeSansProbleme);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(vi.mocked(reecrireSections).mock.calls[0]![2]).toEqual([
      expect.objectContaining({ probleme: "chiffre_sans_source" }),
    ]);
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ probleme: "longueur_hors_fourchette" })],
    });
  });

  it("nonReecrites rendues par la réécriture : reprises en a_relire", async () => {
    vi.mocked(critiquerArticle).mockResolvedValueOnce({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [{ section: 0, probleme: "x", attendu: "y" }, CTA],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
      nonReecrites: [CTA],
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ probleme: "regle_de_marque" })],
    });
  });
});

describe("C37e : éditeur et vérificateur illisibles", () => {
  const illisibleEditeur = { verdict: "illisible", raison: "Éditeur illisible (JSON)" } as never;
  const illisibleVerif = { verdict: "illisible", raison: "Vérificateur illisible (JSON)" } as never;

  it("voie de reprise : éditeur illisible → abandon « autre » avec son motif", async () => {
    vi.mocked(editerForme).mockResolvedValue(illisibleEditeur);
    const { p } = ports(async () => porteOk);
    expect(await lancerRelecture(depose, p)).toMatchObject({
      issue: "abandonne",
      code: "autre",
      raison: "Éditeur illisible (JSON)",
    });
  });

  it("voie de reprise : vérificateur illisible → abandon « autre » avec son motif", async () => {
    vi.mocked(verifierFaits).mockResolvedValue(illisibleVerif);
    const { p } = ports(async () => porteOk);
    expect(await lancerRelecture(depose, p)).toMatchObject({
      issue: "abandonne",
      code: "autre",
      raison: "Vérificateur illisible (JSON)",
    });
  });

  it("voie principale : éditeur illisible → abandon « autre » avec son motif", async () => {
    vi.mocked(editerForme).mockResolvedValue(illisibleEditeur);
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "abandonne",
      code: "autre",
      raison: "Éditeur illisible (JSON)",
    });
  });

  it("voie principale : vérificateur illisible → abandon « autre » avec son motif", async () => {
    vi.mocked(verifierFaits).mockResolvedValue(illisibleVerif);
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "abandonne",
      code: "autre",
      raison: "Vérificateur illisible (JSON)",
    });
  });
});
