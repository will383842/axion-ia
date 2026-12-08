/**
 * Import GSC (V2-5) : dézippage SERVEUR du dépôt. `jszip` est déjà une dépendance.
 *
 * Garde-fous : zip ≤ 2 Mo, ≤ 10 entrées, seuls les `.csv` sont lus (le reste est ignoré), taille
 * DÉCOMPRESSÉE déclarée vérifiée AVANT lecture (zip piégé), total décompressé ≤ 2 Mo.
 */
import JSZip from "jszip";
import { OCTETS_MAX, type FichierCsv } from "./lecture";

export const ENTREES_MAX = 10;

export type ResultatZip = { readonly fichiers: FichierCsv[] } | { readonly refus: string };

const estZip = (o: Uint8Array): boolean => o.length > 3 && o[0] === 0x50 && o[1] === 0x4b;

export async function lireDepot(nom: string, octets: Uint8Array): Promise<ResultatZip> {
  if (octets.length > OCTETS_MAX) return { refus: "Fichier trop gros (2 Mo au plus)." };
  if (!estZip(octets)) {
    if (!/\.csv$/i.test(nom)) return { refus: "Dépose un fichier .zip ou .csv." };
    return { fichiers: [{ nom, texte: new TextDecoder("utf-8").decode(octets) }] };
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(octets);
  } catch {
    return { refus: "Archive illisible." };
  }
  const entrees = Object.values(zip.files).filter((e) => !e.dir);
  if (entrees.length > ENTREES_MAX)
    return { refus: `Archive de plus de ${ENTREES_MAX} fichiers : refusée.` };
  const csv = entrees.filter((e) => /\.csv$/i.test(e.name) && !e.name.includes(".."));
  let total = 0;
  for (const e of csv) {
    const declaree = (e as unknown as { _data?: { uncompressedSize?: number } })._data
      ?.uncompressedSize;
    if (typeof declaree !== "number")
      return { refus: "Taille d'un fichier de l'archive illisible." };
    total += declaree;
    if (total > OCTETS_MAX)
      return { refus: "Archive trop grosse une fois dézippée (2 Mo au plus)." };
  }
  const fichiers: FichierCsv[] = [];
  for (const e of csv) {
    fichiers.push({ nom: e.name, texte: await e.async("string") });
  }
  return { fichiers };
}
