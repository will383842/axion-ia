#!/usr/bin/env node
/**
 * Contrôle post-déploiement : chaque page de liste doit porter au moins un lien de fiche
 * ou d'article. Sinon c'est une coquille pré-rendue sans base (stub.invalid, ADR 0026) :
 * on relance la revalidation de ces pages seules, on contrôle de nouveau, et si la liste
 * reste vide on échoue (code 1) avec une annotation GitHub claire.
 * Les rubriques du blog (RUBRIQUES_AVERTIES) sont contrôlées en plus, en AVERTISSEMENT
 * seulement : ni échec, ni revalidation.
 *
 * Usage : node scripts/ci/verifier-listes-pleines.mjs
 * Env   : SITE (défaut https://axion-ia.com), REVALIDATE_SECRET (requis pour réparer),
 *         CLOUDFLARE_API_TOKEN + CLOUDFLARE_ZONE_ID (purge de l'edge après réparation),
 *         GITHUB_SHA (attendre que la bonne version soit servie), TENTATIVES, PAUSE_MS, ATTENTE_ESSAIS (× 10 s).
 * Aucun secret ni corps de réponse n'est écrit dans les journaux.
 */
import { pathToFileURL } from "node:url";

/** Pages de liste à contrôler : chemin + section dont les fiches sont des liens à 1 segment. */
export const LISTES = [
  ...["", "/page/2", "/page/3", "/page/4", "/page/5"].map((s) => ({
    chemin: `/fr/connaissances${s}`,
    section: "connaissances",
  })),
  ...["", "/page/2"].map((s) => ({ chemin: `/fr/blog${s}`, section: "blog" })),
  { chemin: "/fr/actualites", section: "actualites" },
];

/** Rubriques du blog : contrôlées en avertissement seulement, jamais réparées ni bloquantes. */
export const RUBRIQUES_AVERTIES = [
  "blog-audits-ia",
  "blog-coaching-1-to-1",
  "blog-formations-ia",
  "blog-implementations-ia",
  "blog-sites-web-augmentes",
].map((slug) => `/fr/blog/categorie/${slug}`);

/** Titre affiché par une rubrique sans article (blog/_v2027/CorpsRubrique.tsx). */
export const TEXTE_RUBRIQUE_VIDE = "Cette rubrique se remplit";

/**
 * Vrai si la page est celle d'une rubrique vide. Le nombre de liens ne suffit pas : une
 * rubrique vide porte quand même un lien d'article ailleurs dans la page.
 */
export function rubriqueVide(html) {
  return html.includes(TEXTE_RUBRIQUE_VIDE);
}

/** Segments qui ne sont pas une fiche (pagination, flux, taxonomies). */
const RESERVES = new Set([
  "page",
  "feed.xml",
  "categorie",
  "tag",
  "auteur",
  "secteur",
  "taille",
  "service",
  "apercu-gabarit",
]);

/** Liens de fiche `/fr/<section>/<slug>` (un seul segment, hors réservés), dédupliqués. */
export function extraireLiensFiches(html, section) {
  const trouves = new Set();
  const re = /href=["']([^"'#?]+)["']/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const parties = m[1]
      .replace(/^https?:\/\/[^/]+/, "")
      .split("/")
      .filter(Boolean);
    if (parties.length === 3 && parties[0] === "fr" && parties[1] === section) {
      const slug = parties[2];
      if (!RESERVES.has(slug) && /^[a-z0-9][a-z0-9-]*$/i.test(slug)) trouves.add(slug);
    }
  }
  return [...trouves];
}

/** Lit une page de liste. Ne lève jamais : une erreur réseau est un verdict « vide ». */
export async function lirePage(liste, { site, fetchImpl, bust }) {
  try {
    const res = await fetchImpl(`${site}${liste.chemin}?verif=${bust}`, {
      headers: { "User-Agent": "AxionIA-ListeCheck/1.0", "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status !== 200) return { ...liste, ok: false, raison: `HTTP ${res.status}`, nb: 0 };
    const nb = extraireLiensFiches(await res.text(), liste.section).length;
    return nb > 0
      ? { ...liste, ok: true, nb }
      : { ...liste, ok: false, raison: "aucun lien de fiche", nb: 0 };
  } catch (e) {
    return {
      ...liste,
      ok: false,
      raison: `injoignable (${e instanceof Error ? e.name : "erreur"})`,
      nb: 0,
    };
  }
}

/**
 * Contrôle les rubriques du blog et écrit un `::warning::` par rubrique vide ou illisible.
 * Ne lève jamais et ne revalide rien. Lectures en parallèle avec un délai court, pour ne
 * pas consommer le temps de l'étape CI (`timeout-minutes`).
 */
export async function avertirRubriquesVides({
  site = "https://axion-ia.com",
  rubriques = RUBRIQUES_AVERTIES,
  fetchImpl = fetch,
  log = console.log,
} = {}) {
  const bust = Date.now();
  const verdicts = await Promise.all(
    rubriques.map(async (chemin) => {
      try {
        const res = await fetchImpl(`${site}${chemin}?verif=${bust}`, {
          headers: { "User-Agent": "AxionIA-ListeCheck/1.0", "Cache-Control": "no-cache" },
          signal: AbortSignal.timeout(15_000),
        });
        if (res.status !== 200) return { chemin, raison: `illisible, HTTP ${res.status}` };
        return rubriqueVide(await res.text()) ? { chemin, raison: "servie vide" } : null;
      } catch (e) {
        return { chemin, raison: `illisible, ${e instanceof Error ? e.name : "erreur"}` };
      }
    }),
  );
  const signalees = verdicts.filter(Boolean);
  for (const { chemin, raison } of signalees)
    log(
      `::warning::Rubrique du blog ${chemin} : ${raison}. Avertissement seulement, rien ne bloque.`,
    );
  return signalees;
}

/** Attend (au plus `essais` × `pauseMs`) que `x-axion-build-sha` annonce le commit déployé. */
export async function attendreVersion({
  site,
  sha,
  fetchImpl,
  pause,
  essais = 30,
  pauseMs = 10_000,
}) {
  if (!sha) return false;
  for (let i = 0; i < essais; i++) {
    try {
      const res = await fetchImpl(`${site}/fr`, {
        method: "HEAD",
        signal: AbortSignal.timeout(20_000),
      });
      const v = res.headers.get("x-axion-build-sha");
      if (v && sha.startsWith(v.slice(0, 7))) return true;
    } catch {
      /* on réessaie */
    }
    await pause(pauseMs);
  }
  return false;
}

async function reparer(chemins, { site, secret, fetchImpl, cf }) {
  const res = await fetchImpl(`${site}/api/internal/revalidate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Revalidate-Secret": secret },
    body: JSON.stringify({ paths: chemins }),
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  const revalide = res?.status === 200;
  if (revalide && cf?.token && cf?.zone) {
    // Purge APRÈS la revalidation (l'inverse refige la coquille à l'edge).
    await fetchImpl(`https://api.cloudflare.com/client/v4/zones/${cf.zone}/purge_cache`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cf.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ files: chemins.slice(0, 30).map((c) => `${site}${c}`) }),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
  }
  return revalide;
}

/**
 * Boucle de contrôle. Rend `{ ok, vides, reparees, sansSecret }`.
 * `pause` et `fetchImpl` sont injectables pour les tests.
 */
export async function verifierListesPleines({
  site = "https://axion-ia.com",
  listes = LISTES,
  secret = "",
  sha = "",
  cf = null,
  tentatives = 4,
  essaisAttente = 30,
  pauseMs = 20_000,
  fetchImpl = fetch,
  pause = (ms) => new Promise((r) => setTimeout(r, ms)),
  log = console.log,
} = {}) {
  if (sha) {
    const servie = await attendreVersion({ site, sha, fetchImpl, pause, essais: essaisAttente });
    if (!servie)
      log(
        "::warning::nouvelle version non vue dans l'en-tête x-axion-build-sha, contrôle tenté quand même",
      );
  }
  let vides = [];
  let reparees = false;
  for (let t = 1; t <= tentatives; t++) {
    const bust = `${Date.now()}-${t}`;
    const verdicts = [];
    for (const l of listes) verdicts.push(await lirePage(l, { site, fetchImpl, bust }));
    vides = verdicts.filter((v) => !v.ok);
    log(
      `Tentative ${t}/${tentatives} : ${verdicts.length - vides.length}/${verdicts.length} listes pleines`,
    );
    if (vides.length === 0) return { ok: true, vides: [], reparees, sansSecret: false };
    if (!secret) return { ok: false, vides, reparees, sansSecret: true };
    if (t === tentatives) break;
    reparees = true;
    const ok = await reparer(
      vides.map((v) => v.chemin),
      { site, secret, fetchImpl, cf },
    );
    log(`  revalidation de ${vides.length} liste(s) : ${ok ? "acceptée" : "NON confirmée"}`);
    await pause(pauseMs);
  }
  return { ok: false, vides, reparees, sansSecret: false };
}

/** Contrôle des listes (seul à décider du code de sortie), puis avertissements des rubriques. */
export async function executer(options = {}) {
  const { site, fetchImpl, log = console.log } = options;
  const r = await verifierListesPleines(options);
  await avertirRubriquesVides({ site, fetchImpl, log });
  if (r.ok) {
    log(
      `::notice::Toutes les pages de liste portent des fiches${r.reparees ? " (après revalidation de rattrapage)" : ""}.`,
    );
    return 0;
  }
  const noms = r.vides.map((v) => `${v.chemin} (${v.raison})`).join(", ");
  log(
    `::error::LISTES VIDES APRÈS MISE EN LIGNE${r.sansSecret ? " (REVALIDATE_SECRET absent, aucune réparation tentée)" : " malgré revalidation"} : ${noms}. Relancer la revalidation à la main ou attendre l'ISR (1 h).`,
  );
  return 1;
}

function main() {
  return executer({
    site: process.env.SITE || "https://axion-ia.com",
    secret: process.env.REVALIDATE_SECRET || "",
    sha: process.env.GITHUB_SHA || "",
    cf:
      process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ZONE_ID
        ? { token: process.env.CLOUDFLARE_API_TOKEN, zone: process.env.CLOUDFLARE_ZONE_ID }
        : null,
    essaisAttente: Number(process.env.ATTENTE_ESSAIS) || 18,
    tentatives: Number(process.env.TENTATIVES) || 3,
    pauseMs: Number(process.env.PAUSE_MS) || 20_000,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((c) => process.exit(c));
}
