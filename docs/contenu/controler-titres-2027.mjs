#!/usr/bin/env node
// Contrôle en LECTURE SEULE de docs/contenu/titres-2027-priorite.csv (C43).
// Pour chaque ligne : (1) tout lien interne doit correspondre à une page du site ; (2) l'angle doit
// partager au moins un mot significatif avec le mot-clé ou le titre (sinon : angle probablement
// recopié d'un autre sujet). Ne modifie aucun fichier. Sortie 1 s'il y a un signalement.
// Usage : node docs/contenu/controler-titres-2027.mjs
// EMPLACEMENT PROVISOIRE : la consigne demandait scripts/contenu/controler-titres-2027.mjs, dossier en
// lecture seule dans l'environnement qui a écrit ce fichier. Déplacer avec `git mv` vers scripts/contenu/
// (les deux imports relatifs ci-dessous deviennent alors « ./plan-365-vers-ts.mjs » et « ./titres-2027-vers-ts.mjs »).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lireCsv } from "../../scripts/contenu/plan-365-vers-ts.mjs";
import { pageExiste } from "../../scripts/contenu/titres-2027-vers-ts.mjs";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const entree = path.join(racine, "docs/contenu/titres-2027-priorite.csv");

const MOTS_VIDES = new Set(
  "pour dans avec sans votre vos leur leurs plus tout tous toute toutes quand comment quels quelles quel quelle sont avez faire faut peut entre chez cette cela ainsi savoir avant apres sous vers mais donc elle elles nous vous une des les aux par sur son ses mon mes ton tes".split(
    " ",
  ),
);

const normaliser = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Racines (5 caractères au plus) des mots significatifs : « factures » et « facture » se rejoignent. */
export function racines(texte) {
  return new Set(
    normaliser(texte)
      .split(" ")
      .filter((m) => m.length >= 4 && !MOTS_VIDES.has(m))
      .map((m) => m.slice(0, 5)),
  );
}

export function controler(texteCsv) {
  const [entete, ...lignes] = lireCsv(texteCsv).filter((l) => l.length > 1);
  const col = Object.fromEntries(entete.map((nom, i) => [nom.trim(), i]));
  const signalements = [];
  for (const l of lignes) {
    const id = l[col.identifiant];
    const liens = (l[col.liens] ?? "")
      .split("|")
      .map((x) => x.trim())
      .filter(Boolean);
    for (const lien of liens) {
      if (!pageExiste(lien)) signalements.push({ id, genre: "lien_sans_page", detail: lien });
    }
    // Angle vide : rien à comparer (ligne volontairement sans angle), jamais un signalement.
    if (!(l[col.angle] ?? "").trim()) continue;
    const cibles = racines(`${l[col.titre]} ${l[col.motCle]}`);
    const angle = racines(l[col.angle] ?? "");
    if (![...cibles].some((r) => angle.has(r))) {
      signalements.push({
        id,
        genre: "angle_incoherent",
        detail: `${l[col.motCle]} | ${(l[col.angle] ?? "").slice(0, 90)}`,
      });
    }
  }
  return { nbLignes: lignes.length, signalements };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { nbLignes, signalements } = controler(fs.readFileSync(entree, "utf8"));
  for (const s of signalements) console.log(`${s.id}\t${s.genre}\t${s.detail}`);
  console.log(`${nbLignes} lignes contrôlées, ${signalements.length} signalement(s).`);
  process.exit(signalements.length > 0 ? 1 : 0);
}
