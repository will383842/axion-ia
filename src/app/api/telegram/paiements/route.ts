/**
 * Webhook Telegram du bot DÉDIÉ aux paiements d'apporteurs (plan PLAN-PAIEMENTS-TELEGRAM, fiche F4).
 *
 * ⛔ Aucun argent ne part d'ici : le bouton « Payé » enregistre « Virement fait » après un virement fait
 * à la main (`marquerVerse`, via `paiement-telegram/payer.ts`).
 *
 * Ordre STRICT des contrôles (chacun refuse avant le suivant) :
 *  1. secret `X-Telegram-Bot-Api-Secret-Token`, temps constant → sinon 401 ;
 *  2. interrupteur `APPORTEUR_PAIEMENT_TELEGRAM_BOUTON_ENABLED === "true"` → sinon 200 sans rien ;
 *  3. `update_id` dédupliqué (Redis SET NX 24 h) ;
 *  4. seulement un clic de bouton ou une réponse à un message, dans le salon attendu ;
 *     (une réponse à une demande des 4 caractères est SUPPRIMÉE dès ici, avant les contrôles 5 et 6) ;
 *  5. identifiant Telegram présent dans `APPORTEUR_PAIEMENT_TELEGRAM_ADMINS` (juste après, avant le contrôle 6 :
 *     un message libre ou une réponse à un autre message du bot pendant une saisie en attente est supprimé) ;
 *  6. administrateur actif, habilité `facturer`.
 * Toute erreur → 200 neutre (un 500 ferait rejouer Telegram) + Sentry SANS donnée personnelle.
 */

import * as Sentry from "@sentry/nextjs";
import type { NextRequest } from "next/server";

import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import {
  jetonDeSaisie,
  lireJeton,
  saisieEnAttentePour,
} from "@/features/apporteurs-reseau/paiement-telegram/jetons";
import { traiterClic, traiterReponse } from "@/features/apporteurs-reseau/paiement-telegram/payer";
import {
  extraireEvenement,
  lireAdmins,
  secretValide,
} from "@/features/apporteurs-reseau/paiement-telegram/webhook";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { peutEngager } from "@/server/auth/habilitations";
import { envoyerAvecBoutons } from "@/server/notifications/channels/telegram-interactif";
import { supprimerMessage } from "@/server/notifications/channels/telegram-reponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TTL_UPDATE_SEC = 24 * 60 * 60;

const neutre = () => new Response(null, { status: 200 });

const CONSIGNE = "Réponds au message de demande (glisser pour répondre)";

/** Consigne neutre après la suppression d'un message libre : jamais le texte reçu. Ne lève jamais. */
async function rappelerLaConsigne(): Promise<void> {
  try {
    await envoyerAvecBoutons({ texte: CONSIGNE });
  } catch {
    // best effort
  }
}

/** Supprime le message ; s'il reste lisible dans le salon, demande de le supprimer à la main, sinon consigne. */
async function refuserLeMessage(messageId: number): Promise<void> {
  let supprime = false;
  try {
    supprime = (await supprimerMessage(messageId)).ok;
  } catch {
    supprime = false; // supprimerMessage ne lève pas ; garde-fou
  }
  if (supprime) {
    await rappelerLaConsigne();
    return;
  }
  try {
    await envoyerAvecBoutons({
      texte: "Supprime ton message : il peut contenir les 4 caractères du compte.",
    });
  } catch {
    // best effort
  }
}

/** Une saisie des 4 caractères attend-elle cette personne ? Base en panne : on suppose que oui (prudence). */
async function saisieAttend(fromId: string): Promise<boolean> {
  try {
    return await saisieEnAttentePour(fromId, new Date());
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "telegram-paiements-saisie"));
    return true;
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  // 1. Secret, en temps constant.
  if (
    !secretValide(
      req.headers.get("x-telegram-bot-api-secret-token"),
      process.env.TELEGRAM_PAIEMENTS_WEBHOOK_SECRET,
    )
  ) {
    return new Response("unauthorized", { status: 401 });
  }
  // Message à refuser si la suppression a échoué et que le traitement s'arrête en erreur.
  let aRefuser: number | null = null;
  // 2. Interrupteur.
  if (process.env.APPORTEUR_PAIEMENT_TELEGRAM_BOUTON_ENABLED !== "true") return neutre();

  try {
    const evt = extraireEvenement(await req.json().catch(() => null));
    if (!evt) return neutre();

    // 3. Déduplication. Redis en panne : on continue, l'idempotence est en base (jetons à usage unique).
    try {
      const r = await redis.set(
        `telegram-paiements:update:${evt.updateId}`,
        "1",
        "EX",
        TTL_UPDATE_SEC,
        "NX",
      );
      if (r !== "OK") return neutre();
    } catch (err) {
      Sentry.captureException(erreurNeutre(err, "telegram-paiements-dedup"));
    }

    // 4. Le bon salon.
    const salon = process.env.TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS?.trim();
    if (!salon || evt.chatId !== salon) return neutre();

    // Réponse à une demande des 4 caractères : supprimée tout de suite, quel que soit l'auteur et son droit.
    let dejaSupprime: boolean | undefined;
    let autreReponse = false;
    if (evt.type === "reponse") {
      let jeton: Awaited<ReturnType<typeof lireJeton>> = null;
      let lectureEnPanne = false;
      try {
        jeton = await lireJeton(jetonDeSaisie(evt.chatId, evt.repondAMessageId));
      } catch (err) {
        // Lecture impossible : on ne sait pas si c'est la demande des 4 caractères, on supprime par prudence.
        lectureEnPanne = true;
        Sentry.captureException(erreurNeutre(err, "telegram-paiements-jeton"));
      }
      if (lectureEnPanne || jeton?.action === "fin4") {
        dejaSupprime = (await supprimerMessage(evt.messageId)).ok;
        if (!dejaSupprime) aRefuser = evt.messageId;
      } else {
        autreReponse = true;
      }
    }

    // 5. Liste blanche des identifiants Telegram.
    const adminId = lireAdmins(process.env.APPORTEUR_PAIEMENT_TELEGRAM_ADMINS).get(evt.fromId);
    if (!adminId) {
      aRefuser = null;
      if (dejaSupprime === false && evt.type === "reponse") await refuserLeMessage(evt.messageId);
      return neutre();
    }

    // Réponse à un AUTRE message du bot pendant une saisie en attente : elle pourrait porter les 4 caractères.
    if (autreReponse && evt.type === "reponse" && (await saisieAttend(evt.fromId))) {
      await refuserLeMessage(evt.messageId);
      return neutre();
    }

    // Message simple ou modifié pendant qu'une saisie des 4 caractères attend cette personne : supprimé et
    // refusé (il pourrait porter les caractères), AVANT le contrôle de l'administrateur. Texte jamais lu.
    if (evt.type === "message") {
      if (await saisieAttend(evt.fromId)) await refuserLeMessage(evt.messageId);
      return neutre();
    }

    // 6. Administrateur actif et habilité.
    const admin = await prisma.adminUser.findUnique({
      where: { id: adminId },
      select: { status: true, role: true, name: true },
    });
    if (!admin || admin.status !== "active" || !peutEngager(admin.role, "facturer")) {
      aRefuser = null;
      if (dejaSupprime === false && evt.type === "reponse") await refuserLeMessage(evt.messageId);
      return neutre();
    }

    const ctx = {
      fromId: evt.fromId,
      adminId,
      prenom: admin.name.trim().split(/\s+/)[0] ?? "",
      now: new Date(),
    };
    if (evt.type === "clic") {
      await traiterClic({ clicId: evt.clicId, data: evt.data, messageId: evt.messageId }, ctx);
    } else {
      await traiterReponse(
        {
          messageId: evt.messageId,
          repondAMessageId: evt.repondAMessageId,
          texte: evt.texte,
          chatId: evt.chatId,
          ...(dejaSupprime !== undefined ? { dejaSupprime } : {}),
        },
        ctx,
      );
    }
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "telegram-paiements"), {
      tags: { route: "telegram-paiements" },
    });
    // Le message des 4 caractères n'a pas pu être supprimé et le traitement s'est arrêté (base en panne…).
    if (aRefuser !== null) await refuserLeMessage(aRefuser);
  }
  return neutre();
}
