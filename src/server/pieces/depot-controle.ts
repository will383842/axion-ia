/**
 * Le DÉPÔT CONTRÔLÉ d'une pièce — module commun (FAC-6, extrait de `deposerPiece` des
 * apporteurs).
 *
 * Une seule séquence, dans cet ordre, pour toute pièce déposée par une personne (dossier
 * apporteur aujourd'hui ; dossier formateur, « Mon dossier », dépôt de facture demain) :
 *   1. format (PDF, PNG, JPG) par l'extension ET les premiers octets ;
 *   2. taille (10 Mo au plus, jamais vide) ;
 *   3. antivirus, 60 s au plus : infecté = refusé. Antivirus muet ou en erreur = refusé, SAUF si
 *      l'appelant demande `accepterSiMuet` (dépôt d'une personne extérieure) : la pièce est rendue
 *      marquée `aControler`, et l'appelant pose la marque (`server/securite/fichiers-a-controler.ts`).
 *      L'alerte « antivirus muet » part au plus une fois par quart d'heure ;
 *   4. empreinte SHA-256 du CLAIR.
 * L'appelant garde SA transaction (tables, remplacement, purge) et chiffre au repos les
 * octets qu'il écrit (enveloppe binaire « AXB1 » de `pii-crypto`, `chiffrerPieceAuRepos`
 * ci-dessous — lève sans clé, jamais de repli en clair) : ce module n'écrit rien.
 *
 * Sans `server-only` : sûr pour le worker.
 */

import { createHash } from "node:crypto";

import { formatDepuisNom, signatureConforme } from "@/features/dossier-client/documents/formats";
import { chiffrerOctetsPii } from "@/lib/pii-crypto";
import { analyserOctets, type VerdictAntivirus } from "@/server/careers/clamav";
import { detecterType, nomCoherent, normaliserPiece } from "@/server/pieces/photo-mobile";

/** Taille maximale d'une pièce déposée (10 Mo : une photo de téléphone y tient). */
export const TAILLE_MAX_PIECE = 10 * 1024 * 1024;

/** Taille maximale d'une pièce déposée depuis un téléphone (lot 39) : photos 48 Mpx comprises. */
export const TAILLE_MAX_PIECE_MOBILE = 25 * 1024 * 1024;

const FORMATS_PIECE = new Set(["pdf", "png", "jpg"]);

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
};

/** Les messages de refus, au caractère près (ils s'affichent tels quels à la personne). */
export const MESSAGES_DEPOT = {
  format: "Format accepté : PDF, ou photo (JPG, PNG).",
  taille: "Le fichier doit faire moins de 10 Mo.",
  infecte: "Ce fichier a été refusé par notre antivirus. Envoyez-en un autre.",
  /** Dépôt « téléphone » (lot 39) : photos HEIC/WebP comprises, 25 Mo. */
  formatMobile: "Ce type de fichier n'est pas accepté. Envoyez une photo ou un PDF.",
  tailleMobile:
    "Ce fichier est trop lourd (25 Mo au maximum). Reprenez la photo ou envoyez un PDF plus léger.",
  vide: "Le fichier est vide. Reprenez la photo ou choisissez un autre fichier.",
  photoIllisible: "Cette photo n'a pas pu être lue. Reprenez-la, ou envoyez-la en PDF.",
  photoTropGrande:
    "Cette photo est trop grande à l'écran (trop de pixels). Reprenez-la en qualité normale.",
  antivirusMuet: "Le contrôle du fichier n'a pas pu se faire. Réessayez dans un instant.",
} as const;

export interface PieceControlee {
  readonly ok: true;
  readonly typeMime: string;
  readonly taille: number;
  /** Empreinte du CLAIR. */
  readonly sha256: string;
  /** Les octets À ENREGISTRER : l'original, ou la photo convertie en JPEG (mode mobile). */
  readonly octets: Uint8Array;
  /** Le nom à garder, avec l'extension du fichier réellement enregistré. */
  readonly nomFichier: string;
  /** Antivirus muet, pièce acceptée : à marquer « à contrôler » avec elle. */
  readonly aControler?: true;
}

export type ResultatControle = PieceControlee | { readonly ok: false; readonly message: string };

const FENETRE_ALERTE_ANTIVIRUS_MS = 15 * 60 * 1000;

/**
 * Une alerte « antivirus muet » au plus par quart d'heure (garde en mémoire), sans donnée
 * personnelle. Chaque monde fabrique la sienne avec son canal d'alerte.
 */
export function alerteAntivirusLimitee(signaler: () => void): {
  alerter: (maintenant?: number) => boolean;
  reinitialiser: () => void;
} {
  let derniere = 0;
  return {
    alerter(maintenant = Date.now()) {
      if (maintenant - derniere < FENETRE_ALERTE_ANTIVIRUS_MS) return false;
      derniere = maintenant;
      signaler();
      return true;
    },
    reinitialiser() {
      derniere = 0;
    },
  };
}

export async function controlerPiece(
  nomFichier: string,
  octets: Uint8Array,
  options: {
    readonly alerterAntivirusIndisponible: () => unknown;
    /** Dépôt depuis un téléphone : HEIC/HEIF/WebP acceptés et convertis, 25 Mo (lot 39). */
    readonly photosMobile?: boolean;
    /** Antivirus muet : accepter la pièce, marquée `aControler`, au lieu de la refuser. */
    readonly accepterSiMuet?: boolean;
  },
): Promise<ResultatControle> {
  if (options.photosMobile) return controlerPieceMobile(nomFichier, octets, options);
  const format = formatDepuisNom(nomFichier);
  if (!format || !FORMATS_PIECE.has(format) || !signatureConforme(format, octets)) {
    return { ok: false, message: MESSAGES_DEPOT.format };
  }
  if (octets.length === 0 || octets.length > TAILLE_MAX_PIECE) {
    return { ok: false, message: MESSAGES_DEPOT.taille };
  }
  let verdict: VerdictAntivirus;
  try {
    verdict = await analyserOctets(octets, 60_000, "pièce de dossier");
  } catch {
    verdict = { issue: "indisponible", raison: "erreur" };
  }
  if (verdict.issue === "infecte") return { ok: false, message: MESSAGES_DEPOT.infecte };
  const muet = verdict.issue !== "sain";
  if (muet) {
    options.alerterAntivirusIndisponible();
    if (!options.accepterSiMuet) return { ok: false, message: MESSAGES_DEPOT.antivirusMuet };
  }
  return {
    ok: true,
    ...(muet ? { aControler: true as const } : {}),
    typeMime: MIME[format] ?? "application/octet-stream",
    taille: octets.length,
    sha256: createHash("sha256").update(octets).digest("hex"),
    octets,
    nomFichier,
  };
}

/** Un nom sans chemin ni caractère de contrôle, 120 caractères au plus, extension imposée. */
function nomAvecExtension(nom: string, extension: string): string {
  const base = (nom.split(/[\\/]/).pop() ?? "")
    .replace(/\.[A-Za-z0-9]{1,10}$/, "")
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
    .trim()
    .slice(0, 120);
  return `${base || "piece"}.${extension}`;
}

async function controlerPieceMobile(
  nomFichier: string,
  octets: Uint8Array,
  options: {
    readonly alerterAntivirusIndisponible: () => unknown;
    readonly accepterSiMuet?: boolean;
  },
): Promise<ResultatControle> {
  // 1. la taille, AVANT toute conversion
  if (octets.length === 0) return { ok: false, message: MESSAGES_DEPOT.vide };
  if (octets.length > TAILLE_MAX_PIECE_MOBILE) {
    return { ok: false, message: MESSAGES_DEPOT.tailleMobile };
  }
  // 2. le type par les octets, cohérent avec l'extension annoncée
  const type = detecterType(octets);
  if (!type || !nomCoherent(nomFichier, type)) {
    return { ok: false, message: MESSAGES_DEPOT.formatMobile };
  }
  // 3. antivirus sur l'original
  let verdict: VerdictAntivirus;
  try {
    verdict = await analyserOctets(octets, 60_000, "pièce de dossier");
  } catch {
    verdict = { issue: "indisponible", raison: "erreur" };
  }
  if (verdict.issue === "infecte") return { ok: false, message: MESSAGES_DEPOT.infecte };
  const muet = verdict.issue !== "sain";
  if (muet) {
    options.alerterAntivirusIndisponible();
    if (!options.accepterSiMuet) return { ok: false, message: MESSAGES_DEPOT.antivirusMuet };
  }
  // 4. conversion / nettoyage
  const n = await normaliserPiece(type, octets);
  if (!n.ok) {
    return {
      ok: false,
      message:
        n.motif === "trop-grande" ? MESSAGES_DEPOT.photoTropGrande : MESSAGES_DEPOT.photoIllisible,
    };
  }
  return {
    ok: true,
    ...(muet ? { aControler: true as const } : {}),
    typeMime: n.typeMime,
    taille: n.octets.length,
    sha256: createHash("sha256").update(n.octets).digest("hex"),
    octets: n.octets,
    nomFichier: nomAvecExtension(nomFichier, n.extension),
  };
}

/** Les octets à écrire en base : chiffrés au repos (« AXB1 »). Lève si la clé manque. */
export function chiffrerPieceAuRepos(clair: Uint8Array): Buffer {
  return chiffrerOctetsPii(Buffer.from(clair));
}
