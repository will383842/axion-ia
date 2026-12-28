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
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { CLE_MOTIF, enObjet, MOTIF_BLOCAGE_LEVE } from "@/lib/alertes/motif-fermeture";
import { cibleIdAlerteDepuisEmpreinte } from "@/server/rgpd/constantes";
import { sauterSiAbsente } from "@/server/qualiopi/alertes/fermer-avec-motif";
import {
  BOUNCE_TYPE_LEVE,
  estAdresseDuDomaineDEnvoi,
  motifDitAdresseInexistante,
} from "./domaine-d-envoi";
import { lireRebondDur } from "./verdict-envoi";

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
    const rebond = await lireRebondDur(a);
    // Même lecture que l'enfilage : une ligne « hard » sans date retient aussi (date inconnue → maintenant).
    return rebond === null ? null : (rebond.depuis ?? new Date());
  } catch {
    return null;
  }
}

/** Gabarit factice de la ligne consignée : visible dans « E-mails envoyés », jamais rendu ni envoyé. */
export const GABARIT_REBOND_CONSIGNE = "rebond-consigne";

/**
 * Pose, si elle manque, la ligne qui bloque l'adresse. Idempotent (ZeptoMail retente un webhook).
 * Rend `true` si l'adresse est bloquée à l'issue de l'appel (`false` : rien consigné). Peut lever : l'appelant a son filet.
 */
export async function consignerRebondDur(input: {
  readonly destinataire: string;
  readonly motif: string | null;
  readonly survenuLe: Date;
  /**
   * L'adresse est DÉJÀ bloquée par ailleurs (e-mail écrit à la main) : la ligne est posée quel que
   * soit le motif, pour que le blocage se voie et se lève depuis « E-mails envoyés ».
   */
  readonly dejaBloquee?: boolean;
}): Promise<boolean> {
  // Jamais pour le domaine d'envoi (alerte seule), ni sans motif « adresse ou domaine inexistant ».
  if (estAdresseDuDomaineDEnvoi(input.destinataire)) return false;
  if (input.dejaBloquee !== true && !motifDitAdresseInexistante(input.motif)) return false;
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
  const liste2 = liste.filter((a) => !estAdresseDuDomaineDEnvoi(a));
  if (liste2.length === 0) return new Set();
  try {
    const lignes = await prisma.emailLog.findMany({
      where: { recipient: { in: liste2 }, status: "bounced", bounceType: "hard" },
      select: { recipient: true },
      distinct: ["recipient"],
    });
    const enErreur = new Set(lignes.map((l) => l.recipient.toLowerCase()));
    for (const a of await adressesEnRebondManuel(liste2)) enErreur.add(a);
    return enErreur;
  } catch {
    return new Set();
  }
}

/** Parmi ces adresses, celles dont un e-mail écrit à la main a rebondi (dur). Repli : aucune. */
async function adressesEnRebondManuel(adresses: ReadonlyArray<string>): Promise<string[]> {
  try {
    const parEmpreinte = new Map(adresses.map((a) => [hashEmailForLookup(a) ?? "", a]));
    const lignes = await prisma.emailManuel.findMany({
      where: {
        destinataireHash: { in: [...parEmpreinte.keys()] },
        statut: "rebondi",
        rebondType: "hard",
      },
      select: { destinataireHash: true },
      distinct: ["destinataireHash"],
    });
    return lignes.flatMap((l) => parEmpreinte.get(l.destinataireHash) ?? []);
  } catch {
    return [];
  }
}

/**
 * Lève le blocage d'une adresse : ses lignes « bounced / hard » passent à « hard_leve », avec la
 * trace de qui et quand dans `error`. Sans migration, sans suppression : l'historique reste.
 * Rend le nombre de lignes levées.
 */
export async function leverBlocageAdresse(input: {
  readonly adresse: string;
  readonly parUserId: string;
  readonly le?: Date;
}): Promise<number> {
  const adresse = input.adresse.trim();
  if (adresse === "") return 0;
  const le = (input.le ?? new Date()).toISOString();
  const r = await prisma.emailLog.updateMany({
    where: { recipient: adresse, status: "bounced", bounceType: "hard" },
    data: { bounceType: BOUNCE_TYPE_LEVE, error: `Blocage levé par ${input.parUserId} le ${le}` },
  });
  // Même levée sur les e-mails écrits à la main (`lireRebondDur` les lit aussi) : la ligne reste
  // `rebondi`, son type ne bloque plus.
  const empreinte = hashEmailForLookup(adresse);
  const manuels =
    empreinte === null
      ? { count: 0 }
      : await prisma.emailManuel.updateMany({
          where: { destinataireHash: empreinte, statut: "rebondi", rebondType: "hard" },
          data: { rebondType: "soft", motif: `Blocage levé par ${input.parUserId} le ${le}` },
        });
  const total = r.count + manuels.count;
  if (total > 0 && empreinte !== null) await fermerAlerteDeRebond(adresse, empreinte);
  return total;
}

/**
 * Blocage levé : l'alerte « cette personne ne recevra plus rien » n'est plus vraie. Le message est
 * daté, sinon un nouveau rebond au même motif passerait pour « déjà traité » (`creerOuDedup`).
 * L'alerte d'envoi RETENU (`email_retenu_rebond_dur`) reste : cet envoi-là est encore à refaire.
 */
async function fermerAlerteDeRebond(adresse: string, empreinte: string): Promise<void> {
  try {
    // Un nouveau rebond arrivé entre-temps garde l'alerte.
    if ((await lireRebondDur(adresse)) !== null) return;
    const ouvertes = await prisma.alerteSysteme.findMany({
      where: {
        code: "email_rebond_dur",
        resolue: false,
        cibleId: cibleIdAlerteDepuisEmpreinte(empreinte),
      },
      select: { id: true, message: true, metadata: true },
    });
    const maintenant = new Date();
    const quand = maintenant.toLocaleString("fr-FR", { timeZone: "Europe/Paris" });
    for (const a of ouvertes) {
      // `resolue: false` : une fermeture à la main au même instant garde sa date et son motif.
      await sauterSiAbsente(
        prisma.alerteSysteme.update({
          where: { id: a.id, resolue: false },
          data: {
            resolue: true,
            resolueAt: maintenant,
            message: `${a.message} Blocage levé le ${quand}.`,
            metadata: { ...enObjet(a.metadata), [CLE_MOTIF]: MOTIF_BLOCAGE_LEVE } as never,
          },
        }),
      );
    }
    // Les alertes déjà résolues à la main sont datées aussi : sinon un nouveau rebond au même motif
    // passerait pour « déjà traité ». Seul le texte change.
    const resolues = await prisma.alerteSysteme.findMany({
      where: {
        code: "email_rebond_dur",
        resolue: true,
        cibleId: cibleIdAlerteDepuisEmpreinte(empreinte),
        NOT: { message: { contains: "Blocage levé le" } },
      },
      select: { id: true, message: true },
    });
    for (const a of resolues) {
      await prisma.alerteSysteme.update({
        where: { id: a.id },
        data: { message: `${a.message} Blocage levé le ${quand}.` },
      });
    }
  } catch (e) {
    console.error(
      "[rebond-dur] fermeture de l'alerte impossible :",
      e instanceof Error ? e.name : "inconnue",
    );
  }
}
