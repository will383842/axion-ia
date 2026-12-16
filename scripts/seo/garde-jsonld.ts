#!/usr/bin/env tsx
/**
 * Garde de CI O3 : une PR ne réduit ni le JSON-LD ni les liens internes d'un gabarit.
 *
 *   tsx scripts/seo/garde-jsonld.ts mesurer <urlDeBase> <sortie.json>   # mesure le serveur de la PR
 *   tsx scripts/seo/garde-jsonld.ts comparer <reference.json> <mesure.json>
 *
 * La référence vient de `main` (jamais de la PR) : voir l'étape de ci.yml. Étiquette humaine
 * `seo-reduction-voulue` (variable SEO_REDUCTION_VOULUE=true) : avertissement seulement.
 * Sortie 1 s'il y a une régression non étiquetée ; 2 si la mesure ou la liste sont inutilisables.
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  comparer,
  mesurerHtml,
  type Mesure,
} from "../../src/server/seo-pilotage/donnees-structurees/garde";

interface Temoin {
  gabarit: string;
  chemin?: string;
  depuis?: string;
  motif?: string;
  rang?: "premier" | "dernier";
}

async function lire(base: string, chemin: string): Promise<string> {
  const r = await fetch(new URL(chemin, base), { redirect: "follow" });
  if (!r.ok) throw new Error(`${chemin} : HTTP ${r.status}`);
  return r.text();
}

function resoudre(html: string, motif: string, rang: "premier" | "dernier"): string | null {
  const re = new RegExp(motif);
  const chemins = [...html.matchAll(/<a\b[^>]*?\bhref="(\/[^"#?]*)"/gi)]
    .map((m) => m[1] ?? "")
    .filter((c) => re.test(c));
  const uniques = [...new Set(chemins)];
  return (rang === "dernier" ? uniques[uniques.length - 1] : uniques[0]) ?? null;
}

async function mesurer(base: string, sortie: string): Promise<void> {
  const liste = JSON.parse(
    readFileSync(new URL("./temoins-gabarits.json", import.meta.url), "utf8"),
  ) as { temoins: Temoin[] };
  const mesure: Record<string, ReturnType<typeof mesurerHtml>> = {};
  for (const t of liste.temoins) {
    let chemin = t.chemin ?? null;
    if (!chemin && t.depuis && t.motif) {
      chemin = resoudre(await lire(base, t.depuis), t.motif, t.rang ?? "premier");
    }
    if (!chemin) {
      console.log(`::warning::témoin ${t.gabarit} : aucune adresse trouvée, ignoré`);
      continue;
    }
    mesure[t.gabarit] = mesurerHtml(await lire(base, chemin));
  }
  writeFileSync(sortie, JSON.stringify(mesure, null, 2));
  console.log(`${Object.keys(mesure).length} gabarits mesurés → ${sortie}`);
}

function comparerFichiers(refPath: string, prPath: string): number {
  const base = JSON.parse(readFileSync(refPath, "utf8")) as Mesure;
  const pr = JSON.parse(readFileSync(prPath, "utf8")) as Mesure;
  const regressions = comparer(base, pr);
  if (regressions.length === 0) {
    console.log("Garde JSON-LD : aucune réduction.");
    return 0;
  }
  const voulue = process.env["SEO_REDUCTION_VOULUE"] === "true";
  for (const r of regressions) {
    console.log(`::${voulue ? "warning" : "error"}::[${r.gabarit}] ${r.regle} — ${r.detail}`);
  }
  return voulue ? 0 : 1;
}

const [cmd, a, b] = process.argv.slice(2);
if (cmd === "mesurer" && a && b) {
  mesurer(a, b).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(2);
  });
} else if (cmd === "comparer" && a && b) {
  process.exit(comparerFichiers(a, b));
} else {
  console.error("Usage : garde-jsonld.ts mesurer <url> <sortie> | comparer <reference> <mesure>");
  process.exit(2);
}
