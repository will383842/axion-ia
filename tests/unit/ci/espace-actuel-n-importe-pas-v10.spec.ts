/**
 * Lot 0-C1 — l'espace actuel ne dépend pas du dossier du nouvel espace (`_v10`), sauf par les fichiers
 * d'aiguillage nommés ci-dessous. Liste FERMÉE : tout autre fichier hors de `_v10` qui l'importe fait
 * rougir. Lit les SOURCES (hors tests) ; imports statiques, réexports, types et `import()` compris.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const J = "src/app/apporteur/dossier/[id]/[jeton]";
const V10 = `${J}/_v10`;

const AIGUILLAGE = new Set([
  ...["EspaceCadre.tsx", "page.tsx", "not-found.tsx"].map((f) => `${J}/${f}`),
  ...[
    "aide",
    // Lot 2-H4c : l'écran « Challenge » du nouvel espace, derrière `espaceV10Pour`.
    "challenge",
    // 2026-12-30 : un lien bon ouvert avant la signature dit « bientôt », nouvel espace seulement.
    "challenge/reglements",
    "challenge/reglement/[challengeId]",
    "commissions",
    "demandes",
    "documents",
    "entreprises",
    // Lot 10-F4 : page neuve, 404 tant que l'annuaire est éteint.
    "entreprises/echanges",
    // Lot 10-F3 : page neuve, 404 tant que l'annuaire est éteint.
    "entreprises/trouver",
    "factures",
    // Lot 2-H5e : « Mes demandes de contact » au style B, sous `espaceV10Pour`.
    "ma-page/demandes-contact",
    // Lot 2-H5d : « Ma page web » au style B, sous `espaceV10Pour`.
    "ma-page",
    "ma-page/retirer",
    "mes-commissions",
    // VUE OUTILS : « Mes outils » recomposé au style B, sous `espaceV10Pour`.
    "outils",
    "photo",
    "photo/recentes",
    "stats",
    "supports",
    "supports/kit-reseaux",
  ].map((d) => `${J}/${d}/page.tsx`),
  // 2-H7 : avenants, page d'erreur et « Recevoir mon contrat » comme les maquettes, sous le réglage du nouvel espace.
  ...["avenant/page.tsx", "avenant-appel/page.tsx", "avenant-page/page.tsx", "error.tsx"].map(
    (f) => `${J}/${f}`,
  ),
  "src/app/apporteur/dossier/demande-contrat/[fiche]/[signature]/page.tsx",
  // 2027-01-02 : « Cette page n'existe pas » sous un lien personnel, au dessin du « lien mort ».
  `${J}/[...reste]/not-found.tsx`,
  // 2-H5b : la page des liens de l'e-mail de changement de compte, au style B nouvel espace allumé.
  "src/app/apporteur/dossier/compte/[demande]/[signature]/page.tsx",
]);

/** Ce qu'un fichier d'aiguillage a le droit de prendre dans `_v10`. */
const PERMIS =
  /^(Vue\w*V10|CadreV10|PageActiviteV10|(acces|annuaire|dernieres|journee-ia|ma-page|photo|textes-v10)\/[\w-]+|blocs\/dessins)$/;

/**
 * Lot 5-D11 : la console montre à l'équipe la carte « Vos challenges » ELLE-MÊME, pour un aperçu exact
 * avant publication. Ce n'est pas l'espace actuel : aucune page servie à un apporteur n'est concernée.
 */
const APERCU_CONSOLE = "src/components/admin/apporteurs/challenges/EncartApercu.tsx";
/**
 * Lot 5-F4 : la page « Challenge » porte « Présenter un contact ». La section ne se rend que pour une
 * personne passée au nouvel espace (`espaceV10Pour`), réglage cooptation allumé ; sinon rien.
 */
const EXCEPTIONS = new Set([
  ...["lecture", "VosChallenges"].map((c) => `${APERCU_CONSOLE}|challenge/${c}`),
  // Lot 2-H4c : la même page lit aussi les challenges de la personne, pour le nouvel espace seulement.
  ...["SectionPresenterUnContact", "lecture"].map((c) => `${J}/challenge/page.tsx|challenge/${c}`),
]);

/** Les cibles dans `_v10` (chemin relatif à `_v10`) importées par la source d'un fichier. */
function ciblesV10(chemin: string, source: string): string[] {
  return ts.preProcessFile(source, true, true).importedFiles.flatMap(({ fileName }) => {
    const cible = fileName.startsWith("@/")
      ? posix.join("src", fileName.slice(2))
      : fileName.startsWith(".")
        ? posix.join(dirname(chemin), fileName)
        : "";
    return cible === V10 || cible.startsWith(`${V10}/`) ? [cible.slice(V10.length + 1)] : [];
  });
}

function fautes(chemin: string, source: string): string[] {
  if (chemin.startsWith(`${V10}/`)) return [];
  return ciblesV10(chemin, source)
    .filter((c) => !(AIGUILLAGE.has(chemin) && PERMIS.test(c)))
    .filter((c) => !EXCEPTIONS.has(`${chemin}|${c}`))
    .map((c) => `${chemin} importe _v10/${c}`);
}

function sources(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return nom === "__tests__" ? [] : sources(chemin);
    return /\.tsx?$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

const FICHIERS = sources("src").map((f) => relative(".", f).replaceAll("\\", "/"));
const lire = (f: string) => readFileSync(f, "utf8");

describe("l'espace actuel n'importe pas _v10", () => {
  it("aucun import de _v10 hors de la liste d'aiguillage", () => {
    expect(FICHIERS.length).toBeGreaterThan(1000);
    expect(FICHIERS.flatMap((f) => fautes(f, lire(f)))).toEqual([]);
  }, 60_000);

  it("la liste compte 31 fichiers, et chacun importe encore _v10", () => {
    expect(AIGUILLAGE.size).toBe(31);
    for (const f of AIGUILLAGE) expect(ciblesV10(f, lire(f)).length, f).toBeGreaterThan(0);
  });

  it("chaque exception est encore utile (sinon la retirer)", () => {
    for (const e of EXCEPTIONS) {
      const [f, cible] = e.split("|");
      expect(ciblesV10(f!, lire(f!)), f).toContain(cible);
    }
  });

  it("rougit sur un import interdit (sources factices)", () => {
    const autre = `${J}/autre/Ecran.tsx`;
    for (const source of [
      'import { X } from "../_v10/VueAideV10";',
      'export * from "../_v10/textes-v10/aide";',
      'import type { X } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/CadreV10";',
      'const x = import("../_v10/acces/EcranAcces");',
    ])
      expect(fautes(autre, source), source).toHaveLength(1);
    // Dans un fichier d'aiguillage : un bloc de `_v10` reste interdit, une vue est permise.
    expect(fautes(`${J}/page.tsx`, 'import { C } from "./_v10/blocs/Carte";')).toHaveLength(1);
    expect(fautes(`${J}/page.tsx`, 'import { V } from "./_v10/VueAccueilV10";')).toEqual([]);
    expect(
      fautes(`${J}/demandes/appel/FeuilleEssai.tsx`, 'import "../../_v10/blocs/Carte";'),
    ).toHaveLength(1);
  });
});
