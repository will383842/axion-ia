#!/usr/bin/env node
// Génère src/server/content-gen/plan-365/titres-2027-donnees.ts depuis docs/contenu/titres-2027-priorite.csv.
// Liste PRIORITAIRE lue par le générateur comme le plan 365, consommée avant lui. Cinq colonnes seulement :
// identifiant, titre, intention, type, ordre (aucune note interne, aucun montant).
// Usage : pnpm contenu:titres-2027   (le test titres-2027.spec.ts rougit si le module est périmé).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lireCsv } from "./plan-365-vers-ts.mjs";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const entree = path.join(racine, "docs/contenu/titres-2027-priorite.csv");
const sortie = path.join(racine, "src/server/content-gen/plan-365/titres-2027-donnees.ts");

/** Les sujets prioritaires sont dus tout de suite : un jour cible passé, jamais contraignant. */
export const JOUR_CIBLE_PRIORITE = "2026-12-01";
const COLONNES = ["identifiant", "titre", "intention", "type", "ordre"];

export function construire(texteCsv) {
  const lignes = lireCsv(texteCsv.replace(/^﻿/, ""));
  if (lignes.length === 0 || lignes[0].join(";") !== COLONNES.join(";")) {
    throw new Error(`en-tête attendu : ${COLONNES.join(";")}`);
  }
  const ids = new Set();
  const ordres = new Set();
  return lignes.slice(1).map((c, i) => {
    if (c.length !== COLONNES.length)
      throw new Error(`ligne ${i + 2} : ${c.length} colonnes (${COLONNES.length} attendues)`);
    const [id, titre, intention, type, ordre] = c;
    if (!/^C\d{3}$/.test(id)) throw new Error(`ligne ${i + 2} : identifiant invalide « ${id} »`);
    if (ids.has(id)) throw new Error(`identifiant en double : ${id}`);
    ids.add(id);
    if (!["information", "décision", "comparaison"].includes(intention))
      throw new Error(`${id} : intention inconnue « ${intention} »`);
    if (!titre.trim() || titre.length > 140)
      throw new Error(`${id} : titre vide ou > 140 caractères`);
    if (!type.trim()) throw new Error(`${id} : type vide`);
    const n = Number(ordre);
    if (!Number.isInteger(n) || n < 1 || ordres.has(n)) throw new Error(`${id} : ordre invalide`);
    ordres.add(n);
    return {
      n,
      jourCible: JOUR_CIBLE_PRIORITE,
      id,
      question: titre,
      motCle: titre,
      intention,
      modele: type,
      cta: "diagnostic",
      cible: "PME",
      secteurSlug: null,
      activiteSlug: null,
      titreDate: false,
      prioritaire: true,
    };
  });
}

export function rendreModule(sujets) {
  return (
    `// FICHIER GÉNÉRÉ, ne pas éditer : \`pnpm contenu:titres-2027\` (scripts/contenu/titres-2027-vers-ts.mjs).\n` +
    `// Source : docs/contenu/titres-2027-priorite.csv. Worker uniquement (jamais importé côté client).\n` +
    `import type { SujetPlan365 } from "./types";\n\n` +
    `export const TITRES_2027_PRIORITE: ReadonlyArray<SujetPlan365> = ${JSON.stringify(sujets, null, 2)};\n`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sujets = construire(fs.readFileSync(entree, "utf8"));
  fs.writeFileSync(sortie, rendreModule(sujets));
  console.log(`titres-2027 : ${sujets.length} sujets écrits dans ${path.relative(racine, sortie)}`);
}
