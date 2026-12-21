// Outillage des essais de bout en bout « Pages collaborateurs » (bac à sable local uniquement : le module
// `./outils` refuse de se charger sans PAGES_COLLABORATEURS_BAC_A_SABLE=1 et sans base locale).
import "./outils";

import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Locator, Page } from "@playwright/test";
import sharp from "sharp";

const ICI = dirname(fileURLToPath(import.meta.url));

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

export async function photoFictive(chemin: string): Promise<string> {
  await sharp({
    create: { width: 1200, height: 1500, channels: 3, background: { r: 200, g: 190, b: 180 } },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="1200" height="1500"><circle cx="600" cy="560" r="260" fill="#d9a98a"/><rect x="300" y="850" width="600" height="650" rx="200" fill="#2a2520"/><circle cx="510" cy="520" r="28" fill="#222"/><circle cx="690" cy="520" r="28" fill="#222"/></svg>',
        ),
      },
    ])
    .jpeg({ quality: 90 })
    .toFile(chemin);
  return chemin;
}

export const LONG = (n: number, base: string): string =>
  (base + " ").repeat(Math.ceil(n / (base.length + 1))).slice(0, n);

export interface Reponses {
  prenom: string;
  genre: "Collaboratrice" | "Collaborateur";
  lieu: string;
  afficherVille: boolean;
  secteurs: number;
}

/**
 * Le formulaire « Ma page » v2 est un ASSISTANT À ÉTAPES (Photo, Vous, Présentation, Parcours, Secteurs, IA,
 * Région, Terrain, Pour finir, Accord) : un champ d'une autre étape n'est pas visible. On clique « Suivant → »
 * jusqu'à ce que le champ visé le soit (le champ reste dans le HTML, il est seulement masqué).
 */
export async function atteindre(page: Page, champ: Locator): Promise<Locator> {
  for (let i = 0; i < 14; i++) {
    if (
      await champ
        .first()
        .isVisible()
        .catch(() => false)
    )
      return champ.first();
    const suivant = page.getByRole("button", { name: /Suivant/ });
    if (!(await suivant.isVisible().catch(() => false))) break;
    await suivant.click();
    await page.waitForTimeout(300);
  }
  return champ.first();
}

export const remplirChamp = async (page: Page, selecteur: string, valeur: string): Promise<void> =>
  (await atteindre(page, page.locator(selecteur))).fill(valeur);

/** Présentation : 300 à 800 signes, en TROIS paragraphes courts (la charte limite un paragraphe à 40 mots). */
export const PRESENTATION_EN_TROIS_PARAGRAPHES = [
  "J'ai travaillé vingt ans auprès de dirigeants de petites entreprises.",
  "J'aime écouter les artisans de ma région et leur expliquer simplement ce que l'IA change dans leur quotidien.",
  "Je prends le temps de comprendre leur métier avant de proposer quoi que ce soit, sans jamais promettre l'impossible.",
].join("\n\n");

/** Remplit le formulaire « Ma page » v2 (champs `q_*`), étape après étape. */
export async function remplirFormulaire(page: Page, r: Reponses, photo: string): Promise<void> {
  await page.locator('input[name="photo"]').setInputFiles(photo);
  await remplirChamp(page, "#q-prenom", r.prenom);
  await (await atteindre(page, page.getByLabel(r.genre, { exact: true }))).check({ force: true });
  await remplirChamp(page, "#q-lieu", r.lieu);
  const ville = await atteindre(page, page.locator('input[name="afficherVille"]'));
  if (r.afficherVille) await ville.check();
  else await ville.uncheck();
  await remplirChamp(page, "#q-intitule", "Je connais les artisans de ma région depuis vingt ans.");
  await remplirChamp(page, "#q-presentation", PRESENTATION_EN_TROIS_PARAGRAPHES);
  await remplirChamp(page, "#q-etape_1_periode", "2004 à 2014");
  await remplirChamp(
    page,
    "#q-etape_1_texte",
    "Commerciale dans une entreprise de matériel, à Lyon.",
  );
  const secteurs = ["Bâtiment", "Santé", "Commerce"];
  for (let i = 1; i <= r.secteurs; i++) {
    await remplirChamp(page, `#q-secteur_${i}_nom`, secteurs[i - 1]!);
    await remplirChamp(
      page,
      `#q-secteur_${i}_phrase`,
      "Des journées bien remplies, des devis à faire et peu de temps pour la paperasse.",
    );
  }
  await remplirChamp(
    page,
    "#q-chemin_ia",
    LONG(
      200,
      "Un client m'a montré comment il gagnait deux heures par jour grâce à l'IA, et cela m'a donné envie de comprendre.",
    ),
  );
  await remplirChamp(
    page,
    "#q-pourquoi_axion",
    LONG(
      120,
      "Parce que l'on m'a expliqué les choses simplement et sans promesse excessive, avec des exemples concrets.",
    ),
  );
  await (await atteindre(page, page.locator('input[name="accord"]'))).check();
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
