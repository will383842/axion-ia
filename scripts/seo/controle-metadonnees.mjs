#!/usr/bin/env node
// Contrôle des métadonnées (titre, description, H1) des pages publiques.
// Rapport seul : le code de sortie est toujours 0 (sauf erreur d'usage).
//
// Usage :
//   node scripts/seo/controle-metadonnees.mjs [--sitemap URL] [--echantillon N]
//        [--csv chemin] [--urls fichier.txt]
// Sortie : tableau Markdown (GITHUB_STEP_SUMMARY si défini, sinon stdout) + CSV.

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// ── Seuils (à ajuster ici uniquement) ───────────────────────────────────────
export const TITRE_MIN = 30;
export const TITRE_MAX = 60;
export const DESCRIPTION_MIN = 70;
export const DESCRIPTION_MAX = 160;
export const SEUIL_JACCARD = 0.8;
export const ECHANTILLON_DEFAUT = 60;
export const SITEMAP_DEFAUT = "https://axion-ia.com/sitemap-index.xml";

/** Mots interdits : { nom, motif, sauf? } — `sauf(url)` dispense la page. */
export const MOTS_INTERDITS = [
  { nom: "Grenoble", motif: /grenoble/i, sauf: (url) => /grenoble/i.test(url) },
  { nom: "freelance", motif: /freelance/i },
  { nom: "générée par IA", motif: /g[ée]n[ée]r[ée]e?s? par (l['’])?ia\b/i },
  { nom: "Aucun gain garanti", motif: /aucun gain garanti/i },
];

// ── Extraction HTML (sans dépendance) ───────────────────────────────────────
const ENTITES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decoderEntites(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITES[e.toLowerCase()] ?? m;
  });
}

const nettoyer = (s) =>
  decoderEntites(s.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

export function extraireMetadonnees(html) {
  const titre = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  let description = "";
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\bname\s*=\s*["']description["']/i.test(tag)) continue;
    const c = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (c) {
      description = decoderEntites(c[1] ?? c[2] ?? "")
        .replace(/\s+/g, " ")
        .trim();
      break;
    }
  }
  return {
    titre: titre ? nettoyer(titre[1]) : "",
    description,
    h1: h1 ? nettoyer(h1[1]) : "",
  };
}

// ── Contrôles ───────────────────────────────────────────────────────────────
export function mots(texte) {
  return new Set(
    texte
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((m) => m.length > 1),
  );
}

export function jaccard(a, b) {
  const A = mots(a);
  const B = mots(b);
  if (A.size === 0 && B.size === 0) return 0;
  let inter = 0;
  for (const m of A) if (B.has(m)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Alertes propres à une page (longueurs, absences, mots interdits). */
export function controlerPage({ url, titre, description, h1 }) {
  const alertes = [];
  if (!titre) alertes.push("titre absent");
  else if (titre.length < TITRE_MIN || titre.length > TITRE_MAX)
    alertes.push(`titre ${titre.length} car. (attendu ${TITRE_MIN}-${TITRE_MAX})`);
  if (!description) alertes.push("description absente");
  else if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX)
    alertes.push(
      `description ${description.length} car. (attendu ${DESCRIPTION_MIN}-${DESCRIPTION_MAX})`,
    );
  if (!h1) alertes.push("H1 absent");
  for (const { nom, motif, sauf } of MOTS_INTERDITS) {
    if (sauf?.(url)) continue;
    const ou = [
      ["titre", titre],
      ["description", description],
      ["H1", h1],
    ]
      .filter(([, v]) => v && motif.test(v))
      .map(([k]) => k);
    if (ou.length) alertes.push(`mot interdit « ${nom} » (${ou.join(", ")})`);
  }
  return alertes;
}

/** Dossier parent d'une URL : les pages d'un même parent sont « sœurs ». */
export function parent(url) {
  const u = new URL(url);
  const segs = u.pathname.split("/").filter(Boolean);
  segs.pop();
  return `${u.origin}/${segs.join("/")}`;
}

/** Alertes inter-pages : unicité et similarité. Retourne Map<url, string[]>. */
export function controlerCorpus(pages) {
  const alertes = new Map(pages.map((p) => [p.url, []]));
  for (const champ of ["titre", "description", "h1"]) {
    const groupes = new Map();
    for (const p of pages) {
      const v = p[champ]?.trim().toLowerCase();
      if (!v) continue;
      groupes.set(v, [...(groupes.get(v) ?? []), p.url]);
    }
    for (const urls of groupes.values()) {
      if (urls.length < 2) continue;
      for (const u of urls) {
        const autres = urls.filter((x) => x !== u);
        alertes
          .get(u)
          .push(
            `${champ} dupliqué avec ${autres[0]}${autres.length > 1 ? ` (+${autres.length - 1})` : ""}`,
          );
      }
    }
  }
  const parParent = new Map();
  for (const p of pages) parParent.set(parent(p.url), [...(parParent.get(parent(p.url)) ?? []), p]);
  for (const soeurs of parParent.values()) {
    for (let i = 0; i < soeurs.length; i++) {
      for (let j = i + 1; j < soeurs.length; j++) {
        const a = soeurs[i];
        const b = soeurs[j];
        const s = jaccard(`${a.titre} ${a.description}`, `${b.titre} ${b.description}`);
        if (s > SEUIL_JACCARD) {
          alertes.get(a.url).push(`similaire à ${b.url} (Jaccard ${s.toFixed(2)})`);
          alertes.get(b.url).push(`similaire à ${a.url} (Jaccard ${s.toFixed(2)})`);
        }
      }
    }
  }
  return alertes;
}

export function controler(pages) {
  const corpus = controlerCorpus(pages);
  return pages.map((p) => ({
    ...p,
    alertes: [...controlerPage(p), ...(corpus.get(p.url) ?? [])],
  }));
}

// ── Sitemap ─────────────────────────────────────────────────────────────────
export function extraireLocs(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decoderEntites(m[1]));
}

/** Échantillon régulier et déterministe de n éléments. */
export function echantillonner(liste, n) {
  if (!Number.isFinite(n) || n <= 0 || liste.length <= n) return [...liste];
  const pas = liste.length / n;
  return Array.from({ length: n }, (_, i) => liste[Math.floor(i * pas)]);
}

// ── Sorties ─────────────────────────────────────────────────────────────────
const cellule = (s) => String(s).replace(/\|/g, "\\|").replace(/\s+/g, " ");

export function versMarkdown(resultats) {
  const enAlerte = resultats.filter((r) => r.alertes.length);
  const l = [
    "## Contrôle des métadonnées (rapport, non bloquant)",
    "",
    `${resultats.length} page(s) lues, ${enAlerte.length} avec alerte(s).`,
    "",
  ];
  if (!enAlerte.length) return l.join("\n") + "\nAucune alerte.\n";
  l.push("| URL | Titre | Desc. | Alertes |", "| --- | ---: | ---: | --- |");
  for (const r of enAlerte)
    l.push(
      `| ${cellule(r.url)} | ${r.titre.length} | ${r.description.length} | ${cellule(r.alertes.join(" ; "))} |`,
    );
  return l.join("\n") + "\n";
}

const csvCell = (v) => {
  let t = String(v);
  if (/^[=+\-@\t\r\n]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""').replace(/[\r\n]+/g, " ")}"`;
};

export function versCsv(resultats) {
  const lignes = ["url,titre,longueur_titre,description,longueur_description,h1,alertes"];
  for (const r of resultats)
    lignes.push(
      [
        r.url,
        r.titre,
        r.titre.length,
        r.description,
        r.description.length,
        r.h1,
        r.alertes.join(" ; "),
      ]
        .map(csvCell)
        .join(","),
    );
  return lignes.join("\n") + "\n";
}

// ── Réseau + CLI (jamais exécuté en test) ───────────────────────────────────
async function lire(url) {
  const res = await fetch(url, { headers: { "user-agent": "axion-seo-controle/1.0" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function urlsDepuisSitemap(sitemap) {
  const racine = extraireLocs(await lire(sitemap));
  const urls = [];
  for (const loc of racine) {
    if (/\.xml(\?|$)/i.test(loc)) {
      try {
        urls.push(...extraireLocs(await lire(loc)).filter((u) => !/\.xml(\?|$)/i.test(u)));
      } catch (e) {
        console.error(`Sous-sitemap illisible ${loc} : ${e.message}`);
      }
    } else urls.push(loc);
  }
  return [...new Set(urls)];
}

export function lireOptions(argv) {
  const o = {
    sitemap: SITEMAP_DEFAUT,
    echantillon: ECHANTILLON_DEFAUT,
    csv: "controle-metadonnees.csv",
    urls: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--sitemap") o.sitemap = argv[++i];
    else if (a === "--echantillon") o.echantillon = Number(argv[++i]);
    else if (a === "--csv") o.csv = argv[++i];
    else if (a === "--urls") o.urls = argv[++i];
    else throw new Error(`Option inconnue : ${a}`);
  }
  if (!Number.isInteger(o.echantillon) || o.echantillon < 0)
    throw new Error("--echantillon doit être un entier >= 0 (0 = toutes les URL)");
  return o;
}

async function main() {
  const o = lireOptions(process.argv.slice(2));
  const toutes = o.urls
    ? readFileSync(o.urls, "utf8")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    : await urlsDepuisSitemap(o.sitemap);
  const urls = echantillonner(toutes, o.echantillon);
  const pages = [];
  for (const url of urls) {
    try {
      pages.push({ url, ...extraireMetadonnees(await lire(url)) });
    } catch (e) {
      console.error(`Illisible ${url} : ${e.message}`);
    }
  }
  const resultats = controler(pages);
  const md = versMarkdown(resultats);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  else console.log(md);
  writeFileSync(o.csv, versCsv(resultats));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
