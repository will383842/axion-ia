// Choix de la variante de photo servie (C2) : avec ou sans le logo Axion-IA.com, selon
// l'interrupteur `equipe.logo_photo`. Un seul point de décision, partagé par la route de la photo
// publique et par toute image dérivée (image de partage, aperçu de « Ma page »).
// Sûreté : interrupteur éteint, absent, base en panne ou build (stub) = sans logo.
// Une variante avec logo absente du disque (logo indisponible au traitement) retombe sur la
// variante sans logo : la photo reste servie. L'original n'est jamais modifié.

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { nomDisque, type FormatPhoto, type LargeurPhoto } from "@/server/equipe/photo-variantes";

export async function lireVariantePublique(
  racine: string,
  jeton: string,
  largeur: LargeurPhoto,
  format: FormatPhoto,
): Promise<Buffer> {
  if (await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto)) {
    try {
      return await readFile(join(racine, nomDisque(jeton, largeur, format, true)));
    } catch (e) {
      if ((e as { code?: string }).code !== "ENOENT") throw e;
      console.warn("[equipe-photo] variante avec logo absente, repli sans logo", jeton);
    }
  }
  return readFile(join(racine, nomDisque(jeton, largeur, format, false)));
}
