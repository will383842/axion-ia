// Choix de la variante de photo servie : avec ou sans le logo Axion-IA.com incrusté, selon l'interrupteur
// `equipe.logo_photo`. Le logo est dans le FICHIER image (celui que lisent Google Images et Bing Images) :
// c'est le même fichier pour la balise <img>, le JSON-LD et le sitemap des images.
// Sûreté : interrupteur éteint, absent, base en panne ou build (stub) = sans logo. Variante `-l2` absente
// du disque (photo déposée avant le nouveau logo) : composée ici depuis la variante sans logo, écrite sur
// disque de façon atomique (fichier temporaire puis renommage), puis servie. Composition impossible : repli
// sans logo. L'original n'est jamais modifié.

import { randomBytes } from "node:crypto";
import { access, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  composerVarianteAvecLogo,
  nomDisque,
  type FormatPhoto,
  type LargeurPhoto,
} from "@/server/equipe/photo-variantes";

const absent = (e: unknown) => (e as { code?: string }).code === "ENOENT";

async function ecrireAtomique(chemin: string, octets: Buffer): Promise<void> {
  const temporaire = `${chemin}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    await writeFile(temporaire, octets);
    await rename(temporaire, chemin);
  } catch (e) {
    await unlink(temporaire).catch(() => undefined);
    throw e;
  }
}

export async function lireVariantePublique(
  racine: string,
  jeton: string,
  largeur: LargeurPhoto,
  format: FormatPhoto,
  /** État de l'interrupteur déjà lu par l'appelant (la route) ; absent = relu ici. */
  logoActif?: boolean,
): Promise<Buffer> {
  const sansLogo = join(racine, nomDisque(jeton, largeur, format, false));
  if (logoActif ?? (await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto))) {
    const avecLogo = join(racine, nomDisque(jeton, largeur, format, true));
    try {
      return await readFile(avecLogo);
    } catch (e) {
      if (!absent(e)) throw e;
    }
    try {
      const composee = await composerVarianteAvecLogo(await readFile(sansLogo), largeur, format);
      const ecrite = await ecrireAtomique(avecLogo, composee).then(
        () => true,
        (e) => {
          console.warn(
            "[equipe-photo] écriture de la variante avec logo impossible",
            jeton,
            e?.code,
          );
          return false;
        },
      );
      // Concurrence avec la purge : si la variante source a disparu pendant la composition (retrait,
      // effacement, remplacement), le fichier qu'on vient d'écrire serait un orphelin que plus rien ne
      // purge. On le retire et on répond « absent » (404 côté route).
      if (ecrite) {
        try {
          await access(sansLogo);
        } catch (e) {
          await unlink(avecLogo).catch(() => undefined);
          throw e;
        }
      }
      return composee;
    } catch (e) {
      console.warn(
        "[equipe-photo] logo indisponible, repli sans logo",
        jeton,
        (e as Error)?.message,
      );
    }
  }
  return readFile(sansLogo);
}
