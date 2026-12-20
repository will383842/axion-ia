// Choix de la variante de photo servie : toujours SANS logo incrusté. Le logo rectangulaire
// d'Axion-IA.com (interrupteur `equipe.logo_photo`) est désormais un calque HTML posé sur la photo
// par le gabarit du héros : il reste entier, net, et ne dépend d'aucun retraitement des photos.
// Un seul point de lecture, partagé par la route de la photo publique et par toute image dérivée.
// Les fichiers `-l` (logo incrusté) et `composerLogo` existent encore mais ne sont plus servis.
// L'original n'est jamais modifié.

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { nomDisque, type FormatPhoto, type LargeurPhoto } from "@/server/equipe/photo-variantes";

export async function lireVariantePublique(
  racine: string,
  jeton: string,
  largeur: LargeurPhoto,
  format: FormatPhoto,
): Promise<Buffer> {
  return readFile(join(racine, nomDisque(jeton, largeur, format, false)));
}
