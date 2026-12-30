#!/usr/bin/env node
// Génère src/server/content-gen/plan-365/titres-2027-donnees.ts depuis docs/contenu/titres-2027-priorite.csv.
// Liste PRIORITAIRE lue par le générateur comme le plan 365, consommée avant lui. Dix colonnes :
// identifiant, titre, intention, type, ordre, motCle, secteur, angle, liens, registre (lot 5 de la chaîne ;
// aucune note interne, aucun montant). `liens` : chemins « /fr/… » séparés par « | », vérifiés ici contre le code.
// Colonnes facultatives, après les dix premières et dans n'importe quel ordre : `meta_titre` (38-45 caractères,
// sans la marque ni « … » ; écrit dans `metaTitre`), `realisation_ids` (3 identifiants au plus, « | », forme AO-01 ; écrit dans `realisationIds`, omis si vide) et
// `statut` (colonne de travail de la Tour, acceptée puis ignorée, jamais publiée). Toute autre colonne est une erreur.
// Usage : pnpm contenu:titres-2027   (le test titres-2027.spec.ts rougit si le module est périmé).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lireCsv, listeDe } from "./plan-365-vers-ts.mjs";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const entree = path.join(racine, "docs/contenu/titres-2027-priorite.csv");
const sortie = path.join(racine, "src/server/content-gen/plan-365/titres-2027-donnees.ts");

/** Les sujets prioritaires sont dus tout de suite : un jour cible passé, jamais contraignant. */
export const JOUR_CIBLE_PRIORITE = "2026-12-01";
const COLONNES = [
  "identifiant",
  "titre",
  "intention",
  "type",
  "ordre",
  "motCle",
  "secteur",
  "angle",
  "liens",
  "registre",
];

const COLONNES_FACULTATIVES = ["meta_titre", "realisation_ids", "statut"];
const META_TITRE_MIN = 38;
const META_TITRE_MAX = 45;

/** Sources officielles à rechercher (libellés) pour les deux sujets d'appels d'offres : information, jamais promesse. */
export const SOURCES_OFFICIELLES_PAR_ID = {
  C496: [
    "BOAMP (Bulletin officiel des annonces des marchés publics)",
    "Profils d'acheteur des acheteurs publics",
  ],
  C497: [
    "BOAMP (Bulletin officiel des annonces des marchés publics)",
    "Profils d'acheteur des acheteurs publics",
  ],
};

/**
 * Rubrique du blog de chaque titre (écrite dans `activiteSlug`, mêmes valeurs que le plan 365), lue
 * titre par titre. Un titre absent d'ici va dans ACTIVITE_PAR_DEFAUT. La correspondance avec la
 * rubrique est dans plan-365/rubrique.ts.
 */
export const ACTIVITE_PAR_DEFAUT = "implementation";
const TITRES_PAR_ACTIVITE = {
  audit:
    "C502 C503 C721 C722 C723 N08 N19 N22 N25 N43 N44 N51 N66 N84 N85 N86 N90 C522 C524 C530 C540 C541 C557 C563 C570 C575 C583 C589 C594 C658 C686 C720 C748 C750",
  "interventions-formations": "N37 C696 C571",
  "un-a-un": "C492 N45 N65 N93 N95 N96 N97 C505",
  "sites-web-augmentes": "N16 N39 N88 N91 C526 C531 C535 C542 C745",
};
export const ACTIVITE_PAR_ID = Object.fromEntries(
  Object.entries(TITRES_PAR_ACTIVITE).flatMap(([activite, ids]) =>
    ids.split(" ").map((id) => [id, activite]),
  ),
);

const APP = path.join(racine, "src/app/[locale]");

function lireSlugs(fichier, motif) {
  const t = fs.readFileSync(path.join(racine, fichier), "utf8");
  return new Set([...t.matchAll(motif)].map((m) => m[1]));
}

/** Slugs de secteur client (src/content/sectors.ts), lus dans le code : jamais recopiés ici. */
export function slugsSecteurs() {
  return lireSlugs("src/content/sectors.ts", /^\s+slug: "([a-z_]+)",/gm);
}

/**
 * Une page du site existe-t-elle ? Page statique = un `page.tsx` au chemin ; trois pages dynamiques
 * sont vérifiées contre leur source (secteurs, fonctions d'automatisation, glossaire) pour que le slug existe.
 */
export function pageExiste(chemin) {
  const segments = chemin
    .replace(/^\/fr\/?/, "")
    .split("/")
    .filter(Boolean);
  if (segments.length === 0) return true;
  if (fs.existsSync(path.join(APP, ...segments, "page.tsx"))) return true;
  const [tete, ...reste] = segments;
  if (tete === "secteurs" && reste.length === 1) return slugsSecteurs().has(reste[0]);
  if (tete === "implementation" && reste[0] === "par-fonction" && reste.length === 2) {
    const t = fs.readFileSync(path.join(racine, "src/content/automatisations.ts"), "utf8");
    return t.includes(`pathFr: "/implementation/par-fonction/${reste[1]}"`);
  }
  // Glossaire : la vraie source des routes est listGlossaryTermSlugs() (src/content/glossary-extension.ts, TypeScript,
  // non importable depuis ce .mjs sans transpilation). On lit donc les mêmes fiches (glossaire-reference/*.ts) qui
  // l'alimentent ; titres-2027.spec.ts rejoue le contrôle sur la vraie liste via listGlossaryTermSlugs.
  if (tete === "glossaire" && reste.length === 1) {
    const dossier = path.join(racine, "src/content/glossaire-reference");
    return fs
      .readdirSync(dossier)
      .filter((f) => f.endsWith(".ts"))
      .some((f) => fs.readFileSync(path.join(dossier, f), "utf8").includes(`slug: "${reste[0]}"`));
  }
  return false;
}

/** Un lien de la liste : « /fr/… », jamais /appel, /en ni le blog, vers une page qui existe. */
export function verifierLien(id, lien) {
  if (!/^\/fr\/[a-z0-9][a-z0-9/_-]*$/.test(lien))
    throw new Error(`${id} : lien invalide « ${lien} »`);
  if (/^\/fr\/(blog|appel)(\/|$)/.test(lien) || /\/appel(\/|$)/.test(lien))
    throw new Error(`${id} : lien interdit « ${lien} »`);
  if (!pageExiste(lien)) throw new Error(`${id} : la page « ${lien} » n'existe pas dans le code`);
}

export function construire(texteCsv) {
  const lignes = lireCsv(texteCsv.replace(/^﻿/, ""));
  const entete = lignes[0] ?? [];
  const obligatoires = entete.slice(0, COLONNES.length);
  if (lignes.length === 0 || obligatoires.join(";") !== COLONNES.join(";")) {
    throw new Error(`en-tête attendu : ${COLONNES.join(";")}`);
  }
  const facultatives = entete.slice(COLONNES.length);
  for (const nom of facultatives) {
    if (!COLONNES_FACULTATIVES.includes(nom))
      throw new Error(
        `colonne inconnue « ${nom} » (facultatives acceptées : ${COLONNES_FACULTATIVES.join(", ")})`,
      );
  }
  if (new Set(facultatives).size !== facultatives.length)
    throw new Error("colonne facultative en double dans l'en-tête");
  const ids = new Set();
  const ordres = new Set();
  const secteurs = slugsSecteurs();
  return lignes.slice(1).map((c, i) => {
    if (c.length !== entete.length)
      throw new Error(`ligne ${i + 2} : ${c.length} colonnes (${entete.length} attendues)`);
    const [id, titre, intention, type, ordre, motCle, secteur, angle, liens, registre] = c;
    if (!/^(C\d{3}|N\d{2,3})$/.test(id))
      throw new Error(`ligne ${i + 2} : identifiant invalide « ${id} »`);
    if (ids.has(id)) throw new Error(`identifiant en double : ${id}`);
    ids.add(id);
    // V2 : « problème » et « solution » (titres N01-N100) sont des « comment faire » : `information`.
    // `décision` est réservé aux titres en « Faut-il… ? » (intention portée telle quelle par le CSV).
    const INTENTIONS = {
      information: "information",
      décision: "décision",
      comparaison: "comparaison",
      problème: "information",
      solution: "information",
    };
    if (!Object.hasOwn(INTENTIONS, intention))
      throw new Error(`${id} : intention inconnue « ${intention} »`);
    if (!titre.trim() || titre.length > 140)
      throw new Error(`${id} : titre vide ou > 140 caractères`);
    if (!type.trim()) throw new Error(`${id} : type vide`);
    const n = Number(ordre);
    if (!Number.isInteger(n) || n < 1 || ordres.has(n)) throw new Error(`${id} : ordre invalide`);
    ordres.add(n);
    // Angle obligatoire, sauf pour les titres N01-N100 (V2), dont l'angle peut rester vide.
    if (!angle.trim() && !/^N\d+$/.test(id)) throw new Error(`${id} : angle vide`);
    if (!motCle.trim()) throw new Error(`${id} : motCle vide`);
    if (motCle.trim().toLowerCase() === titre.trim().toLowerCase())
      throw new Error(`${id} : motCle identique au titre`);
    if (secteur && !secteurs.has(secteur))
      throw new Error(`${id} : secteur inconnu « ${secteur} »`);
    if (registre.trim())
      throw new Error(`${id} : registre non vide (aucun registre avant le lot 4)`);
    const liensInternes = listeDe(liens, "|");
    for (const l of liensInternes) verifierLien(id, l);
    const realisationBrut = (c[entete.indexOf("realisation_ids")] ?? "")
      .split("|")
      .map((x) => x.trim())
      .filter(Boolean);
    const realisationIds = realisationBrut;
    for (const r of realisationIds)
      if (!/^[A-Z]{1,3}-\d{1,3}$/.test(r))
        throw new Error(`${id} : realisation_ids invalide « ${r} »`);
    if (new Set(realisationIds).size !== realisationIds.length)
      throw new Error(`${id} : realisation_ids en double`);
    if (realisationIds.length > 3) throw new Error(`${id} : realisation_ids : 3 au plus`);
    const sourcesOfficielles = SOURCES_OFFICIELLES_PAR_ID[id];
    const metaTitre = (c[entete.indexOf("meta_titre")] ?? "").trim();
    if (
      metaTitre &&
      (metaTitre.length < META_TITRE_MIN ||
        metaTitre.length > META_TITRE_MAX ||
        /Axion[-\s\u00a0\u202f]?IA/i.test(metaTitre) ||
        /(…|\.\.\.)/.test(metaTitre))
    )
      throw new Error(`${id} : meta_titre hors règle`);
    return {
      n,
      jourCible: JOUR_CIBLE_PRIORITE,
      id,
      question: titre,
      motCle: motCle.trim(),
      intention: INTENTIONS[intention],
      modele: type,
      cta: "diagnostic",
      cible: "PME",
      secteurSlug: secteur || null,
      activiteSlug: ACTIVITE_PAR_ID[id] ?? ACTIVITE_PAR_DEFAUT,
      titreDate: false,
      prioritaire: true,
      angle: angle.trim(),
      ...(liensInternes.length > 0 ? { liensInternes } : {}),
      ...(sourcesOfficielles ? { sourcesOfficielles } : {}),
      ...(metaTitre ? { metaTitre } : {}),
      ...(realisationIds.length > 0 ? { realisationIds } : {}),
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
