#!/usr/bin/env node
/**
 * Contrôle après mise en ligne (P-obs-2). Appelle les pages du plan du site (ce qui les
 * préchauffe), relève par GABARIT le code HTTP, le noindex et `cf-cache-status`, écrit un
 * JSON de comptes, compare au JSON du déploiement précédent et alerte la console.
 *
 * Usage : node controle-gabarits.mjs --urls pages.txt --sortie controle.json [--precedent avant.json]
 * Env   : SITE (défaut https://axion-ia.com), GITHUB_SHA, REVALIDATE_SECRET,
 *         CONTROLE_MISE_EN_LIGNE_ENABLED ("true" exact : envoi de l'alerte ; éteint par défaut).
 *
 * Ne bloque jamais la mise en ligne : sort toujours en 0. Dépôt public : ni adresse, ni corps,
 * ni secret dans le JSON ou les journaux, seulement des comptes par gabarit.
 * Aucune dépendance : le job `warm` le télécharge seul, sans checkout.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Gabarit d'une adresse : la famille de pages, jamais la page. */
export function gabarit(url) {
  const [locale, ...s] = new URL(url).pathname.split("/").filter(Boolean);
  if (!locale || s.length === 0) return "accueil";
  if (s[0] === "implantations") {
    if (s.length === 1) return "implantations";
    if (s.length === 2) return "implantations/region";
    return s[2] === "departement" ? "implantations/departement" : "implantations/ville";
  }
  if (s.length === 1) return s[0];
  if (s[1] === "par-ville" || s[1] === "page") return `${s[0]}/${s[1]}`;
  return `${s[0]}/*`;
}

export function porteNoindex(html, enTeteRobots) {
  const interdit = (v) => /(^|[\s,:])(noindex|none)($|[\s,])/i.test(v ?? "");
  if (interdit(enTeteRobots)) return true;
  return (html.match(/<meta\b[^>]*>/gi) ?? []).some(
    (b) =>
      /\bname\s*=\s*["'](robots|googlebot)["']/i.test(b) &&
      interdit(/\bcontent\s*=\s*["']([^"']*)["']/i.exec(b)?.[1]),
  );
}

async function lire(url, fetchImpl) {
  try {
    const r = await fetchImpl(url, {
      redirect: "manual",
      headers: { "User-Agent": "AxionIA-CacheWarmer/1.0" },
      signal: AbortSignal.timeout(25_000),
    });
    const html = await r.text();
    return {
      code: r.status,
      noindex: r.status === 200 && porteNoindex(html, r.headers.get("x-robots-tag")),
      cache: r.headers.get("cf-cache-status") ?? "absent",
    };
  } catch {
    return { code: 0, noindex: false, cache: "absent" };
  }
}

/**
 * Lit les URL (concurrence bornée, un second essai si non 200) et compte par gabarit.
 * Seconds essais et durée bornés : sans cela une panne générale dépasse le délai du job et le
 * relevé, donc l'alerte, n'est jamais écrit. Après l'échéance, le relevé est partiel.
 * @returns {Promise<Record<string, {total: number, non200: number, noindex: number, codes: Record<string, number>, cache: Record<string, number>}>>}
 */
export async function controler(
  urls,
  {
    fetchImpl = fetch,
    concurrence = 6,
    pauseMs = 5000,
    secondsEssaisMax = 100,
    dureeMaxMs = 10 * 60_000,
    horloge = Date.now,
  } = {},
) {
  const gabarits = {};
  const echeance = horloge() + dureeMaxMs;
  let essais = 0;
  let i = 0;
  const ouvrier = async () => {
    while (i < urls.length && horloge() < echeance) {
      const url = urls[i++];
      let r = await lire(url, fetchImpl);
      if (r.code !== 200 && essais < secondsEssaisMax) {
        essais += 1;
        await new Promise((ok) => setTimeout(ok, pauseMs));
        r = await lire(url, fetchImpl);
      }
      const c = (gabarits[gabarit(url)] ??= {
        total: 0,
        non200: 0,
        noindex: 0,
        codes: {},
        cache: {},
      });
      c.total += 1;
      if (r.code !== 200) c.non200 += 1;
      if (r.noindex) c.noindex += 1;
      c.codes[r.code] = (c.codes[r.code] ?? 0) + 1;
      c.cache[r.cache] = (c.cache[r.cache] ?? 0) + 1;
    }
  };
  await Promise.all(Array.from({ length: concurrence }, ouvrier));
  return gabarits;
}

const SEUIL_URL = 5;

/** Les gabarits de moins de 5 URL (pages uniques : /fr, /fr/audit…) sont jugés ensemble. */
function regrouper(gabarits) {
  const sortie = {};
  const petits = { total: 0, non200: 0, noindex: 0 };
  for (const [nom, c] of Object.entries(gabarits)) {
    if (c.total >= SEUIL_URL) sortie[nom] = c;
    else for (const k of Object.keys(petits)) petits[k] += c[k];
  }
  if (petits.total >= SEUIL_URL) sortie["petits-gabarits"] = petits;
  return sortie;
}

/** Écart : la part non 200 ou noindex monte de plus de 2 points. */
export function comparer(gabarits, precedents) {
  if (!precedents) return [];
  const avants = regrouper(precedents);
  const part = (c, k) => (100 * c[k]) / c.total;
  return Object.entries(regrouper(gabarits)).flatMap(([nom, c]) =>
    ["non200", "noindex"].flatMap((mesure) => {
      const a = avants[nom];
      if (!a?.total || part(c, mesure) - part(a, mesure) <= 2) return [];
      return [
        {
          gabarit: nom,
          mesure,
          avant: Math.round(part(a, mesure)),
          apres: Math.round(part(c, mesure)),
          total: c.total,
        },
      ];
    }),
  );
}

/** Alerte par la route existante. Le suffixe « -warm » l'exclut du journal des déploiements. */
async function alerter(ecarts, sha, env, fetchImpl) {
  const detail = ecarts
    .map((e) => `${e.gabarit} ${e.mesure} ${e.avant}→${e.apres} % de ${e.total}`)
    .join(" ; ");
  const res = await fetchImpl(`${env.SITE || "https://axion-ia.com"}/api/internal/deploy-notify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Revalidate-Secret": env.REVALIDATE_SECRET,
    },
    body: JSON.stringify({
      success: false,
      sha: `${sha}-gab-warm`,
      subject: `Site EN LIGNE, contrôle par gabarit : ${detail}`.slice(0, 300),
      buildResult: "success",
      deployResult: `contrôle : ${ecarts.length} écart(s)`,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  return res.status;
}

export async function executer({
  urls,
  sortie,
  precedent,
  env = process.env,
  fetchImpl = fetch,
  pauseMs,
  log = console.log,
}) {
  const liste = readFileSync(urls, "utf8").split("\n").filter(Boolean);
  let avant = null;
  try {
    if (precedent && existsSync(precedent)) avant = JSON.parse(readFileSync(precedent, "utf8"));
  } catch {
    log("::warning::Relevé précédent illisible : pas de comparaison.");
  }
  const gabarits = await controler(liste, { fetchImpl, pauseMs });
  const sha = (env.GITHUB_SHA || "inconnu").slice(0, 8);
  const ecarts = comparer(gabarits, avant?.gabarits);
  const lues = Object.values(gabarits).reduce((n, c) => n + c.total, 0);
  if (lues < liste.length) log(`::warning::Relevé partiel : ${lues} URL lues sur ${liste.length}.`);
  writeFileSync(
    sortie,
    JSON.stringify({ sha, shaPrecedent: avant?.sha ?? null, gabarits, ecarts }, null, 2),
  );
  for (const [nom, c] of Object.entries(gabarits))
    log(`${nom} : ${c.total} URL, ${c.non200} non 200, ${c.noindex} noindex`);
  log(`Contrôle : ${ecarts.length} écart(s)${avant ? "" : " (aucun relevé précédent)"}.`);
  if (ecarts.length && env.CONTROLE_MISE_EN_LIGNE_ENABLED === "true" && env.REVALIDATE_SECRET) {
    try {
      log(`Alerte console : HTTP ${await alerter(ecarts, sha, env, fetchImpl)}`);
    } catch {
      log("::warning::Alerte console non envoyée.");
    }
  }
  return { gabarits, ecarts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = (nom) => {
    const i = process.argv.indexOf(`--${nom}`);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  try {
    await executer({
      urls: option("urls"),
      sortie: option("sortie") ?? "controle-gabarits.json",
      precedent: option("precedent"),
    });
  } catch (e) {
    console.log(`::warning::Contrôle par gabarit interrompu (${e?.name ?? "erreur"}).`);
  }
}
