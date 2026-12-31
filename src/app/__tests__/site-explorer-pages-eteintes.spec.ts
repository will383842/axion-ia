// @vitest-environment node
/**
 * Pages de la refonte sans ancienne version : 404 tant que leur clé est fermée. L'explorateur les dit « éteintes »
 * d'après la CLÉ, et de nouveau à indexer dès qu'elle s'ouvre. La table est comparée aux pages réelles.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/reviews/presence", () => ({ avisPubliesStrict: async () => true }));

import { REFONTE, type ChoixRefonte, type PageRefonte } from "@/lib/refonte/pages";
import { computeIndexability, RAISONS_HORS_INDEX } from "@/server/site-explorer/indexability";
import {
  NOINDEX_STATIC_PATHS,
  PAGES_SANS_LANGUE_HORS_INDEX,
} from "@/server/site-explorer/indexability";
import { PAGES_404_SANS_JETON } from "@/server/site-explorer/raisons-hors-index";
import {
  appliquerInterrupteurs,
  CLE_PAGE_SANS_ANCIENNE_VERSION,
  estEspaceClient,
  REGLAGES_PAGES_PRIVEES,
} from "@/server/site-explorer/route-enumerator";

const RACINE = join(process.cwd(), "src", "app", "[locale]");
const tout = (v: ChoixRefonte) =>
  Object.fromEntries(Object.keys(REFONTE.pages).map((k) => [k, v])) as Record<
    PageRefonte,
    ChoixRefonte
  >;
const lire = async (chemin: string, cles = tout("nouvelle"), passages = 3) => {
  const [r] = await appliquerInterrupteurs(
    [
      {
        pathPattern: chemin,
        pathRendered: chemin,
        pathSlug: null,
        type: "static",
        section: null,
        source: "filesystem",
      },
    ],
    cles,
    passages,
  );
  return computeIndexability(r!);
};
const ETEINTE = { indexable: false, reason: RAISONS_HORS_INDEX.eteinte };
const A_INDEXER = { indexable: true, reason: "" };

describe("pages éteintes par leur clé de refonte", () => {
  it.each(Object.entries(CLE_PAGE_SANS_ANCIENNE_VERSION))(
    "%s : éteinte clé fermée, à indexer clé ouverte",
    async (chemin, cle) => {
      expect(await lire(chemin, { ...tout("nouvelle"), [cle]: "ancienne" })).toEqual(ETEINTE);
      expect(await lire(chemin, { ...tout("ancienne"), [cle]: "nouvelle" })).toEqual(A_INDEXER);
    },
  );

  it("« Ils parlent de nous » ouverte : 404 sans passage, hors index sous 3, à indexer à partir de 3", async () => {
    const chemin = "/fr/ils-parlent-de-nous";
    expect(await lire(chemin, tout("nouvelle"), 0)).toEqual(ETEINTE);
    expect((await lire(chemin, tout("nouvelle"), 2)).reason).toBe(RAISONS_HORS_INDEX.fermee);
    expect(await lire(chemin, tout("nouvelle"), 3)).toEqual(A_INDEXER);
  });

  it("une page qui a une ancienne version reste à indexer, clé fermée", async () => {
    expect(await lire("/fr/journee-ia", tout("ancienne"))).toEqual(A_INDEXER);
  });

  it("sans réglage de test, l'état lu est celui du site", async () => {
    const [r] = await appliquerInterrupteurs([
      {
        pathPattern: "/fr/ils-parlent-de-nous/[slug]",
        pathRendered: null,
        pathSlug: null,
        type: "dynamic_template",
        section: null,
        source: "filesystem",
      },
    ]);
    const ouverte = (REFONTE.pages["ils-parlent-de-nous"] as string) === "nouvelle";
    expect(r!.raisonHorsIndex).toBe(ouverte ? undefined : RAISONS_HORS_INDEX.eteinte);
  });

  it("la table nomme exactement les pages qui répondent 404 quand leur clé est fermée", () => {
    const pages = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? /^[(_]/.test(e.name)
            ? []
            : pages(join(d, e.name))
          : e.name === "page.tsx"
            ? [join(d, e.name)]
            : [],
      );
    const reelles = pages(RACINE).flatMap((f) => {
      const src = readFileSync(f, "utf8");
      const cle = /!\(await pageNouvelle\((?:"([\w-]+)"|(\w+)), \w+\)\)\) notFound\(\)/.exec(src);
      if (!cle) return [];
      const valeur = cle[1] ?? new RegExp(`const ${cle[2]} = "([\\w-]+)"`).exec(src)?.[1];
      const chemin = relative(RACINE, f)
        .replaceAll("\\", "/")
        .replace(/\/page\.tsx$/, "");
      return [[`/fr/${chemin}`, valeur]];
    });
    expect(Object.fromEntries(reelles)).toEqual(CLE_PAGE_SANS_ANCIENNE_VERSION);
  });
});

describe("pages privées qui répondent 404 exprès", () => {
  it("chacune est nommée (jeton) ou suit un réglage ; aucune autre page privée n'a de 404 à elle", () => {
    const privees = [
      ...[...NOINDEX_STATIC_PATHS].map((p) => `/fr${p}`),
      ...PAGES_SANS_LANGUE_HORS_INDEX,
    ].filter(
      (p) =>
        computeIndexability({ pathRendered: p, pathPattern: p, section: null }).reason ===
        RAISONS_HORS_INDEX.privee,
    );
    const expres = privees.filter((p) => {
      const dossier = p.startsWith("/fr/") ? join(RACINE, p.slice(4)) : join(RACINE, "..", p);
      const source = readFileSync(join(dossier, "page.tsx"), "utf8")
        // Langue inconnue et base factice de construction : jamais le cas de l'explorateur.
        .replace(/if \(!hasLocale\(.*\)\) notFound\(\);/g, "")
        .replace(/if \(.*stub\.invalid.*\) notFound\(\);/g, "");
      // `DepotReclamationBloc` répond 404 à la place de la page quand son interrupteur est éteint.
      return /notFound\(\)|exigerEspaceOuvert\w*\(|<DepotReclamationBloc\b/.test(source);
    });
    const parReglage = privees.filter(
      (p) => estEspaceClient(p) || REGLAGES_PAGES_PRIVEES.some((g) => g.concerne(p)),
    );
    expect(parReglage.length).toBeGreaterThan(7);
    expect(expres.sort()).toEqual([...PAGES_404_SANS_JETON, ...parReglage].sort());
  });
});
