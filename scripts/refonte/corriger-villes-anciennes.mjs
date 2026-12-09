#!/usr/bin/env node
// Corrections 09/12/2026, fiche corr-villes-anciennes : réécrit, dans les littéraux de
// src/content/villes/copy/*.ts, les formules interdites (publics, délais, modèle économique).
// Usage : node scripts/refonte/corriger-villes-anciennes.mjs [--essai]   (--essai : n'écrit rien)
// Chaque modification est journalisée sur la sortie standard (avant / après) pour relecture.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DOSSIER = join(process.cwd(), "src/content/villes/copy");
const essai = process.argv.includes("--essai");

const MODELE =
  /sans abonnement|aucun abonnement|abonnement imposé|c'est à vous|autre prestataire|tout prestataire|repris? en interne|reprise en interne|propriété totale|vous appartien\w*|vous détenez|à votre nom|propriété client|reste(?:z|nt)? propriétaires?|code et données à vous|Code and data yours|data yours|même équipe/i;

const DELAI = "dans un délai précisé au devis";

function publics(s) {
  return s
    .replace(/\bTPE et PME\b/g, "PME et TPE")
    .replace(/\bTPE ou PME\b/g, "PME ou TPE")
    .replace(/\bTPE\/PME\b/g, "PME/TPE")
    .replace(/très petites entreprises, puis les PME/g, "PME, puis les très petites entreprises");
}

function delais(s) {
  return s
    .replace(/ ?(?:—|-|:) à partir de \d+(?:-| à )\d+ ?h pour un projet simple/g, "")
    .replace(/ ?à partir de \d+(?:-| à )\d+ ?h pour un projet simple/g, "")
    .replace(/ ?(?:—|-) from \d+(?:-| to )\d+ ?h for a simple project/g, "")
    .replace(/ ?from \d+(?:-| to )\d+ ?h for a simple project/g, "")
    .replace(/à partir de \d+(?:-| à )\d+ ?(?:h|heures) selon/g, "selon")
    .replace(/from \d+(?:-| to )\d+ ?(?:hours|h|business hours) depending on/g, "based on")
    .replace(/\bQuote within \d+ business hours/g, "Quote specified in the proposal")
    .replace(/\bwithin \d+ (?:business )?days/g, "within a timeframe specified in the quote")
    .replace(
      /sous \d+(?:-\d+)? ?(?:jours?|semaines?)(?: ouvr[ée]s)?(?: apr[èe]s validation)?/g,
      DELAI,
    )
    .replace(/sous \d+ ?h(?: ouvr[ée]es)?/g, DELAI)
    .replace(/\bà \d+(?:-| à )\d+ semaines/g, DELAI);
}

function modele(s) {
  if (!MODELE.test(s)) return s;
  const phrases = s.split(/(?<=[.!?]) (?=[A-ZÉÈÀÂ«"])/);
  const sortie = [];
  for (const p of phrases) {
    if (!MODELE.test(p)) {
      sortie.push(p);
      continue;
    }
    const morceaux = p.split(/((?:[,;:] )| — )/); // texte, séparateur, texte, ...
    const gardes = [];
    for (let i = 0; i < morceaux.length; i += 2) {
      if (!MODELE.test(morceaux[i])) gardes.push({ t: morceaux[i], sep: morceaux[i + 1] ?? "" });
    }
    if (gardes.length === 0) continue;
    let txt = gardes.map((g, i) => (i < gardes.length - 1 ? g.t + g.sep : g.t)).join("");
    const premierSupprime = MODELE.test(morceaux[0]);
    if (premierSupprime) txt = txt.charAt(0).toUpperCase() + txt.slice(1);
    // le dernier morceau gardé n'était pas la fin de phrase si le suivant a été retiré
    const dernierOriginal = morceaux[morceaux.length - 1];
    const finOk = !MODELE.test(dernierOriginal);
    if (!finOk) {
      const ponct = p.match(/[.!?]$/)?.[0] ?? "";
      txt = txt.replace(/\s*[,;:]?\s*$/, "").replace(/[.!?]$/, "") + ponct;
    }
    if (txt.split(/\s+/).length < 4) continue;
    sortie.push(txt);
  }
  return sortie.join(" ");
}

// Questions de FAQ dont la réponse repose sur le modèle « le code est à vous » : retirées en entier.
const QUESTION_PROPRIETE =
  /propriét(?:aire|é) (?:du|de (?:mon|notre|vos?)|des)|ma propriété|m'appartien|appartien\w+|dépend\w* d'Axion|verrou|lock-in|abonnement/i;
const ITEM_FAQ = /\n?[ \t]*\{\s*q:\s*("(?:[^"\\\n]|\\.)*"),\s*a:\s*("(?:[^"\\\n]|\\.)*"),?\s*\},?/g;
function sansFaqProprietaire(source, f) {
  return source.replace(ITEM_FAQ, (tout, q) => {
    const qq = JSON.parse(q);
    if (!QUESTION_PROPRIETE.test(qq)) return tout;
    console.log(`${f}: question FAQ retirée : ${qq}`);
    questionsRetirees++;
    return "";
  });
}
let questionsRetirees = 0;
let fichiers = 0;
let litteraux = 0;
let vides = [];
for (const f of readdirSync(DOSSIER).filter((n) => /^[a-z0-9-]+\.ts$/.test(n))) {
  const chemin = join(DOSSIER, f);
  const brut = readFileSync(chemin, "utf8");
  const source = sansFaqProprietaire(brut, f);
  let change = source !== brut;
  const neuf = source
    .split("\n")
    .map((ligne) => {
      if (/^\s*\/\//.test(ligne)) {
        // commentaires : « frais en sus » retiré (ligne entière) ; ordre des publics corrigé
        if (/frais en sus/.test(ligne)) {
          change = true;
          console.log(`${f}: commentaire retiré : ${ligne.trim()}`);
          return null;
        }
        const nl = publics(ligne);
        if (nl !== ligne) change = true;
        return nl;
      }
      ligne = ligne.replace(/'(?:[^'\\\n]|\\.)*'/g, (lit) => {
        const valeur = lit.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, "\\");
        const nouveau = modele(delais(publics(valeur)));
        if (nouveau === valeur) return lit;
        change = true;
        litteraux++;
        console.log(`${f}\n  - ${valeur}\n  + ${nouveau}`);
        return JSON.stringify(nouveau);
      });
      return ligne.replace(/"(?:[^"\\\n]|\\.)*"/g, (lit) => {
        let valeur;
        try {
          valeur = JSON.parse(lit);
        } catch {
          return lit;
        }
        const nouveau = modele(delais(publics(valeur)));
        if (nouveau === valeur) return lit;
        if (nouveau.trim().length < 15 && valeur.length > 60)
          vides.push(`${f}: ${valeur.slice(0, 80)}`);
        change = true;
        litteraux++;
        console.log(`${f}\n  - ${valeur}\n  + ${nouveau}`);
        return JSON.stringify(nouveau);
      });
    })
    .filter((l) => l !== null)
    .join("\n");
  if (change) {
    fichiers++;
    if (!essai) writeFileSync(chemin, neuf);
  }
}
console.error(
  `${essai ? "[essai] " : ""}${fichiers} fichiers, ${litteraux} littéraux modifiés, ${questionsRetirees} questions de FAQ retirées`,
);
if (vides.length) console.error("À REVOIR (texte presque vidé) :\n" + vides.join("\n"));
