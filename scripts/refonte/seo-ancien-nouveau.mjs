#!/usr/bin/env node
/**
 * Tableau SEO ancien / nouveau d'une route refaite (refonte 2027, consigne « famille », point 4).
 * Entrées : le HTML servi par l'ancienne version et celui de la nouvelle (deux `curl` ou deux captures `page.content()`).
 * Sortie : un tableau Markdown (title, description, canonique, robots, H1, H2, mots, liens sortants perdus/gagnés,
 * JSON-LD par type, questions de FAQ) pour la description de la PR. Aucune écriture, aucun réseau.
 *
 *   node scripts/refonte/seo-ancien-nouveau.mjs ancien.html nouveau.html "/fr/guide-ia"
 */
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const [, , fAncien, fNouveau, route = ""] = process.argv;
if (!fAncien || !fNouveau) {
  console.error("usage: seo-ancien-nouveau.mjs ancien.html nouveau.html [route]");
  process.exit(2);
}

/** Tous les nœuds d'un JSON-LD, graphes imbriqués compris (un `@graph` peut en contenir un autre). */
function aplatir(j) {
  if (Array.isArray(j)) return j.flatMap(aplatir);
  if (j && typeof j === "object" && j["@graph"]) return aplatir(j["@graph"]);
  return j ? [j] : [];
}

function lire(fichier) {
  // Les feuilles <style> inline ne servent pas ici (et font parler le parseur CSS de jsdom) : retirées avant lecture.
  const html = readFileSync(fichier, "utf8").replace(/<style[\s\S]*?<\/style>/g, "");
  const dom = new JSDOM(html);
  const d = dom.window.document;
  const meta = (sel) => d.querySelector(sel)?.getAttribute("content") ?? "";
  const main = d.querySelector("main") ?? d.body;
  const texte = (el) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
  const liens = new Set(
    [...main.querySelectorAll("a[href]")]
      .map((a) => a.getAttribute("href") ?? "")
      .filter((h) => h && !h.startsWith("#") && !/^(mailto|tel):/.test(h))
      .map(
        (h) =>
          h
            .split("#")[0]
            .split("?")[0]
            .replace(/^\/fr(?=\/|$)/, "") || "/",
      ),
  );
  const types = new Map();
  let faq = 0;
  for (const s of d.querySelectorAll('script[type="application/ld+json"]')) {
    let j;
    try {
      j = JSON.parse(s.textContent ?? "");
    } catch {
      continue;
    }
    const noeuds = aplatir(j);
    for (const n of noeuds) {
      for (const t of [].concat(n["@type"] ?? [])) types.set(t, (types.get(t) ?? 0) + 1);
      if (n["@type"] === "FAQPage") faq += (n.mainEntity ?? []).length;
    }
  }
  return {
    title: d.querySelector("title")?.textContent ?? "",
    description: meta('meta[name="description"]'),
    canonique: d.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "",
    robots: meta('meta[name="robots"]'),
    h1: [...main.querySelectorAll("h1")].map(texte),
    h2: [...main.querySelectorAll("h2")].map(texte),
    mots: texte(main).split(" ").filter(Boolean).length,
    liens,
    types,
    faq,
  };
}

const a = lire(fAncien);
const n = lire(fNouveau);
const liste = (x) => (x.length ? x.map((v) => `« ${v} »`).join(" ; ") : "—");
const perdus = [...a.liens].filter((l) => !n.liens.has(l)).sort();
const gagnes = [...n.liens].filter((l) => !a.liens.has(l)).sort();
const tj = (m) => [...m.entries()].map(([t, c]) => `${t}×${c}`).join(", ") || "—";
const egal = (x, y) => (x === y ? "identique" : "modifié");

console.log(`#### ${route}\n`);
console.log("| Champ | Ancien | Nouveau | Verdict |\n|---|---|---|---|");
console.log(`| title | ${a.title} | ${n.title} | ${egal(a.title, n.title)} |`);
console.log(
  `| description | ${a.description} | ${n.description} | ${egal(a.description, n.description)} |`,
);
console.log(`| canonique | ${a.canonique} | ${n.canonique} | ${egal(a.canonique, n.canonique)} |`);
console.log(
  `| robots | ${a.robots || "—"} | ${n.robots || "—"} | ${a.robots === n.robots ? "identique" : "aperçu : noindex attendu avant bascule"} |`,
);
console.log(`| H1 | ${liste(a.h1)} | ${liste(n.h1)} | ${egal(a.h1.join("|"), n.h1.join("|"))} |`);
console.log(
  `| H2 (${a.h2.length} → ${n.h2.length}) | ${liste(a.h2)} | ${liste(n.h2)} | voir la justification |`,
);
console.log(
  `| mots du <main> | ${a.mots} | ${n.mots} | ${n.mots - a.mots >= 0 ? "+" : ""}${n.mots - a.mots} |`,
);
console.log(
  `| liens sortants (${a.liens.size} → ${n.liens.size}) | perdus : ${perdus.join(", ") || "aucun"} | gagnés : ${gagnes.join(", ") || "aucun"} | voir la justification |`,
);
console.log(`| JSON-LD (types) | ${tj(a.types)} | ${tj(n.types)} | voir la justification |`);
console.log(
  `| questions FAQPage | ${a.faq} | ${n.faq} | ${a.faq === n.faq ? "identique" : "modifié"} |`,
);
