#!/usr/bin/env node
/**
 * Poids HTML par page : total, gzip, CSS en ligne, charge RSC, JSON-LD (P-technique-12, lot L0 de H7, ADR 0081).
 * MESURE SEULE : ne bloque rien, sort toujours en 0 si les pages répondent. Les seuils sont des repères
 * proposés (ADR 0085), pas un budget décidé.
 *
 * Usage : node scripts/ci/poids-html.mjs --base http://localhost:3000 [--json sortie.json] [/fr /fr/contact …]
 */
import fs from "node:fs";
import zlib from "node:zlib";
import { pathToFileURL } from "node:url";

/** Octets décompressés. `html` : troncature de Googlebot ; `finHead` : aperçus de lien WhatsApp. */
export const SEUILS = { html: 2_000_000, finHead: 300_000 };

/** Pages de référence qui ne redirigent pas (docs/plans/h7-plan-execution.md). */
export const PAGES = [
  "/fr",
  "/fr/formations",
  "/fr/audit",
  "/fr/journee-ia",
  "/fr/implementation",
  "/fr/methodologie",
  "/fr/comparaisons",
  "/fr/stack-ia",
  "/fr/implantations",
  "/fr/implantations/ile-de-france",
  "/fr/implantations/ile-de-france/paris",
  "/fr/contact",
  "/fr/appel",
];

const octets = (s) => Buffer.byteLength(s, "utf8");
const somme = (liste) => liste.reduce((n, s) => n + octets(s), 0);
const balises = (html, re) => [...html.matchAll(re)].map((m) => m[1]);

const SCRIPT = /<script\b[^>]*>([\s\S]*?)<\/script>/g;
const scripts = (html) => balises(html, SCRIPT);

/** Recolle le flot RSC porté par les `self.__next_f.push([1,"…"])`. */
export function flotRsc(html) {
  let flot = "";
  for (const corps of scripts(html)) {
    const m = /^\s*self\.__next_f\.push\((\[[\s\S]*\])\)\s*;?\s*$/.exec(corps);
    if (!m) continue;
    const [type, texte] = JSON.parse(m[1]);
    if (type === 1) flot += texte;
  }
  return flot;
}

/** Lignes `id:T<longueur hexa en octets>,…` du flot (textes longs : CSS, JSON-LD). */
function lignesTexte(flot) {
  const b = Buffer.from(flot, "utf8");
  const textes = [];
  let i = 0;
  while (i < b.length) {
    const deuxPoints = b.indexOf(":", i);
    if (deuxPoints < 0) break;
    if (b[deuxPoints + 1] === 0x54 /* T */) {
      const virgule = b.indexOf(",", deuxPoints);
      const longueur = parseInt(b.toString("utf8", deuxPoints + 2, virgule), 16);
      textes.push(b.toString("utf8", virgule + 1, virgule + 1 + longueur));
      i = virgule + 1 + longueur;
    } else {
      const fin = b.indexOf("\n", deuxPoints);
      i = fin < 0 ? b.length : fin + 1;
    }
  }
  return textes;
}

export function analyserHtml(html) {
  const styles = balises(html, /<style\b[^>]*>([\s\S]*?)<\/style>/g);
  const css = styles.join("");
  const textes = lignesTexte(flotRsc(html));
  const finHead = html.indexOf("</head>");
  return {
    total: octets(html),
    gzip: zlib.gzipSync(html, { level: 9 }).length,
    style: somme(styles),
    // Balises entières, comme dans les mesures de l'ADR 0081.
    rsc: somme(
      [...html.matchAll(SCRIPT)].filter((m) => m[1].includes("self.__next_f")).map((m) => m[0]),
    ),
    rscCss: somme(textes.filter((t) => t.length > 0 && css.includes(t))),
    rscJsonLd: somme(textes.filter((t) => t.includes('"@context"'))),
    jsonLd: somme(
      balises(html, /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ),
    finHead: finHead < 0 ? 0 : octets(html.slice(0, finHead + "</head>".length)),
    liens: (html.match(/<a\s[^>]*href=/g) ?? []).length,
  };
}

/** Info à 60 %, alerte à 80 % du plafond : libellé de lecture, jamais un échec. */
export function statut(valeur, plafond) {
  if (valeur > plafond) return "dépassé";
  if (valeur >= plafond * 0.8) return "alerte";
  if (valeur >= plafond * 0.6) return "info";
  return "ok";
}

async function principal(args) {
  let base = "http://localhost:3000";
  let sortie = "";
  const chemins = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--base") base = args[++i];
    else if (args[i] === "--json") sortie = args[++i];
    else chemins.push(args[i]);
  }
  const ko = (n) => Math.round(n / 1000);
  const mesures = [];
  let echecs = 0;
  console.log(
    "| Page | HTML | gzip | `<style>` | RSC | RSC dont CSS | JSON-LD | fin `<head>` | Liens | HTML / 2 Mo | head / 300 Ko |",
  );
  console.log("| --- | --: | --: | --: | --: | --: | --: | --: | --: | --- | --- |");
  for (const chemin of chemins.length ? chemins : PAGES) {
    const reponse = await fetch(new URL(chemin, base), {
      headers: { "user-agent": "poids-html (mesure interne)" },
    });
    if (!reponse.ok) {
      console.log(`| ${chemin} | HTTP ${reponse.status} |`);
      echecs++;
      continue;
    }
    const r = analyserHtml(await reponse.text());
    const finale = new URL(reponse.url).pathname;
    mesures.push({ page: chemin, finale, ...r });
    console.log(
      `| ${finale === chemin ? chemin : `${chemin} → ${finale}`} | ${ko(r.total)} | ${ko(r.gzip)} | ${ko(r.style)} | ${ko(r.rsc)} | ${ko(r.rscCss)} | ${ko(r.jsonLd)} | ${ko(r.finHead)} | ${r.liens} | ${statut(r.total, SEUILS.html)} | ${statut(r.finHead, SEUILS.finHead)} |`,
    );
  }
  console.log("\nKo de 1 000 octets, décompressés (sauf gzip).");
  if (sortie) fs.writeFileSync(sortie, JSON.stringify(mesures, null, 2));
  if (echecs) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await principal(process.argv.slice(2));
}
