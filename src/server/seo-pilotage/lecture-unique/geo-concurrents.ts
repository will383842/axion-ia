/**
 * Lecture de « Concurrents dans les réponses d'IA » (G8) pour l'onglet « IA et Bing » : présence et part
 * de voix d'Axion-IA et de chaque concurrent sur 28 jours, mentions avec ou sans lien, dernières
 * réponses gardées. LECTURE SEULE, sur les réponses gardées par le panel (voir `panel-geo/concurrents.ts`).
 *
 * `etat: "non_configure"` : aucune liste validée, donc rien n'est gardé (jamais un zéro). `null` : base
 * illisible. Une série dont la dernière réponse a plus de 5 jours est `perime`.
 *
 * Définitions : une entité est « présente » dans une réponse si son nom est écrit OU si un lien de son
 * domaine est cité. Présence = réponses où elle est présente / réponses où elle a été CHERCHÉE (une marque
 * ajoutée après coup n'est pas jugée sur les réponses antérieures). Part de voix = présence de l'entité /
 * somme des présences (les taux) de toutes les entités suivies, Axion-IA comprise.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  CLE_CONFIG_CONCURRENTS,
  saisieDepuisConfig,
  type ReponseGardee,
} from "../adaptateur/axion-server-content-gen-seo-panel-geo-concurrents";
import {
  cleMois,
  lireConfig,
  moisAvant,
  reponsesDuMois,
} from "../adaptateur/axion-server-content-gen-seo-panel-geo-stockage-concurrents";

export const FENETRE_CONCURRENTS_JOURS = 28;
export const PEREMPTION_CONCURRENTS_JOURS = 5;
export const DERNIERES_REPONSES = 6;
const MS_JOUR = 86_400_000;
export const ID_AXION = "axion";

export interface EntiteVoix {
  readonly id: string;
  readonly nom: string;
  readonly estAxion: boolean;
  /** Réponses où l'entité est présente (nom OU lien). */
  readonly presences: number;
  /** Présentes avec au moins un lien cité sur son domaine. */
  readonly avecLien: number;
  /** Présentes, nommées, sans aucun lien sur son domaine. */
  readonly sansLien: number;
  /** Présences / réponses où la marque a été cherchée ; `null` s'il n'y en a aucune. */
  readonly presence: number | null;
  /** Présence / somme des présences de toutes les entités ; `null` si personne ou jamais cherchée. */
  readonly partDeVoix: number | null;
}

export type GeoConcurrents =
  | { readonly etat: "non_configure" }
  | {
      readonly etat: "ok";
      readonly total: number;
      readonly entites: ReadonlyArray<EntiteVoix>;
      readonly dernieres: ReadonlyArray<ReponseGardee>;
      readonly derniereReponse: string | null;
      readonly perime: boolean;
    };

export function construireGeoConcurrents(
  noms: ReadonlyArray<{ readonly id: string; readonly nom: string }>,
  reponses: ReadonlyArray<ReponseGardee>,
  maintenant: Date,
): GeoConcurrents {
  const debut = new Date(maintenant.getTime() - FENETRE_CONCURRENTS_JOURS * MS_JOUR)
    .toISOString()
    .slice(0, 10);
  const fenetre = reponses.filter((r) => r.date >= debut);
  const base = [
    { id: ID_AXION, nom: "Axion-IA.com", estAxion: true },
    ...noms.map((n) => ({ ...n, estAxion: false })),
  ];
  const brutes = base.map((e) => {
    let presences = 0;
    let avecLien = 0;
    let sansLien = 0;
    let cherchees = 0;
    for (const r of fenetre) {
      const m = e.estAxion ? r.mentions.axion : r.mentions.concurrents.find((c) => c.id === e.id);
      if (!m) continue;
      cherchees += 1;
      if (!(m.texte || m.lien)) continue;
      presences += 1;
      if (m.lien) avecLien += 1;
      else sansLien += 1;
    }
    const presence = cherchees === 0 ? null : presences / cherchees;
    return { ...e, presences, avecLien, sansLien, presence };
  });
  const somme = brutes.reduce((s, e) => s + (e.presence ?? 0), 0);
  const entites: EntiteVoix[] = brutes.map((e) => ({
    ...e,
    partDeVoix: somme === 0 || e.presence === null ? null : e.presence / somme,
  }));
  const triees = [...fenetre].sort((a, b) => b.date.localeCompare(a.date));
  const derniere = triees[0]?.date ?? null;
  const perime =
    derniere === null ||
    maintenant.getTime() - Date.parse(`${derniere}T00:00:00Z`) >
      PEREMPTION_CONCURRENTS_JOURS * MS_JOUR;
  return {
    etat: "ok",
    total: fenetre.length,
    entites,
    dernieres: triees.slice(0, DERNIERES_REPONSES),
    derniereReponse: derniere,
    perime,
  };
}

/** Liste enregistrée (même éteinte), pour pré-remplir le formulaire. `null` = illisible. */
export async function lireSaisieConcurrents(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<{ actif: boolean; texte: string } | null> {
  try {
    const l = await prisma.contentGenConfig.findUnique({
      where: { key: CLE_CONFIG_CONCURRENTS },
      select: { value: true },
    });
    return saisieDepuisConfig(l?.value);
  } catch {
    return null;
  }
}

export async function lireGeoConcurrents(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date,
): Promise<GeoConcurrents | null> {
  try {
    const config = await lireConfig(prisma);
    if (!config.actif) return { etat: "non_configure" };
    const jour = maintenant.toISOString().slice(0, 10);
    const cles = [cleMois(jour), cleMois(`${moisAvant(jour, 1)}-01`)];
    const lignes = await Promise.all(
      cles.map((key) =>
        prisma.contentGenConfig.findUnique({ where: { key }, select: { value: true } }),
      ),
    );
    const reponses = lignes.flatMap((l) => reponsesDuMois(l?.value));
    return construireGeoConcurrents(
      config.concurrents.map((c) => ({ id: c.id, nom: c.nom })),
      reponses,
      maintenant,
    );
  } catch {
    return null;
  }
}
