import "server-only";

/**
 * La règle d'écriture d'un nom dans un PDF, sans jamais de signe faux : la police du dépôt si elle a tous
 * les signes, sinon la complète. Un symbole inconnu (émoji) est ôté ; une LETTRE inconnue (autre écriture) :
 * pas de nom, plutôt qu'un nom faux.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import fontkit from "@pdf-lib/fontkit";

const DU_DEPOT = { 700: "Manrope-Bold.ttf", 800: "Manrope-ExtraBold.ttf" } as const;
export type GraisseNom = keyof typeof DU_DEPOT;

/** Chargée à la demande : la police complète ne sert qu'à quelques noms. */
const COMPLETES: Record<GraisseNom, () => Promise<string>> = {
  700: async () => (await import("./manrope-700")).MANROPE_BOLD_COMPLETE_BASE64,
  800: async () => (await import("./manrope-800")).MANROPE_EXTRABOLD_COMPLETE_BASE64,
};

/** Les signes d'un texte que la police ne sait pas dessiner. */
function manquants(police: Buffer, texte: string): string[] {
  const connus = new Set(fontkit.create(police).characterSet);
  return Array.from(texte).filter((signe) => !connus.has(signe.codePointAt(0)!));
}

export interface ChoixPolice {
  readonly police: Buffer;
  /** `true` : la police complète, pas celle du dépôt. */
  readonly complete: boolean;
  /** Le nom à écrire ; vide : ne rien écrire. */
  readonly nom: string;
}

/** `autre` : un texte écrit dans la même police (le téléphone du catalogue). */
export async function choisirPoliceNom(
  saisi: string,
  graisse: GraisseNom,
  autre = "",
): Promise<ChoixPolice> {
  // NFC : un accent saisi à part (« e » puis U+0301) redevient une seule lettre.
  const nom = saisi.normalize("NFC");
  const duDepot = await readFile(join(process.cwd(), "public", "fonts", DU_DEPOT[graisse]));
  if (manquants(duDepot, nom + autre).length === 0)
    return { police: duDepot, complete: false, nom };
  const police = Buffer.from(await COMPLETES[graisse](), "base64");
  const absents = new Set(manquants(police, nom));
  if ([...absents].some((signe) => /\p{L}/u.test(signe))) {
    console.warn("[police-nom] nom non écrit : la police ne couvre pas son écriture");
    return { police, complete: true, nom: "" };
  }
  const ecrivable = Array.from(nom)
    .filter((signe) => !absents.has(signe))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  return { police, complete: true, nom: ecrivable };
}
