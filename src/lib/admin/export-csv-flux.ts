/**
 * Export CSV en flux, par lots de 500 — IMP-07.
 *
 * Ne charge jamais tout en mémoire : chaque lot est lu à la suite du
 * précédent (position `(cle, id)`), écrit, puis oublié. L'échappement (guillemets,
 * séparateur `;`, injection de formule `= + - @`) est celui de `src/lib/csv.ts`,
 * appliqué à CHAQUE cellule, en-têtes compris.
 *
 * Utilisé par l'export de la liste des apporteurs (console V10).
 */
import { csvEscape } from "@/lib/csv";
import { comparerPositions, type PositionCurseur } from "./liste-curseur";

export const TAILLE_LOT_CSV = 500;

export interface ColonneCsv<T> {
  entete: string;
  valeur: (ligne: T) => unknown;
}

export interface OptionsFluxCsv<T> {
  colonnes: readonly ColonneCsv<T>[];
  /** Lit au plus `taille` lignes triées strictement après `apres`. */
  lireLot: (apres: PositionCurseur | null, taille: number) => Promise<readonly T[]>;
  position: (ligne: T) => PositionCurseur;
  /** Préfixe UTF-8 pour Excel. Vrai par défaut. */
  bom?: boolean;
}

const FIN_DE_LIGNE = "\r\n";

function ligneCsv(cellules: readonly unknown[]): string {
  return cellules.map(csvEscape).join(";") + FIN_DE_LIGNE;
}

/** Rend le CSV morceau par morceau : en-tête, puis un morceau par lot. */
export async function* fluxCsv<T>(options: OptionsFluxCsv<T>): AsyncGenerator<string> {
  const { colonnes, lireLot, position } = options;
  yield (options.bom === false ? "" : "﻿") + ligneCsv(colonnes.map((c) => c.entete));

  let apres: PositionCurseur | null = null;
  for (;;) {
    const lot = await lireLot(apres, TAILLE_LOT_CSV);
    if (lot.length > TAILLE_LOT_CSV) {
      throw new RangeError("La source a rendu plus de lignes que la taille de lot");
    }
    if (lot.length === 0) return;
    yield lot.map((l) => ligneCsv(colonnes.map((c) => c.valeur(l)))).join("");
    if (lot.length < TAILLE_LOT_CSV) return;
    const derniere = position(lot[lot.length - 1] as T);
    // Garde de progression : une source qui ignore `apres` rendrait le même
    // lot sans fin (flux infini). L'égalité ne dépend d'aucune collation.
    if (apres !== null && comparerPositions(derniere, apres) === 0) {
      throw new RangeError("La source n'avance pas : même position que le lot précédent");
    }
    apres = derniere;
  }
}

/** Adaptateur pour une `Response` : flux d'octets, tiré à la demande. */
export function fluxCsvEnStream<T>(options: OptionsFluxCsv<T>): ReadableStream<Uint8Array> {
  const it = fluxCsv(options);
  const encodeur = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async pull(controle) {
      try {
        const { done, value } = await it.next();
        if (done) controle.close();
        else controle.enqueue(encodeur.encode(value));
      } catch (e) {
        controle.error(e);
      }
    },
    async cancel() {
      await it.return(undefined);
    },
  });
}
