/**
 * C50 : UNE décision « bloquant ou non » pour tous les chemins (ordre de Will du 22/12/2026).
 *  - (b) tableau chemins × défauts de forme : metaTitle de 37 et de 53 caractères, H1 hors longueur,
 *    méta hors longueur, plus point clé, nombre de H2 et B07 : aucun chemin ne bloque, tous notent ;
 *  - (c) un test par type : article, actualité, page locale, mise à jour d'un article existant ;
 *  - (d) un défaut de FOND reste bloqué partout, avec son motif.
 */
import { describe, expect, it, vi } from "vitest";
import { decider, ligneNotesForme } from "../decision-unique";
import { evaluerTexteABlanc, preparerSortiePourPorte } from "../a-blanc";
import { appliquerPorteMiseAJour } from "../mode-maj";
import { DRAPEAU_POINT_FINAL, appliquerPointFinal, type IssuePointFinal } from "../point-final";
import { contenuDepuisSortie, contexteDepuisEnv } from "../observation";
import { evaluerPorte } from "../porte";
import { REGLAGES_PAR_DEFAUT } from "../reglages";
import type { ContextePorte } from "../types";
import { verifierPorteSansTolerance } from "../../plan-365/publication-auto";
import { contexteValide, LIENS_SAINS, mots, REPONSE_DIRECTE } from "./fixtures";

const MAINTENANT = new Date("2026-12-22T10:00:00Z");
const ON = { [DRAPEAU_POINT_FINAL]: "true" };
const META_DESC =
  "Ce que change la nouvelle règle européenne pour une PME : les obligations, les délais et les premiers gestes à adopter dès ce trimestre.";
const LIENS_INTERNES =
  '<p>Pour aller plus loin : <a href="/fr/contact">le Diagnostic IA</a>, <a href="/fr/blog/a">un guide</a>, <a href="/fr/blog/b">un autre guide</a>.</p>';
const SOURCES =
  '<h2>Sources</h2><ul><li><a href="https://www.insee.fr/fr/statistiques/1">Insee</a></li><li><a href="https://www.economie.gouv.fr/dge">DGE</a></li></ul>';
const APPORT_A =
  "<p>Exemple type : une PME de 30 salariés prépare une charte d'usage de l'IA et gagne 6 heures par semaine.</p>";
const APPORT_C = `<p>${mots(20)} Le code du travail impose à l'employeur de consulter le CSE avant d'introduire un outil de ce type dans l'organisation du travail.</p>`;

function corps(premier: string, apports = APPORT_A + APPORT_C, h2 = 4, nbMots = 230): string {
  const sections = Array.from(
    { length: h2 },
    (_, i) => `<h2>Étape ${i + 1} pour votre PME</h2><p>${mots(nbMots)}</p>`,
  ).join("\n");
  return [premier, sections, apports, LIENS_INTERNES, SOURCES].join("\n");
}

const TITRE = "Ce que change la règle européenne pour les PME";
const META_TITRE_OK = "IA en PME : ce que change la règle européenne";

function sortie(surcharge: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: TITRE,
    metaTitle: META_TITRE_OK,
    metaDescription: META_DESC,
    directAnswer: REPONSE_DIRECTE,
    keyTakeaway: "Commencez par une seule tâche répétitive, mesurez le gain, puis étendez.",
    bodyHtml: corps(`<p>${mots(30)}</p>`),
    factCheckClaudePasse: true,
    ...surcharge,
  };
}

/** Défauts de FORME : chacun doit être noté, aucun ne doit bloquer. */
const DEFAUTS_FORME: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
  ["metaTitle de 37 caractères", { metaTitle: "IA en PME : la règle européenne en bref" }],
  [
    "metaTitle de 53 caractères",
    { metaTitle: "IA en PME : ce que change la règle européenne en 2026!" },
  ],
  ["H1 trop court", { title: "La règle IA pour PME" }],
  [
    "H1 trop long",
    {
      title:
        "Tout ce que change la nouvelle règle européenne pour les petites et moyennes entreprises en 2026",
    },
  ],
  ["méta-description trop courte", { metaDescription: "La règle européenne pour les PME." }],
  ["méta-description trop longue", { metaDescription: `${META_DESC} ${META_DESC}` }],
  ["point clé absent", { keyTakeaway: "" }],
  ["trop peu de H2", { bodyHtml: corps(`<p>${mots(30)}</p>`, APPORT_A + APPORT_C, 1, 900) }],
];

const SOURCES_OK = async (base: ContextePorte): Promise<ContextePorte> => ({
  ...base,
  intention: contexteValide().intention,
  voisinsSemantiques: { etat: "ok", valeur: [] },
  pageProprietaire: { etat: "ok", valeur: null },
  etatLiens: LIENS_SAINS,
});

function depsPointFinal() {
  return {
    lireConfig: vi.fn(async () => null),
    ecrireVerdict: vi.fn(async () => undefined),
    maintenant: () => MAINTENANT,
    journal: vi.fn(),
    enrichirContexte: SOURCES_OK,
  };
}

/** Un chemin = une façon d'arriver à « bloqué ou non » depuis une sortie du générateur. */
interface Chemin {
  readonly nom: string;
  readonly contentType: string;
  /** `null` : non bloqué ; sinon les motifs de fond rendus. */
  readonly juger: (
    s: Record<string, unknown>,
    type: string,
  ) => Promise<ReadonlyArray<string> | null>;
}

function verdictPure(s: Record<string, unknown>, type: string) {
  const jugee = preparerSortiePourPorte(type, s, null, []).jugee;
  const contenu = contenuDepuisSortie(type, jugee, MAINTENANT)!;
  const contexte = {
    ...contexteDepuisEnv(REGLAGES_PAR_DEFAUT, MAINTENANT, {}),
    ...contexteValide({ maintenant: MAINTENANT }),
  } as ContextePorte;
  return { verdict: evaluerPorte(contenu, contexte), contenu, contexte };
}

const CHEMINS: ReadonlyArray<Chemin> = [
  {
    nom: "fonction unique (decider)",
    contentType: "blog_article",
    juger: async (s, type) => {
      const { verdict, contenu, contexte } = verdictPure(s, type);
      const d = decider(verdict, contenu, contexte);
      return d.bloque ? d.motifsFond : null;
    },
  },
  {
    nom: "liste, fiche, console, approbation en masse, campagne (porte à blanc)",
    contentType: "blog_article",
    juger: async (s, type) => {
      const r = evaluerTexteABlanc({
        contentType: type,
        sortie: s,
        entreeJob: null,
        catalogue: [],
        reglages: REGLAGES_PAR_DEFAUT,
        maintenant: MAINTENANT,
        env: {},
      });
      return r.echecs.length > 0 ? r.echecs.map((e) => `${e.id} : ${e.raison}`) : null;
    },
  },
  {
    nom: "worker, approbation humaine",
    contentType: "blog_article",
    juger: async (s, type) => {
      const r = await appliquerPointFinal(
        { jobId: "j1", contentType: type, sortie: s, validePar: "admin-1" },
        depsPointFinal(),
        ON,
      );
      return r.action === "retenir" ? (r.motifsFond ?? [r.raison]) : null;
    },
  },
  {
    nom: "worker, publication automatique",
    contentType: "blog_article",
    juger: async (s, type) => {
      const r = await appliquerPointFinal(
        { jobId: "j1", contentType: type, sortie: s },
        depsPointFinal(),
        ON,
      );
      if (r.action === "retenir") return r.motifsFond ?? [r.raison];
      const decision = verifierPorteSansTolerance(r as IssuePointFinal);
      return decision.autorise ? null : [String(decision.refus)];
    },
  },
];

const TYPES: ReadonlyArray<readonly [string, string]> = [
  ["article", "blog_article"],
  ["actualité", "blog_from_rss"],
  ["page locale", "local_page"],
];

describe("(b) la forme ne bloque JAMAIS, quel que soit le chemin", () => {
  for (const chemin of CHEMINS) {
    for (const [defaut, surcharge] of DEFAUTS_FORME) {
      it(`${chemin.nom} : ${defaut}`, async () => {
        const motifs = await chemin.juger(sortie(surcharge), chemin.contentType);
        expect(motifs).toBeNull();
      });
    }
  }

  it("le texte de référence (sans défaut) passe aussi sur tous les chemins", async () => {
    for (const chemin of CHEMINS) {
      expect(await chemin.juger(sortie(), chemin.contentType)).toBeNull();
    }
  });

  it("le défaut de forme est NOTÉ (reviewNotes), pas perdu", () => {
    const { verdict, contenu, contexte } = verdictPure(
      sortie({ keyTakeaway: "", title: "La règle IA pour PME" }),
      "blog_article",
    );
    const d = decider(verdict, contenu, contexte);
    expect(d.bloque).toBe(false);
    expect(d.notesForme.length).toBeGreaterThan(0);
    expect(ligneNotesForme(d.notesForme)).toMatch(/^À améliorer \(non bloquant\) : /);
  });
});

describe("(c) un test par type de contenu", () => {
  for (const [nom, type] of TYPES) {
    it(`${nom} (${type}) : metaTitle de 37 et de 53 caractères passent, le fond reste bloqué`, async () => {
      for (const metaTitle of [
        "IA en PME : la règle européenne en bref",
        "IA en PME : ce que change la règle européenne en 2026!",
      ]) {
        const { verdict, contenu, contexte } = verdictPure(sortie({ metaTitle }), type);
        expect(decider(verdict, contenu, contexte).bloque).toBe(false);
      }
      const faute = sortie({
        bodyHtml: `${sortie().bodyHtml}<p>Nous sommes certifiés Qualiopi.</p>`,
      });
      const f = verdictPure(faute, type);
      const d = decider(f.verdict, f.contenu, f.contexte);
      expect(d.bloque).toBe(true);
      expect(d.motifsFond.join(" ")).toMatch(/B01/);
    });
  }

  it("mise à jour d'un article existant : la forme passe, le fond bloque (même fonction)", async () => {
    const ecrire = vi.fn(async () => undefined);
    const deps = {
      lireConfig: vi.fn(async () => null),
      ecrireVerdict: ecrire,
      maintenant: () => MAINTENANT,
      journal: vi.fn(),
    };
    const entree = (extra: string, metaTitle: string) => ({
      articleId: "a1",
      contentType: "blog_article",
      titre: TITRE,
      metaDescription: META_DESC,
      corpsHtml: `${corps(`<p>${mots(30)}</p>`)}${extra}`,
      directAnswer: REPONSE_DIRECTE,
      keyTakeaway: "Commencez par une seule tâche répétitive, mesurez le gain, puis étendez.",
      champsSupplementaires: { metaTitle },
      corpsDejaPublie: null,
    });
    const forme = await appliquerPorteMiseAJour(
      entree("", "IA en PME : la règle européenne en bref"),
      "mise_a_jour",
      deps,
      ON,
    );
    // Les sources réelles (B05, B06, B13) peuvent manquer : seul B06 (doublon) est du fond.
    if (forme.action === "retenir") {
      expect(forme.raison).not.toMatch(/metaTitle|titre de la page|H2|point clé/i);
    }
    const fond = await appliquerPorteMiseAJour(
      entree("<p>Nous sommes certifiés Qualiopi.</p>", META_TITRE_OK),
      "mise_a_jour",
      deps,
      ON,
    );
    expect(fond.action).toBe("retenir");
    expect(fond.action === "retenir" && fond.raison).toMatch(/B01/);
  });
});

describe("(d) un défaut de FOND reste bloqué sur tous les chemins, avec son motif", () => {
  const FONDS: ReadonlyArray<readonly [string, Record<string, unknown>, RegExp]> = [
    [
      "doctrine (B01)",
      { bodyHtml: `${sortie().bodyHtml as string}<p>Formation 100 % financée par l'État.</p>` },
      /B01/,
    ],
    [
      "plancher de mots (B11)",
      { bodyHtml: `<p>${mots(30)}</p>${LIENS_INTERNES}${SOURCES}` },
      /B11/,
    ],
    ["titre absent (B11)", { title: "" }, /B11/],
    [
      "sources externes insuffisantes (B11)",
      { bodyHtml: corps(`<p>${mots(30)}</p>`).replace(SOURCES, "") },
      /B11/,
    ],
  ];
  for (const chemin of CHEMINS) {
    for (const [nom, surcharge, motif] of FONDS) {
      it(`${chemin.nom} : ${nom}`, async () => {
        const motifs = await chemin.juger(sortie(surcharge), chemin.contentType);
        expect(motifs).not.toBeNull();
        expect(motifs!.join(" ")).toMatch(/\S/);
        if (!chemin.nom.startsWith("worker, publication automatique")) {
          expect(motifs!.join(" ")).toMatch(motif);
        }
      });
    }
  }

  it("un critère non évalué de FOND bloque ; une erreur de contrôle bloque même en forme", () => {
    const { verdict } = verdictPure(sortie(), "blog_article");
    const nonEvalue = {
      ...verdict,
      motifs: [{ id: "B01", classe: "dur", statut: "non_evalue", raison: "contrôle impossible" }],
    } as typeof verdict;
    expect(decider(nonEvalue).bloque).toBe(true);
    const erreur = {
      ...verdict,
      motifs: [
        {
          id: "B13",
          classe: "corrigeable",
          statut: "non_evalue",
          raison: "Le contrôle a échoué : x",
        },
      ],
    } as typeof verdict;
    expect(decider(erreur).bloque).toBe(true);
    const sourceB13 = {
      ...verdict,
      motifs: [
        { id: "B13", classe: "corrigeable", statut: "non_evalue", raison: "liens non testés" },
      ],
    } as typeof verdict;
    expect(decider(sourceB13).bloque).toBe(false);
  });
});
