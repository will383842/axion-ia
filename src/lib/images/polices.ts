/**
 * Polices des images : Manrope 400 / 700 / 800 et Fraunces italique, rien d'autre (charte § 7).
 * Lues dans `public/fonts` par `readFile` (runtime `nodejs`), une seule fois, puis gardées en mémoire.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const FAMILLES_AUTORISEES = ["Manrope", "Fraunces"] as const;

export interface PoliceImage {
  name: (typeof FAMILLES_AUTORISEES)[number];
  data: Buffer;
  weight: 400 | 700 | 800;
  style: "normal" | "italic";
}

const FICHIERS = [
  { name: "Manrope", fichier: "Manrope-Regular.ttf", weight: 400, style: "normal" },
  { name: "Manrope", fichier: "Manrope-Bold.ttf", weight: 700, style: "normal" },
  { name: "Manrope", fichier: "Manrope-ExtraBold.ttf", weight: 800, style: "normal" },
  { name: "Fraunces", fichier: "Fraunces-Italic.ttf", weight: 400, style: "italic" },
] as const;

let memoire: Promise<PoliceImage[]> | null = null;

/** Charge les polices (cache mémoire). Un échec n'est pas gardé : la lecture suivante réessaie. */
export function chargerPolices(): Promise<PoliceImage[]> {
  if (!memoire) {
    const dossier = join(process.cwd(), "public", "fonts");
    memoire = Promise.all(
      FICHIERS.map(async (f) => ({
        name: f.name,
        data: await readFile(join(dossier, f.fichier)),
        weight: f.weight,
        style: f.style,
      })),
    ).catch((erreur) => {
      memoire = null;
      throw erreur;
    });
  }
  return memoire;
}
