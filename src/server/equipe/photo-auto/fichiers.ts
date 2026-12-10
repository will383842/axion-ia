import "server-only";
// Fichiers du circuit photo (A0-01, PLAN § 3). RÈGLE DE WILL : rien n'est jamais effacé. Une photo remplacée
// ou retirée est DÉPLACÉE (`rename`, même volume) sous `equipe/.ecartees/<jeton>/`, dossier que les routes ne
// servent pas (elles n'acceptent qu'un jeton de 32 hexadécimaux au premier niveau). Ici : ni `unlink`, ni `rm`.
import { randomUUID } from "node:crypto";
import { access, mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

import { racinePrivee, racinePublique, type PhotoTraitee } from "../photo-collaborateur";
import { JETON_PHOTO, tousLesNomsDisque } from "../photo-variantes";

const DOSSIER_ECARTEES = ".ecartees";

export class JetonInvalide extends Error {
  constructor() {
    super("jeton_invalide");
    this.name = "JetonInvalide";
  }
}

function sousRacine(racine: string, chemin: string): boolean {
  return resolve(chemin).startsWith(resolve(racine) + sep);
}

function verifierJeton(jeton: string): void {
  if (typeof jeton !== "string" || !JETON_PHOTO.test(jeton)) throw new JetonInvalide();
}

/** Dossier des fichiers mis à l'écart d'un jeton. Refuse un jeton qui ne serait pas 32 hexadécimaux. */
export function dossierEcarte(jeton: string): string {
  verifierJeton(jeton);
  const dossier = join(racinePublique(), DOSSIER_ECARTEES, jeton);
  if (!sousRacine(racinePublique(), dossier)) throw new JetonInvalide();
  return dossier;
}

/** Écrit l'original ré-encodé dans le dossier PRIVÉ (0700 / 0600), sous un nom aléatoire. Rend le chemin. */
export async function ecrireOriginalPrive(
  octets: Buffer,
  format: "jpeg" | "png" | "webp",
): Promise<string> {
  const ext = format === "jpeg" ? "jpg" : format;
  const chemin = join(racinePrivee(), randomUUID(), `original.${ext}`);
  await mkdir(dirname(chemin), { recursive: true, mode: 0o700 });
  await writeFile(chemin, octets, { mode: 0o600 });
  return chemin;
}

/** Écrit les 14 fichiers publics d'un jeton (non servis tant qu'aucune fiche ne pointe dessus). */
export async function ecrireVariantesPubliques(
  jeton: string,
  traitee: PhotoTraitee,
): Promise<void> {
  verifierJeton(jeton);
  const pub = racinePublique();
  await mkdir(pub, { recursive: true });
  await writeFile(join(pub, `${jeton}-256.webp`), traitee.v256);
  await writeFile(join(pub, `${jeton}-1024.webp`), traitee.v1024);
  for (const v of traitee.variantes) await writeFile(join(pub, v.nom(jeton)), v.octets);
}

async function present(chemin: string): Promise<boolean> {
  try {
    await access(chemin);
    return true;
  } catch {
    return false;
  }
}

/** Y a-t-il des fichiers de ce jeton à l'écart ? Jeton invalide : faux. */
export async function ecartees(jeton: string): Promise<boolean> {
  if (typeof jeton !== "string" || !JETON_PHOTO.test(jeton)) return false;
  return present(join(dossierEcarte(jeton), `${jeton}-256.webp`));
}

async function deplacer(jeton: string, de: string, vers: string): Promise<number> {
  await mkdir(vers, { recursive: true });
  let deplaces = 0;
  for (const nom of tousLesNomsDisque(jeton)) {
    try {
      await rename(join(de, nom), join(vers, nom));
      deplaces += 1;
    } catch (e) {
      // Déjà absent : sans effet. Toute autre erreur est journalisée par son code seulement.
      const code = (e as { code?: string }).code;
      if (code !== "ENOENT") console.error("[photo-auto] déplacement impossible", code);
    }
  }
  return deplaces;
}

/** Met les fichiers publics du jeton à l'écart (déplacement). Rend le nombre de fichiers déplacés. */
export async function mettreALEcart(jeton: string): Promise<number> {
  const vers = dossierEcarte(jeton);
  return deplacer(jeton, racinePublique(), vers);
}

/** Ramène les fichiers mis à l'écart dans le dossier public. Faux s'il n'y en avait pas. */
export async function ramener(jeton: string): Promise<boolean> {
  const de = dossierEcarte(jeton);
  if (!(await ecartees(jeton))) return false;
  return (await deplacer(jeton, de, racinePublique())) > 0;
}

/** L'original privé est-il lisible, et sous la racine privée ? */
export async function originalLisible(chemin: string | null): Promise<boolean> {
  if (!chemin || !sousRacine(racinePrivee(), chemin)) return false;
  return present(chemin);
}
