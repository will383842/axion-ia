/**
 * C44 : MESURE du sort d'un article quand B06 (et le code `doublon_semantique`) est classé FORME puis
 * FOND dans `fond-forme.ts`. Matrice : note haute, moyenne, basse ; avec et sans réécriture restante ;
 * voie normale et voie dépôt. Le classement est basculé en déplaçant le code entre les deux listes
 * réellement lues. Résultat mesuré : sort identique partout, les deux codes sont donc du FOND, comme
 * au contrat de la porte. Si un sort se met à dépendre du classement, ce test rougit.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", async (original) => ({
  ...(await original<object>()),
  strategeBrief: vi.fn(),
}));
vi.mock("./roles/collecteur-faits", async (original) => ({
  ...(await original<object>()),
  collecterFaits: vi.fn(),
}));
vi.mock("./roles/redacteur", async (original) => ({
  ...(await original<object>()),
  redigerArticle: vi.fn(),
  reecrireSections: vi.fn(),
}));
vi.mock("./roles/expert-critique", async (original) => ({
  ...(await original<object>()),
  critiquerArticle: vi.fn(),
}));
vi.mock("./roles/verificateur-faits", async (original) => ({
  ...(await original<object>()),
  verifierFaits: vi.fn(),
}));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import {
  lancerContenu,
  lancerRelecture,
  type ArticleDepose,
  type Besoin,
  type PortsChaine,
} from "./orchestrateur";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import type { ResultatCritere, SortiePorte } from "./contrat-porte";
import { CODES_FOND, CODES_FORME, classerFondForme } from "./fond-forme";
import { strategeBrief, CODES_STRATEG } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle, reecrireSections } from "./roles/redacteur";
import { critiquerArticle, CODES_EXPERT } from "./roles/expert-critique";
import { verifierFaits, CODES_VERIF } from "./roles/verificateur-faits";
import { editerForme } from "./roles/editeur-forme";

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
  planHn: [{ type: "reponse", intitule: "kw ?" }],
  gabaritCible: "guide",
};
const besoin = { contenuId: "c1", sujetSensible: false, strateg: {} } as unknown as Besoin;
const depose: ArticleDepose = {
  contenuId: "d1",
  titre: "Titre",
  motCle: "kw",
  article,
  sourcesDeclarees: [],
  structure: { ...structure, intention: "informational", faitsACollecter: [] } as never,
  sujetSensible: false,
};

function preparer(reecritureConsommee: boolean): void {
  vi.resetAllMocks();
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
  vi.mocked(reecrireSections).mockResolvedValue({
    verdict: "redige",
    article,
    problemes: [],
  } as never);
  const ok = { verdict: "ok", notes: {}, corrections: [], codeRefus: null } as never;
  vi.mocked(critiquerArticle).mockResolvedValue(ok);
  if (reecritureConsommee) {
    // L'unique réécriture de fond part avant la porte : il n'en reste aucune au verdict.
    vi.mocked(critiquerArticle).mockResolvedValueOnce({
      verdict: "reecrire",
      notes: { q3: 5 },
      codeRefus: null,
      corrections: [{ section: 0, probleme: "chiffre_sans_source", attendu: "Retirer" }],
    } as never);
  }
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

const echec = (id: string): ResultatCritere =>
  ({ id, etat: "echec", preuve: `preuve ${id}`, raison: `raison ${id}`, section: "0" }) as never;

/** Échecs simulés : B06 seul, puis avec un critère de forme et avec un critère de fond. */
const ECHECS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["B06 seul", ["B06"]],
  ["B08 puis B06", ["B08", "B06"]],
  ["B01 puis B06", ["B01", "B06"]],
];
const NOTES = [90, 78, 60] as const;
const VOIES = ["normale", "depot"] as const;

async function jouer(
  voie: (typeof VOIES)[number],
  note: number,
  consommee: boolean,
  ids: readonly string[],
) {
  preparer(consommee);
  const refus: Array<{ code: string; critere?: string }> = [];
  const deposes: unknown[] = [];
  const sortie: SortiePorte = {
    versionPorte: "v1",
    verdict: "a_corriger",
    note,
    criteres: [
      ...ids.map(echec),
      ...CRITERES_BLOQUANTS.filter((b) => !ids.includes(b)).map(
        (id) => ({ id, etat: "ok", preuve: "", raison: "" }) as never,
      ),
    ],
  };
  const ports: PortsChaine = {
    appel: vi.fn(),
    maintenant: () => new Date("2026-12-26T10:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: vi.fn(),
    appelerPorte: async () => ({ etat: "ok", sortie }),
    enregistrerRefus: async (l) =>
      void refus.push({ code: l.code, ...(l.critere ? { critere: l.critere } : {}) }),
    journaliser: async () => undefined,
    deposerEnRelecture: async (c) => void deposes.push(c),
  };
  const r =
    voie === "normale" ? await lancerContenu(besoin, ports) : await lancerRelecture(depose, ports);
  return {
    sort: {
      issue: r.issue,
      code: r.issue === "abandonne" ? r.code : null,
      relecture: r.issue === "a_relire" ? r.contenu.relectureObligatoire : null,
      deposes: deposes.length,
      reecritures: vi.mocked(reecrireSections).mock.calls.length,
      codesRefus: refus.map((x) => x.code),
    },
    criteres: refus.map((x) => x.critere ?? ""),
  };
}

const fond = CODES_FOND as Set<string>;
const forme = CODES_FORME as Set<string>;
let initial: ReadonlyArray<readonly [string, boolean]> = [];

function classer(code: string, classe: "fond" | "forme"): void {
  (classe === "fond" ? forme : fond).delete(code);
  (classe === "fond" ? fond : forme).add(code);
  expect(classerFondForme(code)).toBe(classe);
}

beforeEach(() => {
  initial = ["B06", "doublon_semantique"].map((c) => [c, CODES_FOND.has(c)] as const);
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"])
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
});
afterEach(() => {
  for (const [code, etaitFond] of initial) classer(code, etaitFond ? "fond" : "forme");
  vi.unstubAllEnvs();
});

const cas = VOIES.flatMap((voie) =>
  NOTES.flatMap((note) =>
    [false, true].flatMap((consommee) =>
      ECHECS.map(([nom, ids]) => ({ voie, note, consommee, nom, ids })),
    ),
  ),
);

describe.each(["B06", "doublon_semantique"])("classement de %s : forme contre fond", (code) => {
  it.each(cas)(
    "voie $voie, note $note, réécriture consommée $consommee, $nom : même sort",
    async ({ voie, note, consommee, ids }) => {
      classer(code, "forme");
      const enForme = await jouer(voie, note, consommee, ids);
      classer(code, "fond");
      const enFond = await jouer(voie, note, consommee, ids);
      expect(enFond.sort).toEqual(enForme.sort);
    },
  );
});

describe("tableau du sort avec un échec B06 seul", () => {
  it("imprime et fige le sort mesuré", async () => {
    const table: string[] = [];
    for (const voie of VOIES)
      for (const note of NOTES)
        for (const consommee of [false, true]) {
          const { sort } = await jouer(voie, note, consommee, ["B06"]);
          table.push(
            `${voie} ${note} ${consommee ? "sans" : "avec"} réécriture restante : ${sort.issue}${sort.code ? ` ${sort.code}` : ""}`,
          );
        }
    expect(table).toMatchInlineSnapshot(`
      [
        "normale 90 avec réécriture restante : a_trancher",
        "normale 90 sans réécriture restante : a_trancher",
        "normale 78 avec réécriture restante : a_trancher",
        "normale 78 sans réécriture restante : a_trancher",
        "normale 60 avec réécriture restante : abandonne doublon_semantique",
        "normale 60 sans réécriture restante : abandonne plafond_atteint",
        "depot 90 avec réécriture restante : a_trancher",
        "depot 90 sans réécriture restante : a_trancher",
        "depot 78 avec réécriture restante : a_trancher",
        "depot 78 sans réécriture restante : a_trancher",
        "depot 60 avec réécriture restante : abandonne doublon_semantique",
        "depot 60 sans réécriture restante : abandonne plafond_atteint",
      ]
    `);
  });
});

describe("`doublon_semantique` ne vient que de la porte", () => {
  it("aucun rôle ne peut le rendre comme code de refus", () => {
    for (const codes of [CODES_STRATEG, CODES_EXPERT, CODES_VERIF])
      expect(codes as ReadonlyArray<string>).not.toContain("doublon_semantique");
  });
});
