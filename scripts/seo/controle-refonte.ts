#!/usr/bin/env tsx
/**
 * SEO-REFONTE-1 : contrôle chaque page à « nouvelle » d'un serveur. LECTURE SEULE.
 *
 *   tsx scripts/seo/controle-refonte.ts <urlDeBase> <sortie.json>
 *
 * Les adresses du plan sont celles du site public : elles sont relues sur `<urlDeBase>`.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { REFONTE } from "../../src/lib/refonte/pages";
import { controlerPage } from "../../src/server/seo-pilotage/refonte/controle";

async function main(): Promise<void> {
  const [base, sortie] = process.argv.slice(2);
  if (!base || !sortie) throw new Error("Usage : controle-refonte.ts <urlDeBase> <sortie.json>");
  const lire = async (chemin: string) => {
    const r = await fetch(new URL(chemin, base), { redirect: "manual" });
    return { statut: r.status, texte: await r.text() };
  };
  const locs = (xml: string) => [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1]!);
  // L'origine du site est celle que le plan déclare (localhost sur un serveur de développement).
  let origine = "https://axion-ia.com";
  const plan = new Map<string, string | null>();
  for (const sp of locs((await lire("/sitemap-index.xml")).texte)) {
    const xml = (await lire(new URL(sp).pathname)).texte;
    for (const [bloc] of xml.matchAll(/<url\b[\s\S]*?<\/url>/g)) {
      const loc = locs(bloc)[0];
      if (loc) {
        origine = new URL(loc).origin;
        plan.set(new URL(loc).pathname, /<lastmod>([^<]+)<\/lastmod>/.exec(bloc)?.[1] ?? null);
      }
    }
  }
  const { pages } = JSON.parse(
    readFileSync(new URL("./refonte-pages.json", import.meta.url), "utf8"),
  ) as { pages: Record<string, { chemin?: string; motif?: string; exclu?: string }> };

  const resultats: Array<Record<string, unknown>> = [];
  for (const [cle, etat] of Object.entries(REFONTE.pages)) {
    const p = pages[cle];
    if ((etat as string) !== "nouvelle" || !p || p.exclu) continue;
    const motif = p.motif ? new RegExp(p.motif) : null;
    const chemin = p.chemin ?? [...plan.keys()].sort().find((c) => motif!.test(c));
    if (!chemin) {
      resultats.push({ cle, nonVerifie: "aucune adresse au plan" });
      continue;
    }
    const r = await lire(chemin);
    if (r.statut !== 200) {
      resultats.push({ cle, chemin, nonVerifie: `HTTP ${r.statut}` });
      continue;
    }
    const defauts = controlerPage(`${origine}${chemin}`, r.texte, {
      present: plan.has(chemin),
      lastmod: plan.get(chemin) ?? null,
    });
    resultats.push({ cle, chemin, defauts });
  }
  writeFileSync(sortie, JSON.stringify(resultats, null, 2));
  const enDefaut = resultats.filter((r) => (r["defauts"] as string[] | undefined)?.length);
  console.log(`${resultats.length} page(s), ${enDefaut.length} avec défaut → ${sortie}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(2);
});
