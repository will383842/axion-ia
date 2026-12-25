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

/** UTF-8 strict : un octet invalide refuse le fichier au lieu de le déformer en silence. */
const decoder = (o: Uint8Array): string | null => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(o);
  } catch {
    return null;
  }
};

const estZip = (o: Uint8Array): boolean => o.length > 3 && o[0] === 0x50 && o[1] === 0x4b;

export async function lireDepot(nom: string, octets: Uint8Array): Promise<ResultatZip> {
  if (octets.length > OCTETS_MAX) return { refus: "Fichier trop gros (2 Mo au plus)." };
  if (!estZip(octets)) {
    if (!/\.csv$/i.test(nom)) return { refus: "Déposez un fichier .zip ou .csv." };
    const texte = decoder(octets);
    if (texte === null) return { refus: "Encodage illisible : enregistre le CSV en UTF-8." };
    return { fichiers: [{ nom, texte }] };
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
  // La taille déclarée par l'archive (en-tête) n'est qu'un refus RAPIDE : elle est écrite par l'auteur du
  // fichier. Le garde-fou réel COMPTE les octets effectivement produits, en flux, et abandonne au-delà
  // du reste du budget (une archive qui ment sur sa taille ne gonfle jamais en mémoire).
  let declare = 0;
  for (const e of csv) {
    const d = (e as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
    if (typeof d !== "number") return { refus: "Taille d'un fichier de l'archive illisible." };
    declare += d;
    if (declare > OCTETS_MAX)
      return { refus: "Archive trop grosse une fois dézippée (2 Mo au plus)." };
  }
  const fichiers: FichierCsv[] = [];
  let restant = OCTETS_MAX;
  for (const e of csv) {
    let lu: Awaited<ReturnType<typeof lireEnFlux>>;
    try {
      lu = await lireEnFlux(e, restant);
    } catch {
      return { refus: "Archive illisible." };
    }
    if (lu === null) return { refus: "Archive trop grosse une fois dézippée (2 Mo au plus)." };
    restant -= lu.octets;
    fichiers.push({ nom: e.name, texte: lu.texte });
  }
  return { fichiers };
}

interface FluxZip {
  on(e: "data", f: (m: Uint8Array) => void): FluxZip;
  on(e: "error", f: (err: Error) => void): FluxZip;
  on(e: "end", f: () => void): FluxZip;
  pause(): void;
  resume(): void;
}

/** Décompresse une entrée en comptant les octets RÉELS ; `null` dès que `budget` est dépassé (flux arrêté). */
function lireEnFlux(
  entree: JSZip.JSZipObject,
  budget: number,
): Promise<{ texte: string; octets: number } | null> {
  return new Promise((resolve, reject) => {
    const morceaux: Uint8Array[] = [];
    let octets = 0;
    let fini = false;
    // `internalStream` existe dans jszip mais pas dans ses types publics.
    const flux = (
      entree as unknown as {
        internalStream: (t: "uint8array") => FluxZip;
      }
    ).internalStream("uint8array");
    flux
      .on("data", (morceau: Uint8Array) => {
        if (fini) return;
        octets += morceau.length;
        if (octets > budget) {
          fini = true;
          flux.pause();
          resolve(null);
          return;
        }
        morceaux.push(morceau);
      })
      .on("error", (err: Error) => {
        if (fini) return;
        fini = true;
        reject(err);
      })
      .on("end", () => {
        if (fini) return;
        fini = true;
        const tout = new Uint8Array(octets);
        let pos = 0;
        for (const m of morceaux) {
          tout.set(m, pos);
          pos += m.length;
        }
        const texte = decoder(tout);
        if (texte === null) reject(new Error("encodage"));
        else resolve({ texte, octets });
      })
      .resume();
  });
}
