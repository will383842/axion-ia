import "server-only";
// Examen synchrone de la photo candidate (A0-01, PLAN § 6). Même appel au modèle que l'examen des pages (#3373),
// consigne « photo seule », délai de 20 s. REPLI PRUDENT : sans « ok » explicite (JSON valide, liste vide),
// rien n'est publié, jamais. Aucun texte de la réponse du modèle n'est journalisé ni gardé.
import { prisma } from "@/lib/prisma";
import { computeClaudeCost } from "@/server/clients/claude-search";
import {
  ErreurModele,
  appelerModele,
} from "@/server/content-gen/pages-collaborateurs/appel-modele";
import { MODELE_EXAMEN_IMAGE } from "@/server/content-gen/pages-collaborateurs/examen/consignes";
import { examenPhotoVisionActif } from "@/server/equipe/interrupteurs";
import { verifierPlafonds } from "@/server/equipe/textes/plafonds";

import {
  CODES_PHOTO_SEULE,
  CONSIGNE_PHOTO_SEULE,
  VERSION_CONSIGNE_PHOTO,
  schemaPhotoSeule,
  type CodePhotoSeule,
} from "./consigne";
import type { MotifRefusAuto, RaisonNonPublication } from "./etats";

export const DELAI_EXAMEN_PHOTO_MS = 20_000;
const MAX_TOKENS_EXAMEN_PHOTO = 300;
/** Réservation du regard visuel (comme `examiner.ts`) : ~1 500 jetons d'entrée, 800 de sortie au plus. */
const JETONS_ENTREE_IMAGE = 1500;
const JETONS_SORTIE_IMAGE = 800;

export interface MesureExamen {
  modele: string;
  version: string;
  dureeMs: number;
}

export type ResultatExamen =
  | { verdict: "ok"; codes: []; mesure: MesureExamen }
  | { verdict: "refus"; codes: CodePhotoSeule[]; motif: MotifRefusAuto; mesure: MesureExamen }
  | { verdict: "indisponible"; raison: RaisonNonPublication; mesure: MesureExamen | null };

/** Ordre de gravité : le motif montré à la personne est le premier code présent dans cette liste. */
const PRIORITE: readonly MotifRefusAuto[] = [
  "contenu",
  "plusieurs_visages",
  "aucun_visage",
  "texte",
  "floue",
];

/** Lecture STRICTE : un objet `{ "codes": [...] }`, codes de la liste fermée, rien d'autre. Sinon `null`. */
export function lireCodesPhotoSeule(texte: string): CodePhotoSeule[] | null {
  let json: unknown;
  try {
    json = JSON.parse(texte);
  } catch {
    return null;
  }
  if (json === null || typeof json !== "object" || Array.isArray(json)) return null;
  const cles = Object.keys(json);
  if (cles.length !== 1 || cles[0] !== "codes") return null;
  const codes = (json as { codes: unknown }).codes;
  if (!Array.isArray(codes)) return null;
  if (
    !codes.every(
      (c) => typeof c === "string" && (CODES_PHOTO_SEULE as readonly string[]).includes(c),
    )
  )
    return null;
  return codes as CodePhotoSeule[];
}

export async function examinerPhotoSeule(e: {
  image: Buffer;
  memberId: string;
}): Promise<ResultatExamen> {
  if (!(await examenPhotoVisionActif())) {
    return { verdict: "indisponible", raison: "vision_eteinte", mesure: null };
  }
  const coutMax = computeClaudeCost(MODELE_EXAMEN_IMAGE, JETONS_ENTREE_IMAGE, JETONS_SORTIE_IMAGE);
  const budget = await verifierPlafonds(e.memberId, coutMax, new Date());
  if (!budget.ok) return { verdict: "indisponible", raison: "budget", mesure: null };

  const debut = Date.now();
  const mesure = (): MesureExamen => ({
    modele: MODELE_EXAMEN_IMAGE,
    version: VERSION_CONSIGNE_PHOTO,
    dureeMs: Date.now() - debut,
  });
  let reponse;
  try {
    reponse = await appelerModele({
      modele: MODELE_EXAMEN_IMAGE,
      systeme: CONSIGNE_PHOTO_SEULE,
      message: "Photo à examiner.",
      image: { mediaType: "image/webp", base64: e.image.toString("base64") },
      maxTokens: MAX_TOKENS_EXAMEN_PHOTO,
      effort: "low",
      schema: schemaPhotoSeule(),
      delaiMs: DELAI_EXAMEN_PHOTO_MS,
    });
  } catch (err) {
    const code = err instanceof ErreurModele ? err.code : "inconnue";
    return {
      verdict: "indisponible",
      raison: code === "delai" ? "delai" : "erreur",
      mesure: mesure(),
    };
  }
  // Le coût d'un appel abouti est inscrit au registre commun, sans aucune donnée de la personne.
  try {
    await prisma.costLedger.create({
      data: {
        provider: "anthropic",
        model: MODELE_EXAMEN_IMAGE,
        tokensInput: reponse.jetonsEntree,
        tokensOutput: reponse.jetonsSortie,
        costUsd: computeClaudeCost(MODELE_EXAMEN_IMAGE, reponse.jetonsEntree, reponse.jetonsSortie),
        role: "equipe_photo_auto",
      },
    });
  } catch {
    console.error("[photo-auto] coût non inscrit");
  }
  const codes = lireCodesPhotoSeule(reponse.texte);
  if (codes === null) return { verdict: "indisponible", raison: "erreur", mesure: mesure() };
  if (codes.length === 0) return { verdict: "ok", codes: [], mesure: mesure() };
  const motif = PRIORITE.find((m) => (codes as string[]).includes(m)) ?? "contenu";
  return { verdict: "refus", codes, motif, mesure: mesure() };
}
