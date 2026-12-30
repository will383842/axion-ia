"use server";

/**
 * « M'envoyer les cinq e-mails d'essai » (page des gabarits). Super-admin seulement.
 *
 * Aucune adresse ne vient du navigateur : elle vient du réglage serveur. Un lot par dix minutes,
 * trace au journal AVANT tout envoi, rien n'est écrit sur une fiche. Même file et même worker que les
 * vrais e-mails.
 */

import { randomUUID } from "node:crypto";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { estSuperAdmin } from "@/server/auth/habilitations";
import { journaliser } from "@/server/journal/journaliser";
import { enqueueEmail } from "@/server/queue/queues";

import {
  ENTITE_ESSAI,
  ESSAIS_APPORTEUR,
  adresseEssaiApporteur,
  chargeEssai,
} from "./essai-apporteur";
import { proprietaireDeLAdresse } from "./essai-apporteur-adresse";

export type EtatEssaiApporteur = { ok: true; message: string } | { ok: false; error: string };

const CLE_LOT = "essai-emails-apporteur:lot";
const DELAI_ENTRE_LOTS_SEC = 600;

const refus = (error: string): EtatEssaiApporteur => ({ ok: false, error });

export async function envoyerEssaisApporteurAction(
  _avant: EtatEssaiApporteur,
  fd: FormData,
): Promise<EtatEssaiApporteur> {
  const session = await auth();
  if (!session?.user?.id) return refus("Session expirée.");
  if (!estSuperAdmin((session.user as { role?: string }).role)) {
    return refus("Réservé à la direction (super-admin).");
  }
  if (fd.get("confirme") !== "oui") return refus("Cochez la confirmation avant d'envoyer.");

  const adresse = adresseEssaiApporteur();
  if (adresse === null) {
    return refus("L'adresse d'essai n'est pas réglée (une seule adresse) : rien ne part.");
  }

  let pris: boolean;
  try {
    const proprietaire = await proprietaireDeLAdresse(adresse);
    if (proprietaire !== null) {
      return refus(
        `L'adresse d'essai appartient à ${proprietaire} de la base : rien ne part. Réglez une adresse qui n'appartient à personne.`,
      );
    }
    pris = (await redis.set(CLE_LOT, "1", "EX", DELAI_ENTRE_LOTS_SEC, "NX")) === "OK";
  } catch {
    return refus("Vérification impossible : rien n'est parti. Réessayez plus tard.");
  }
  if (!pris) return refus("Un lot est déjà parti il y a moins de dix minutes.");

  const lot = randomUUID();
  try {
    await journaliser(
      prisma,
      {
        action: "apporteurs.essai_emails",
        targetType: ENTITE_ESSAI,
        targetId: lot,
        changes: { gabarits: ESSAIS_APPORTEUR.map((e) => e.gabarit) },
        session: { userId: session.user.id },
      },
      { exiger: true },
    );
  } catch {
    await redis.del(CLE_LOT).catch(() => undefined);
    return refus("Le journal n'a pas pu être écrit : rien n'est parti.");
  }

  const rates: string[] = [];
  let gardes = 0;
  for (const { gabarit, libelle } of ESSAIS_APPORTEUR) {
    try {
      const r = await enqueueEmail(gabarit, adresse, "fr", chargeEssai(gabarit), {
        jobId: `essai-apporteur-${lot}-${gabarit}`,
        entityType: ENTITE_ESSAI,
        entityId: lot,
      });
      if (r.garePourValidation === true) gardes += 1;
      else if (!r.enqueued) rates.push(libelle);
    } catch {
      rates.push(libelle);
    }
  }

  const total = ESSAIS_APPORTEUR.length;
  if (rates.length === total) {
    await redis.del(CLE_LOT).catch(() => undefined);
    return refus("Aucun e-mail n'a pu être mis en file.");
  }
  if (rates.length > 0) return refus(`Non partis : ${rates.join(", ")}. Les autres sont en file.`);
  if (gardes > 0) {
    return {
      ok: true,
      message: `${gardes} e-mail(s) attendent dans « E-mails à valider » ; les autres sont en file.`,
    };
  }
  return {
    ok: true,
    message: `${total} e-mails d'essai en file, objet « [ESSAI] ». Regardez la boîte de réception et les indésirables.`,
  };
}
