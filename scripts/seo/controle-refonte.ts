#!/usr/bin/env tsx
/**
 * SEO-REFONTE-1 : contrôle chaque page à « nouvelle » d'un serveur. LECTURE SEULE.
 *
 *   tsx scripts/seo/controle-refonte.ts <urlDeBase> <sortie.json> [urlDeBaseAvant]
 *
 * Les adresses du plan sont celles du site public : elles sont relues sur `<urlDeBase>`.
 * Avec `urlDeBaseAvant`, chaque page est aussi comparée à sa version d'avant (types JSON-LD,
 * canonique, date au plan) et la sortie donne les adresses à purger et à signaler. Rien n'est purgé
 * ni envoyé.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { REFONTE } from "../../src/lib/refonte/pages";
import {
  comparerPages,
  controlerPage,
  lireEtatSeo,
  noterAuPlan,
} from "../../src/server/seo-pilotage/refonte/controle";

/** Les pages et le plan du site d'un serveur. */
async function ouvrir(base: string) {
  const lire = async (chemin: string) => {
    const r = await fetch(new URL(chemin, base), { redirect: "manual" });
    return { statut: r.status, texte: await r.text() };
  };
  const locs = (xml: string) => [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1]!);
  // Un plan illisible ferait passer chaque page pour absente du plan : on s'arrête.
  const lirePlan = async (chemin: string) => {
    const r = await lire(chemin);
    if (r.statut !== 200) throw new Error(`Plan illisible : ${base} ${chemin} HTTP ${r.statut}`);
    return r.texte;
  };
  // L'origine du site est celle que le plan déclare (localhost sur un serveur de développement).
  let origine = "https://axion-ia.com";
  const plan = new Map<string, string | null>();
  for (const sp of locs(await lirePlan("/sitemap-index.xml"))) {
    const xml = await lirePlan(new URL(sp).pathname);
    for (const [bloc] of xml.matchAll(/<url\b[\s\S]*?<\/url>/g)) {
      const loc = locs(bloc)[0];
      if (loc) {
        origine = new URL(loc).origin;
        noterAuPlan(
          plan,
          new URL(loc).pathname,
          /<lastmod>([^<]+)<\/lastmod>/.exec(bloc)?.[1] ?? null,
        );
      }
    }
  }
  const auPlan = (chemin: string) => ({
    present: plan.has(chemin),
    lastmod: plan.get(chemin) ?? null,
  });
  return { lire, plan, auPlan, origine };
}

async function main(): Promise<void> {
  const [base, sortie, baseAvant] = process.argv.slice(2);
  if (!base || !sortie)
    throw new Error("Usage : controle-refonte.ts <urlDeBase> <sortie.json> [urlDeBaseAvant]");
  const apres = await ouvrir(base);
  const avant = baseAvant ? await ouvrir(baseAvant) : null;
  const { pages } = JSON.parse(
    readFileSync(new URL("./refonte-pages.json", import.meta.url), "utf8"),
  ) as { pages: Record<string, { chemin?: string; motif?: string; exclu?: string }> };

  const resultats: Array<Record<string, unknown>> = [];
  const paires: Parameters<typeof comparerPages>[0] = [];
  const sansAdresse: Array<{ cle: string; url: null; motif: string }> = [];
  for (const [cle, etat] of Object.entries(REFONTE.pages)) {
    const p = pages[cle];
    if ((etat as string) !== "nouvelle" || !p || p.exclu) continue;
    const motif = p.motif ? new RegExp(p.motif) : null;
    const trouver = (plan: Map<string, string | null>) =>
      [...plan.keys()].sort().find((c) => motif!.test(c));
    // Une page disparue du plan d'après se retrouve dans celui d'avant.
    const chemin = p.chemin ?? trouver(apres.plan) ?? (avant ? trouver(avant.plan) : undefined);
    if (!chemin) {
      resultats.push({ cle, nonVerifie: "aucune adresse au plan" });
      sansAdresse.push({ cle, url: null, motif: "aucune adresse au plan" });
      continue;
    }
    const r = await apres.lire(chemin);
    if (avant) {
      const a = await avant.lire(chemin);
      paires.push({
        cle,
        url: `${apres.origine}${chemin}`,
        avant: lireEtatSeo(
          avant.origine,
          { statut: a.statut, html: a.texte },
          avant.auPlan(chemin),
        ),
        apres: lireEtatSeo(
          apres.origine,
          { statut: r.statut, html: r.texte },
          apres.auPlan(chemin),
        ),
      });
    }
    if (r.statut !== 200) {
      resultats.push({ cle, chemin, nonVerifie: `HTTP ${r.statut}` });
      continue;
    }
    const defauts = controlerPage(`${apres.origine}${chemin}`, r.texte, apres.auPlan(chemin));
    resultats.push({ cle, chemin, defauts });
  }

  const enDefaut = resultats.filter((r) => (r["defauts"] as string[] | undefined)?.length);
  let resume = `${resultats.length} page(s), ${enDefaut.length} avec défaut`;
  let contenu: unknown = resultats;
  if (avant) {
    const comparaison = comparerPages(paires);
    comparaison.nonComparees.push(...sansAdresse);
    contenu = { pages: resultats, ...comparaison };
    resume += `, ${comparaison.aPurgerEtSignaler.length} à purger et signaler, ${comparaison.nonComparees.length} non comparée(s)`;
  }
  writeFileSync(sortie, JSON.stringify(contenu, null, 2));
  console.log(`${resume} → ${sortie}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(2);
});
