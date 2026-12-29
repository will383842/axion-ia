#!/usr/bin/env node
/**
 * Pose les textes de la trame « envie » (plan envie-2027, § 6) dans les 105 contenus. Rejouable sans effet.
 *   node scripts/pages-apporteurs/migrer-envie.mjs             écrit
 *   node scripts/pages-apporteurs/migrer-envie.mjs --verifier  n'écrit rien, sort en erreur s'il manque un texte
 *                                                              ou si un contenu n'est pas à jour
 * Sources : `envie/textes-lot-1..4.json` (accroche, vitrine), `envie/titres.json`, `envie/reponses.json`,
 * `envie/questions.json`. `envie/choix-questions.json` dit lesquelles des questions sont reprises (celles de droit
 * attendent la relecture de droit) et avec quelle source.
 * `envie/humain-*.json` (« pages plus humaines ») passe en dernier : accroche, réponse, ambiance, légendes, premier
 * client et appel final, champ par champ.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as prettier from "prettier";

const RACINE = fileURLToPath(new URL("../..", import.meta.url));
const SOURCES = join(RACINE, "scripts/pages-apporteurs/envie");
const CONTENUS = join(RACINE, "src/features/pages-apporteurs/contenus");
const lire = (chemin) => JSON.parse(readFileSync(chemin, "utf8"));
const source = (nom) => lire(join(SOURCES, nom));

const textes = Object.assign({}, ...[1, 2, 3, 4].map((n) => source(`textes-lot-${n}.json`)));
const titres = source("titres.json");
const reponses = source("reponses.json");
const questions = source("questions.json");
const choix = source("choix-questions.json");

const humains = Object.assign(
  {},
  ...readdirSync(SOURCES)
    .filter((f) => f.startsWith("humain-") && f.endsWith(".json"))
    .sort()
    .map(source),
);

/** Pose les textes « plus humains » ; l'ambiance se place après les challenges. */
function humaniser(slug, page) {
  const h = humains[slug];
  if (!h) return page;
  const sortie = {};
  for (const [cle, valeur] of Object.entries(page)) {
    if (cle === "ambiance") continue;
    sortie[cle] =
      typeof valeur === "object" && !Array.isArray(valeur) && h[cle]
        ? { ...valeur, ...h[cle] }
        : (h[cle] ?? valeur);
    if (cle === "challenges" && h.ambiance) sortie.ambiance = h.ambiance;
  }
  return sortie;
}

/** La page migrée : les clés gardent leur ordre, les neuves se placent après leur voisine. */
function migrer(slug, page) {
  const { accroche, vitrine } = textes[slug];
  const apresTitre = "h1Accent" in page ? "h1Accent" : "h1";
  const sortie = {};
  for (const [cle, valeur] of Object.entries(page)) {
    if (cle === "accroche" || cle === "vitrine") continue;
    sortie[cle] = valeur;
    if (cle === apresTitre) sortie.accroche = accroche;
    if (cle === "sections") sortie.vitrine = vitrine;
  }
  if (titres[slug]) {
    const { title, description } = titres[slug];
    sortie.titre = title;
    // Une description à jeton de montant ferait tomber la page quand les montants sont éteints (champ obligatoire) :
    // l'ancienne est gardée.
    if (!description.includes("{{")) sortie.description = description;
  }
  if (reponses[slug]) sortie.reponse = reponses[slug];
  for (const { rang, sources } of choix[slug] ?? []) {
    const { question, reponse, droit } = questions[slug][rang];
    if (droit) throw new Error(`${slug} : la question ${rang} attend la relecture de droit`);
    if (sortie.questions.some((q) => q.question === question)) continue;
    sortie.questions = [...sortie.questions, { question, reponse, sources }];
  }
  return sortie;
}

const verifier = process.argv.includes("--verifier");
const manquants = [];
const changes = [];
const slugs = readdirSync(CONTENUS)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -5))
  .sort();
for (const slug of slugs) {
  if (!textes[slug]) {
    manquants.push(slug);
    continue;
  }
  const chemin = join(CONTENUS, `${slug}.json`);
  const avant = readFileSync(chemin, "utf8");
  const apres = await prettier.format(
    `${JSON.stringify(humaniser(slug, migrer(slug, JSON.parse(avant))), null, 2)}\n`,
    {
      ...(await prettier.resolveConfig(chemin)),
      filepath: chemin,
    },
  );
  if (apres === avant) continue;
  changes.push(slug);
  if (!verifier) writeFileSync(chemin, apres);
}

for (const slug of manquants) console.log(`SANS TEXTE ${slug}`);
if (verifier) for (const slug of changes) console.log(`PAS À JOUR ${slug}`);
console.log(
  `${slugs.length} contenus, ${changes.length} ${verifier ? "à mettre à jour" : "modifiés"}, ${manquants.length} sans texte.`,
);
process.exit(manquants.length > 0 || (verifier && changes.length > 0) ? 1 : 0);
