/**
 * Lot 11-A3 : un texte répété = une constante. Ces essais lisent les SOURCES de l'espace apporteur et de sa
 * console et échouent si une copie revient.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

import { trouverIncitationAvis } from "../avis";

const RACINE = process.cwd();
const DOSSIERS = [
  "src/features/apporteurs-reseau",
  "src/app/apporteur",
  "src/app/[locale]/(admin)/[adminPrefix]/apporteurs",
  "src/components/admin/apporteurs",
];
const COMMUNS = "src/features/apporteurs-reseau/textes-communs/";

function sources(dossier: string): string[] {
  return readdirSync(join(RACINE, dossier), { withFileTypes: true }).flatMap((e) => {
    const chemin = `${dossier}/${e.name}`;
    if (e.isDirectory()) return /^__/.test(e.name) ? [] : sources(chemin);
    return /\.tsx?$/.test(e.name) && !/\.(spec|test)\.tsx?$/.test(e.name) ? [chemin] : [];
  });
}

/** Le code sans ses commentaires : une décision citée en commentaire n'est pas un texte affiché. */
const sansCommentaires = (code: string) =>
  code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s;{}(),])\/\/.*$/gm, "$1");

const FICHIERS = DOSSIERS.flatMap(sources).map((f) => ({
  chemin: relative(RACINE, join(RACINE, f)).split(sep).join("/"),
  code: sansCommentaires(readFileSync(join(RACINE, f), "utf8")),
}));

const fautifs = (motif: RegExp, tolere: readonly string[] = []) =>
  FICHIERS.filter(
    (f) => !f.chemin.startsWith(COMMUNS) && !tolere.includes(f.chemin) && motif.test(f.code),
  ).map((f) => f.chemin);

const J = "src/app/apporteur/dossier/[id]/[jeton]";

describe("textes répétés : une seule source (11-A3)", () => {
  it("lit bien les quatre dossiers", () => {
    for (const d of DOSSIERS) {
      expect(
        FICHIERS.some((f) => f.chemin.startsWith(`${d}/`)),
        d,
      ).toBe(true);
    }
  });

  it("la mention « Collaborateur / Collaboratrice Axion-IA.com »", () => {
    expect(
      fautifs(/Collaborat(?:eur|rice) (?:Axion-IA\.com|\$\{MARQUE\})/, [
        // Fichier tenu par une autre PR ouverte au moment du lot : à brancher ensuite.
        `${J}/outils/page.tsx`,
      ]),
    ).toEqual([]);
  });

  it("la mention de statut", () => {
    expect(
      fautifs(/propre statut professionnel/, [
        // Fichier tenu par une autre PR ouverte au moment du lot : à brancher ensuite.
        `${J}/_v10/textes-v10/fin.ts`,
      ]),
    ).toEqual([]);
  });

  it("les avantages de l'apporteur", () => {
    expect(fautifs(/Sans exclusivité|Aucun frais d'entrée/)).toEqual([]);
  });

  it("les liens d'avis : aucune adresse en dur (source : content/marque/google)", () => {
    expect(
      fautifs(/g\.page\/|writereview|search\.google\.com\/local|trustpilot\.|lafabriquedunet\./i),
    ).toEqual([]);
  });

  it("les profils officiels : aucune adresse de profil en dur", () => {
    // Les adresses de PARTAGE (sharer, sharing) ne désignent aucun profil.
    const profil =
      /https?:\/\/(?:[a-z]+\.)?(?:linkedin\.com\/(?:in|company)\/[\w%-]|facebook\.com\/(?!sharer)[\w.-]|instagram\.com\/[\w.-]|youtube\.com\/(?:@|channel\/|c\/)|tiktok\.com\/@|(?:twitter|x)\.com\/[\w])/i;
    expect(fautifs(profil)).toEqual([]);
  });
});

describe("aucune incitation d'avis (P1-20)", () => {
  it("aucun texte de l'espace ni de la console n'en porte", () => {
    const trouves = FICHIERS.filter((f) => !f.chemin.startsWith(COMMUNS)).flatMap((f) =>
      trouverIncitationAvis(f.code).map((formule) => `${f.chemin} : ${formule}`),
    );
    expect(trouves).toEqual([]);
  });

  it.each([
    "Laissez-nous 5 étoiles !",
    "Une remise EN ÉCHANGE D’UN AVIS.",
    "Un café offert contre votre avis",
    "Laissez-nous un avis et recevez un cadeau.",
    "Un avis positif vaut une remise",
  ])("refuse : %s", (texte) => {
    expect(trouverIncitationAvis(texte)).not.toEqual([]);
  });

  it.each([
    "Votre avis compte.",
    "Après une mission, transmettez le lien d’avis.",
    "Laissez-nous un avis. La remise ne dépend de rien.",
    "Ne laissez pas d’avis vous-même.",
  ])("accepte : %s", (texte) => {
    expect(trouverIncitationAvis(texte)).toEqual([]);
  });
});
