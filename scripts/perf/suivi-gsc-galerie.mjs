/**
 * Suivi hebdomadaire Search Console de la galerie (chantier G6).
 *
 * Complète `export-gsc-search-analytics.mjs` (top pages du site) par une vue
 * dédiée à `/fr/galerie` : pages web et recherche d'images, semaine écoulée
 * contre la semaine précédente.
 *
 * 🔒 Le dépôt est PUBLIC et les journaux d'Actions sont lisibles par tous :
 * ce script n'émet que des TOTAUX (impressions, clics, CTR, position moyenne,
 * nombre de pages ayant des impressions). Jamais de requête de recherche, jamais
 * d'URL de page, jamais le corps d'une réponse d'erreur de l'API.
 *
 * Lecture seule : un seul appel `searchAnalytics/query` par mesure, aucune écriture
 * côté Google. Fail-soft : secrets absents ou API en erreur → note dans le résumé,
 * sortie 0.
 *
 * Env : GSC_OAUTH_CLIENT_ID, GSC_OAUTH_CLIENT_SECRET, GSC_OAUTH_REFRESH_TOKEN,
 * GSC_PROPERTY_URL (défaut sc-domain:axion-ia.com).
 * Sortie : `_AUDIT/galerie-gsc-AAAA-MM-JJ.md` (aussi imprimé sur stdout).
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PROPERTY_URL = process.env.GSC_PROPERTY_URL ?? "sc-domain:axion-ia.com";
const PREFIXE_GALERIE = "/fr/galerie";
/** Les données Search Console ont ~2 jours de retard : la fenêtre s'arrête à J-3. */
const DECALAGE_JOURS = 3;
const FENETRE_JOURS = 7;

const jour = (d) => d.toISOString().slice(0, 10);
const ajouter = (d, n) => new Date(d.getTime() + n * 86_400_000);

/** Deux fenêtres consécutives de 7 jours : courante et précédente. */
export function fenetres(maintenant = new Date()) {
  const finCourante = ajouter(maintenant, -DECALAGE_JOURS);
  const debutCourante = ajouter(finCourante, -(FENETRE_JOURS - 1));
  const finPrecedente = ajouter(debutCourante, -1);
  const debutPrecedente = ajouter(finPrecedente, -(FENETRE_JOURS - 1));
  return {
    courante: { debut: jour(debutCourante), fin: jour(finCourante) },
    precedente: { debut: jour(debutPrecedente), fin: jour(finPrecedente) },
  };
}

/** Réduit les lignes d'une réponse à des totaux. Position pondérée par impressions. */
export function totaux(lignes) {
  let impressions = 0;
  let clics = 0;
  let positionPonderee = 0;
  for (const l of lignes) {
    const i = l.impressions ?? 0;
    impressions += i;
    clics += l.clicks ?? 0;
    positionPonderee += (l.position ?? 0) * i;
  }
  return {
    impressions,
    clics,
    ctr: impressions > 0 ? clics / impressions : 0,
    position: impressions > 0 ? positionPonderee / impressions : 0,
    pages: lignes.length,
  };
}

const pct = (x) => `${(x * 100).toFixed(2).replace(".", ",")} %`;
const dec = (x) => x.toFixed(1).replace(".", ",");
function delta(a, b) {
  if (b === 0) return a === 0 ? "=" : "nouveau";
  const v = ((a - b) / b) * 100;
  return `${v >= 0 ? "+" : ""}${v.toFixed(0)} %`;
}

export function ligneTableau(libelle, cur, prec) {
  return `| ${libelle} | ${cur.impressions} (${delta(cur.impressions, prec.impressions)}) | ${cur.clics} (${delta(cur.clics, prec.clics)}) | ${pct(cur.ctr)} | ${dec(cur.position)} | ${cur.pages} |`;
}

export function rendreResume(f, mesures) {
  const l = [
    "### Galerie — suivi Search Console (G6)",
    "",
    `Semaine du ${f.courante.debut} au ${f.courante.fin}, comparée à celle du ${f.precedente.debut} au ${f.precedente.fin}.`,
    `Périmètre : pages dont l'adresse contient \`${PREFIXE_GALERIE}\`. Totaux uniquement, aucune requête de recherche.`,
    "",
    "| Recherche | Impressions | Clics | CTR | Position moy. | Pages avec impressions |",
    "| --- | --- | --- | --- | --- | --- |",
    ligneTableau("Web", mesures.web.cur, mesures.web.prec),
    ligneTableau("Images", mesures.image.cur, mesures.image.prec),
    "",
    "Lecture : pourcentages = évolution contre la semaine précédente. Une position plus basse est meilleure.",
  ];
  return l.join("\n");
}

async function jeton() {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GSC_OAUTH_CLIENT_ID,
      client_secret: process.env.GSC_OAUTH_CLIENT_SECRET,
      refresh_token: process.env.GSC_OAUTH_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }).toString(),
  });
  if (!res.ok) throw new Error(`renouvellement du jeton refusé (HTTP ${res.status})`);
  const data = await res.json();
  if (!data.access_token) throw new Error("réponse OAuth sans jeton d'accès");
  return data.access_token;
}

async function interroger(token, fenetre, searchType) {
  const res = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(PROPERTY_URL)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        startDate: fenetre.debut,
        endDate: fenetre.fin,
        type: searchType,
        dimensions: ["page"], // sert à compter les pages ; les URL ne sont jamais imprimées
        dimensionFilterGroups: [
          { filters: [{ dimension: "page", operator: "contains", expression: PREFIXE_GALERIE }] },
        ],
        rowLimit: 25000,
        dataState: "all",
      }),
    },
  );
  if (!res.ok) throw new Error(`requête searchAnalytics refusée (HTTP ${res.status})`);
  return totaux((await res.json()).rows ?? []);
}

/**
 * `--sans-totaux` (workflow, dépôt PUBLIC) : ni totaux ni message d'erreur ne sortent, seulement
 * « réussie » ou « échouée ». Le fichier local `_AUDIT/galerie-gsc-*.md` reste écrit.
 */
export const VERDICT_PUBLIC = (ok) =>
  `### Galerie — suivi Search Console (G6)\n\nMesure ${ok ? "réussie" : "échouée"}.`;

async function main(sansTotaux = process.argv.includes("--sans-totaux")) {
  if (
    !process.env.GSC_OAUTH_CLIENT_ID ||
    !process.env.GSC_OAUTH_CLIENT_SECRET ||
    !process.env.GSC_OAUTH_REFRESH_TOKEN
  ) {
    console.log(
      sansTotaux
        ? VERDICT_PUBLIC(false)
        : "### Galerie — suivi Search Console (G6)\n\nSecrets `GSC_OAUTH_*` absents : aucune mesure.",
    );
    return;
  }
  const f = fenetres();
  try {
    const token = await jeton();
    const mesures = {};
    for (const [cle, type] of [
      ["web", "web"],
      ["image", "image"],
    ]) {
      mesures[cle] = {
        cur: await interroger(token, f.courante, type),
        prec: await interroger(token, f.precedente, type),
      };
    }
    const md = rendreResume(f, mesures);
    const dir = path.join(process.cwd(), "_AUDIT");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, `galerie-gsc-${f.courante.fin}.md`), md + "\n", "utf8");
    console.log(sansTotaux ? VERDICT_PUBLIC(true) : md);
  } catch (err) {
    if (sansTotaux) {
      console.log(VERDICT_PUBLIC(false));
      return;
    }
    console.log(
      `### Galerie — suivi Search Console (G6)\n\nMesure impossible cette semaine : ${err?.message ?? "erreur inconnue"}.`,
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
