/**
 * C44 assoupli, reprise de relecture : aucun doute effacé par le dédoublonnage, aucun verdict ni
 * méta-description d'une version antérieure du texte, aucun lien mort après une reprise. Les rôles
 * sont simulés ; aucun appel à un modèle.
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
  lancerRelecture,
  metaDescriptionDepuis,
  type ArticleDepose,
  type Besoin,
  type ContenuARelire,
  type CorrectionARelire,
  type PortsChaine,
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

const A = "La loi oblige chaque entreprise à ranger ses dossiers papier.";
const B = "Le classement électronique est imposé à toutes les associations.";
const C = "Une méthode de rangement supprime toutes les pertes de documents.";
const remplissage =
  "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher et répond plus vite à ses clients. "
    .repeat(12)
    .trim();
const U1 = "https://exemple.fr/page-disparue-une";
const U2 = "https://exemple.fr/page-disparue-deux";

const avec = (extrait: string) => ({
  ...article,
  bodyHtml: `<h2>Ranger ses dossiers</h2><p>${remplissage}</p><p>${remplissage}</p>${extrait}<p>${remplissage}</p><p>Une dernière phrase claire.</p>`,
});
const avecDeuxLiens = avec(
  `<p>Voici une <a href="${U1}">première page utile</a>.</p><p>Voici une <a href="${U2}">seconde page utile</a>.</p>`,
);

const nonConfirmee = (affirmation: string) => ({
  section: 0,
  probleme: "affirmation non confirmée",
  attendu: "Retirer ou sourcer",
  verification: { motif: "jugement_modele", affirmation },
});

function redige(a: typeof article) {
  vi.mocked(redigerArticle).mockResolvedValue({
    verdict: "redige",
    article: a,
    problemes: [],
  } as never);
  vi.mocked(reecrireSections).mockResolvedValue({
    verdict: "redige",
    article: a,
    problemes: [],
  } as never);
  vi.mocked(editerForme).mockImplementation(
    async (e) =>
      ({
        verdict: "inchange",
        article: e.article,
        motifRejet: null,
        renvoiR4: [],
        problemesResiduels: [],
        avertissements: [],
      }) as never,
  );
}

const depot = (a: typeof article, reecritureAutorisee: boolean): ArticleDepose => ({
  contenuId: "d1",
  titre: structure.h1,
  article: a,
  sourcesDeclarees: [],
  structure: structure as never,
  sujetSensible: false,
  reecritureAutorisee,
});

async function deposer(voie: "redaction" | "depot", a: typeof article, m = montage()) {
  if (voie === "redaction") {
    redige(a);
    await lancerContenu(besoin, m.p);
  } else {
    redige(a);
    await lancerRelecture(depot(a, false), m.p);
  }
  expect(m.deposes).toHaveLength(1);
  return m.deposes[0]!;
}

const corrections = (c: ContenuARelire): ReadonlyArray<CorrectionARelire> =>
  c.correctionsARelire ?? [];
const lienMort = (c: ContenuARelire) => corrections(c).filter((x) => x.probleme === "lien_mort");

describe("aucun doute effacé par le dédoublonnage", () => {
  const trois = avec(`<ul><li>${A}</li><li>${B}</li></ul><p>${remplissage} ${C}</p>`);

  it("rédaction : deux phrases gardées de la même section donnent deux entrées, avec leur raison", async () => {
    vi.mocked(verifierFaits).mockResolvedValue({
      ...verifOk,
      verdict: "a_corriger",
      corrections: [nonConfirmee(A), nonConfirmee(B), nonConfirmee(C)],
    } as never);
    const c = await deposer("redaction", trois);
    expect(c.article.bodyHtml).toContain(A);
    expect(c.article.bodyHtml).toContain(B);
    expect(c.article.bodyHtml).not.toContain(C);
    const gardees = corrections(c).filter((x) => x.probleme.startsWith("verificateur, "));
    expect(gardees.map((x) => x.phrase)).toEqual([A, B]);
    for (const g of gardees) {
      expect(g.nature).toBe("doute");
      expect(g.critere).toBe("B02");
      const raison =
        /^Affirmation que les sources ne confirment pas \(non retirée : un paragraphe deviendrait vide\)$/;
      expect(g.motif).toMatch(raison);
      expect(g.attendu).toMatch(raison);
    }
    expect(c.relectureObligatoire).toBe(true);
  });

  it("dépôt : deux affirmations de la même section donnent deux entrées", async () => {
    vi.mocked(verifierFaits).mockResolvedValue({
      ...verifOk,
      verdict: "a_corriger",
      corrections: [nonConfirmee(A), nonConfirmee(B)],
    } as never);
    const c = await deposer("depot", trois);
    const d = corrections(c).filter((x) => x.probleme === "affirmation non confirmée");
    expect(d.map((x) => x.phrase)).toEqual([A, B]);
  });

  it("un doublon strictement identique reste compté une fois", async () => {
    vi.mocked(verifierFaits).mockResolvedValue({
      ...verifOk,
      verdict: "a_corriger",
      corrections: [nonConfirmee(A), nonConfirmee(A)],
    } as never);
    const c = await deposer("depot", trois);
    expect(corrections(c).filter((x) => x.probleme === "affirmation non confirmée")).toHaveLength(
      1,
    );
  });

  it.each(["redaction", "depot"] as const)(
    "%s : deux liens morts de la même section donnent deux entrées",
    async (voie) => {
      vi.mocked(verifierFaits).mockResolvedValue({ ...verifOk, liensMorts: [U1, U2] } as never);
      const c = await deposer(voie, avecDeuxLiens);
      expect(lienMort(c).map((x) => x.attendu)).toEqual([
        `Lien mort retiré : ${U1}`,
        `Lien mort retiré : ${U2}`,
      ]);
    },
  );

  it("deux liens morts dans la même phrase donnent deux entrées", async () => {
    vi.mocked(verifierFaits).mockResolvedValue({ ...verifOk, liensMorts: [U1, U2] } as never);
    const c = await deposer(
      "redaction",
      avec(`<p>Voici <a href="${U1}">une page</a> et <a href="${U2}">une autre</a>.</p>`),
    );
    expect(lienMort(c)).toHaveLength(2);
  });
});

const ancien = {
  ...avec("<p>La phrase refusée par la porte.</p>"),
  directAnswer: "Ancienne réponse, celle qui portait le défaut.",
};
const nouveau = {
  ...avec("<p>Une phrase corrigée.</p>"),
  directAnswer: "Nouvelle réponse, sans le défaut relevé.",
};
const echecB02: ResultatCritere = {
  id: "B02",
  etat: "echec",
  preuve: "La phrase refusée par la porte.",
  raison: "chiffre sans source",
  section: "0",
};

describe("aucun verdict d'une version antérieure du texte", () => {
  const scenarios = [
    ["porte en panne", "panne"],
    ["plafond atteint", "plafond"],
  ] as const;

  async function lancer(voie: "redaction" | "depot", cas: "panne" | "plafond", change = true) {
    const m = montage({ etat: "ok", sortie: sortie(78, [echecB02]) });
    redige(ancien);
    vi.mocked(reecrireSections).mockResolvedValue({
      verdict: "redige",
      article: change ? nouveau : ancien,
      problemes: [],
    } as never);
    if (cas === "panne") {
      m.appelerPorte.mockResolvedValueOnce({ etat: "ok", sortie: sortie(78, [echecB02]) });
      m.appelerPorte.mockResolvedValue({ etat: "erreur", message: "injoignable" });
    } else {
      vi.mocked(critiquerArticle)
        .mockResolvedValueOnce({
          verdict: "ok",
          notes: {},
          corrections: [],
          codeRefus: null,
        } as never)
        .mockRejectedValue(new PlafondAtteintError("Plafond atteint", "expert"));
    }
    if (voie === "redaction") await lancerContenu(besoin, m.p);
    else await lancerRelecture(depot(ancien, true), m.p);
    expect(reecrireSections).toHaveBeenCalledTimes(1);
    expect(m.deposes).toHaveLength(1);
    return m.deposes[0]!;
  }

  for (const voie of ["redaction", "depot"] as const) {
    it.each(scenarios)(`${voie}, %s après la réécriture`, async (_nom, cas) => {
      const c = await lancer(voie, cas);
      expect(c.article.directAnswer).toBe(nouveau.directAnswer);
      expect(c.metaDescription).toBe(metaDescriptionDepuis(nouveau.directAnswer));
      expect(c.note).toBe(0);
      expect(c.versionPorte).toBe("porte_non_evaluee");
      expect(c.relectureObligatoire).toBe(true);
      const anciens = corrections(c).filter((x) => x.probleme.startsWith("B02"));
      expect(anciens.length).toBeGreaterThan(0);
      for (const x of anciens) {
        expect(x.attendu).toMatch(/^Sur la version précédente du texte : /);
        expect(x.motif ?? x.attendu).toMatch(/^Sur la version précédente du texte : /);
        expect(x.phrase).toBeUndefined();
      }
    });

    it(`${voie} : texte inchangé, le verdict reste celui du texte`, async () => {
      const c = await lancer(voie, "panne", false);
      expect(c.note).toBe(78);
      expect(c.versionPorte).toBe("v1");
    });
  }
});

describe("un lien mort ne survit pas à une reprise", () => {
  it("arrêt du worker à la porte : le texte mémorisé est sans le lien, le doute est gardé", async () => {
    vi.mocked(verifierFaits).mockResolvedValue({ ...verifOk, liensMorts: [U1] } as never);
    redige(avecDeuxLiens);
    const fait = {
      enonce: "Un fait.",
      url: "https://www.insee.fr/a",
      extrait: "Un fait.",
      datePublication: "2026-01-01",
    };
    let brief: unknown = null;
    let memoire: Parameters<NonNullable<PortsChaine["memoriserArticle"]>> | null = null;
    const m = montage();
    const arret = Object.assign(new Error("arrêt"), { name: "JobAnnuleError" });
    m.appelerPorte.mockRejectedValueOnce(arret);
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
              ...(memoire[4] ? { autreMotif: true as const } : {}),
            },
    };
    await expect(lancerContenu(besoin, p)).rejects.toBe(arret);
    await lancerContenu(besoin, p);
    expect(redigerArticle).toHaveBeenCalledTimes(1);
    const c = m.deposes[0]!;
    expect(c.article.bodyHtml).not.toContain(U1);
    expect(c.article.bodyHtml).toContain("première page utile");
    expect(c.article.bodyHtml).toContain(U2);
    expect(lienMort(c)).toHaveLength(1);
    expect(c.relectureObligatoire).toBe(true);
  });
});
