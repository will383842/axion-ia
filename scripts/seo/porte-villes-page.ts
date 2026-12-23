#!/usr/bin/env tsx
/**
 * P-dc-4, mode rapport : lit les pages service × ville d'un serveur et écrit la liste des pages qui
 * basculeraient si la porte mesurait la page entière. LECTURE SEULE : aucun effet sur le site.
 *
 *   PORTE_VILLES_PAGE_ENTIERE=rapport tsx scripts/seo/porte-villes-page.ts <urlDeBase> <sortie.json>
 */
import { writeFileSync } from "node:fs";

import { VILLES_PUBLIABLES_CAP } from "../../src/generated/villes-publiables";
import {
  rapportPageEntiere,
  type PageVille,
} from "../../src/server/seo-pilotage/porte-villes/page-entiere";

const SERVICES = ["audit", "formations", "implementation", "un-a-un", "sites-web-augmentes"];

async function main(): Promise<void> {
  if (process.env["PORTE_VILLES_PAGE_ENTIERE"] !== "rapport") {
    console.log("PORTE_VILLES_PAGE_ENTIERE différent de « rapport » : rien à faire.");
    return;
  }
  const [base, sortie] = process.argv.slice(2);
  if (!base || !sortie) throw new Error("Usage : porte-villes-page.ts <urlDeBase> <sortie.json>");
  const pages: PageVille[] = [];
  const illisibles: string[] = [];
  for (const service of SERVICES)
    for (const ville of VILLES_PUBLIABLES_CAP) {
      const chemin = `/fr/${service}/par-ville/${ville}`;
      const r = await fetch(new URL(chemin, base), { redirect: "manual" });
      if (r.status === 200) pages.push({ service, ville, html: await r.text() });
      else illisibles.push(`${chemin} : HTTP ${r.status}`);
    }
  writeFileSync(sortie, JSON.stringify({ ...rapportPageEntiere(pages), illisibles }, null, 2));
  console.log(`${pages.length} page(s) mesurée(s), ${illisibles.length} illisible(s) → ${sortie}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(2);
});
