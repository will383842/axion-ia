/**
 * Rebond DUR sans envoi rattaché — l'adresse doit être bloquée quand même.
 *
 * `verdictAvantEnvoi` retient une adresse qui porte une ligne `EmailLog` « bounced / hard ». Le
 * webhook n'écrivait cette ligne qu'en MODIFIANT un envoi du journal retrouvé par adresse et
 * fenêtre de 72 h. Pas d'envoi retrouvé (adresse saisie ailleurs que dans un envoi, journal
 * purgé, rebond tardif) : aucune ligne, donc aucun blocage — et les rappels J-1 / H-1 partaient
 * vers une adresse déjà morte.
 *
 * On consigne donc une ligne de journal dédiée, sans migration : même table, même lecture.
 */
import { prisma } from "@/lib/prisma";

/**
 * Date du rebond dur de cette adresse, ou `null` (aucun rebond, ou base muette : repli OUVERT,
 * comme `verdictAvantEnvoi` — une panne de lecture ne doit pas geler tous les envois).
 *
 * Sert le DÉPART du worker : un rappel posé des jours à l'avance (J-1, H-1) dort en file ; un
 * rebond dur arrivé entre-temps ne se lit qu'ici.
 */
export async function rebondDurDepuis(adresse: string): Promise<Date | null> {
  const a = adresse.trim();
  if (a === "" || process.env["DATABASE_URL"]?.includes("stub.invalid") === true) return null;
  try {
    const ligne = await prisma.emailLog.findFirst({
      where: { recipient: a, status: "bounced", bounceType: "hard", bouncedAt: { not: null } },
      orderBy: { bouncedAt: "desc" },
      select: { bouncedAt: true },
    });
    return ligne?.bouncedAt ?? null;
  } catch {
    return null;
  }
}

/** Gabarit factice de la ligne consignée : visible dans « E-mails envoyés », jamais rendu ni envoyé. */
export const GABARIT_REBOND_CONSIGNE = "rebond-consigne";

/**
 * Pose, si elle manque, la ligne qui bloque l'adresse. Idempotent (ZeptoMail retente un webhook).
 * Rend `true` si l'adresse est bloquée à l'issue de l'appel. Peut lever : l'appelant a son filet.
 */
export async function consignerRebondDur(input: {
  readonly destinataire: string;
  readonly motif: string | null;
  readonly survenuLe: Date;
}): Promise<boolean> {
  const deja = await prisma.emailLog.findFirst({
    where: { recipient: input.destinataire, status: "bounced", bounceType: "hard" },
    select: { id: true },
  });
  if (deja !== null) return true;
  await prisma.emailLog.create({
    data: {
      template: GABARIT_REBOND_CONSIGNE,
      recipient: input.destinataire,
      status: "bounced",
      bounceType: "hard",
      bounceReason: input.motif,
      bouncedAt: input.survenuLe,
    },
  });
  return true;
}

/**
 * Parmi ces adresses, lesquelles sont en erreur définitive (rebond dur) ? Lecture seule, pour
 * l'affichage « adresse en erreur ». Une panne de lecture rend un ensemble vide : l'écran s'affiche
 * sans la pastille plutôt que de tomber.
 */
export async function adressesEnRebondDur(
  adresses: ReadonlyArray<string | null | undefined>,
): Promise<ReadonlySet<string>> {
  const liste = [
    ...new Set(adresses.flatMap((a) => (a && a.trim() !== "" ? [a.trim().toLowerCase()] : []))),
  ];
  if (liste.length === 0) return new Set();
  try {
    const lignes = await prisma.emailLog.findMany({
      where: { recipient: { in: liste }, status: "bounced", bounceType: "hard" },
      select: { recipient: true },
      distinct: ["recipient"],
    });
    return new Set(lignes.map((l) => l.recipient.toLowerCase()));
  } catch {
    return new Set();
  }
}
