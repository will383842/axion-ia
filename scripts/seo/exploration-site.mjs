#!/usr/bin/env node
/**
 * H9 — Exploration du site public par ses seuls liens HTML internes.
 *
 * Ce que fait ce script (Node >= 20, aucune dépendance) :
 *  1. lit https://axion-ia.com/robots.txt et le respecte (groupe `*`) ;
 *  2. part de https://axion-ia.com/fr et suit uniquement les `<a href>` internes
 *     (aucun JavaScript exécuté), en largeur d'abord ;
 *  3. au plus 1 requête par seconde, 3 000 pages au plus ;
 *  4. ÉCRIT CHAQUE PAGE AU FIL DE L'EAU dans un fichier JSON lignes (une ligne par
 *     page explorée) : une coupure en route ne perd rien ;
 *  5. à la fin, compare avec toutes les URL de /sitemap-index.xml et imprime :
 *     - les pages du plan jamais atteintes (orphelines), par famille ;
 *     - la profondeur de clic, par famille ;
 *     - les liens internes qui pointent vers une redirection (3xx) ou une erreur (4xx/5xx) ;
 *     - les pages dont le HTML pèse plus de 1,5 Mo.
 *
 * Usage :
 *   node scripts/seo/exploration-site.mjs [--sortie exploration.jsonl] [--max 3000]
 *        [--base https://axion-ia.com] [--pause-ms 1000] [--analyse-seulement] [--ecraser]
 *
 * `--analyse-seulement` ne requête rien sauf le plan du site : il relit le fichier
 * `--sortie` existant et recalcule le résumé. Le fichier de sortie ne doit PAS être
 * versionné (`exploration.jsonl` est dans .gitignore) : ce script ne contient aucun résultat.
 *
 * Reprise : si le fichier `--sortie` existe déjà, l'exploration REPREND là où elle
 * s'est arrêtée (file d'attente reconstruite depuis les liens déjà lus). Pour repartir
 * de zéro, passer `--ecraser`. Le script n'écrase jamais un fichier existant sans lui.
 *
 * Les liens sont requêtés tels qu'ils sont écrits dans la page (barre finale comprise),
 * pour voir les redirections 3xx internes ; seule la clé de dédoublonnage est normalisée.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

// ───────────────────────────── options ─────────────────────────────
function lireOptions(argv) {
  const o = {
    base: "https://axion-ia.com",
    sortie: "exploration.jsonl",
    max: 3000,
    pauseMs: 1000,
    analyseSeulement: false,
    ecraser: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--analyse-seulement") o.analyseSeulement = true;
    else if (a === "--sortie") o.sortie = argv[++i];
    else if (a === "--ecraser") o.ecraser = true;
    else if (a === "--max") {
      const brut = argv[++i];
      if (!/^\d+$/.test(brut ?? "") || Number(brut) <= 0) {
        throw new Error(`--max doit être un entier > 0 (reçu : ${brut ?? "rien"})`);
      }
      o.max = Number(brut);
    } else if (a === "--base") o.base = argv[++i].replace(/\/$/, "");
    else if (a === "--pause-ms") {
      const brut = argv[++i];
      if (!/^\d+$/.test(brut ?? "")) {
        throw new Error(`--pause-ms doit être un entier >= 0 (reçu : ${brut ?? "rien"})`);
      }
      // Plancher de 1000 ms : règle « 1 requête par seconde ».
      o.pauseMs = Math.max(1000, Number(brut));
    } else throw new Error(`Option inconnue : ${a}`);
  }
  return o;
}

let OPT;
try {
  OPT = lireOptions(process.argv);
} catch (e) {
  console.error(`ERREUR : ${e.message}`);
  process.exit(1);
}
const ORIGINE = new URL(OPT.base).origin;
const HOTE = new URL(OPT.base).host;
const AGENT = "ExplorationSite/1.0 (verification interne des liens)";
const POIDS_MAX = 1.5 * 1024 * 1024;
const EXTENSIONS_IGNOREES =
  /\.(?:jpe?g|png|gif|webp|avif|svg|ico|pdf|css|js|mjs|json|xml|txt|csv|zip|mp4|webm|mp3|woff2?|ttf|map|rss|atom|md)$/i;

// ───────────────────────────── utilitaires ─────────────────────────────
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** Clé d'URL : sans ancre, sans barre finale (sauf racine). */
function cle(urlStr) {
  const u = new URL(urlStr);
  u.hash = "";
  let chemin = u.pathname;
  if (chemin.length > 1 && chemin.endsWith("/")) chemin = chemin.slice(0, -1);
  return `${u.origin}${chemin}${u.search}`;
}

/** Famille = premier segment après la locale (`/fr/blog/x` → `blog`). */
function famille(urlStr) {
  const segs = new URL(urlStr).pathname.split("/").filter(Boolean);
  if (segs.length === 0) return "(racine)";
  const [premier, ...reste] = segs;
  if (/^(fr|en)$/.test(premier)) return reste[0] ?? `(accueil ${premier})`;
  return premier;
}

// ───────────────────────────── robots.txt ─────────────────────────────
function lireRobots(texte) {
  const groupes = [];
  let courant = null;
  let dernierEtaitAgent = false;
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.replace(/#.*/, "").trim();
    if (!ligne) continue;
    const i = ligne.indexOf(":");
    if (i < 0) continue;
    const champ = ligne.slice(0, i).trim().toLowerCase();
    const valeur = ligne.slice(i + 1).trim();
    if (champ === "user-agent") {
      if (!dernierEtaitAgent || !courant) {
        courant = { agents: [], regles: [] };
        groupes.push(courant);
      }
      courant.agents.push(valeur.toLowerCase());
      dernierEtaitAgent = true;
    } else if ((champ === "allow" || champ === "disallow") && courant) {
      dernierEtaitAgent = false;
      if (valeur !== "") courant.regles.push({ permis: champ === "allow", motif: valeur });
    } else {
      dernierEtaitAgent = false;
    }
  }
  const mien = groupes.find((g) =>
    g.agents.some((a) => AGENT.toLowerCase().startsWith(a) && a !== "*"),
  );
  const etoile = groupes.filter((g) => g.agents.includes("*"));
  return (mien ? [mien] : etoile).flatMap((g) => g.regles);
}

function motifVersRegExp(motif) {
  const ancre = motif.endsWith("$");
  const corps = (ancre ? motif.slice(0, -1) : motif)
    .split("*")
    .map((m) => m.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${corps}${ancre ? "$" : ""}`);
}

function creerFiltreRobots(regles) {
  const compilees = regles.map((r) => ({ ...r, re: motifVersRegExp(r.motif) }));
  return (urlStr) => {
    const u = new URL(urlStr);
    const chemin = u.pathname + u.search;
    let meilleure = null;
    for (const r of compilees) {
      if (!r.re.test(chemin)) continue;
      if (
        meilleure === null ||
        r.motif.length > meilleure.motif.length ||
        (r.motif.length === meilleure.motif.length && r.permis)
      ) {
        meilleure = r;
      }
    }
    return meilleure === null ? true : meilleure.permis;
  };
}

// ───────────────────────────── requêtes ─────────────────────────────
let dernierDepart = 0;
async function requete(url, options = {}) {
  const attente = dernierDepart + OPT.pauseMs - Date.now();
  if (attente > 0) await attendre(attente);
  dernierDepart = Date.now();
  return fetch(url, {
    redirect: "manual",
    headers: { "user-agent": AGENT, accept: options.accept ?? "text/html,*/*;q=0.5" },
    signal: AbortSignal.timeout(30_000),
  });
}

async function requeteAvecReprise(url, options) {
  try {
    return await requete(url, options);
  } catch {
    await attendre(3000);
    return requete(url, options);
  }
}

function extraireLiens(html, pageUrl) {
  const liens = new Set();
  const re = /<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let m;
  while ((m = re.exec(html))) {
    const brut = (m[1] ?? m[2] ?? m[3] ?? "").trim().replace(/&amp;/g, "&");
    if (!brut || /^(?:mailto|tel|javascript|sms|data):/i.test(brut) || brut.startsWith("#"))
      continue;
    let u;
    try {
      u = new URL(brut, pageUrl);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol) || u.host !== HOTE) continue;
    if (EXTENSIONS_IGNOREES.test(u.pathname)) continue;
    u.hash = "";
    liens.add(u.href); // URL exacte (barre finale conservée), dédoublonnée page par page
  }
  return [...liens];
}

// ───────────────────────────── exploration ─────────────────────────────
async function explorer() {
  const rob = await requeteAvecReprise(`${ORIGINE}/robots.txt`, { accept: "text/plain" });
  if (rob.status !== 200) {
    throw new Error(
      `robots.txt : HTTP ${rob.status} (attendu 200). Arrêt : sans robots.txt lisible, ` +
        `on ne sait pas ce qu'il est permis d'explorer — pas de « tout autorisé » silencieux.`,
    );
  }
  const autorise = creerFiltreRobots(lireRobots(await rob.text()));
  console.error("robots.txt : HTTP 200");

  const depart = `${ORIGINE}/fr`;
  const profondeur = new Map([[cle(depart), 0]]); // clé normalisée → profondeur
  const file = [depart]; // URL EXACTES à requêter
  const vus = new Set([cle(depart)]); // clés normalisées déjà mises en file
  const exactes = new Set([depart]); // URL exactes déjà mises en file (cibles de redirection)
  let explorees = 0;
  let interdites = 0;

  if (existsSync(OPT.sortie) && !OPT.ecraser) {
    // Reprise : on rejoue le fichier pour reconstruire la file d'attente.
    const lignesBrutes = readFileSync(OPT.sortie, "utf8").split("\n").filter(Boolean);
    const analysees = [];
    for (let i = 0; i < lignesBrutes.length; i++) {
      try {
        analysees.push(JSON.parse(lignesBrutes[i]));
      } catch (e) {
        // Seule la DERNIÈRE ligne peut être tronquée (coupure en pleine écriture) :
        // on l'ignore et on réécrit le fichier sans elle. Ailleurs, c'est une corruption.
        if (i !== lignesBrutes.length - 1) throw e;
        console.warn("Dernière ligne tronquée ignorée (coupure en pleine écriture).");
        writeFileSync(
          OPT.sortie,
          lignesBrutes
            .slice(0, i)
            .map((l) => `${l}\n`)
            .join(""),
        );
      }
    }
    const anciennes = analysees.filter((l) => l.type !== "fin");
    const faites = new Set(anciennes.map((l) => l.url));
    const enAttente = new Map([[depart, depart]]);
    for (const l of anciennes) {
      const k = cle(l.url);
      enAttente.delete(l.url);
      exactes.add(l.url);
      if (l.type === "interdite") interdites++;
      else explorees++;
      for (const c of l.liens ?? []) {
        const kc = cle(c);
        if (vus.has(kc)) continue;
        vus.add(kc);
        exactes.add(c);
        profondeur.set(kc, (profondeur.get(k) ?? 0) + 1);
        if (!faites.has(c)) enAttente.set(c, c);
      }
      if (l.redirection && !exactes.has(l.redirection)) {
        exactes.add(l.redirection);
        vus.add(cle(l.redirection));
        if (!profondeur.has(cle(l.redirection)))
          profondeur.set(cle(l.redirection), profondeur.get(k) ?? 0);
        if (!faites.has(l.redirection)) enAttente.set(l.redirection, l.redirection);
      }
    }
    file.length = 0;
    file.push(...enAttente.values());
    writeFileSync(OPT.sortie, anciennes.map((l) => JSON.stringify(l) + "\n").join(""));
    console.error(
      `reprise : ${explorees} pages déjà explorées, ${file.length} en attente (--ecraser pour repartir de zéro)`,
    );
  } else {
    writeFileSync(OPT.sortie, "");
  }

  while (file.length > 0 && explorees < OPT.max) {
    const url = file.shift();
    const k = cle(url);
    if (!autorise(url)) {
      interdites++;
      appendFileSync(
        OPT.sortie,
        JSON.stringify({ type: "interdite", url, profondeur: profondeur.get(k) }) + "\n",
      );
      continue;
    }
    const ligne = { type: "page", url, profondeur: profondeur.get(k), famille: famille(url) };
    try {
      const rep = await requeteAvecReprise(url);
      ligne.statut = rep.status;
      const loc = rep.headers.get("location");
      if (rep.status >= 300 && rep.status < 400 && loc) {
        let cible = null;
        try {
          const u = new URL(loc, url);
          u.hash = "";
          cible = u.href;
        } catch {
          /* Location illisible */
        }
        ligne.redirection = cible;
        await rep.arrayBuffer().catch(() => {});
        if (
          cible &&
          new URL(cible).host === HOTE &&
          !exactes.has(cible) &&
          !EXTENSIONS_IGNOREES.test(new URL(cible).pathname)
        ) {
          vus.add(cle(cible));
          exactes.add(cible);
          if (!profondeur.has(cle(cible))) profondeur.set(cle(cible), profondeur.get(k));
          file.push(cible);
        }
      } else {
        const type = rep.headers.get("content-type") ?? "";
        ligne.contentType = type.split(";")[0];
        const corps = Buffer.from(await rep.arrayBuffer());
        ligne.octets = corps.length;
        if (rep.status === 200 && /html/i.test(type)) {
          const liens = extraireLiens(corps.toString("utf8"), url);
          ligne.liens = liens;
          for (const l of liens) {
            const kl = cle(l);
            if (vus.has(kl)) continue;
            vus.add(kl);
            exactes.add(l);
            profondeur.set(kl, profondeur.get(k) + 1);
            file.push(l);
          }
        }
      }
    } catch (e) {
      ligne.statut = 0;
      ligne.erreur = String(e?.name ?? e).slice(0, 80);
    }
    explorees++;
    appendFileSync(OPT.sortie, JSON.stringify(ligne) + "\n");
    if (explorees % 100 === 0) {
      console.error(`${explorees} pages explorées, ${file.length} en attente`);
    }
  }
  appendFileSync(
    OPT.sortie,
    JSON.stringify({
      type: "fin",
      explorees,
      enAttente: file.length,
      interdites,
      plafondAtteint: file.length > 0,
    }) + "\n",
  );
}

// ───────────────────────────── plan du site ─────────────────────────────
async function lirePlan() {
  const urls = new Set();
  const dejaLus = new Set();
  const loc = (xml) =>
    [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));

  // Lit un plan : s'il s'agit d'un sitemapindex (imbriqué), on descend (profondeur <= 3).
  async function lirePlanXml(adresse, niveau, obligatoire) {
    if (dejaLus.has(adresse)) return;
    dejaLus.add(adresse);
    let xml;
    try {
      const rep = await requeteAvecReprise(adresse, { accept: "application/xml" });
      if (!rep.ok) {
        if (obligatoire) throw new Error(`${adresse} : HTTP ${rep.status}`);
        console.error(`  ${adresse} : HTTP ${rep.status}`);
        return;
      }
      xml = await rep.text();
    } catch (e) {
      if (obligatoire) throw e;
      console.error(`  ${adresse} : ${e?.name ?? e}`);
      return;
    }
    if (/<sitemapindex\b/i.test(xml)) {
      if (niveau >= 3) {
        console.error(`  ${adresse} : imbrication > 3 niveaux, ignoré`);
        return;
      }
      const enfants = loc(xml);
      console.error(`plan du site : ${adresse} → ${enfants.length} sous-plans`);
      for (const enfant of enfants) await lirePlanXml(enfant, niveau + 1, false);
      return;
    }
    // Un sous-plan d'images porte <image:loc> : on ne garde que les <url><loc>.
    for (const bloc of xml.split(/<url>/).slice(1)) {
      const premier = bloc.match(/<loc>\s*([^<\s]+)\s*<\/loc>/);
      if (premier) urls.add(premier[1].replace(/&amp;/g, "&"));
    }
  }

  await lirePlanXml(`${ORIGINE}/sitemap-index.xml`, 0, true);
  return urls;
}

// ───────────────────────────── analyse ─────────────────────────────
const mediane = (a) => {
  const t = [...a].sort((x, y) => x - y);
  return t.length === 0 ? 0 : t[Math.floor(t.length / 2)];
};
const compter = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

function analyser(planUrls) {
  const lignes = readFileSync(OPT.sortie, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  const pages = lignes.filter((l) => l.type === "page");
  const fin = lignes.find((l) => l.type === "fin");
  // Page par URL exacte ; repli sur la clé normalisée (premier rencontré) pour un lien dont
  // la variante exacte n'a pas été requêtée.
  const parExacte = new Map(pages.map((p) => [p.url, p]));
  const parCle = new Map();
  for (const p of pages) if (!parCle.has(cle(p.url))) parCle.set(cle(p.url), p);
  const parUrl = { get: (u) => parExacte.get(u) ?? parCle.get(cle(u)) };
  const decouvertes = new Set([cle(`${ORIGINE}/fr`)]);
  for (const p of pages) for (const l of p.liens ?? []) decouvertes.add(cle(l));
  for (const p of pages) if (p.redirection) decouvertes.add(cle(p.redirection));

  const sortie = [];
  const dire = (s = "") => sortie.push(s);

  dire(
    `Pages explorées : ${pages.length} ; en attente à l'arrêt : ${fin?.enAttente ?? "?"} ; ` +
      `URL ignorées par robots.txt : ${fin?.interdites ?? "?"}`,
  );
  dire(`Plafond atteint : ${fin?.plafondAtteint ? "OUI (orphelines surestimées)" : "non"}`);
  dire(`URL du plan du site : ${planUrls.size}`);

  // Orphelines : URL du plan jamais vue comme lien d'une page explorée.
  const orphelinesParFamille = new Map();
  const planParFamille = new Map();
  let orphelines = 0;
  for (const u of planUrls) {
    let k;
    try {
      k = cle(u);
    } catch {
      continue;
    }
    const f = famille(k);
    compter(planParFamille, f);
    if (!decouvertes.has(k)) {
      compter(orphelinesParFamille, f);
      orphelines++;
    }
  }
  dire();
  dire(`## Pages du plan jamais atteintes (orphelines) : ${orphelines} / ${planUrls.size}`);
  dire("famille : orphelines / plan");
  for (const [f, n] of [...orphelinesParFamille].sort((a, b) => b[1] - a[1]).slice(0, 25)) {
    dire(`- ${f} : ${n} / ${planParFamille.get(f)}`);
  }

  // Profondeur de clic par famille.
  const profParFamille = new Map();
  for (const p of pages) {
    if (p.statut !== 200) continue;
    if (!profParFamille.has(p.famille)) profParFamille.set(p.famille, []);
    profParFamille.get(p.famille).push(p.profondeur);
  }
  dire();
  dire("## Profondeur de clic par famille (pages 200 explorées) : n / médiane / max");
  for (const [f, v] of [...profParFamille].sort((a, b) => b[1].length - a[1].length).slice(0, 25)) {
    dire(`- ${f} : ${v.length} / ${mediane(v)} / ${Math.max(...v)}`);
  }

  // Liens internes vers 3xx / 4xx / 5xx.
  const liensKo = new Map();
  for (const p of pages) {
    for (const l of p.liens ?? []) {
      const c = parUrl.get(l);
      if (!c || c.statut === undefined) continue;
      if (c.statut >= 300) {
        const e = liensKo.get(l) ?? {
          statut: c.statut,
          redirection: c.redirection,
          sources: 0,
          exemple: p.url,
        };
        e.sources++;
        liensKo.set(l, e);
      }
    }
  }
  const parStatut = new Map();
  for (const e of liensKo.values()) compter(parStatut, e.statut, e.sources);
  dire();
  dire(`## Liens internes vers 3xx/4xx/5xx : ${liensKo.size} cibles distinctes`);
  dire(`liens par statut : ${[...parStatut].map(([s, n]) => `${s}=${n}`).join(", ") || "aucun"}`);
  for (const [u, e] of [...liensKo].sort((a, b) => b[1].sources - a[1].sources).slice(0, 15)) {
    dire(
      `- ${u} → ${e.statut}${e.redirection ? ` ${e.redirection}` : ""} (${e.sources} pages ; ex. ${e.exemple})`,
    );
  }

  // HTML trop lourd.
  const lourdes = pages
    .filter((p) => (p.octets ?? 0) > POIDS_MAX)
    .sort((a, b) => b.octets - a.octets);
  dire();
  dire(`## HTML > 1,5 Mo : ${lourdes.length} page(s)`);
  for (const p of lourdes.slice(0, 15)) dire(`- ${p.url} : ${(p.octets / 1048576).toFixed(2)} Mo`);

  const erreursReseau = pages.filter((p) => p.statut === 0).length;
  dire();
  dire(`Erreurs réseau/délai : ${erreursReseau}`);
  return sortie.join("\n");
}

// ───────────────────────────── principal ─────────────────────────────
try {
  if (!OPT.analyseSeulement) await explorer();
  else if (!existsSync(OPT.sortie)) throw new Error(`Fichier introuvable : ${OPT.sortie}`);
  const plan = await lirePlan();
  console.log(analyser(plan));
} catch (e) {
  console.error(`ERREUR : ${e?.message ?? e}`);
  process.exit(1);
}
