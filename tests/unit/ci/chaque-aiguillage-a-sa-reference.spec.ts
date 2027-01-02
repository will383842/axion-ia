/**
 * Lot 0-D — chaque page de l'espace ACTUEL a sa référence figée (« interrupteur V10 éteint = identique »).
 *
 * RÈGLE : régénérer une référence dans un lot V10 = REFUS. Une référence qui rougit dit que la page
 * servie a changé : on corrige le code. Seuls les lots dont le bloc l'écrit (changement voulu d'une page
 * servie) refont LEURS références, différence relue ligne à ligne. Ne jamais retirer une ligne d'ici
 * pour faire passer ce test.
 *
 * La liste des fichiers d'aiguillage est LUE dans les sources (tout fichier hors `_v10` qui importe une
 * vue de `_v10`) : un aiguillage neuf sans référence fait rougir.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const APP = "src/app/apporteur/dossier";
const J = `${APP}/[id]/[jeton]`;
const T = `${J}/_v10/__tests__`;
const I = `${T}/__instantanes__`;
const D = `${I}/lot-0d`;

const lot = (spec: string, ...refs: string[]) => ({
  spec: `${T}/${spec}-eteint-identique.spec.tsx`,
  refs: refs.map((r) => `${D}/${r}.txt`),
});
const compte = (...refs: string[]) => lot("pages-compte", ...refs);
const activite = (...refs: string[]) => lot("pages-activite", ...refs);
const acces = {
  spec: `${T}/acces-eteint-identique.spec.tsx`,
  refs: [`${T}/acces-eteint-main.json`],
};
const avenant = (nom: string) =>
  lot("avenants", `${nom}-propose`, `${nom}-accepte`, `${nom}-decline`);

/** Fichier servi (sous `J`) → les tests qui le figent, et leurs références. */
const REFERENCES: Record<string, { spec: string; refs: string[] }[]> = {
  [`${J}/EspaceCadre.tsx`]: [
    {
      spec: `${J}/EspaceCadre-eteint-identique.spec.tsx`,
      refs: [`${J}/__instantanes__/espace-cadre-avant-ds2.html`],
    },
  ],
  [`${J}/page.tsx`]: [
    { spec: `${T}/accueil-eteint-identique.spec.tsx`, refs: [`${I}/accueil-avant-ds3.html`] },
    lot(
      "accueil-complements",
      ...[
        "encart-appel",
        "sur-le-site",
        "page-provisoire",
        "changement-email",
        "challenge",
      ].flatMap((c) => [`accueil-${c}-simple`, `accueil-${c}-ancien`]),
    ),
  ],
  [`${J}/not-found.tsx`]: [acces],
  [`${J}/[...reste]/not-found.tsx`]: [
    {
      spec: `${T}/adresse-inconnue-eteint-identique.spec.tsx`,
      refs: [`${I}/adresse-inconnue-eteint.html`],
    },
  ],
  [`${J}/aide/page.tsx`]: [compte("aide")],
  [`${J}/challenge/page.tsx`]: [activite("challenge-vide", "challenge")],
  [`${J}/commissions/page.tsx`]: [compte("grille")],
  [`${J}/demandes/page.tsx`]: [
    lot("demandes", "demandes-vide", "demandes-ancien-regime", "demandes-appel", "demandes-offre"),
  ],
  [`${J}/documents/page.tsx`]: [compte("documents", "documents-avenant-accepte")],
  [`${J}/ma-page/demandes-contact/page.tsx`]: [compte("demandes-contact")],
  [`${J}/entreprises/page.tsx`]: [
    {
      spec: `${T}/entreprises-eteint-ds6.spec.tsx`,
      refs: [`${I}/entreprises-avant-ds6.html`],
    },
    lot("entreprises-complements", "entreprises-lien-reservation", "entreprises-contrat-2-11"),
  ],
  [`${J}/factures/page.tsx`]: [
    activite(
      "factures-vide",
      "factures-D-APP-03",
      "factures-D-APP-04",
      "factures-D-APP-05",
      "factures-D-APP-06",
      "factures-D-APP-07",
      "factures-D-APP-08",
      "factures-mixte",
    ),
  ],
  [`${J}/mes-commissions/page.tsx`]: [
    {
      spec: `${J}/mes-commissions/page-eteint-identique.spec.tsx`,
      refs: [`${J}/mes-commissions/__instantanes__/mes-commissions-avant-ds7.html`],
    },
  ],
  [`${J}/outils/page.tsx`]: [compte("outils-sans-page", "outils-avec-page")],
  [`${J}/photo/page.tsx`]: [activite("photo")],
  [`${J}/photo/recentes/page.tsx`]: [activite("photo-recentes")],
  [`${J}/stats/page.tsx`]: [activite("stats-vide", "stats")],
  // 2-H5b : page hors du chemin à jeton, aiguillée elle aussi.
  [`${APP}/compte/[demande]/[signature]/page.tsx`]: [
    lot("lien-compte", "lien-compte-mort", "lien-compte-confirmer", "lien-compte-bloquer"),
  ],
  [`${J}/supports/page.tsx`]: [
    {
      spec: `${J}/supports/page-v10-eteint-identique.spec.tsx`,
      refs: ["fiches-et-carte", "fiches-kit-recherche", "carte-seule"].map(
        (n) => `${J}/supports/__instantanes__/supports-${n}-avant-ds11.html`,
      ),
    },
    lot("supports-complements", "supports-affiche"),
  ],
  [`${J}/supports/kit-reseaux/page.tsx`]: [
    activite("kit-indisponible", "kit-sans-accord", "kit-sans-page"),
  ],
};

/** Pages sans aiguillage aujourd'hui : figées aussi, avant qu'un lot V10 ne les touche. */
const SANS_AIGUILLAGE: Record<string, { spec: string; refs: string[] }[]> = {
  [`${J}/ma-page/page.tsx`]: [
    compte("ma-page-vide", "ma-page-en-ligne", "ma-page-indisponible", "ma-page-v2-vide"),
  ],
  [`${J}/avenant/page.tsx`]: [avenant("avenant"), lot("avenants", "avenant-propose-2-11")],
  [`${J}/avenant-appel/page.tsx`]: [avenant("avenant-appel")],
  [`${J}/avenant-page/page.tsx`]: [avenant("avenant-page")],
};

/** Les fichiers importés par une source, en chemins du dépôt (sans extension). */
function imports(chemin: string): string[] {
  return ts
    .preProcessFile(readFileSync(chemin, "utf8"), true, true)
    .importedFiles.map(({ fileName }) =>
      fileName.startsWith("@/")
        ? posix.join("src", fileName.slice(2))
        : fileName.startsWith(".")
          ? posix.join(dirname(chemin), fileName)
          : fileName,
    );
}

function sources(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory())
      return nom === "__tests__" || nom === "_v10" ? [] : sources(chemin);
    return /\.tsx?$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

const aiguillages = sources("src/app/apporteur")
  .map((f) => relative(".", f).replaceAll("\\", "/"))
  .filter((f) =>
    imports(f).some((c) => /\/_v10\/(Vue\w*V10|CadreV10|PageActiviteV10|acces\/|photo\/)/.test(c)),
  );

describe("chaque page de l'espace actuel a sa référence figée", () => {
  it("tout fichier d'aiguillage est dans la table", () => {
    expect(aiguillages.length).toBeGreaterThanOrEqual(14);
    expect(aiguillages.filter((f) => !(f in REFERENCES))).toEqual([]);
  });

  it.each(Object.entries({ ...REFERENCES, ...SANS_AIGUILLAGE }))("%s", (page, figes) => {
    for (const { spec, refs } of figes) {
      expect(imports(spec), spec).toContain(page.replace(/\.tsx$/, ""));
      expect(refs.length, spec).toBeGreaterThan(0);
      expect(
        refs.filter((r) => !existsSync(r) || statSync(r).size === 0),
        spec,
      ).toEqual([]);
    }
  });

  it("les références de lot-0d sont exactement celles de la table", () => {
    const table = Object.values({ ...REFERENCES, ...SANS_AIGUILLAGE })
      .flat()
      .flatMap((f) => f.refs)
      .filter((r) => r.startsWith(`${D}/`));
    const fichiers = readdirSync(D).map((nom) => `${D}/${nom}`);
    expect(fichiers.sort()).toEqual([...new Set(table)].sort());
  });
});
