/**
 * P-images-1 : images, vidéos, Discover et Lens dans le pilotage. LECTURE SEULE des tables déjà remplies
 * par la tâche `ingestion-gsc-types` (`typeRecherche` ≠ web). Aucune écriture, aucun appel à Google.
 *
 * ÉTEINT PAR DÉFAUT : sans `SEO_IMAGES_VIDEOS_ENABLED="true"` EXACT, rien n'est lu (écran et alertes).
 *
 * Règle d'or : un type sans relevé est « absent », jamais zéro. Une comparaison n'a lieu que si les deux
 * fenêtres de 7 jours ont au moins 6 jours importés. Lens (`webMultimodal`) n'apparaît que si Google
 * l'a réellement rendu.
 */
import { CIBLES_HORS_PAGE } from "../actions/registre";
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { Alerte } from "../alertes/detecteurs";
import { normaliserChemin } from "../donnees/chemins";
import { lireClicsGoogleParTypeRecherche } from "../lecture-unique/clics-google";

export const TYPES_SUIVIS = ["image", "video", "discover", "webMultimodal"] as const;
export type TypeSuivi = (typeof TYPES_SUIVIS)[number];

export const NOMS_TYPES: Readonly<Record<TypeSuivi, string>> = {
  image: "Recherche d'images",
  video: "Recherche de vidéos",
  discover: "Discover",
  webMultimodal: "Google Lens",
};

export const SEUIL_CHUTE_TYPE = 0.3;
/** En dessous, une variation n'apprend rien (bruit). */
export const PLANCHER_AFFICHAGES_TYPE = 200;
export const JOURS_MESURES_MIN_TYPE = 6;
/** Assez d'historique pour J+28 après une modification récente. */
export const JOURS_LUS = 70;
const MODIFICATIONS_MAX = 20;
/** Au-delà, le dernier relevé est trop vieux pour alerter (collecte arrêtée). */
const AGE_MAX_ALERTE_JOURS = 10;
/** Tout ce que l'alerte compare : deux semaines qui finissent il y a 10 jours au plus. Pas 70 jours en mémoire. */
export const JOURS_LUS_ALERTE = AGE_MAX_ALERTE_JOURS + 15;
/** Avant cet âge, J+14 n'est pas mesurable : la modification n'occupe pas une place du relevé. */
const AGE_MIN_RELEVE_JOURS = 14;

export function imagesVideosActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_IMAGES_VIDEOS_ENABLED"] === "true";
}

export interface LigneType {
  readonly jour: string;
  readonly type: string;
  readonly chemin: string;
  readonly clics: number;
  readonly impressions: number;
}

export interface EntreeTypes {
  readonly runs: ReadonlyArray<{ jour: string; type: string; statut: string }>;
  readonly lignes: ReadonlyArray<LigneType>;
}

interface Totaux {
  readonly clics: number;
  readonly impressions: number;
}

export interface VueType {
  readonly type: TypeSuivi;
  readonly etat: "ok" | "absent";
  readonly jusquAu: string | null;
  /** 7 derniers jours importés ; `null` si moins de 6 jours mesurés. */
  readonly courant: Totaux | null;
  readonly precedent: Totaux | null;
  /** Pages avec au moins un affichage sur les 7 derniers jours. */
  readonly pagesAvecAffichage: number | null;
}

const decaler = (jour: string, n: number): string =>
  new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const joursImportes = (e: EntreeTypes, type: string): Set<string> =>
  new Set(e.runs.filter((r) => r.type === type && r.statut === "reussi").map((r) => r.jour));

/** Lignes et jours mesurés de la fenêtre [debut, fin] ; `null` = fenêtre incomplète. */
function fenetre(e: EntreeTypes, type: string, debut: string, fin: string): LigneType[] | null {
  const mesures = [...joursImportes(e, type)].filter((j) => j >= debut && j <= fin).length;
  if (mesures < JOURS_MESURES_MIN_TYPE) return null;
  return e.lignes.filter((l) => l.type === type && l.jour >= debut && l.jour <= fin);
}

const somme = (lignes: ReadonlyArray<LigneType>): Totaux =>
  lignes.reduce(
    (t, l) => ({ clics: t.clics + l.clics, impressions: t.impressions + l.impressions }),
    { clics: 0, impressions: 0 },
  );

export function composerVueTypes(e: EntreeTypes): VueType[] {
  return TYPES_SUIVIS.map((type) => {
    // Lens : Google peut répondre sans rien rendre. Aucune ligne = pas de donnée, jamais zéro.
    const rien = type === "webMultimodal" && !e.lignes.some((l) => l.type === type);
    const jusquAu = rien ? null : ([...joursImportes(e, type)].sort().at(-1) ?? null);
    if (jusquAu === null) {
      return {
        type,
        etat: "absent",
        jusquAu,
        courant: null,
        precedent: null,
        pagesAvecAffichage: null,
      };
    }
    const c = fenetre(e, type, decaler(jusquAu, -6), jusquAu);
    const p = fenetre(e, type, decaler(jusquAu, -13), decaler(jusquAu, -7));
    return {
      type,
      etat: "ok",
      jusquAu,
      courant: c && somme(c),
      precedent: p && somme(p),
      pagesAvecAffichage:
        c && new Set(c.filter((l) => l.impressions > 0).map((l) => l.chemin)).size,
    };
  });
}

export function alertesChuteTypes(e: EntreeTypes, maintenant: Date): Alerte[] {
  const limite = decaler(maintenant.toISOString().slice(0, 10), -AGE_MAX_ALERTE_JOURS);
  return composerVueTypes(e).flatMap((v) => {
    if (v.jusquAu === null || v.jusquAu < limite) return [];
    const avant = v.precedent?.impressions;
    const apres = v.courant?.impressions;
    if (avant === undefined || apres === undefined || avant < PLANCHER_AFFICHAGES_TYPE) return [];
    const chute = (avant - apres) / avant;
    if (chute < SEUIL_CHUTE_TYPE) return [];
    return [
      {
        cle: `chute-type-${v.type}`,
        titre: `${NOMS_TYPES[v.type]} : affichages en baisse`,
        quoi: `Les affichages (${NOMS_TYPES[v.type]}) ont baissé de ${Math.round(chute * 100)} % sur les 7 derniers jours (${apres} contre ${avant} la semaine d'avant).`,
        action: "Ouvrir la console, pilotage SEO, onglet Google, « Images et vidéos ».",
      },
    ];
  });
}

export interface ReleveModification {
  readonly chemin: string;
  readonly jour: string;
  readonly type: TypeSuivi;
  /** Affichages des 7 jours avant la modification. */
  readonly avant: number;
  /** Affichages de la semaine qui finit à J+14 et à J+28 ; `null` = pas encore mesurable. */
  readonly j14: number | null;
  readonly j28: number | null;
}

/** Relevé par type autour des modifications appliquées : un constat, jamais un verdict. */
export function releveModifications(
  modifs: ReadonlyArray<{ chemin: string; appliqueeLe: Date }>,
  e: EntreeTypes,
): ReleveModification[] {
  return modifs.flatMap((m) => {
    const jour = m.appliqueeLe.toISOString().slice(0, 10);
    const lire = (type: string, debut: number, fin: number): number | null => {
      const l = fenetre(e, type, decaler(jour, debut), decaler(jour, fin));
      return l && somme(l.filter((x) => x.chemin === m.chemin)).impressions;
    };
    return TYPES_SUIVIS.flatMap((type) => {
      const avant = lire(type, -7, -1);
      const j14 = lire(type, 8, 14);
      const j28 = lire(type, 22, 28);
      if (avant === null || (j14 === null && j28 === null)) return [];
      if (avant === 0 && !j14 && !j28) return [];
      return [{ chemin: m.chemin, jour, type, avant, j14, j28 }];
    });
  });
}

export type LecteurTypes = Pick<PrismaClient, "gscImportRun" | "gscPageJour">;

export async function lireEntreeTypes(
  prisma: LecteurTypes,
  maintenant: Date,
  joursLus: number = JOURS_LUS,
): Promise<EntreeTypes> {
  const depuis = new Date(maintenant.getTime() - joursLus * 86_400_000);
  const types = [...TYPES_SUIVIS];
  const runs = await prisma.gscImportRun.findMany({
    where: { typeRecherche: { in: types }, jour: { gte: depuis } },
    select: { jour: true, typeRecherche: true, statut: true },
  });
  const lignes = await lireClicsGoogleParTypeRecherche(prisma, { debut: depuis, types });
  return {
    runs: runs.map((r) => ({
      jour: r.jour.toISOString().slice(0, 10),
      type: r.typeRecherche,
      statut: r.statut,
    })),
    lignes: lignes.map((l) => ({
      jour: l.date.toISOString().slice(0, 10),
      type: l.typeRecherche,
      chemin: l.chemin,
      clics: l.clics,
      impressions: l.impressions,
    })),
  };
}

export interface VueImagesVideos {
  readonly types: ReadonlyArray<VueType>;
  readonly releves: ReadonlyArray<ReleveModification>;
}

/** `undefined` = éteint (rien à afficher) ; `null` = illisible. */
export async function lireImagesVideos(
  prisma: LecteurTypes & Partial<Pick<PrismaClient, "seoModification">>,
  env: Readonly<Record<string, string | undefined>> = process.env,
  maintenant: Date = new Date(),
): Promise<VueImagesVideos | null | undefined> {
  if (!imagesVideosActif(env)) return undefined;
  try {
    const entree = await lireEntreeTypes(prisma, maintenant);
    const mods = prisma.seoModification
      ? await prisma.seoModification.findMany({
          where: {
            etat: { in: ["appliquee", "mesuree"] },
            appliqueeLe: {
              gte: new Date(maintenant.getTime() - 56 * 86_400_000),
              lte: new Date(maintenant.getTime() - AGE_MIN_RELEVE_JOURS * 86_400_000),
            },
            url: { not: "" },
            cibleType: { notIn: [...CIBLES_HORS_PAGE] },
          },
          orderBy: { appliqueeLe: "desc" },
          take: MODIFICATIONS_MAX,
          select: { url: true, appliqueeLe: true },
        })
      : [];
    // Même forme de chemin qu'à l'import ; une page modifiée deux fois le même jour compte une fois.
    const parCle = new Map<string, { chemin: string; appliqueeLe: Date }>();
    for (const m of mods) {
      const chemin = m.url ? normaliserChemin(m.url) : null;
      if (!chemin || !m.appliqueeLe) continue;
      parCle.set(`${chemin}|${m.appliqueeLe.toISOString().slice(0, 10)}`, {
        chemin,
        appliqueeLe: m.appliqueeLe,
      });
    }
    const modifs = [...parCle.values()];
    return { types: composerVueTypes(entree), releves: releveModifications(modifs, entree) };
  } catch {
    return null;
  }
}
