#!/usr/bin/env node
/**
 * Contrôle après mise en ligne (P-obs-2). Appelle les pages du plan du site (ce qui les
 * préchauffe), relève par GABARIT le code HTTP, le noindex et `cf-cache-status`, écrit un
 * JSON de comptes, compare au JSON du déploiement précédent et alerte la console. Contrôle aussi le
 * favicon (200, image, carré, 48 px ou plus, non bloqué) et garde le relevé au journal en base.
 * Poids par gabarit (R3) : HTML décompressé et position de `</head>`, compression, Vary,
 * Content-Type, sur les mêmes lectures.
 *
 * Usage : node controle-gabarits.mjs --urls pages.txt --sortie controle.json [--precedent avant.json]
 * Env   : SITE (défaut https://axion-ia.com), GITHUB_SHA, REVALIDATE_SECRET,
 *         CONTROLE_MISE_EN_LIGNE_ENABLED ("true" exact : alerte et journal en base ; éteint par défaut).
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
  // `max-image-preview:none` règle l'aperçu, pas l'indexation : ces directives sont retirées d'abord.
  const interdit = (v) =>
    /(^|[\s,:])(noindex|none)($|[\s,])/i.test((v ?? "").replace(/max-[a-z-]+\s*:\s*[^\s,]+/gi, ""));
  if (interdit(enTeteRobots)) return true;
  return (html.match(/<meta\b[^>]*>/gi) ?? []).some(
    (b) =>
      /\bname\s*=\s*["'](robots|googlebot)["']/i.test(b) &&
      interdit(/\bcontent\s*=\s*["']([^"']*)["']/i.exec(b)?.[1]),
  );
}

// ── Poids des pages (R3) ───────────────────────────────────────────────────
// Mesure seulement, sur les pages que le contrôle lit déjà : aucune requête de plus.

/** Plafonds en octets : HTML lu par Googlebot (2 Mo), `</head>` lu par les aperçus (300 Ko). */
export const PLAFOND_HTML = 2_000_000;
export const PLAFOND_TETE = 300_000;
const PART_INFO = 0.6;
const PART_ALERTE = 0.8;

function peser(octets, entetes) {
  const fin = octets.indexOf("</head>");
  return {
    html: octets.length,
    tete: fin < 0 ? null : fin + "</head>".length,
    compresse: /^(br|gzip|zstd|deflate)$/i.test(entetes.get("content-encoding") ?? ""),
    vary: /(^|,)\s*accept-encoding\s*(,|$)/i.test(entetes.get("vary") ?? ""),
    type: /^text\/html\s*;\s*charset\s*=\s*"?utf-8"?$/i.test(entetes.get("content-type") ?? ""),
  };
}

/** Une page illisible est « non mesurée » : elle ne compte jamais comme bonne. */
function cumuler(poids, nom, p) {
  const c = (poids[nom] ??= {
    mesurees: 0,
    nonMesurees: 0,
    htmlMax: null,
    teteMax: null,
    sansCompression: 0,
    sansVary: 0,
    mauvaisType: 0,
  });
  if (!p) return void (c.nonMesurees += 1);
  c.mesurees += 1;
  c.htmlMax = Math.max(c.htmlMax ?? 0, p.html);
  if (p.tete !== null) c.teteMax = Math.max(c.teteMax ?? 0, p.tete);
  if (!p.compresse) c.sansCompression += 1;
  if (!p.vary) c.sansVary += 1;
  if (!p.type) c.mauvaisType += 1;
}

/** Constats par gabarit : info à 60 % d'un plafond, alerte à 80 %, « depasse » au-delà. */
export function evaluerPoids(poids) {
  const constats = [];
  for (const [gabarit, c] of Object.entries(poids)) {
    for (const [mesure, valeur, plafond] of [
      ["html", c.htmlMax, PLAFOND_HTML],
      ["head", c.teteMax, PLAFOND_TETE],
    ]) {
      if (valeur === null || valeur < plafond * PART_INFO) continue;
      const niveau =
        valeur > plafond ? "depasse" : valeur >= plafond * PART_ALERTE ? "alerte" : "info";
      constats.push({ gabarit, mesure, niveau, valeur, plafond });
    }
    for (const [mesure, valeur] of [
      ["compression", c.sansCompression],
      ["vary", c.sansVary],
      ["content-type", c.mauvaisType],
    ]) {
      if (valeur) constats.push({ gabarit, mesure, niveau: "alerte", valeur, plafond: 0 });
    }
    if (c.nonMesurees)
      constats.push({
        gabarit,
        mesure: "non_mesure",
        niveau: "info",
        valeur: c.nonMesurees,
        plafond: 0,
      });
  }
  return constats;
}

async function lire(url, fetchImpl) {
  try {
    const r = await fetchImpl(url, {
      redirect: "manual",
      headers: { "User-Agent": "AxionIA-CacheWarmer/1.0" },
      signal: AbortSignal.timeout(25_000),
    });
    // Octets APRÈS décompression (`fetch` décompresse) : c'est ce que compte Googlebot.
    const octets = Buffer.from(await r.arrayBuffer());
    const html = octets.toString("utf8");
    return {
      code: r.status,
      noindex: r.status === 200 && porteNoindex(html, r.headers.get("x-robots-tag")),
      cache: r.headers.get("cf-cache-status") ?? "absent",
      poids: r.status === 200 ? peser(octets, r.headers) : null,
    };
  } catch {
    return { code: 0, noindex: false, cache: "absent", poids: null };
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
    poids = /** @type {Record<string, object> | undefined} */ (undefined),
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
      if (poids) cumuler(poids, gabarit(url), r.poids);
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

/** Écart : la part non 200 ou noindex monte de plus de 2 points. Un gabarit nouveau part de 0. */
export function comparer(gabarits, precedents) {
  if (!precedents) return [];
  const avants = regrouper(precedents);
  const part = (c, k) => (100 * c[k]) / c.total;
  return Object.entries(regrouper(gabarits)).flatMap(([nom, c]) =>
    ["non200", "noindex"].flatMap((mesure) => {
      // `precedents[nom]` : le gabarit existait, mais sous 5 URL.
      const a = avants[nom] ?? precedents[nom];
      const avant = a?.total ? part(a, mesure) : 0;
      if (part(c, mesure) - avant <= 2) return [];
      return [
        {
          gabarit: nom,
          mesure,
          avant: Math.round(avant),
          apres: Math.round(part(c, mesure)),
          total: c.total,
          ...(a?.total ? {} : { nouveau: true }),
        },
      ];
    }),
  );
}

// ── Favicon ────────────────────────────────────────────────────────────────
// Règles Google (favicon dans les résultats) : adresse stable, 200, image carrée d'au moins 48 px,
// lisible par Googlebot-Image.

/** Tailles d'une icône PNG, ICO ou SVG ; `null` si le format n'est pas lu. SVG carré = sans limite. */
export function tailles(octets) {
  if (octets.length >= 24 && octets.readUInt32BE(0) === 0x89504e47)
    return [[octets.readUInt32BE(16), octets.readUInt32BE(20)]];
  if (octets.length >= 6 && octets.readUInt32LE(0) === 0x00010000) {
    const n = octets.readUInt16LE(4);
    if (!n || octets.length < 6 + 16 * n) return null;
    return Array.from({ length: n }, (_, i) => [
      octets[6 + 16 * i] || 256,
      octets[7 + 16 * i] || 256,
    ]);
  }
  const boite = /<svg\b[^>]*\bviewBox\s*=\s*["']\s*\S+[\s,]+\S+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(
    octets.toString("utf8", 0, 2000),
  );
  if (!boite) return null;
  return boite[1] === boite[2] ? [[Infinity, Infinity]] : [[Number(boite[1]), Number(boite[2])]];
}

/** robots.txt : groupe de l'agent (sinon Googlebot, sinon *), la règle la plus longue gagne. */
export function autorise(robots, chemin, agents = ["googlebot-image", "googlebot", "*"]) {
  const groupes = new Map();
  let courants = [];
  let dansRegles = false;
  for (const ligne of robots.split("\n")) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(ligne);
    if (!m) continue;
    const cle = m[1].toLowerCase();
    const valeur = m[2].trim();
    if (cle === "user-agent") {
      if (dansRegles) courants = [];
      dansRegles = false;
      courants.push(valeur.toLowerCase());
      if (!groupes.has(valeur.toLowerCase())) groupes.set(valeur.toLowerCase(), []);
    } else {
      dansRegles = true;
      if (valeur) for (const a of courants) groupes.get(a).push([cle === "allow", valeur]);
    }
  }
  const agent = agents.find((a) => groupes.has(a));
  let longueur = -1;
  let permis = true;
  for (const [ok, motif] of groupes.get(agent) ?? []) {
    const re = motif
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/\\\$$/, "$");
    if (!new RegExp(`^${re}`).test(chemin)) continue;
    if (motif.length > longueur || (motif.length === longueur && ok)) {
      longueur = motif.length;
      permis = ok;
    }
  }
  return permis;
}

async function demander(url, fetchImpl, redirect = "manual") {
  try {
    return await fetchImpl(url, {
      redirect,
      headers: { "User-Agent": "AxionIA-CacheWarmer/1.0" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return null;
  }
}

/**
 * `/favicon.ico` et les icônes déclarées par l'accueil. Les adresses relevées sont sans domaine.
 * `changee` (adresse différente du relevé précédent) est une information, jamais une alerte.
 */
export async function controlerFavicon({ site, fetchImpl = fetch, precedent }) {
  const accueil = await demander(`${site}/fr`, fetchImpl, "follow");
  if (accueil?.status !== 200)
    return { urls: [], ecarts: ["accueil illisible, favicon non contrôlé"], changee: false };
  const html = await accueil.text();
  const declarees = (html.match(/<link\b[^>]*>/gi) ?? [])
    .filter((l) =>
      /\brel\s*=\s*["'](?:shortcut )?(?:icon|apple-touch-icon(?:-precomposed)?)["']/i.test(l),
    )
    .map((l) => /\bhref\s*=\s*["']([^"']+)["']/i.exec(l)?.[1])
    .filter(Boolean)
    .map((h) => new URL(h.replaceAll("&amp;", "&"), site).href);
  const adresses = [...new Set([new URL("/favicon.ico", site).href, ...declarees])];
  // `/favicon.ico?hash` déclaré couvre `/favicon.ico` : les deux sont lus, chacun compté une fois.
  const robots = await demander(`${site}/robots.txt`, fetchImpl);
  const regles = robots?.status === 200 ? await robots.text() : "";

  const ecarts = declarees.length ? [] : ["aucune balise rel=icon sur l'accueil"];
  const urls = [];
  let grande = false;
  for (const adresse of adresses.slice(0, 8)) {
    const u = new URL(adresse);
    const nom = u.origin === new URL(site).origin ? u.pathname + u.search : u.href;
    urls.push(nom);
    if (u.origin === new URL(site).origin && !autorise(regles, nom))
      ecarts.push(`${nom} : bloquée pour Googlebot-Image`);
    const r = await demander(adresse, fetchImpl);
    if (r?.status !== 200) {
      ecarts.push(`${nom} : code ${r?.status ?? 0}`);
      continue;
    }
    if (!(r.headers.get("content-type") ?? "").startsWith("image/")) {
      ecarts.push(`${nom} : pas une image`);
      continue;
    }
    const t = tailles(Buffer.from(await r.arrayBuffer()));
    if (!t) ecarts.push(`${nom} : dimensions illisibles`);
    else if (t.some(([l, h]) => l !== h)) ecarts.push(`${nom} : pas carrée`);
    else grande ||= t.some(([l]) => l >= 48);
  }
  if (!grande) ecarts.push("aucune icône carrée de 48 px ou plus");
  const avant = precedent?.urls;
  return { urls, ecarts, changee: !!avant?.length && avant.join() !== urls.join() };
}

/** Appel d'une route interne du site. */
function envoyer(chemin, corps, env, fetchImpl) {
  return fetchImpl(`${env.SITE || "https://axion-ia.com"}${chemin}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Revalidate-Secret": env.REVALIDATE_SECRET,
    },
    body: JSON.stringify(corps),
    signal: AbortSignal.timeout(20_000),
  });
}

/** Alerte par la route existante. Le suffixe « -warm » l'exclut du journal des déploiements. */
async function alerter(ecarts, defauts, lourds, sha, env, fetchImpl) {
  const detail = [
    ...ecarts.map(
      (e) =>
        `${e.gabarit}${e.nouveau ? " (nouveau)" : ""} ${e.mesure} ${e.avant}→${e.apres} % de ${e.total}`,
    ),
    ...defauts.map((d) => `favicon ${d}`),
    ...lourds.map((l) => `poids ${l.gabarit} ${l.mesure} ${l.niveau} (${l.valeur})`),
  ].join(" ; ");
  const res = await envoyer(
    "/api/internal/deploy-notify",
    {
      success: false,
      sha: `${sha}-gab-warm`,
      subject: `Site EN LIGNE, contrôle après mise en ligne : ${detail}`.slice(0, 300),
      buildResult: "success",
      deployResult: `contrôle : ${ecarts.length + defauts.length + lourds.length} écart(s)`,
    },
    env,
    fetchImpl,
  );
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
  const poids = {};
  const [gabarits, favicon] = await Promise.all([
    controler(liste, { fetchImpl, pauseMs, poids }),
    controlerFavicon({
      site: env.SITE || "https://axion-ia.com",
      fetchImpl,
      precedent: avant?.favicon,
    }),
  ]);
  const sha = (env.GITHUB_SHA || "inconnu").slice(0, 8);
  const ecarts = comparer(gabarits, avant?.gabarits);
  const lues = Object.values(gabarits).reduce((n, c) => n + c.total, 0);
  if (lues < liste.length) log(`::warning::Relevé partiel : ${lues} URL lues sur ${liste.length}.`);
  const constats = evaluerPoids(poids);
  // On n'alerte qu'à l'ENTRÉE d'un gabarit en alerte, pas à chaque mise en ligne.
  const fort = (c) => c.niveau !== "info";
  const cle = (c) => `${c.gabarit} ${c.mesure}`;
  // Mémoire des défauts déjà annoncés : une famille non mesurée, ou un accueil illisible, ne les
  // efface pas, sinon ils réalerteraient à la mise en ligne suivante.
  const avantAlerte = avant?.enAlerte ?? (avant?.constats ?? []).filter(fort);
  const deja = new Set(avantAlerte.map(cle));
  const lourds = constats.filter((c) => fort(c) && !deja.has(cle(c)));
  const enAlerte = [
    ...constats.filter(fort),
    ...avantAlerte.filter((c) => !poids[c.gabarit]?.mesurees),
  ].map(({ gabarit, mesure }) => ({ gabarit, mesure }));
  const connus = new Set(avant?.faviconConnus ?? avant?.favicon?.ecarts ?? []);
  // `urls` vide : accueil illisible, le favicon n'a pas été contrôlé.
  const faviconConnus = favicon.urls.length ? favicon.ecarts : [...connus, ...favicon.ecarts];
  writeFileSync(
    sortie,
    JSON.stringify(
      {
        sha,
        shaPrecedent: avant?.sha ?? null,
        gabarits,
        ecarts,
        favicon,
        poids,
        constats,
        enAlerte,
        faviconConnus: [...new Set(faviconConnus)],
      },
      null,
      2,
    ),
  );
  for (const [nom, c] of Object.entries(gabarits))
    log(`${nom} : ${c.total} URL, ${c.non200} non 200, ${c.noindex} noindex`);
  log(`Contrôle : ${ecarts.length} écart(s)${avant ? "" : " (aucun relevé précédent)"}.`);
  for (const c of constats) log(`Poids : ${c.gabarit} ${c.mesure} ${c.niveau} (${c.valeur})`);
  for (const d of favicon.ecarts) log(`Favicon : ${d}`);
  if (favicon.changee) log("Favicon : adresse changée depuis le relevé précédent.");
  if (env.CONTROLE_MISE_EN_LIGNE_ENABLED === "true" && env.REVALIDATE_SECRET) {
    // Un défaut de favicon déjà au relevé précédent a déjà alerté : pas de rappel à chaque mise en ligne.
    const defauts = favicon.ecarts.filter((d) => !connus.has(d));
    if (ecarts.length || defauts.length || lourds.length) {
      try {
        const code = await alerter(ecarts, defauts, lourds, sha, env, fetchImpl);
        log(`Alerte console : HTTP ${code}`);
      } catch {
        log("::warning::Alerte console non envoyée.");
      }
    }
    try {
      const comptes = Object.fromEntries(
        Object.entries(gabarits).map(([n, c]) => [
          n,
          { total: c.total, non200: c.non200, noindex: c.noindex },
        ]),
      );
      const res = await envoyer(
        "/api/internal/controle-mise-en-ligne",
        {
          sha,
          shaPrecedent: avant?.sha ?? null,
          gabarits: comptes,
          ecarts,
          favicon,
          poids,
          constats,
        },
        env,
        fetchImpl,
      );
      log(`Journal en base : HTTP ${res.status}`);
    } catch {
      log("::warning::Relevé non gardé au journal en base.");
    }
  }
  return { gabarits, ecarts, favicon, poids, constats };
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
