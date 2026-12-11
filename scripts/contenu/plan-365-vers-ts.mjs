#!/usr/bin/env node
// Génère src/server/content-gen/plan-365/donnees.ts depuis docs/contenu/plan-editorial-365.csv.
// Le CSV n'est pas dans l'image du worker (docs/ exclu) : le plan entre dans src/.
// Usage : pnpm contenu:plan-365   (le test donnees.spec.ts rougit si le module est périmé).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const entree = path.join(racine, "docs/contenu/plan-editorial-365.csv");
const sortie = path.join(racine, "src/server/content-gen/plan-365/donnees.ts");

export function lireCsv(texte) {
  const lignes = [];
  let ligne = [];
  let champ = "";
  let guillemets = false;
  for (let i = 0; i < texte.length; i += 1) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"') {
        if (texte[i + 1] === '"') {
          champ += '"';
          i += 1;
        } else guillemets = false;
      } else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === ";") {
      ligne.push(champ);
      champ = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i += 1;
      ligne.push(champ);
      champ = "";
      lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  if (champ !== "" || ligne.length > 0) {
    ligne.push(champ);
    lignes.push(ligne);
  }
  return lignes.filter((l) => !(l.length === 1 && l[0] === ""));
}

/** Question datée : année dans la question/le mot-clé, ou modèle « actualité » / « chiffres ». */
export function estTitreDate(question, motCle, modele) {
  const t = `${question} ${motCle}`;
  return (
    /\b20\d{2}\b/.test(t) ||
    /calendrier|derniers chiffres|à partir de quand|où en (est|sont)/i.test(t) ||
    modele === "actualite" ||
    modele === "chiffres"
  );
}

/** Liste séparée par `sep` (« | » pour les liens, « ; » pour les sources), sans doublon ni vide. */
export function listeDe(brut, sep) {
  return [
    ...new Set(
      String(brut ?? "")
        .split(sep)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
}

export function construire(texteCsv) {
  const lignes = lireCsv(texteCsv.replace(/^﻿/, ""));
  const donnees = lignes.slice(1);
  const ids = new Set();
  const jours = new Set();
  const sujets = donnees.map((c, i) => {
    if (c.length !== 23) throw new Error(`ligne ${i + 2} : ${c.length} colonnes (23 attendues)`);
    const [
      n,
      jour,
      ,
      id,
      question,
      motCle,
      ,
      intention,
      modele,
      longueur,
      ,
      angle,
      cta,
      liens,
      ,
      ,
      ,
      sources,
      ,
      ,
      secteur,
      activite,
      cible,
    ] = c;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour))
      throw new Error(`ligne ${i + 2} : date invalide « ${jour} »`);
    if (!/^(E\d{2}|C\d{3})$/.test(id))
      throw new Error(`ligne ${i + 2} : identifiant invalide « ${id} »`);
    if (ids.has(id)) throw new Error(`identifiant en double : ${id}`);
    if (jours.has(jour)) throw new Error(`jour en double : ${jour}`);
    ids.add(id);
    jours.add(jour);
    if (!["information", "décision", "comparaison"].includes(intention))
      throw new Error(`${id} : intention inconnue « ${intention} »`);
    if (!["PME", "TPE"].includes(cible)) throw new Error(`${id} : cible inconnue « ${cible} »`);
    const longueurCible = Number(longueur);
    const liensInternes = listeDe(liens, "|").filter((l) => l.startsWith("/"));
    const sourcesOfficielles = listeDe(sources, ";");
    return {
      n: Number(n),
      jourCible: jour,
      id,
      question,
      motCle,
      intention,
      modele,
      cta: cta.startsWith("Journée IA") ? "journee-ia" : "diagnostic",
      cible,
      secteurSlug: secteur || null,
      activiteSlug: activite || null,
      titreDate: estTitreDate(question, motCle, modele),
      // Champs facultatifs (lot L2) : absents quand la colonne est vide ou illisible. Ils servent de
      // DONNÉES au stratège de brief (jamais de consigne, jamais de « constat »).
      ...(angle.trim() ? { angle: angle.trim() } : {}),
      ...(Number.isInteger(longueurCible) && longueurCible > 0 ? { longueurCible } : {}),
      ...(liensInternes.length > 0 ? { liensInternes } : {}),
      ...(sourcesOfficielles.length > 0 ? { sourcesOfficielles } : {}),
    };
  });
  return sujets;
}

export function rendreModule(sujets) {
  return (
    `// FICHIER GÉNÉRÉ, ne pas éditer : \`pnpm contenu:plan-365\` (scripts/contenu/plan-365-vers-ts.mjs).\n` +
    `// Source : docs/contenu/plan-editorial-365.csv. Worker uniquement (jamais importé côté client).\n` +
    `import type { SujetPlan365 } from "./types";\n\n` +
    `export const PLAN_365: ReadonlyArray<SujetPlan365> = ${JSON.stringify(sujets, null, 2)};\n`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sujets = construire(fs.readFileSync(entree, "utf8"));
  fs.writeFileSync(sortie, rendreModule(sujets));
  console.log(`plan-365 : ${sujets.length} sujets écrits dans ${path.relative(racine, sortie)}`);
}
