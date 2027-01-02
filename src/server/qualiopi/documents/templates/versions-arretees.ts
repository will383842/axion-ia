/**
 * Versions de gabarit ARRÊTÉES par la direction, à part de la version émise par
 * défaut (chantier formateurs indépendants) : contrat-cadre v3 et v4 (lot L7a),
 * au-dessus d'elle ; lettre de mission d'une page v2 et v3 (lot S5), numérotées
 * sous la lettre longue émise par défaut (v4).
 *
 * ## Pourquoi un registre à part
 *
 * `GABARIT_VERSIONS` dit quelle version le chemin d'émission ACTUEL produit.
 * Le contrat-cadre v3 est arrêté, mais il ne doit rien changer à ce qui part
 * aujourd'hui : les organismes continuent de recevoir la v2 tant que le lot
 * d'émission n'est pas allumé. La v3 vit donc ici :
 *
 *  · elle est RENDABLE — l'exemplaire signé d'une pièce v3 se rejoue avec son
 *    propre composant (`exemplaire-signe.ts`), jamais avec la v2 ;
 *  · elle est ÉMETTABLE sur demande explicite de l'émetteur
 *    (`versionGabaritAEcrire`), et seulement parce qu'elle figure ici ;
 *  · une version qui n'est ni courante, ni archivée, ni arrêtée reste refusée.
 *
 * 🔴 Règle d'émission (plan, §5 « précautions ») : aucun contrat ni aucune
 * lettre d'un formateur indépendant sans version arrêtée. Le jour où une
 * version arrêtée devient la version par défaut, elle quitte ce registre pour
 * `GABARIT_VERSIONS`, et l'ancienne part dans `archives/`.
 */

import { gabaritArchive, type ComposantPiece } from "./archives";
import { ContratCadrePdf as ContratCadrePdfV3 } from "./archives/contrat-cadre.v3";
import { LettreMissionV2Pdf as LettreMissionPdfV2 } from "./archives/lettre-mission-v2.v2";
import { ContratCadrePdf } from "./contrat-cadre";
import { LettreMissionV2Pdf } from "./lettre-mission-v2";
import { GABARIT_VERSIONS, typeGabarit, type TypeGabaritSignable } from "./gabarit-versions";

export interface VersionArretee {
  /** Date d'arrêt par la direction (AAAA-MM-JJ). */
  readonly arreteeLe: string;
  /** Fichier source, relatif à `templates/`. */
  readonly fichier: string;
  readonly Composant: ComposantPiece;
  /**
   * Lot L7d — ce qui change pour le signataire, en une phrase courte, tel que l'e-mail
   * « nouvelle version » le cite. ABSENT tant que la direction ne l'a pas écrit : l'envoi
   * de la nouvelle version est alors refusé, rien n'est préparé ni envoyé.
   */
  readonly resumePourLeFormateur?: string;
}

/**
 * Numérotation, lettre de mission : 1 = archive, 2 et 3 = lettre d'une page (versions arrêtées),
 * 4 = lettre longue au nouveau dessin ; la prochaine lettre d'une page portera le numéro 5.
 */
export const VERSIONS_ARRETEES: Readonly<
  Partial<Record<TypeGabaritSignable, Readonly<Record<number, VersionArretee>>>>
> = {
  contrat_sous_traitance: {
    // v3 — figée mot pour mot (copie de l'ancien `contrat-cadre.tsx`) : les contrats
    // signés en v3 gardent leur texte.
    3: {
      arreteeLe: "2026-10-10",
      fichier: "archives/contrat-cadre.v3.tsx",
      Composant: ContratCadrePdfV3 as unknown as ComposantPiece,
    },
    // v4 — étape 3 du C4 : art. 18.2 (attestation URSSAF au seuil) et paiement
    // harmonisé avec la lettre v3. Sans `resumePourLeFormateur`, et c'est voulu
    // (décision du 14/10/2026) : aucun formateur n'a signé la v3, il n'y a personne à
    // qui envoyer une « nouvelle version » — la v4 est la première que l'on signe.
    4: {
      arreteeLe: "2026-10-14",
      fichier: "contrat-cadre.tsx",
      Composant: ContratCadrePdf as unknown as ComposantPiece,
    },
  },
  // Lot S5 — lettre de mission d'une page, conditions particulières du contrat-cadre.
  // La version émise par défaut est la v4 (ex-v1 au dessin accepté, REFONTE-525).
  lettre_mission: {
    // v2 — figée mot pour mot (copie de l'ancien `lettre-mission-v2.tsx`).
    2: {
      arreteeLe: "2026-10-10",
      fichier: "archives/lettre-mission-v2.v2.tsx",
      Composant: LettreMissionPdfV2 as unknown as ComposantPiece,
    },
    // v3 — étape 3 du C4 : la section 4 (paiement, feuilles, bilan, URSSAF).
    3: {
      arreteeLe: "2026-10-14",
      fichier: "lettre-mission-v2.tsx",
      Composant: LettreMissionV2Pdf as unknown as ComposantPiece,
    },
  },
};

/** Vrai si cette version de ce type de pièce a été arrêtée en avance. */
export function versionArretee(type: string, version: number): boolean {
  const gabarit = typeGabarit(type);
  if (gabarit === null) return false;
  return VERSIONS_ARRETEES[gabarit]?.[version] !== undefined;
}

/** Plus haute version arrêtée de ce type, ou `null` s'il n'y en a aucune. */
export function derniereVersionArretee(type: string): number | null {
  const gabarit = typeGabarit(type);
  if (gabarit === null) return null;
  const versions = Object.keys(VERSIONS_ARRETEES[gabarit] ?? {}).map(Number);
  return versions.length === 0 ? null : Math.max(...versions);
}

/** Composant d'une version arrêtée, ou `null`. */
export function composantVersionArretee(
  type: TypeGabaritSignable,
  version: number,
): ComposantPiece | null {
  return VERSIONS_ARRETEES[type]?.[version]?.Composant ?? null;
}

/**
 * Version à inscrire dans l'instantané d'une pièce qu'on émet.
 *
 * Sans demande, la version courante — comportement d'avant ce registre, à
 * l'identique. Une demande n'est acceptée que pour la version courante, une
 * version ARRÊTÉE ou une version ARCHIVÉE (réédition d'une pièce déjà émise) : sinon l'émission échoue, plutôt que de sceller une pièce
 * dont l'exemplaire signé ne pourrait pas être rejoué.
 */
export function versionGabaritAEcrire(
  type: string,
  demandee?: number,
  reeditionPieceEmise = false,
): number | null {
  const gabarit = typeGabarit(type);
  if (gabarit === null) return null;
  const courante = GABARIT_VERSIONS[gabarit];
  if (demandee === undefined || demandee === courante) return courante;
  if (versionArretee(type, demandee)) return demandee;
  // Duplicata ou régénération d'une pièce DÉJÀ ÉMISE (drapeau explicite, jamais par
  // défaut) : elle se rend avec la version de l'ORIGINAL, donc une version ARCHIVÉE.
  if (reeditionPieceEmise && demandee < courante && gabaritArchive(gabarit, demandee) !== null)
    return demandee;
  throw new Error(
    `[gabarit] La version ${String(demandee)} de « ${type} » n'est ni la version courante ` +
      `(${courante}) ni une version arrêtée : émission refusée.`,
  );
}

/**
 * Contrôle de cohérence entre l'élément rendu et la version inscrite.
 *
 * Rendre le composant d'une version arrêtée sans l'inscrire (ou l'inverse)
 * scellerait une pièce que l'exemplaire signé rejouerait avec un autre texte.
 * Lève une erreur dans les deux cas ; ne dit rien pour tout autre composant.
 */
export function verifierVersionDuComposant(
  type: string,
  composant: unknown,
  version: number | null,
): void {
  const gabarit = typeGabarit(type);
  if (gabarit === null) return;
  for (const [v, arretee] of Object.entries(VERSIONS_ARRETEES[gabarit] ?? {})) {
    const estCeComposant = composant === arretee.Composant;
    const estCetteVersion = version === Number(v);
    if (estCeComposant !== estCetteVersion) {
      throw new Error(
        `[gabarit] « ${type} » : le composant rendu et la version inscrite (${String(version)}) ` +
          `ne correspondent pas à la version arrêtée ${v} : émission refusée.`,
      );
    }
  }
}

/** Lot L7d — le résumé des changements de cette version arrêtée, ou `null`. */
export function resumeVersionArretee(type: TypeGabaritSignable, version: number): string | null {
  const r = VERSIONS_ARRETEES[type]?.[version]?.resumePourLeFormateur?.trim() ?? "";
  return r === "" ? null : r;
}
