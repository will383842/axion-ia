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
  metaDescriptionDepuis,
  questionsFactuellesDepot,
  PanneEcriture,
  type ArticleDepose,
  type Besoin,
  type BriefPret,
  type PortsChaine,
} from "./orchestrateur";
import { JobAnnuleError } from "@/server/queue/lib/annulation-job";
import { contexteJob, executionAbandonnee } from "@/server/queue/lib/signal-job";
import { PlafondAtteintError } from "./roles/commun";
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

describe("lancerContenu : interrupteur", () => {
  it("chaîne éteinte : lève avant tout appel", async () => {
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "");
    const { p } = ports(async () => porteOk);
    await expect(lancerContenu(besoin, p)).rejects.toThrow(/éteinte/);
    expect(strategeBrief).not.toHaveBeenCalled();
  });
});

describe("lancerContenu : chemin nominal", () => {
  it("passe par tous les états et dépose en relecture humaine, jamais en publication", async () => {
    const { p, journal, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(journal).toEqual([
      "brief",
      "faits",
      "redige",
      "critique",
      "verifie",
      "edite",
      "porte",
      "a_relire",
    ]);
    expect(deposes).toHaveLength(1);
  });
});

describe("lancerContenu : pages réelles du site (lot 6)", () => {
  const besoinQ = {
    contenuId: "c1",
    sujetSensible: false,
    strateg: { besoin: { question: "Comment automatiser les notes de frais ?" } },
  } as unknown as Besoin;

  it("pagesReelles reçoit la question du besoin ; la liste est transmise au stratège", async () => {
    const { p } = ports(async () => porteOk);
    const pagesReelles = vi.fn(() => ["/fr/notes-de-frais"]);
    await lancerContenu(besoinQ, { ...p, pagesReelles });
    expect(pagesReelles).toHaveBeenCalledWith("Comment automatiser les notes de frais ?");
    const entree = vi.mocked(strategeBrief).mock.calls[0]![0];
    expect(entree.pagesReelles).toEqual(["/fr/notes-de-frais"]);
  });

  it("une fonction qui rend [] laisse l'entrée du stratège strictement inchangée", async () => {
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoinQ, { ...p, pagesReelles: () => [] });
    const entree = vi.mocked(strategeBrief).mock.calls[0]![0];
    expect("pagesReelles" in entree).toBe(false);
  });
});

describe("lancerContenu : titre commandé", () => {
  const question = "Usinage à Oyonnax : par où commencer ?";

  it("sujet du plan : le titre commandé arrive au rédacteur", async () => {
    const { p } = ports(async () => porteOk);
    const plan = { ...besoin, strateg: { besoin: { question }, contextePlan: {} } };
    await lancerContenu(plan as unknown as Besoin, p);
    expect(vi.mocked(redigerArticle).mock.calls[0]![0].titreCommande).toBe(question);
  });

  it("besoin sans plan : aucun titre commandé", async () => {
    const { p } = ports(async () => porteOk);
    await lancerContenu({ ...besoin, strateg: { besoin: { question } } } as unknown as Besoin, p);
    expect("titreCommande" in vi.mocked(redigerArticle).mock.calls[0]![0]).toBe(false);
  });
});

describe("lancerContenu : avertissements SEO du brief", () => {
  it("écrit une ligne « brief » du journal avec les avertissements, sans rien refuser", async () => {
    cheminNominal();
    vi.mocked(strategeBrief).mockResolvedValue({
      verdict: "brief_pret",
      brief: { motCle: "kw", intention: "information" },
      structure,
      relectureHumaineObligatoire: false,
      avertissements: ["h1_sans_mot_cle", "mot_cle_absent_h2"],
    } as never);
    const details: Array<{ etat: string; detail: string }> = [];
    const { p, refus } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, {
      ...p,
      journaliser: async (e) => void details.push({ etat: e.etat, detail: String(e.detail ?? "") }),
    });
    expect(
      details.some(
        (d) =>
          d.etat === "brief" &&
          d.detail.includes("avertissements SEO du brief") &&
          d.detail.includes("h1_sans_mot_cle, mot_cle_absent_h2"),
      ),
    ).toBe(true);
    expect(r.issue).toBe("a_relire");
    expect(refus).toHaveLength(0);
  });
});

describe("lancerContenu : abandons", () => {
  it("pas de matière : abandon classé, refus enregistré, rien d'autre n'est appelé", async () => {
    vi.mocked(strategeBrief).mockResolvedValue({
      verdict: "pas_de_matiere",
      raison: "r",
      codeRefus: "pas_de_matiere",
    } as never);
    const { p, refus, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "abandonne", code: "pas_de_matiere", etatAtteint: "brief" });
    expect(refus).toEqual([{ role: "strateg", code: "pas_de_matiere" }]);
    expect(collecterFaits).not.toHaveBeenCalled();
    expect(deposes).toHaveLength(0);
  });

  it("réponse du collecteur illisible : abandon", async () => {
    vi.mocked(collecterFaits).mockResolvedValue({
      verdict: "dossier_insuffisant",
      illisible: true,
      faits: [],
      ecartes: [],
      raison: "peu",
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "abandonne",
      code: "dossier_insuffisant",
    });
    expect(redigerArticle).not.toHaveBeenCalled();
  });

  it("plafond de coût levé par un rôle : abandon plafond_atteint", async () => {
    vi.mocked(redigerArticle).mockRejectedValue(new PlafondAtteintError("3 $", "redacteur"));
    const { p, refus } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "abandonne",
      code: "plafond_atteint",
    });
    expect(refus[0]).toEqual({ role: "redacteur", code: "plafond_atteint" });
  });

  it("erreur inattendue après rédaction : texte déposé, relecture obligatoire", async () => {
    vi.mocked(critiquerArticle).mockRejectedValue(new Error("réseau"));
    const { p, deposes } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(deposes).toHaveLength(1);
  });

  it("correction globale non grave de l'expert : relecture avec avertissement, sans réécriture ni abandon", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [{ section: "global", probleme: "ordre", attendu: "x" }],
    } as never);
    const { p } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(r.issue === "a_relire" && r.contenu.correctionsARelire?.[0]).toMatchObject({
      section: "global",
      probleme: "ordre",
      demandeePar: "expert",
    });
    expect(reecrireSections).not.toHaveBeenCalled();
  });

  it("l'expert demande toujours une réécriture de forme : aucune réécriture payante, relecture avec ses corrections (C44)", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [{ section: 0, probleme: "p", attendu: "a" }],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({ issue: "a_relire" });
    expect(reecrireSections).toHaveBeenCalledTimes(0);
    // Les avis partent avec l'appel de l'éditeur, déjà prévu.
    expect(vi.mocked(editerForme).mock.calls[0]?.[0].avis).toEqual([
      { section: 0, probleme: "p", attendu: "a" },
    ]);
  });

  it("l'expert abandonne pour le FOND : texte déposé, doute portant son code", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "abandonner",
      notes: {},
      corrections: [],
      codeRefus: "fait_non_source",
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });

  it("l'expert abandonne pour la FORME (style) : avertissement, l'article continue (C44)", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "abandonner",
      notes: {},
      corrections: [],
      codeRefus: "style",
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({ issue: "a_relire" });
  });
});

describe("lancerContenu : porte fail-closed", () => {
  it("porte en erreur : texte déposé, relecture obligatoire", async () => {
    const { p, deposes } = ports(async () => ({ etat: "erreur", message: "panne" }));
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(deposes).toHaveLength(1);
  });

  it("porte qui lève : texte déposé, relecture obligatoire", async () => {
    const { p, deposes } = ports(async () => {
      throw new Error("boom");
    });
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(deposes).toHaveLength(1);
  });

  it("critère bloquant absent de la sortie : jamais compté réussi, déposé à relire", async () => {
    const { p, deposes } = ports(async () => ({
      etat: "ok",
      sortie: { versionPorte: "v1", verdict: "publiable", note: 95, criteres: [] },
    }));
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire", contenu: { relectureObligatoire: true } });
    expect(deposes).toHaveLength(1);
  });

  it("verdict bloque sur un échec dur : brouillon à relire, refus enregistré par la porte", async () => {
    const dur: ResultatCritere = {
      id: "B01",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "0",
    };
    const { p, refus } = ports(async () => ({ etat: "ok", sortie: sortie("bloque", 60, [dur]) }));
    const r = await lancerContenu(besoin, p);
    expect(r).toMatchObject({ issue: "a_relire", contenu: { relectureObligatoire: true } });
    expect(refus.some((x) => x.role === "porte" && x.code === "doctrine")).toBe(true);
  });

  it("échec de FORME de la porte : aucune réécriture, dépôt avec avertissement (C44)", async () => {
    const corr: ResultatCritere = {
      id: "B08",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "1",
    };
    const compteurs: number[] = [];
    const porte = vi.fn(async (e: { reecrituresFaites: number }): Promise<ResultatAppelPorte> => {
      compteurs.push(e.reecrituresFaites);
      return e.reecrituresFaites === 0
        ? { etat: "ok", sortie: sortie("a_corriger", 78, [corr]) }
        : porteOk;
    });
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p } = ports(porte as PortsChaine["appelerPorte"]);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(compteurs).toEqual([0]);
    expect(reecrireSections).not.toHaveBeenCalled();
  });

  it("B17 seul (plafond du jour) : reporté, ni réécriture ni abandon", async () => {
    const b17: ResultatCritere = { id: "B17", etat: "echec", preuve: "p", raison: "r" };
    const { p } = ports(async () => ({ etat: "ok", sortie: sortie("a_corriger", 88, [b17]) }));
    expect(await lancerContenu(besoin, p)).toMatchObject({ issue: "reporte" });
    expect(reecrireSections).not.toHaveBeenCalled();
  });

  it("dérogeable seul (B06) : brouillon à relire, critère listé", async () => {
    const b06: ResultatCritere = {
      id: "B06",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "0",
    };
    const { p } = ports(async () => ({ etat: "ok", sortie: sortie("a_corriger", 80, [b06]) }));
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });
});

describe("lancerContenu : annulation du job en pleine chaîne", () => {
  it("un rôle lève `JobAnnuleError` : elle remonte telle quelle, aucun abandon, aucun refus", async () => {
    vi.mocked(redigerArticle).mockRejectedValue(new JobAnnuleError("job-1"));
    const { p, refus, journal, deposes } = ports(async () => porteOk);
    await expect(lancerContenu(besoin, p)).rejects.toBeInstanceOf(JobAnnuleError);
    expect(refus).toHaveLength(0);
    expect(journal).not.toContain("abandonne");
    expect(deposes).toHaveLength(0);
  });

  it("l'appel de la porte lève `JobAnnuleError` : ni « en attente », ni abandon", async () => {
    const { p, refus, journal } = ports(async () => {
      throw new JobAnnuleError("job-1");
    });
    await expect(lancerContenu(besoin, p)).rejects.toBeInstanceOf(JobAnnuleError);
    expect(refus).toHaveLength(0);
    expect(journal).not.toContain("abandonne");
  });

  it("non-régression : une autre erreur de rôle reste un abandon « autre »", async () => {
    vi.mocked(redigerArticle).mockRejectedValue(new Error("réseau"));
    const { p, refus } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({ issue: "abandonne", code: "autre" });
    expect(refus).toHaveLength(1);
  });
});

describe("lancerContenu : défauts relevés en relecture", () => {
  it("panne du journal après le dépôt : remonte, jamais d'abandon enregistré", async () => {
    const { p, refus } = ports(async () => porteOk);
    const q: PortsChaine = {
      ...p,
      journaliser: async (e) => {
        if (e.etat === "a_relire") throw new Error("journal en panne");
      },
    };
    await expect(lancerContenu(besoin, q)).rejects.toThrow(
      /Panne d.un port d.écriture.*journal en panne/,
    );
    expect(refus).toHaveLength(0);
  });

  it("abandon décidé par la porte : une seule ligne de refus par cause", async () => {
    const dur: ResultatCritere = {
      id: "B01",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "0",
    };
    const { p, refus } = ports(async () => ({ etat: "ok", sortie: sortie("bloque", 60, [dur]) }));
    await lancerContenu(besoin, p);
    expect(refus.filter((x) => x.code === "doctrine")).toHaveLength(1);
  });

  it("section « intro » de la porte : réécrite comme réponse directe", async () => {
    const corr: ResultatCritere = {
      id: "B01",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "intro",
    };
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const porte = async (e: { reecrituresFaites: number }): Promise<ResultatAppelPorte> =>
      e.reecrituresFaites === 0
        ? { etat: "ok", sortie: sortie("a_corriger", 78, [corr]) }
        : porteOk;
    const { p } = ports(porte as PortsChaine["appelerPorte"]);
    expect((await lancerContenu(besoin, p)).issue).toBe("a_relire");
    expect(vi.mocked(reecrireSections).mock.calls[0]![2]).toEqual([
      expect.objectContaining({ section: "directAnswer" }),
    ]);
  });

  it("section inconnue de la porte : brouillon à relire, critère listé", async () => {
    const corr: ResultatCritere = {
      id: "B01",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "pied de page",
    };
    const { p } = ports(async () => ({ etat: "ok", sortie: sortie("a_corriger", 78, [corr]) }));
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });

  it("chaîne éteinte en cours de route : reporté, plus aucun appel payant", async () => {
    vi.mocked(strategeBrief).mockImplementation((async () => {
      vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "");
      return {
        verdict: "brief_pret",
        brief: { motCle: "kw", intention: "information" },
        structure,
        relectureHumaineObligatoire: false,
      };
    }) as never);
    const { p, refus } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({ issue: "reporte" });
    expect(collecterFaits).not.toHaveBeenCalled();
    expect(refus).toHaveLength(0);
  });

  it("interrupteur d'un rôle éteint après rédaction : texte déposé sans appeler ce rôle", async () => {
    vi.stubEnv("CONTENT_CHAINE_ROLE_EXPERT", "");
    const { p } = ports(async () => porteOk);
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(critiquerArticle).not.toHaveBeenCalled();
  });

  it("le coût de la porte compte dans le plafond de 3 $ : brouillon à relire, plus de réécriture", async () => {
    const dur: ResultatCritere = {
      id: "B01",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "1",
    };
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p } = ports(async () => ({
      etat: "ok",
      sortie: sortie("a_corriger", 78, [dur]),
      coutUsd: 3.5,
    }));
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });

  it("verdict publiable mais coût réel de la porte au plafond : déposé, jamais abandonné (C44)", async () => {
    const { p, deposes } = ports(async () => ({
      etat: "ok",
      sortie: sortie("publiable", 95),
      coutUsd: 3.5,
    }));
    expect(await lancerContenu(besoin, p)).toMatchObject({ issue: "a_relire" });
    expect(deposes).toHaveLength(1);
  });

  it("réserve de porte aberrante (NaN) : retombe sur le défaut, pas de contournement", async () => {
    const { p, deposes } = ports(async () => ({
      etat: "ok",
      sortie: sortie("publiable", 95),
      coutUsd: 3.5,
    }));
    const r = await lancerContenu(besoin, { ...p, coutMaxPorteUsd: Number.NaN });
    expect(r).toMatchObject({ issue: "a_relire" });
    expect(deposes).toHaveLength(1);
  });

  it("coût de la porte vu par les rôles suivants : pas de réécriture au-delà de 3 $, texte déposé", async () => {
    const corr: ResultatCritere = {
      id: "B01",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "1",
    };
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p } = ports(async () => ({
      etat: "ok",
      sortie: sortie("a_corriger", 78, [corr]),
      coutUsd: 2.9,
    }));
    // Le plafond est atteint avant la 2e porte : dépôt, pas de second appel à la porte.
    const porte = vi.fn(p.appelerPorte);
    const r = await lancerContenu(besoin, { ...p, appelerPorte: porte });
    expect(r).toMatchObject({ issue: "a_relire", contenu: { relectureObligatoire: true } });
    expect(porte).toHaveBeenCalledTimes(1);
  });

  it("extinction après le verdict : le texte jugé est déposé à relire", async () => {
    const b06: ResultatCritere = {
      id: "B06",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "0",
    };
    const { p } = ports(async () => {
      vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "");
      return { etat: "ok", sortie: sortie("a_corriger", 80, [b06]) };
    });
    expect(await lancerContenu(besoin, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
  });

  it("le plafond de réécritures atteint sur une demande de l'expert : aucun refus écrit, relecture", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [{ section: 0, probleme: "p", attendu: "a" }],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p, refus } = ports(async () => porteOk);
    await lancerContenu(besoin, p);
    expect(refus).toEqual([]);
  });
});

describe("metaDescriptionDepuis", () => {
  it("sans ponctuation : coupe sur un mot entier, finit par un point, 140-160 caractères", () => {
    const m = metaDescriptionDepuis("mot ".repeat(80));
    expect(m.length).toBeLessThanOrEqual(160);
    expect(m.endsWith("mot.")).toBe(true);
  });

  it("coupe à la dernière fin de phrase quand elle tient dans 160 caractères", () => {
    const phrase1 = `${"un mot utile ".repeat(11)}final.`;
    const m = metaDescriptionDepuis(`${phrase1} ${"autre phrase ".repeat(20)}`);
    expect(m).toBe(phrase1);
    expect(m.length).toBeGreaterThanOrEqual(140);
  });

  it("garde la dernière phrase entière, même sous 140 caractères", () => {
    const phrase1 =
      "Les petites séries en usinage sont rentables quand le temps de réglage est compté dans chaque devis et revu après.";
    const m = metaDescriptionDepuis(
      `${phrase1} Sur un petit lot, la programmation, la préparation et le réglage pèsent lourd sur chaque pièce produite.`,
    );
    expect(m).toBe(phrase1);
    expect(m.length).toBeLessThan(140);
  });

  it("ne prend ni « etc. » ni « M. » pour une fin de phrase", () => {
    const m = metaDescriptionDepuis(
      "Voici le cas. Les devis, plannings, etc. sont suivis par M. Durand chaque semaine avec toute son équipe et revus ensuite par la direction au complet " +
        "pour décider de la suite à donner.",
    );
    expect(m).toBe("Voici le cas.");
  });

  it("première phrase trop longue : ni mot de liaison ni virgule en fin", () => {
    // La coupe tombe juste après « la programmation, la ».
    const debut = `${"calcul ".repeat(19)}la programmation, la`;
    const m = metaDescriptionDepuis(`${debut} préparation et le réglage de la machine comptent.`);
    expect(m).toBe(`${"calcul ".repeat(19)}la programmation.`);
    expect(m.length).toBeLessThanOrEqual(160);
  });

  it("un texte court sans point final reçoit un point", () => {
    expect(metaDescriptionDepuis("Une réponse courte")).toBe("Une réponse courte.");
  });
});

// ─── Reprise après panne (§ 3.4 : points de reprise, test 18) ────────────────

const briefPret = {
  verdict: "brief_pret",
  brief: { motCle: "kw", intention: "information" },
  structure,
  relectureHumaineObligatoire: false,
} as unknown as BriefPret;
const faitsFixture = [
  {
    enonce: "e",
    valeur: null,
    extrait: "x",
    url: "https://a.fr",
    editeur: null,
    datePublication: "2026-01-01",
    confiance: "haute",
    texteReference: false,
  },
] as never;

describe("lancerContenu : points de reprise", () => {
  it("panne d'écriture après le brief : la relance relit brief et faits, R2 et R3 ne sont pas rappelés", async () => {
    const memoire: { brief?: BriefPret; faits?: unknown } = {};
    const { p } = ports(async () => porteOk);
    const reprise: PortsChaine = {
      ...p,
      memoriserBrief: async (_id, b) => void (memoire.brief = b),
      memoriserFaits: async (_id, f) => void (memoire.faits = f),
      relireBrief: async () => memoire.brief ?? null,
      relireFaits: async () => (memoire.faits as never) ?? null,
    };
    vi.mocked(collecterFaits).mockResolvedValue({
      verdict: "dossier_complet",
      faits: faitsFixture,
      ecartes: [],
      raison: null,
    } as never);
    // 1re exécution : le journal tombe à la rédaction, après brief et faits écrits.
    const enPanne: PortsChaine = {
      ...reprise,
      journaliser: async (e) => {
        if (e.etat === "redige") throw new Error("journal en panne");
      },
    };
    await expect(lancerContenu(besoin, enPanne)).rejects.toBeInstanceOf(PanneEcriture);
    expect(strategeBrief).toHaveBeenCalledTimes(1);
    expect(collecterFaits).toHaveBeenCalledTimes(1);
    // 2e exécution (BullMQ retente) : tout est relu, rien n'est repayé.
    const { p: p2, journal } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, { ...reprise, journaliser: p2.journaliser });
    expect(r.issue).toBe("a_relire");
    expect(strategeBrief).toHaveBeenCalledTimes(1);
    expect(collecterFaits).toHaveBeenCalledTimes(1);
    expect(journal[0]).toBe("brief");
    expect(redigerArticle).toHaveBeenCalledTimes(1);
  });

  it("brief relu mais pas de faits écrits : R2 n'est pas rappelé, R3 l'est", async () => {
    const { p } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, {
      ...p,
      relireBrief: async () => briefPret,
      relireFaits: async () => null,
    });
    expect(r.issue).toBe("a_relire");
    expect(strategeBrief).not.toHaveBeenCalled();
    expect(collecterFaits).toHaveBeenCalledTimes(1);
  });

  it("des faits sans brief relu sont ignorés : le dossier répond aux questions d'UN brief", async () => {
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoin, {
      ...p,
      relireBrief: async () => null,
      relireFaits: async () => faitsFixture,
    });
    expect(strategeBrief).toHaveBeenCalledTimes(1);
    expect(collecterFaits).toHaveBeenCalledTimes(1);
  });

  it("brief relu : l'interrupteur d'un rôle éteint arrête quand même avant son appel", async () => {
    vi.stubEnv("CONTENT_CHAINE_ROLE_REDACTEUR", "");
    const { p } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, {
      ...p,
      relireBrief: async () => briefPret,
      relireFaits: async () => faitsFixture,
    });
    expect(r.issue).toBe("reporte");
    expect(redigerArticle).not.toHaveBeenCalled();
  });

  it("lecture du point de reprise en échec : PanneEcriture, jamais un second paiement à l'aveugle", async () => {
    const { p } = ports(async () => porteOk);
    await expect(
      lancerContenu(besoin, {
        ...p,
        relireBrief: async () => {
          throw new Error("base injoignable");
        },
      }),
    ).rejects.toBeInstanceOf(PanneEcriture);
    expect(strategeBrief).not.toHaveBeenCalled();
  });

  it("écriture du brief en échec : PanneEcriture avant de payer R3", async () => {
    const { p, refus } = ports(async () => porteOk);
    await expect(
      lancerContenu(besoin, {
        ...p,
        memoriserBrief: async () => {
          throw new Error("écriture refusée");
        },
      }),
    ).rejects.toBeInstanceOf(PanneEcriture);
    expect(collecterFaits).not.toHaveBeenCalled();
    expect(refus).toHaveLength(0);
  });
});

// ─── Voie dépôt (§ 3.3, test 24) ─────────────────────────────────────────────

const depose: ArticleDepose = {
  contenuId: "d1",
  titre: "Comment choisir un outil d'IA ?",
  motCle: "kw",
  article: {
    directAnswer: "Choisir un outil d'IA se fait selon votre besoin réel.",
    bodyHtml: `<h2>Comment choisir un outil d'IA ?</h2><p>Environ 60 % des PME testent un outil. Voyez le budget.</p>${REMPLISSAGE}<ul><li>Budget</li></ul>`,
    faq: [{ question: "Combien ?", answer: "Entre 20 et 50 euros par mois." }],
    h1DansSortieBrute: false,
  },
  sourcesDeclarees: [{ url: "https://www.insee.fr/etude", titre: "Étude INSEE" }],
  structure: { ...structure, intention: "informational", faitsACollecter: [] } as never,
  sujetSensible: false,
};

function ordre(...fns: unknown[]): number[] {
  return fns.map((f) => {
    const m = f as { mock: { invocationCallOrder: number[] } };
    return m.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
  });
}

describe("lancerRelecture : ordre des rôles", () => {
  it("R3 → R5 → R6 → R7 → porte ; R2 n'est jamais lancé ; relecture obligatoire", async () => {
    const porte = vi.fn(async (): Promise<ResultatAppelPorte> => porteOk);
    const { p, journal, deposes } = ports(porte);
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    const o = ordre(collecterFaits, critiquerArticle, verifierFaits, editerForme);
    expect(o).toEqual([...o].sort((a, b) => a - b));
    expect(porte.mock.invocationCallOrder[0]!).toBeGreaterThan(o[3]!);
    expect(strategeBrief).not.toHaveBeenCalled();
    expect(redigerArticle).not.toHaveBeenCalled();
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(journal).toEqual(["faits", "critique", "verifie", "edite", "porte", "a_relire"]);
    expect(deposes).toHaveLength(1);
    expect(deposes[0]).toMatchObject({
      contenuId: "d1",
      titre: depose.titre,
      relectureObligatoire: true,
    });
    expect(deposes[0]).not.toHaveProperty("correctionsARelire");
  });

  it("R3 reçoit le titre comme sujet, les sources déclarées et les phrases chiffrées comme consignes", async () => {
    const { p } = ports(async () => porteOk);
    await lancerRelecture(depose, p);
    const entree = vi.mocked(collecterFaits).mock.calls[0]![0];
    expect(entree.sujet).toBe(depose.titre);
    expect(entree.questionsFactuelles[0]).toContain("https://www.insee.fr/etude");
    expect(entree.questionsFactuelles.join("\n")).toContain("60 %");
    expect(entree.questionsFactuelles.join("\n")).toContain("20 et 50 euros");
    expect(entree.sujetSensible).toBe(false);
  });

  it("plan reconstruit depuis l'article : ses intertitres n'autorisent aucun chiffre", async () => {
    const { p } = ports(async () => porteOk);
    await lancerRelecture(depose, p);
    expect(vi.mocked(verifierFaits).mock.calls[0]![0]).not.toHaveProperty("intertitresDuPlan");
    expect(vi.mocked(editerForme).mock.calls[0]![0]).toMatchObject({ planReconstruit: true });
  });

  it("chaîne éteinte : lève avant tout appel", async () => {
    vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "");
    const { p } = ports(async () => porteOk);
    await expect(lancerRelecture(depose, p)).rejects.toThrow(/éteinte/);
    expect(collecterFaits).not.toHaveBeenCalled();
  });

  it("rôle de la voie éteint (expert) : reporté avant son appel", async () => {
    vi.stubEnv("CONTENT_CHAINE_ROLE_EXPERT", "");
    const { p } = ports(async () => porteOk);
    expect(await lancerRelecture(depose, p)).toMatchObject({ issue: "reporte" });
    expect(critiquerArticle).not.toHaveBeenCalled();
  });

  it("collecteur illisible : le texte de l'auteur part à relire, ni critique ni réécriture", async () => {
    vi.mocked(collecterFaits).mockResolvedValue({
      verdict: "dossier_insuffisant",
      illisible: true,
      faits: [],
      ecartes: [],
      raison: "peu",
    } as never);
    const { p, refus, deposes } = ports(async () => porteOk);
    expect(await lancerRelecture(depose, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(refus).toEqual([{ role: "collecteur", code: "dossier_insuffisant" }]);
    expect(critiquerArticle).not.toHaveBeenCalled();
    expect(deposes).toHaveLength(1);
  });

  it("faits déjà écrits (reprise) : R3 n'est pas rappelé", async () => {
    const { p, journal } = ports(async () => porteOk);
    const r = await lancerRelecture(depose, { ...p, relireFaits: async () => faitsFixture });
    expect(r.issue).toBe("a_relire");
    expect(collecterFaits).not.toHaveBeenCalled();
    expect(journal[0]).toBe("faits");
  });

  it("faits écrits au fil de l'eau : une panne ensuite ne les perd pas", async () => {
    vi.mocked(collecterFaits).mockResolvedValue({
      verdict: "dossier_complet",
      faits: faitsFixture,
      ecartes: [],
      raison: null,
    } as never);
    const ecrits: unknown[] = [];
    const { p } = ports(async () => porteOk);
    await lancerRelecture(depose, { ...p, memoriserFaits: async (_i, f) => void ecrits.push(f) });
    expect(ecrits).toEqual([faitsFixture]);
  });

  it("plafond de coût : le coût de la porte ne fait plus abandonner un article jugé publiable (C44)", async () => {
    const { p, deposes } = ports(async () => ({
      etat: "ok",
      sortie: sortie("publiable", 95),
      coutUsd: 3.5,
    }));
    expect(await lancerRelecture(depose, p)).toMatchObject({ issue: "a_relire" });
    expect(deposes).toHaveLength(1);
  });

  it("porte en erreur : texte de l'auteur à relire, échec fermé", async () => {
    const { p, deposes } = ports(async () => ({ etat: "erreur", message: "panne" }));
    expect(await lancerRelecture(depose, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(deposes).toHaveLength(1);
  });
});

describe("lancerRelecture : réécriture par R4 (Q5 : oui par défaut)", () => {
  const critiqueReecrire = {
    verdict: "reecrire",
    notes: {},
    codeRefus: null,
    corrections: [{ section: 0, probleme: "p", attendu: "a" }],
  };

  it("par défaut la réécriture est autorisée : l'expert la demande, R4 réécrit puis la chaîne reprend", async () => {
    vi.mocked(critiquerArticle)
      .mockResolvedValueOnce({
        ...critiqueReecrire,
        corrections: [{ section: 0, probleme: "chiffre_sans_source", attendu: "a" }],
      } as never)
      .mockResolvedValue({ verdict: "ok", notes: {}, corrections: [], codeRefus: null } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p, journal } = ports(async () => porteOk);
    const r = await lancerRelecture(depose, p);
    expect(r).toMatchObject({ issue: "a_relire", contenu: { reecrituresFaites: 1 } });
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(collecterFaits).toHaveBeenCalledTimes(1);
    expect(strategeBrief).not.toHaveBeenCalled();
    expect(journal).toEqual([
      "faits",
      "critique",
      "redige",
      "critique",
      "verifie",
      "edite",
      "porte",
      "a_relire",
    ]);
  });

  it("défaut non grave demandé par l'expert : aucune réécriture, a_relire, jamais d'abandon (C37d, C44)", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue(critiqueReecrire as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p, refus, deposes } = ports(async () => porteOk);
    expect(await lancerRelecture(depose, p)).toMatchObject({ issue: "a_relire" });
    expect(reecrireSections).toHaveBeenCalledTimes(0);
    expect(refus).toEqual([]);
    expect(deposes).toHaveLength(1);
  });

  it("une réécriture de fond au plus : au deuxième besoin d'un défaut GRAVE, texte à relire, refus imputé à l'expert (C44)", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      ...critiqueReecrire,
      corrections: [{ section: 0, probleme: "chiffre_sans_source", attendu: "Retirer" }],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p, refus } = ports(async () => porteOk);
    expect(await lancerRelecture(depose, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(refus).toEqual([{ role: "expert", code: "plafond_atteint" }]);
  });

  it("correction globale non grave : a_relire, jamais de réécriture à l'aveugle (C37d)", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      ...critiqueReecrire,
      corrections: [{ section: "global", probleme: "ordre", attendu: "x" }],
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerRelecture(depose, p)).toMatchObject({ issue: "a_relire" });
    expect(reecrireSections).not.toHaveBeenCalled();
  });

  it("correction globale GRAVE : à relire, jamais de réécriture à l'aveugle", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      ...critiqueReecrire,
      corrections: [{ section: "global", probleme: "html_interdit", attendu: "x" }],
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerRelecture(depose, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(reecrireSections).not.toHaveBeenCalled();
  });

  it("verdict de la porte corrigeable : une réécriture ciblée, puis relecture (compteur à 1)", async () => {
    const corr: ResultatCritere = {
      id: "B01",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "1",
    };
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const porte = async (e: { reecrituresFaites: number }): Promise<ResultatAppelPorte> =>
      e.reecrituresFaites === 0
        ? { etat: "ok", sortie: sortie("a_corriger", 78, [corr]) }
        : porteOk;
    const { p } = ports(porte as PortsChaine["appelerPorte"]);
    expect(await lancerRelecture(depose, p)).toMatchObject({ issue: "a_relire" });
    expect(vi.mocked(reecrireSections).mock.calls[0]![2]).toEqual([
      expect.objectContaining({ section: 1 }),
    ]);
  });

  it("l'interrupteur de R4 éteint bloque quand la réécriture est permise et demandée", async () => {
    vi.stubEnv("CONTENT_CHAINE_ROLE_REDACTEUR", "");
    vi.mocked(critiquerArticle).mockResolvedValue({
      ...critiqueReecrire,
      corrections: [{ section: 0, probleme: "chiffre_sans_source", attendu: "a" }],
    } as never);
    const { p } = ports(async () => porteOk);
    expect(await lancerRelecture(depose, p)).toMatchObject({ issue: "reporte" });
    expect(reecrireSections).not.toHaveBeenCalled();
  });
});

describe("lancerRelecture : réécriture interdite (reecritureAutorisee = false)", () => {
  const sansReecriture: ArticleDepose = { ...depose, reecritureAutorisee: false };

  it("R4 n'est jamais appelé : les corrections de l'expert et du vérificateur sortent en a_relire, listées", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [{ section: 0, probleme: "trop vague", attendu: "précis" }],
    } as never);
    vi.mocked(verifierFaits).mockResolvedValue({
      verdict: "a_corriger",
      tableau: [],
      corrections: [{ section: 1, probleme: "chiffre non sourcé", attendu: "sourcer" }],
      liensMorts: [],
      codeRefus: null,
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerRelecture(sansReecriture, p);
    expect(r.issue).toBe("a_relire");
    expect(redigerArticle).not.toHaveBeenCalled();
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(strategeBrief).not.toHaveBeenCalled();
    // Toute la chaîne a tourné une fois : le texte n'a pas changé, inutile de boucler.
    expect(critiquerArticle).toHaveBeenCalledTimes(1);
    expect(verifierFaits).toHaveBeenCalledTimes(1);
    expect(deposes[0]).toMatchObject({
      reecrituresFaites: 0,
      relectureObligatoire: true,
      correctionsARelire: [
        { section: 0, probleme: "trop vague", demandeePar: "expert" },
        { section: 1, probleme: "chiffre non sourcé", demandeePar: "verificateur" },
      ],
    });
  });

  it("l'interrupteur de R4 éteint ne bloque pas : R4 n'est pas sur le chemin", async () => {
    vi.stubEnv("CONTENT_CHAINE_ROLE_REDACTEUR", "");
    const { p } = ports(async () => porteOk);
    expect((await lancerRelecture(sansReecriture, p)).issue).toBe("a_relire");
  });

  it("résidus de l'éditeur : listés, jamais renvoyés à R4", async () => {
    vi.mocked(editerForme).mockResolvedValue({
      verdict: "inchange",
      article,
      motifRejet: null,
      renvoiR4: [{ section: 2, probleme: "liste trop longue", attendu: "couper" }],
      problemesResiduels: [],
      avertissements: [],
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    expect((await lancerRelecture(sansReecriture, p)).issue).toBe("a_relire");
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [{ section: 2, demandeePar: "editeur" }],
    });
  });

  it("porte « à corriger » : pas de réécriture, le verdict est listé pour l'humain", async () => {
    const corr: ResultatCritere = {
      id: "B08",
      etat: "echec",
      preuve: "p",
      raison: "r",
      section: "1",
    };
    const { p, deposes, refus } = ports(async () => ({
      etat: "ok",
      sortie: sortie("a_corriger", 78, [corr]),
    }));
    expect((await lancerRelecture(sansReecriture, p)).issue).toBe("a_relire");
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ section: 1, demandeePar: "porte" })],
    });
    expect(refus.some((x) => x.role === "porte")).toBe(true);
  });

  it("porte non évaluée : texte déposé à relire, jamais compté réussi", async () => {
    const { p, deposes } = ports(async () => ({
      etat: "ok",
      sortie: { versionPorte: "v1", verdict: "publiable", note: 95, criteres: [] },
    }));
    expect(await lancerRelecture(sansReecriture, p)).toMatchObject({
      issue: "a_relire",
      contenu: { relectureObligatoire: true },
    });
    expect(deposes).toHaveLength(1);
  });

  it("panne du journal après le dépôt : remonte, aucun abandon enregistré", async () => {
    const { p, refus } = ports(async () => porteOk);
    await expect(
      lancerRelecture(sansReecriture, {
        ...p,
        journaliser: async (e) => {
          if (e.etat === "a_relire") throw new Error("journal en panne");
        },
      }),
    ).rejects.toBeInstanceOf(PanneEcriture);
    expect(refus).toHaveLength(0);
  });
});

describe("questionsFactuellesDepot", () => {
  it("sources déclarées d'abord, puis phrases chiffrées, sans doublon", () => {
    const q = questionsFactuellesDepot(depose);
    expect(q[0]).toContain("Étude INSEE");
    expect(q.filter((x) => x.includes("60 %"))).toHaveLength(1);
    expect(q.some((x) => x.includes("Voyez le budget"))).toBe(false);
  });

  it("borné à 15 questions", () => {
    const beaucoup: ArticleDepose = {
      ...depose,
      sourcesDeclarees: Array.from({ length: 9 }, (_, i) => ({
        url: `https://s${i}.fr`,
        titre: `S${i}`,
      })),
      article: {
        ...depose.article,
        bodyHtml: Array.from({ length: 30 }, (_, i) => `<p>Chiffre ${i + 1} établi.</p>`).join(""),
      },
    };
    expect(questionsFactuellesDepot(beaucoup).length).toBeLessThanOrEqual(15);
  });

  it("sans source ni chiffre : une question de repli sur le titre", () => {
    const nu: ArticleDepose = {
      ...depose,
      sourcesDeclarees: [],
      article: { ...depose.article, bodyHtml: "<p>Texte.</p>", faq: [], directAnswer: "Oui." },
    };
    expect(questionsFactuellesDepot(nu)).toEqual([`Quels faits sourcés étayent « ${nu.titre} » ?`]);
  });
});

// ─── R4 : points de reprise après l'écriture et le verdict ───────────────────

describe("lancerContenu : arrêt après le délai maximal", () => {
  it.each([
    ["délai dépassé : le texte rédigé, pas encore mémorisé, est gardé", true, 1],
    ["annulation seule : rien n'est écrit", false, 0],
  ])("%s", async (_cas, delai, attendu) => {
    const controller = new AbortController();
    vi.mocked(critiquerArticle).mockImplementation(async () => {
      if (delai) controller.abort();
      throw new JobAnnuleError("c1");
    });
    const memoriser = vi.fn(async () => undefined);
    const { p } = ports(async () => porteOk);
    await expect(
      contexteJob.run({ jobId: "c1", controller, delaiMs: 1 }, () =>
        lancerContenu(besoin, { ...p, executionAbandonnee, memoriserArticle: memoriser }),
      ),
    ).rejects.toMatchObject({ name: "JobAnnuleError" });
    expect(memoriser).toHaveBeenCalledTimes(attendu);
  });

  it("forme réparée puis délai dépassé à la porte : le texte mémorisé (et son verdict) n'est pas réécrit", async () => {
    const controller = new AbortController();
    const memoriser = vi.fn(async () => undefined);
    const reparer = vi.fn((e: { article: object; metaDescription: string }) => ({
      article: { ...e.article },
      metaDescription: e.metaDescription,
      reparations: ["essai"],
    }));
    const { p } = ports(async () => {
      controller.abort();
      throw new JobAnnuleError("c1");
    });
    await expect(
      contexteJob.run({ jobId: "c1", controller, delaiMs: 1 }, () =>
        lancerContenu(besoin, {
          ...p,
          executionAbandonnee,
          memoriserArticle: memoriser,
          reparerAvantPorte: reparer as unknown as NonNullable<PortsChaine["reparerAvantPorte"]>,
        }),
      ),
    ).rejects.toMatchObject({ name: "JobAnnuleError" });
    expect(reparer).toHaveBeenCalledTimes(1);
    expect(memoriser).toHaveBeenCalledTimes(1);
  });
});

describe("lancerContenu : reprise après écriture (R4)", () => {
  const b17: ResultatCritere = { id: "B17", etat: "echec", preuve: "p", raison: "r" };

  function memoireReprise() {
    const m: {
      article?: unknown;
      reecritures?: number;
      verdict?: SortiePorte;
    } = {};
    const portsReprise: Partial<PortsChaine> = {
      relireBrief: async () => briefPret,
      relireFaits: async () => faitsFixture,
      memoriserArticle: async (_id, a, r) => {
        m.article = a;
        m.reecritures = r;
        delete m.verdict;
      },
      memoriserVerdict: async (_id, v) => void (m.verdict = v),
      relireReprise: async () =>
        m.article
          ? ({
              article: m.article,
              reecritures: m.reecritures ?? 0,
              ...(m.verdict ? { verdict: m.verdict } : {}),
            } as never)
          : null,
    };
    return portsReprise;
  }

  it("un report à la porte (B17) puis la reprise ne repaient ni rédaction, ni critique, ni vérification, ni édition", async () => {
    const mem = memoireReprise();
    let porteAppels = 0;
    const { p } = ports(async () => {
      porteAppels += 1;
      return porteAppels === 1 ? { etat: "ok", sortie: sortie("a_corriger", 88, [b17]) } : porteOk;
    });
    const complet: PortsChaine = { ...p, ...mem };
    expect(await lancerContenu(besoin, complet)).toMatchObject({ issue: "reporte" });
    expect(redigerArticle).toHaveBeenCalledTimes(1);
    expect(critiquerArticle).toHaveBeenCalledTimes(1);
    expect(verifierFaits).toHaveBeenCalledTimes(1);
    expect(editerForme).toHaveBeenCalledTimes(1);

    // Lendemain : le plafond est remis à zéro, la porte seule est rejouée (le verdict était un report).
    expect((await lancerContenu(besoin, complet)).issue).toBe("a_relire");
    expect(redigerArticle).toHaveBeenCalledTimes(1);
    expect(critiquerArticle).toHaveBeenCalledTimes(1);
    expect(verifierFaits).toHaveBeenCalledTimes(1);
    expect(editerForme).toHaveBeenCalledTimes(1);
    expect(porteAppels).toBe(2);
  });

  it("un verdict déjà rendu (panne après la porte) est relu : la porte n'est pas repayée", async () => {
    const mem = memoireReprise();
    let porteAppels = 0;
    const { p } = ports(async () => {
      porteAppels += 1;
      return porteOk;
    });
    const enPanne: PortsChaine = {
      ...p,
      ...mem,
      deposerEnRelecture: async () => {
        throw new Error("file de relecture en panne");
      },
    };
    await expect(lancerContenu(besoin, enPanne)).rejects.toBeInstanceOf(PanneEcriture);
    expect(porteAppels).toBe(1);
    const r = await lancerContenu(besoin, { ...p, ...mem });
    expect(r.issue).toBe("a_relire");
    expect(porteAppels).toBe(1);
    expect(redigerArticle).toHaveBeenCalledTimes(1);
  });

  it("plafond du jour testé AVANT d'écrire : report sans rien payer", async () => {
    const { p } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, {
      ...p,
      relireBrief: async () => briefPret,
      relireFaits: async () => faitsFixture,
      verifierAvantEcriture: async () => "plafond du jour atteint",
    });
    expect(r.issue).toBe("reporte");
    expect(redigerArticle).not.toHaveBeenCalled();
  });

  it("reprise : un dépassement mémorisé et relu au registre n'est compté qu'une fois", async () => {
    const budget = (usd: string) => ({
      section: "global" as const,
      probleme: "budget_depasse",
      attendu: `Budget dépassé après un appel déjà payé : rôle collecteur à ${usd} $`,
      demandeePar: "orchestrateur" as const,
      nature: "doute" as const,
    });
    const mem = {
      ...memoireReprise(),
      relireReprise: async () => ({ article, reecritures: 0, avis: [budget("1.40")] }) as never,
    };
    const { p, deposes } = ports(async () => porteOk);
    await lancerContenu(besoin, {
      ...p,
      ...mem,
      depensesAnterieures: async () => ({ collecteur: 1.46 }),
    });
    const budgets = (
      deposes[0] as { correctionsARelire: Array<{ probleme: string }> }
    ).correctionsARelire.filter((c) => c.probleme === "budget_depasse");
    expect(budgets).toHaveLength(1);
  });

  it("un article repris n'est pas soumis au test d'avant écriture (déjà payé)", async () => {
    const mem = {
      ...memoireReprise(),
      relireReprise: async () => ({ article, reecritures: 0 }) as never,
    };
    const verifier = vi.fn(async () => "plafond du jour atteint");
    const { p } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, { ...p, ...mem, verifierAvantEcriture: verifier });
    expect(r.issue).toBe("a_relire");
    expect(verifier).not.toHaveBeenCalled();
    expect(redigerArticle).not.toHaveBeenCalled();
  });

  it("une reprise sans brief ou sans faits relus est ignorée : on repart de zéro", async () => {
    const relire = vi.fn(async () => ({ article, reecritures: 0 }) as never);
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoin, { ...p, relireReprise: relire });
    expect(relire).not.toHaveBeenCalled();
    expect(redigerArticle).toHaveBeenCalledTimes(1);
  });
});

// ─── LOT 2 : consignes éditoriales transmises aux rôles ──────────────────────

describe("lancerContenu : consignes éditoriales (LOT 2)", () => {
  const consignes = { conviction: true, registre: "direct" } as const;

  it("le port consignes est transmis au stratège, au rédacteur et à l'expert", async () => {
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoin, { ...p, consignes });
    expect(vi.mocked(strategeBrief).mock.calls[0]![0]).toMatchObject({ consignes });
    expect(vi.mocked(redigerArticle).mock.calls[0]![0]).toMatchObject({ consignes });
    expect(vi.mocked(critiquerArticle).mock.calls[0]![0]).toMatchObject({ consignes });
  });

  it("sans port consignes : aucune clé consignes n'est ajoutée aux entrées", async () => {
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoin, p);
    expect(vi.mocked(strategeBrief).mock.calls[0]![0]).not.toHaveProperty("consignes");
    expect(vi.mocked(redigerArticle).mock.calls[0]![0]).not.toHaveProperty("consignes");
    expect(vi.mocked(critiquerArticle).mock.calls[0]![0]).not.toHaveProperty("consignes");
  });

  it("relecture : réécriture et critique reçoivent les consignes", async () => {
    vi.mocked(critiquerArticle)
      .mockResolvedValueOnce({
        verdict: "reecrire",
        notes: {},
        codeRefus: null,
        corrections: [{ section: 0, probleme: "chiffre_sans_source", attendu: "a" }],
      } as never)
      .mockResolvedValue({ verdict: "ok", notes: {}, corrections: [], codeRefus: null } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p } = ports(async () => porteOk);
    await lancerRelecture(depose, { ...p, consignes });
    expect(vi.mocked(reecrireSections).mock.calls[0]![0]).toMatchObject({ consignes });
    expect(vi.mocked(critiquerArticle).mock.calls[0]![0]).toMatchObject({ consignes });
  });

  it("reprise avec brief déjà formé : le stratège n'est pas appelé, le rédacteur reçoit les consignes", async () => {
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoin, {
      ...p,
      consignes,
      relireBrief: async () => briefPret,
    });
    expect(strategeBrief).not.toHaveBeenCalled();
    expect(vi.mocked(redigerArticle).mock.calls[0]![0]).toMatchObject({ consignes });
  });
});

// ─── LOT 7 : exemples récents du secteur ──────────────────────────────────────

describe("lancerContenu : exemples récents du secteur (LOT 7)", () => {
  const exemples = {
    titresRecents: ["Titre récent"],
    tachesSecteur: ["Tâche : avant → après."],
    tachesDejaUtilisees: ["Tâche"],
  };
  const besoinSecteur = { ...besoin, secteurSlug: "btp_immobilier" } as Besoin;

  it("port absent : aucune clé exemples n'est ajoutée aux entrées", async () => {
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoinSecteur, p);
    expect(vi.mocked(strategeBrief).mock.calls[0]![0]).not.toHaveProperty("exemples");
    expect(vi.mocked(redigerArticle).mock.calls[0]![0]).not.toHaveProperty("exemples");
  });

  it("exemples lus UNE fois, passés au stratège et au rédacteur", async () => {
    const { p } = ports(async () => porteOk);
    const lire = vi.fn(async () => exemples);
    await lancerContenu(besoinSecteur, { ...p, exemplesRecents: lire });
    expect(lire).toHaveBeenCalledTimes(1);
    expect(lire).toHaveBeenCalledWith("btp_immobilier");
    expect(vi.mocked(strategeBrief).mock.calls[0]![0]).toMatchObject({ exemples });
    expect(vi.mocked(redigerArticle).mock.calls[0]![0]).toMatchObject({ exemples });
  });

  it("la critique reçoit le secteur du sujet, jamais le métier du lecteur", async () => {
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoinSecteur, p);
    const vu = vi.mocked(critiquerArticle).mock.calls[0]![0] as unknown as { secteur: string };
    expect(vu.secteur).toBe("btp immobilier");
    vi.mocked(critiquerArticle).mockClear();
    await lancerContenu(besoin, p);
    const sans = vi.mocked(critiquerArticle).mock.calls[0]![0] as unknown as { secteur: string };
    expect(sans.secteur).toBe("tous secteurs (sujet transversal)");
  });

  it("la tâche imposée par le titre n'est jamais « déjà utilisée »", async () => {
    const { p } = ports(async () => porteOk);
    const deux = { ...exemples, tachesDejaUtilisees: ["Tâche", "Autre tâche"] };
    await lancerContenu({ ...besoinSecteur, tacheSujet: "Tâche" } as Besoin, {
      ...p,
      exemplesRecents: async () => deux,
    });
    const vu = vi.mocked(strategeBrief).mock.calls[0]![0] as unknown as {
      exemples: typeof exemples;
    };
    expect(vu.exemples.tachesDejaUtilisees).toEqual(["Autre tâche"]);
    const vuRedac = vi.mocked(redigerArticle).mock.calls[0]![0] as unknown as {
      exemples: typeof exemples;
    };
    expect(vuRedac.exemples.tachesDejaUtilisees).toEqual(["Autre tâche"]);
  });

  it("sujet sans secteur : le port n'est pas appelé", async () => {
    const { p } = ports(async () => porteOk);
    const lire = vi.fn(async () => exemples);
    await lancerContenu(besoin, { ...p, exemplesRecents: lire });
    expect(lire).not.toHaveBeenCalled();
    expect(vi.mocked(strategeBrief).mock.calls[0]![0]).not.toHaveProperty("exemples");
  });

  it("un échec de lecture ne casse jamais la génération", async () => {
    const { p } = ports(async () => porteOk);
    const r = await lancerContenu(besoinSecteur, {
      ...p,
      exemplesRecents: async () => {
        throw new Error("base indisponible");
      },
    });
    expect(r.issue).toBe("a_relire");
    expect(vi.mocked(strategeBrief).mock.calls[0]![0]).not.toHaveProperty("exemples");
  });
});

// ─── SEO de l'article (lot 10) ───────────────────────────────────────────────

describe("SEO : contrôle après l'éditeur de forme", () => {
  function portsAvecDetails() {
    const details: string[] = [];
    const base = ports(async () => porteOk);
    const p: PortsChaine = {
      ...base.p,
      seoCorrection: true,
      journaliser: async (e) => {
        if (e.detail !== undefined) details.push(e.detail);
      },
    };
    return { ...base, p, details };
  }
  const edite = (a: typeof article, extra: object = {}) =>
    ({
      verdict: "inchange",
      article: a,
      motifRejet: null,
      renvoiR4: [],
      problemesResiduels: [],
      avertissements: [],
      ...extra,
    }) as never;

  it("réponse directe sans mot-clé : avertissement, aucune réécriture payante, aucun abandon (C44)", async () => {
    const mauvais = { ...article, directAnswer: "Une réponse sans rapport." };
    vi.mocked(editerForme).mockResolvedValueOnce(edite(mauvais));
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p } = portsAvecDetails();
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(r.issue === "a_relire" ? r.contenu.correctionsARelire : []).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ probleme: "mot_cle_absent_reponse_directe" }),
      ]),
    );
  });

  it("corrections de l'éditeur + SEO : aucune passe de réécriture payante (C44)", async () => {
    const mauvais = { ...article, directAnswer: "Une réponse sans rapport." };
    vi.mocked(editerForme)
      .mockResolvedValueOnce(
        edite(mauvais, { renvoiR4: [{ section: 0, probleme: "autre", attendu: "x" }] }),
      )
      .mockResolvedValue(edite(mauvais));
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [],
    } as never);
    const { p } = portsAvecDetails();
    expect((await lancerContenu(besoin, p)).issue).toBe("a_relire");
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(editerForme).toHaveBeenCalledTimes(1);
  });

  it("H2 sans mot-clé : seulement une entrée de journal seo:mot_cle_absent_h2", async () => {
    const h2sans = { ...article, bodyHtml: "<h2>Autre sujet ?</h2><p>x</p><ul><li>a</li></ul>" };
    vi.mocked(editerForme).mockResolvedValue(edite(h2sans));
    const { p, details } = portsAvecDetails();
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(details.filter((d) => d.startsWith("seo: "))).toEqual([
      expect.stringContaining("seo: mot_cle_absent_h2"),
    ]);
  });

  it("« Axion IA » sort en « Axion-IA.com », sans réécriture facturée", async () => {
    const marque = {
      ...article,
      bodyHtml:
        '<h2>kw ?</h2><p>Axion IA aide. <a href="/fr/x">Axion IA</a></p><ul><li>a</li></ul>',
    };
    vi.mocked(editerForme).mockResolvedValue(edite(marque));
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).not.toHaveBeenCalled();
    const corps = (deposes[0] as { article: { bodyHtml: string } }).article.bodyHtml;
    expect(corps).toContain("Axion-IA.com aide.");
    expect(corps).not.toMatch(/Axion IA/);
    expect(corps).toContain('href="/fr/x"');
  });
});

describe("SEO : voie dépôt", () => {
  it("réponse directe sans mot-clé : listée en correctionsARelire, jamais appliquée", async () => {
    vi.mocked(editerForme).mockResolvedValue({
      verdict: "inchange",
      article: { ...article, directAnswer: "Une réponse sans rapport." },
      motifRejet: null,
      renvoiR4: [],
      problemesResiduels: [],
      avertissements: [],
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerRelecture({ ...depose, motCle: "kw" }, p);
    expect(r.issue).toBe("a_relire");
    expect(reecrireSections).not.toHaveBeenCalled();
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [
        expect.objectContaining({ section: "directAnswer", demandeePar: "editeur" }),
      ],
    });
  });

  it("« Axion IA » du texte de l'auteur : jamais modifié, signalé en correctionsARelire", async () => {
    const auteur = {
      ...article,
      bodyHtml: "<h2>kw ?</h2><p>Axion IA aide.</p><ul><li>a</li></ul>",
    };
    vi.mocked(editerForme).mockResolvedValue({
      verdict: "inchange",
      article: auteur,
      motifRejet: null,
      renvoiR4: [],
      problemesResiduels: [],
      avertissements: [],
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    await lancerRelecture({ ...depose, motCle: "kw" }, p);
    const d = deposes[0] as {
      article: { bodyHtml: string };
      correctionsARelire: Array<{ probleme: string }>;
    };
    expect(d.article.bodyHtml).toContain("Axion IA aide.");
    expect(d.correctionsARelire.map((c) => c.probleme)).toContain("marque_non_normalisee");
  });
});

describe("lancerContenu : diagnostic gardé à l'abandon (colonne preuve)", () => {
  it("pas_d_angle du stratège : la preuve (erreur de schéma + extrait borné) arrive au refus", async () => {
    vi.mocked(strategeBrief).mockResolvedValue({
      verdict: "pas_d_angle",
      raison: "Aucun angle",
      codeRefus: "pas_d_angle",
      diagnostic: "erreur de schéma (1re lecture) : x\nextrait brut du rôle : {…}",
    } as never);
    const lignes: Array<{ code: string; preuve?: string | undefined }> = [];
    const { p } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, {
      ...p,
      enregistrerRefus: async (l) => void lignes.push({ code: l.code, preuve: l.preuve }),
    });
    expect(r).toMatchObject({ issue: "abandonne", code: "pas_d_angle" });
    expect(lignes).toEqual([
      { code: "pas_d_angle", preuve: expect.stringContaining("extrait brut du rôle") },
    ]);
  });

  it("brief illisible : abandon « autre » avec la preuve ; la preuve est bornée", async () => {
    vi.mocked(strategeBrief).mockResolvedValue({
      verdict: "illisible",
      raison: "Brief illisible (JSON hors schéma)",
      diagnostic: "z".repeat(20_000),
    } as never);
    const lignes: Array<{ preuve?: string | undefined }> = [];
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoin, {
      ...p,
      enregistrerRefus: async (l) => void lignes.push({ preuve: l.preuve }),
    });
    expect(lignes[0]!.preuve!.length).toBeLessThanOrEqual(10500);
  });

  it("sans diagnostic : aucune preuve inventée", async () => {
    vi.mocked(strategeBrief).mockResolvedValue({
      verdict: "pas_de_matiere",
      raison: "r",
      codeRefus: "pas_de_matiere",
    } as never);
    const lignes: Array<Record<string, unknown>> = [];
    const { p } = ports(async () => porteOk);
    await lancerContenu(besoin, {
      ...p,
      enregistrerRefus: async (l) => void lignes.push(l as never),
    });
    expect(lignes[0]).not.toHaveProperty("preuve");
  });
});

describe("lancerRelecture : voie de reprise, défauts non graves (C37d)", () => {
  const longueur = {
    section: "global" as const,
    probleme: "longueur_hors_fourchette",
    attendu: "Entre 400 et 1200 mots (actuel : 1300)",
  };

  it("longueur toujours hors fourchette après 2 réécritures : a_relire, jamais plafond_atteint", async () => {
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [longueur],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article,
      problemes: [longueur],
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ probleme: "longueur_hors_fourchette" })],
    });
  });

  it("repli (article d'avant gardé) sur les corrections de l'expert : critique sautée une fois, a_relire", async () => {
    const corr = { section: 0, probleme: "trop vague", attendu: "précis" };
    vi.mocked(critiquerArticle).mockResolvedValue({
      verdict: "reecrire",
      notes: {},
      codeRefus: null,
      corrections: [corr],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "illisible",
      raison: "Réécriture illisible",
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    expect(critiquerArticle).toHaveBeenCalledTimes(1);
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ probleme: "trop vague" })],
    });
  });

  it("repli quand le demandeur est l'éditeur : va droit à la porte, a_relire", async () => {
    vi.mocked(editerForme).mockResolvedValue({
      verdict: "inchange",
      article,
      motifRejet: null,
      renvoiR4: [{ section: 1, probleme: "liste trop longue", attendu: "couper" }],
      problemesResiduels: [],
      avertissements: [],
    } as never);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "illisible",
      raison: "Réécriture illisible",
    } as never);
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerRelecture(depose, p);
    expect(r.issue).toBe("a_relire");
    expect(critiquerArticle).toHaveBeenCalledTimes(1);
    expect(editerForme).toHaveBeenCalledTimes(1);
    expect(deposes[0]).toMatchObject({
      correctionsARelire: [expect.objectContaining({ probleme: "liste trop longue" })],
    });
  });
});

describe("lancerContenu : plafond franchi par un appel déjà payé", () => {
  const collecteACent = () =>
    vi.mocked(collecterFaits).mockImplementation(async (_e, _a, compteur) => {
      compteur.ajouter("collecteur", 1.46);
      return { verdict: "dossier_complet", faits: [], ecartes: [], raison: null } as never;
    });

  it("l'article continue, l'avertissement est au dossier, relecture humaine obligatoire", async () => {
    collecteACent();
    const details: string[] = [];
    const { p, deposes, refus } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, {
      ...p,
      journaliser: async (e) => void details.push(String(e.detail ?? "")),
    });
    expect(r.issue).toBe("a_relire");
    expect(redigerArticle).toHaveBeenCalled();
    expect(refus).toHaveLength(0);
    expect(deposes[0]).toMatchObject({
      relectureObligatoire: true,
      correctionsARelire: [expect.objectContaining({ probleme: "budget_depasse" })],
    });
    expect(details.filter((d) => d.includes("rôle collecteur à 1.46 $"))).toHaveLength(1);
  });

  it("reprise : un dépassement d'un passage précédent impose aussi la relecture", async () => {
    const { p, deposes } = ports(async () => porteOk);
    await lancerContenu(besoin, { ...p, depensesAnterieures: async () => ({ collecteur: 1.46 }) });
    expect(deposes[0]).toMatchObject({ relectureObligatoire: true });
  });

  it("reprise : un total passé au-dessus de 3 $ sans rôle dépassé impose aussi la relecture", async () => {
    const { p, deposes } = ports(async () => porteOk);
    await lancerContenu(besoin, {
      ...p,
      depensesAnterieures: async () => ({
        strateg: 0.9,
        collecteur: 1,
        redacteur: 0.9,
        expert: 0.6,
      }),
    });
    expect(deposes[0]).toMatchObject({ relectureObligatoire: true });
  });

  it("registre illisible : l'article continue, relecture humaine par prudence", async () => {
    const { p, deposes } = ports(async () => porteOk);
    const r = await lancerContenu(besoin, {
      ...p,
      depensesAnterieures: async () => {
        throw new Error("base injoignable");
      },
    });
    expect(r.issue).toBe("a_relire");
    expect(deposes[0]).toMatchObject({
      relectureObligatoire: true,
      correctionsARelire: [expect.objectContaining({ probleme: "budget_depasse" })],
    });
  });

  it("sans dépassement : rien n'est ajouté", async () => {
    const { p, deposes } = ports(async () => porteOk);
    await lancerContenu(besoin, { ...p, depensesAnterieures: async () => ({ collecteur: 0.5 }) });
    expect(deposes[0]).toMatchObject({ relectureObligatoire: false });
  });
});
