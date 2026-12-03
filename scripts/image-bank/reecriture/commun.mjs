// G9-11 (PR-3) : petits outils partagés de la chaîne de réécriture des fiches.
// Aucun accès base ici ni dans la phase « proposer ».

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

export const ORIGINE_SITE = "https://axion-ia.com";

/** Les pages ne publient pas toujours le texte de l'image : on ne transmet jamais « "" ». */
export const TEXTE_IMAGE_NON_TRANSCRIT = "non transcrit : lisez-le sur l'image";

export const texteImageDe = (page) =>
  String(page?.texteImage ?? "").trim() || TEXTE_IMAGE_NON_TRANSCRIT;

/** `--nom valeur` ; un drapeau sans valeur vaut "true". */
export function lireArguments(argv = process.argv.slice(2)) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const suivant = argv[i + 1];
    if (suivant === undefined || suivant.startsWith("--")) options[argv[i].slice(2)] = "true";
    else options[argv[i].slice(2)] = argv[++i];
  }
  return options;
}

export const liste = (valeur) =>
  String(valeur ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

export function lireJson(chemin, defaut = null) {
  return existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : defaut;
}

/** Écriture atomique : un travail interrompu ne laisse jamais un fichier tronqué. */
export function ecrireJson(chemin, valeur) {
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(`${chemin}.tmp`, `${JSON.stringify(valeur, null, 2)}\n`, "utf8");
  renameSync(`${chemin}.tmp`, chemin);
}

/** `limite` traitements à la fois ; `arret()` vrai = plus rien n'est lancé. */
export async function enParallele(elements, limite, traiter, arret = () => false) {
  let suivant = 0;
  const ouvrier = async () => {
    while (suivant < elements.length && !arret()) await traiter(elements[suivant++]);
  };
  await Promise.all(Array.from({ length: Math.max(1, limite) }, ouvrier));
}

export const attendre = (ms) => new Promise((resoudre) => setTimeout(resoudre, ms));

/** Vrai quand le module est lancé en ligne de commande (et non importé). */
export const estLance = (urlModule) =>
  Boolean(process.argv[1]) && urlModule === pathToFileURL(process.argv[1]).href;
