import "server-only";

/**
 * « Ma page » v2 — le brouillon d'une personne : réponses en cours, choix « afficher ma ville », photo.
 *
 * Une ligne par apporteur (`team_page_brouillons`). Jamais publié, jamais servi : la photo est un fichier PRIVÉ
 * sous `racinePrivee()/brouillons/`, au nom aléatoire. Une fois la page préparée, la ligne est VIDÉE par `update`
 * (jamais supprimée) et le fichier est retiré du disque. Aucune donnée personnelle dans les journaux.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";
import {
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
  VERSION_MA_PAGE,
} from "@/lib/equipe/donnees/questionnaires";
import { prisma } from "@/lib/prisma";
import { racinePrivee, traiterPhoto } from "@/server/equipe/photo-collaborateur";
import { PHOTO_QUESTIONNAIRE_MAX_OCTETS } from "@/server/equipe/questionnaire/questionnaire";

export type AvertissementBrouillon = "floue" | "petite" | "floue_petite";
export type CodeErreurPhoto = "photo_format" | "photo_petite" | "photo_lourde";

export interface BrouillonLu {
  readonly reponses: Record<string, string>;
  readonly afficherVille: boolean;
  readonly aUnePhoto: boolean;
  readonly photoAvertissement: AvertissementBrouillon | null;
  readonly majAt: Date;
}

/** Total des réponses d'un brouillon, en caractères. */
export const BROUILLON_TOTAL_MAX = 20_000;
/** `presenteeComme` n'a pas de longueur dans le tableau des questions : deux valeurs fermées (« collaboratrice » : 14 signes, « collaborateur » : 13). */
const MAX_PRESENTEE_COMME = 14;

/** Longueur maximale de chaque réponse connue de la v2 (communes + catégorie). */
function plafonds(): Map<string, number> {
  const m = new Map<string, number>();
  for (const q of [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2]) {
    m.set(q.id, q.id === "presenteeComme" ? MAX_PRESENTEE_COMME : q.max);
  }
  m.set("presenteeComme", MAX_PRESENTEE_COMME);
  return m;
}

const CHEMIN_PHOTO = /^brouillons\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

function cheminAbsolu(relatif: string): string | null {
  if (!CHEMIN_PHOTO.test(relatif)) return null;
  const racine = racinePrivee();
  const complet = resolve(racine, relatif);
  return complet.startsWith(racine + sep) ? complet : null;
}

const journaliser = (evenement: string, e: unknown): void => {
  console.error(evenement, (e as { code?: string } | null)?.code ?? "");
};

function estAvertissement(v: unknown): v is AvertissementBrouillon {
  return v === "floue" || v === "petite" || v === "floue_petite";
}

/** Ne garde que les clés connues de la v2, chaque valeur tronquée à son maximum, total borné. */
export function nettoyerReponses(brut: Record<string, unknown>): Record<string, string> {
  const max = plafonds();
  const propre: Record<string, string> = {};
  let total = 0;
  for (const [id, plafond] of max) {
    const v = brut[id];
    if (typeof v !== "string") continue;
    const texte = v.trim().slice(0, plafond);
    if (texte === "") continue;
    if (total + texte.length > BROUILLON_TOTAL_MAX) continue;
    total += texte.length;
    propre[id] = texte;
  }
  return propre;
}

export async function lireBrouillon(apporteurId: string): Promise<BrouillonLu | null> {
  let l;
  try {
    l = await prisma.teamPageBrouillon.findUnique({ where: { apporteurId } });
  } catch (e) {
    if (estTableAbsente(e)) return null;
    throw e;
  }
  if (!l) return null;
  const reponses =
    l.reponses && typeof l.reponses === "object" && !Array.isArray(l.reponses)
      ? nettoyerReponses(l.reponses as Record<string, unknown>)
      : {};
  // Un brouillon VIDE (aucune réponse, aucune photo) se lit comme « pas de brouillon ».
  if (Object.keys(reponses).length === 0 && l.photoChemin === null) return null;
  return {
    reponses,
    afficherVille: l.afficherVille,
    aUnePhoto: l.photoChemin !== null,
    photoAvertissement: estAvertissement(l.photoAvertissement) ? l.photoAvertissement : null,
    majAt: l.majAt,
  };
}

async function retirerFichier(relatif: string | null): Promise<void> {
  if (!relatif) return;
  const chemin = cheminAbsolu(relatif);
  if (!chemin) return;
  try {
    await unlink(chemin);
  } catch (e) {
    if ((e as { code?: string }).code !== "ENOENT") journaliser("[ma-page-brouillon] fichier", e);
  }
}

export function codePhoto(erreur: string): CodeErreurPhoto {
  if (erreur.startsWith("La photo dépasse")) return "photo_lourde";
  if (erreur.startsWith("La photo doit mesurer au moins")) return "photo_petite";
  return "photo_format";
}

export type ResultatBrouillon = { ok: true } | { ok: false; code: CodeErreurPhoto };

/**
 * Enregistre le brouillon. Les réponses sont TOUJOURS enregistrées ; une photo refusée n'empêche pas
 * l'enregistrement du reste (le code d'erreur est rendu à l'appelant).
 */
export async function enregistrerBrouillon(
  apporteurId: string,
  e: {
    reponses: Record<string, string>;
    afficherVille: boolean;
    photo?: Buffer | null;
  },
): Promise<ResultatBrouillon> {
  const reponses = nettoyerReponses(e.reponses);
  let erreurPhoto: CodeErreurPhoto | null = null;
  let nouveau: { relatif: string; avertissement: AvertissementBrouillon | null } | null = null;

  if (e.photo) {
    if (e.photo.length > PHOTO_QUESTIONNAIRE_MAX_OCTETS) {
      erreurPhoto = "photo_lourde";
    } else {
      const t = await traiterPhoto(e.photo);
      if (!t.ok) {
        erreurPhoto = codePhoto(t.erreur);
      } else {
        const ext = t.format === "jpeg" ? "jpg" : t.format;
        const relatif = `brouillons/${randomUUID()}.${ext}`;
        const complet = cheminAbsolu(relatif);
        if (!complet) {
          erreurPhoto = "photo_format";
        } else {
          await mkdir(join(racinePrivee(), "brouillons"), { recursive: true, mode: 0o700 });
          await writeFile(complet, e.photo, { mode: 0o600 });
          const a = t.avertissements;
          nouveau = {
            relatif,
            avertissement:
              a.includes("floue") && a.includes("petite")
                ? "floue_petite"
                : a.includes("floue")
                  ? "floue"
                  : a.includes("petite")
                    ? "petite"
                    : null,
          };
        }
      }
    }
  }

  let ancien: string | null = null;
  try {
    const avant = await prisma.teamPageBrouillon.findUnique({
      where: { apporteurId },
      select: { photoChemin: true },
    });
    ancien = avant?.photoChemin ?? null;
  } catch (err) {
    if (!estTableAbsente(err)) throw err;
  }

  const commun = {
    questionnaireVersion: VERSION_MA_PAGE,
    reponses,
    afficherVille: e.afficherVille,
  };
  const photoChamps = nouveau
    ? { photoChemin: nouveau.relatif, photoAvertissement: nouveau.avertissement }
    : {};
  await prisma.teamPageBrouillon.upsert({
    where: { apporteurId },
    create: { apporteurId, ...commun, ...photoChamps },
    update: { ...commun, ...photoChamps },
  });
  if (nouveau && ancien && ancien !== nouveau.relatif) await retirerFichier(ancien);
  return erreurPhoto ? { ok: false, code: erreurPhoto } : { ok: true };
}

/** Les octets de la photo du brouillon, ou `null` (absente, chemin refusé, fichier introuvable). */
export async function lirePhotoBrouillon(apporteurId: string): Promise<Buffer | null> {
  let l;
  try {
    l = await prisma.teamPageBrouillon.findUnique({
      where: { apporteurId },
      select: { photoChemin: true },
    });
  } catch (e) {
    if (estTableAbsente(e)) return null;
    throw e;
  }
  if (!l?.photoChemin) return null;
  const chemin = cheminAbsolu(l.photoChemin);
  if (!chemin) return null;
  try {
    return await readFile(chemin);
  } catch (e) {
    if ((e as { code?: string }).code !== "ENOENT") journaliser("[ma-page-brouillon] lecture", e);
    return null;
  }
}

/**
 * Vide le brouillon par `update` (jamais de suppression de ligne) et retire le fichier de la photo du disque,
 * déjà copiée dans la fiche. Un échec de retrait est journalisé sans chemin.
 */
export async function viderBrouillon(apporteurId: string): Promise<void> {
  let ancien: string | null = null;
  try {
    const avant = await prisma.teamPageBrouillon.findUnique({
      where: { apporteurId },
      select: { photoChemin: true },
    });
    ancien = avant?.photoChemin ?? null;
  } catch (e) {
    if (estTableAbsente(e)) return;
    throw e;
  }
  await prisma.teamPageBrouillon.updateMany({
    where: { apporteurId },
    data: { reponses: {}, photoChemin: null, photoAvertissement: null },
  });
  await retirerFichier(ancien);
}
