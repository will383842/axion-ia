/**
 * « Ma liste » (lot 10-D4, V4-08) : les entreprises qu'un apporteur garde pour lui, saisies librement
 * (nom, ville, note). Table `apporteur_liste`, jamais lue par la console ni envoyée au CRM.
 *
 * Toutes les fonctions prennent l'identifiant de l'apporteur DÉJÀ authentifié par son lien : chaque
 * lecture et chaque écriture filtre dessus, une ligne d'un autre n'est ni lue ni modifiée.
 *
 * Ne déclare rien, ne réserve rien, n'alimente aucun compteur, seuil ni challenge. Aucune suppression :
 * « Retirer » date la ligne et vide la note. La note est chiffrée.
 *
 * Carnet (lot 10-D2, pas encore écrit) : `interlocuteur_id` devra être obligatoire sur chaque transmission
 * écrite, sinon l'effacement d'une personne ne la retrouve pas ; les empreintes de téléphone se calculent
 * par `empreinteTelephone` et nulle part ailleurs.
 */

import { createHmac } from "node:crypto";

import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { secretEmpreinte } from "@/lib/security/empreinte-secret";

/**
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CARNET_ENABLED` vaut exactement "true". Lu à chaque
 * appel, côté serveur seulement.
 */
export function carnetActif(): boolean {
  return process.env.APPORTEUR_CARNET_ENABLED === "true";
}

export const LONGUEUR_NOM = 200;
export const LONGUEUR_VILLE = 100;
export const LONGUEUR_NOTE = 500;

export interface LigneMaListe {
  readonly id: string;
  readonly denomination: string;
  readonly ville: string | null;
  readonly note: string | null;
}

const FORME_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Texte saisi : espaces repliés, caractères de contrôle retirés, borné. Vide = `null`. */
function propre(v: string, max: number): string | null {
  const t = v
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
  return t.length > 0 ? t : null;
}

/** La note garde ses retours à la ligne. */
function noteChiffree(v: string): string | null {
  const t = v
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, LONGUEUR_NOTE)
    .trim();
  return t.length > 0 ? encryptPii(t) : null;
}

/** Les lignes actives de CET apporteur, dans l'ordre d'ajout. Lève si la lecture échoue. */
export async function lireMaListe(apporteurId: string): Promise<LigneMaListe[]> {
  const lignes = await prisma.apporteurListe.findMany({
    where: { apporteurId, retireeLe: null, effaceLe: null },
    orderBy: [{ creeLe: "asc" }, { id: "asc" }],
    select: { id: true, denomination: true, ville: true, note: true },
  });
  return lignes.map((l) => ({
    id: l.id,
    denomination: l.denomination ?? "",
    ville: l.ville,
    note: decryptPii(l.note),
  }));
}

/** `false` : aucun nom, rien n'est écrit. */
export async function ajouterALaListe(
  apporteurId: string,
  saisie: { nom: string; ville: string; note: string },
): Promise<boolean> {
  const denomination = propre(saisie.nom, LONGUEUR_NOM);
  if (!denomination) return false;
  await prisma.apporteurListe.create({
    data: {
      apporteurId,
      denomination,
      ville: propre(saisie.ville, LONGUEUR_VILLE),
      note: noteChiffree(saisie.note),
    },
    select: { id: true },
  });
  return true;
}

/** `false` : la ligne n'est pas à cet apporteur, ou elle est retirée. */
export async function modifierNote(
  apporteurId: string,
  ligneId: string,
  note: string,
): Promise<boolean> {
  if (!FORME_UUID.test(ligneId)) return false;
  const r = await prisma.apporteurListe.updateMany({
    where: { id: ligneId, apporteurId, retireeLe: null, effaceLe: null },
    data: { note: noteChiffree(note) },
  });
  return r.count === 1;
}

/** La ligne reste, datée ; sa note est vidée dans la même écriture. */
export async function retirerDeLaListe(apporteurId: string, ligneId: string): Promise<boolean> {
  if (!FORME_UUID.test(ligneId)) return false;
  const r = await prisma.apporteurListe.updateMany({
    where: { id: ligneId, apporteurId, retireeLe: null, effaceLe: null },
    data: { note: null, retireeLe: new Date() },
  });
  return r.count === 1;
}

/**
 * Normalisation du téléphone, FIXÉE avant la première écriture de `phone_hash` : format international
 * `+<indicatif><numéro>`. Un numéro à 10 chiffres qui commence par 0 est un numéro français (+33) ;
 * `00…` vaut `+…` ; le `(0)` écrit après l'indicatif est retiré. Tout autre texte : `null`.
 */
export function normaliserTelephone(saisie: string): string | null {
  let t = saisie.replace(/\(0\)/g, "").replace(/[\s.\-/()]+/g, "");
  if (t.startsWith("00")) t = `+${t.slice(2)}`;
  else if (/^0\d{9}$/.test(t)) t = `+33${t.slice(1)}`;
  // « +33 06… » : le 0 national répété après l'indicatif français.
  t = t.replace(/^\+330(?=\d{9}$)/, "+33");
  return /^\+\d{8,15}$/.test(t) ? t : null;
}

/** Empreinte HMAC-SHA-256 (64 caractères hexadécimaux), clé des empreintes, domaine séparé des e-mails. */
export function empreinteTelephone(saisie: string): string | null {
  const numero = normaliserTelephone(saisie);
  if (!numero) return null;
  const cle = secretEmpreinte();
  if (!cle && process.env.NODE_ENV === "production") {
    throw new Error("empreinte de téléphone : aucun secret d'empreinte");
  }
  return createHmac("sha256", cle ?? "axion-ia-dev-only-do-not-use-in-prod")
    .update(`apporteur-liste-telephone-v1:${numero}`)
    .digest("hex");
}
