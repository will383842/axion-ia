// Outillage des essais de bout en bout « Pages collaborateurs » (bac à sable local uniquement : le module
// `./outils` refuse de se charger sans PAGES_COLLABORATEURS_BAC_A_SABLE=1 et sans base locale).
import "./outils";

import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Locator, Page } from "@playwright/test";

const ICI = dirname(fileURLToPath(import.meta.url));

export {
  atteindre,
  LONG,
  photoFictive,
  PRESENTATION_EN_TROIS_PARAGRAPHES,
  remplirChamp,
  remplirFormulaire,
  type Reponses,
} from "../apporteurs-ui/outillage/formulaire-ma-page";

export const DOSSIER_CAPTURES = join(ICI, "captures");
mkdirSync(DOSSIER_CAPTURES, { recursive: true });

/** Apporteur fictif signé (script `amorcer.ts`, dans un processus à part : Playwright ne charge pas Prisma). */
export function amorcerApporteur(prenom: string): { id: string; chemin: string } {
  const sortie = execFileSync("pnpm", ["exec", "tsx", join(ICI, "amorcer.ts"), prenom], {
    encoding: "utf8",
    env: process.env,
  });
  const ligne = sortie.split("\n").find((l) => l.startsWith(`${prenom} `));
  if (!ligne) throw new Error(`Amorçage impossible : ${sortie}`);
  const [, id, url] = ligne.split(" ");
  return { id: id!, chemin: url!.replace(/^https?:\/\/[^/]+/, "") };
}

/** Requête SQL en lecture sur la base LOCALE (garde du bac à sable déjà passée), une valeur par ligne. */
export function sql(requete: string): string[] {
  const url = (process.env["DATABASE_URL"] ?? "").replace(/\?schema=.*$/, "");
  return execFileSync("psql", [url, "-At", "-c", requete], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
}

/** Écriture SQL sur la base LOCALE (jeu d'essai : villes). La garde du bac à sable a déjà refusé toute base distante. */
export function sqlEcrire(requete: string): void {
  const url = (process.env["DATABASE_URL"] ?? "").replace(/\?schema=.*$/, "");
  execFileSync("psql", [url, "-q", "-c", requete], { encoding: "utf8" });
}

/** Deux villes de test (la table `cities` est vide dans un bac à sable neuf ; le géocodage du lieu en dépend). */
export function semerVillesEssai(): void {
  const ligne = (
    slug: string,
    nom: string,
    dep: string,
    depNom: string,
    reg: string,
    regNom: string,
    insee: string,
    lat: number,
    lon: number,
  ) =>
    `('essai-${slug}','${slug}','${nom}',500000,'${dep}','${depNom}','${reg}','${regNom}','${insee}',${lat},${lon},1,1,now())`;
  sqlEcrire(
    `insert into cities (id,slug,name,population,department_code,department_name,region_slug,region_name,insee_code,latitude,longitude,population_tier,priority,updated_at) values ${[
      ligne(
        "lyon",
        "Lyon",
        "69",
        "Rhône",
        "auvergne-rhone-alpes",
        "Auvergne-Rhône-Alpes",
        "69123",
        45.76,
        4.84,
      ),
      ligne(
        "bordeaux",
        "Bordeaux",
        "33",
        "Gironde",
        "nouvelle-aquitaine",
        "Nouvelle-Aquitaine",
        "33063",
        44.84,
        -0.58,
      ),
    ].join(",")} on conflict do nothing`,
  );
}

export async function capturer(page: Page, nom: string, zone?: Locator): Promise<string> {
  const chemin = join(DOSSIER_CAPTURES, `${nom}.png`);
  if (zone) await zone.screenshot({ path: chemin });
  else await page.screenshot({ path: chemin, fullPage: true });
  return chemin;
}

/** Mots interdits dans le texte visible (consigne vocabulaire). */
export const MOTS_INTERDITS: ReadonlyArray<[string, RegExp]> = [
  ["indépendant", /ind[ée]pendan/i],
  ["apporteur d'affaires", /apporteurs?\s+d['’]affaires/i],
  ["page web", /page\s+web/i],
  ["SEO", /\bSEO\b/],
  ["GEO", /\bGEO\b/],
  ["Axion-IA seul", /Axion-IA(?!\.com)(?!\s*Studio)/],
  ["point d'exclamation", /!/],
];

export function motsInterdits(texte: string): string[] {
  return MOTS_INTERDITS.filter(([, re]) => re.test(texte)).map(([nom]) => nom);
}
