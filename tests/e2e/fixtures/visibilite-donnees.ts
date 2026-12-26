// Données d'amorçage de la console « Visibilité » (Playwright) — base LOCALE d'e2e seulement.
//
// Le semis commun (`pnpm db:seed`) ne pose aucune donnée de Search Console : l'écran, allumé sur cette
// base, rend donc « aucun chiffre de Google reçu ». Les parcours qui veulent des cartes de chiffres
// posent ici leur décor, le reprennent en partant, et ne touchent QUE les lignes qu'ils ont créées
// (chemins `/e2e-visibilite/…`, clé de rapport `seo_equipe_rapport:2099-S01:…`) — mais les imports
// (`gsc_import_runs`) n'ont pas de chemin : on ne les efface que sur la base d'e2e, jamais ailleurs.
//
// Passage par `psql` (déjà exigé par Gate B pour le semis) plutôt que par Prisma : une spec Playwright
// ne charge pas l'alias `@/…`, et la fixture reste ainsi sans dépendance.
import { execFileSync } from "node:child_process";

/** Même garde que `apporteurs-ui/outillage/bac-a-sable.ts` : base locale, nom de base de test. */
export function baseLocaleDeTest(url: string | undefined = process.env["DATABASE_URL"]): boolean {
  try {
    const u = new URL(url ?? "");
    return (
      ["localhost", "127.0.0.1"].includes(u.hostname) && /(_e2e|_test|_bac)(\W|$)/i.test(u.pathname)
    );
  } catch {
    return false;
  }
}

function sql(requete: string): void {
  const brut = process.env["DATABASE_URL"];
  if (!baseLocaleDeTest(brut)) throw new Error("base non locale ou hors bac à sable : refus");
  const u = new URL(brut as string);
  u.search = ""; // `?schema=public` est un paramètre Prisma, pas libpq
  execFileSync("psql", [u.toString(), "-v", "ON_ERROR_STOP=1", "-q", "-c", requete], {
    stdio: ["ignore", "ignore", "pipe"],
  });
}

const CHEMIN = "/e2e-visibilite";

/** 40 jours d'imports réussis (hier et avant) + 3 pages × 40 jours de chiffres, de types différents. */
export function poserChiffresGoogle(): void {
  retirerChiffresGoogle();
  sql(`
    INSERT INTO gsc_import_runs (id, jour, type_recherche, statut, nb_lignes_page, nb_lignes_requete, tentatives, fin_le)
    SELECT gen_random_uuid()::text, (current_date - g)::date, 'web', 'reussi', 3, 0, 1, now()
    FROM generate_series(1, 40) AS g;
    INSERT INTO gsc_page_jours (date, type_recherche, chemin, clics, impressions, position_sum, impressions_detaillees, requetes_filtrees, type_page)
    SELECT (current_date - g)::date, 'web', p.chemin, p.clics, p.impressions, p.position * p.impressions, 0, 0, p.type_page
    FROM generate_series(1, 40) AS g,
         (VALUES ('${CHEMIN}/article-a', 4, 100, 8.0, 'article'),
                 ('${CHEMIN}/ville-b', 2, 60, 12.0, 'ville'),
                 ('${CHEMIN}/accueil', 6, 150, 3.0, 'accueil')) AS p(chemin, clics, impressions, position, type_page);
  `);
}

export function retirerChiffresGoogle(): void {
  sql(`
    DELETE FROM gsc_page_jours WHERE chemin LIKE '${CHEMIN}/%';
    DELETE FROM gsc_import_runs;
  `);
}

/** Un import en échec aujourd'hui seulement : la source est « indisponible » (aucun chiffre reçu). */
export function poserImportEnEchec(): void {
  retirerChiffresGoogle();
  sql(`
    INSERT INTO gsc_import_runs (id, jour, type_recherche, statut, nb_lignes_page, nb_lignes_requete, tentatives, erreur_code)
    VALUES (gen_random_uuid()::text, (current_date - 1)::date, 'web', 'echec', 0, 0, 3, 'e2e_quota');
  `);
}

const CLE_RAPPORT = "seo_equipe_rapport:2099-S01:routine";

/** Un passage de l'équipe SEO avec coût : ce que seuls les administrateurs peuvent lire. */
export function poserRapportEquipe(): void {
  sql(`
    INSERT INTO content_gen_config (id, key, value, "updatedAt")
    VALUES (gen_random_uuid()::text, '${CLE_RAPPORT}',
            '{"semaine":"2099-S01","mode":"routine","recuLe":"2099-01-05T08:00:00Z","rapport":{"chantiers":[1,2,3],"cout_usd":12.34}}'::jsonb,
            now())
    ON CONFLICT (key) DO NOTHING;
  `);
}

export function retirerRapportEquipe(): void {
  sql(`DELETE FROM content_gen_config WHERE key = '${CLE_RAPPORT}';`);
}

function poserConfig(cle: string, valeur: unknown): void {
  sql(`
    INSERT INTO content_gen_config (id, key, value, "updatedAt")
    VALUES (gen_random_uuid()::text, '${cle}', $json$${JSON.stringify(valeur)}$json$::jsonb, now())
    ON CONFLICT (key) DO UPDATE SET value = excluded.value;
  `);
}

/** Relevés des sondes, PageSpeed ordinateur et contrôle des images (écrans de lecture). */
export function poserReleves(): void {
  const le = "2026-12-21T09:00:00.000Z";
  poserConfig("seo_sondes_dernier", {
    releveLe: le,
    redirectionsDeclarees: {
      controleLe: le,
      controlees: 57,
      nonLues: 2,
      parMotif: { chaine: 1 },
      ecarts: [{ source: `${CHEMIN}/ancienne`, motif: "chaine" }],
    },
    rendu: {
      parGabarit: {
        article: { chemin: `${CHEMIN}/article-a`, releveLe: le, motifs: ["texte_court"] },
      },
    },
  });
  poserConfig("seo:psi-bureau", {
    leJour: "2026-12-21",
    mesures: [{ url: `${CHEMIN}/accueil`, metrique: "LCP", valeur: 1430 }],
  });
  poserConfig("seo_citabilite", {
    semaine: "2026-12-21",
    calculeLe: le,
    pages: [{ chemin: `${CHEMIN}/article-a`, score: 65, penalites: [] }],
  });
  poserConfig("seo:images", {
    calculeLe: le,
    curseur: 0,
    totalPages: 4,
    releves: [
      {
        chemin: `${CHEMIN}/accueil`,
        type: "accueil",
        images: 3,
        defauts: { alt_absent: 2 },
        defautsPage: ["og_image_absente"],
      },
    ],
  });
}

/** Un essai O8 en cours, sans article en base : « Écarter » ne lit que l'essai. */
export function poserEssaiExplorees(): void {
  // La colonne est un UUID : un autre format rend l'essai « indisponible ».
  const article = (id: string, groupe: "traite" | "temoin") => ({
    articleId: `00000000-0000-4000-8000-${groupe === "traite" ? "000000000001" : "000000000002"}`,
    chemin: `/fr/blog/${id}`,
    titre: `Article ${id}`,
    depuis: "2026-11-01",
    action: "enrichir",
    raisons: ["raison d'essai"],
    hashCorps: "h",
    groupe,
  });
  poserConfig("seo:o8-essai", {
    essais: [
      {
        version: 1,
        themeId: "e2e",
        themeNom: "Thème d'essai",
        demarreLe: new Date().toISOString(),
        demarrePar: "e2e",
        articles: [article("e2e-traite", "traite"), article("e2e-temoin", "temoin")],
      },
    ],
  });
}

/** Efface les relevés et l'essai posés ci-dessus. */
export function retirerReleves(): void {
  sql(`
    DELETE FROM content_gen_config
    WHERE key IN ('seo_sondes_dernier', 'seo:psi-bureau', 'seo:images', 'seo:o8-essai', 'seo_citabilite');
  `);
}
