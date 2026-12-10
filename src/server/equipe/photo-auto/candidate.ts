import "server-only";
// Photo candidate : contrôles locaux, EN MÉMOIRE seulement (A0-01, PLAN § 3). N'écrit RIEN, ni dans le
// dossier public ni dans le privé : la candidate n'existe pour personne tant que l'examen n'a pas dit « ok ».
import { createHash } from "node:crypto";
import sharp, { type Metadata } from "sharp";

import {
  SEUIL_NETTETE,
  mesurerNettete,
  reencoderSansMetadonnees,
  traiterPhoto,
  type PhotoTraitee,
} from "../photo-collaborateur";
import { nomDisque } from "../photo-variantes";

export type Candidate =
  | { ok: false; erreur: string }
  | {
      ok: true;
      format: "jpeg" | "png" | "webp";
      /** Original ré-encodé SANS métadonnées (GPS, EXIF) : c'est lui qui sera gardé en privé. */
      original: Buffer;
      /** Variante 640 WebP sans logo : l'image envoyée à l'examen. */
      p640: Buffer;
      empreinte: string;
      largeur: number;
      hauteur: number;
      octets: number;
      nettete: number;
      /** Netteté sous le seuil : refus local `floue`, sans appel au modèle. */
      flou: boolean;
      /** Les 14 fichiers publics, prêts à écrire APRÈS un « ok ». */
      traitee: PhotoTraitee;
    };

export async function preparerCandidate(octets: Buffer): Promise<Candidate> {
  const traitee = await traiterPhoto(octets);
  if (!traitee.ok) return { ok: false, erreur: traitee.erreur };
  const original = await reencoderSansMetadonnees(octets, traitee.format);
  if (!original) return { ok: false, erreur: "Image illisible ou trop lourde à décoder." };
  const p640 = traitee.variantes.find(
    (v) => v.nom("x".repeat(32)) === nomDisque("x".repeat(32), 640, "webp", false),
  );
  if (!p640) return { ok: false, erreur: "Image illisible ou trop lourde à décoder." };
  let nettete: number;
  let meta: Metadata;
  try {
    nettete = await mesurerNettete(octets);
    meta = await sharp(original).metadata();
  } catch {
    return { ok: false, erreur: "Image illisible ou trop lourde à décoder." };
  }
  return {
    ok: true,
    format: traitee.format,
    original,
    p640: p640.octets,
    empreinte: createHash("sha256").update(original).digest("hex"),
    largeur: meta.width ?? 0,
    hauteur: meta.height ?? 0,
    octets: original.length,
    nettete,
    flou: nettete < SEUIL_NETTETE,
    traitee,
  };
}
