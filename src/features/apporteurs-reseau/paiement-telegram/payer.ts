/**
 * Bouton « Payé » de Telegram (plan PLAN-PAIEMENTS-TELEGRAM, fiche F4).
 *
 * ⛔ Le bouton n'envoie AUCUN argent : il enregistre « Virement fait » (`marquerVerse`) APRÈS un virement
 * fait à la main. Toutes les gardes de l'argent (gel, montant comparé au PDF, compte, versée, reprises,
 * e-mail) restent dans `marquerVerse` : ici on ne les recopie PAS, on les appelle.
 *
 * Contrat des boutons : `p:<jeton>` (annonce, F3, action « payer », 45 j), `o:<jeton>` (Oui, action
 * « confirmer », 5 min, lié à l'identifiant Telegram et au montant), `n:<jeton>` (Non, même jeton).
 * Étape des 4 caractères (interrupteur `APPORTEUR_CHANGEMENT_IBAN_ENABLED`) : jeton « fin4 », 5 min, lié
 * à l'identifiant Telegram et au message du bot qui la demande.
 *
 * ⛔ Les 4 caractères tapés : message supprimé tout de suite, jamais journalisés, jamais stockés, jamais
 * renvoyés dans un texte, jamais envoyés à Sentry (seule `marquerVerse` les reçoit, en mémoire).
 * Les fonctions de ce module lèvent en cas de panne (la route répond alors 200 neutre + Sentry).
 */

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";

import { adminPath } from "@/lib/admin-path";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import {
  editerMessage,
  envoyerAvecBoutons,
  repondreAuClic,
} from "@/server/notifications/channels/telegram-interactif";
import {
  envoyerMessageForceReply,
  supprimerMessage,
} from "@/server/notifications/channels/telegram-reponse";
import { lienConsole, prenomEtInitiale } from "@/server/notifications/personne";

import { lireVirementsAFaire, marquerVerse } from "../facturation";
import { changementIbanActif } from "../interrupteur-changement-iban";
import { erreurNeutre } from "../nom-erreur-neutre";
import { euros } from "../regles";
import { demandesQuiGelent, lireComptesVirement } from "../virement-compte";
import {
  creerJetonAction,
  creerJetonDeSaisie,
  jetonDeSaisie,
  jetonUtilisable,
  lireCallback,
  lireJeton,
  lireSuivi,
} from "./jetons";
import { consommerJeton, empreinteDuJeton, noterPaye } from "./suivi";

export const DUREE_CONFIRMATION_MS = 5 * 60 * 1000;
export const DUREE_SAISIE_MS = 5 * 60 * 1000;

export interface ContexteAdmin {
  readonly fromId: string;
  readonly adminId: string;
  /** Prénom de l'administrateur (premier mot de son nom). */
  readonly prenom: string;
  readonly now: Date;
}

const CHEMIN_CONSOLE = "apporteurs/commissions";

function texteConsole(motif: string): string {
  return `${motif}\nÀ faire dans la console : ${lienConsole(CHEMIN_CONSOLE)}`;
}

function jourMois(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Europe/Paris",
  });
}

async function repondre(clicId: string, texte: string): Promise<void> {
  await repondreAuClic({ callbackQueryId: clicId, texte });
}

/** Édite un message du bot en retirant son clavier ; jamais bloquant. */
async function editerSansBoutons(messageId: number | null, texte: string): Promise<void> {
  if (messageId === null) return;
  try {
    await editerMessage({ messageId, texte, boutons: [] });
  } catch {
    // best effort
  }
}

/** Prénom + initiale de l'apporteur, pour le texte de confirmation (jamais le nom complet). */
async function personne(apporteurId: string): Promise<string> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { prenom: true, nom: true },
  });
  if (!a) return prenomEtInitiale(null, null);
  return prenomEtInitiale(decryptPii(a.prenom), decryptPii(a.nom));
}

type Verdict =
  { ok: true; apporteurId: string } | { ok: false; motif: "deja" | "console"; texte: string };

/**
 * Le virement est-il encore possible depuis Telegram ? Lectures seulement, pour orienter vers la console
 * AVANT de demander une confirmation. `marquerVerse` refait lui-même tous ses contrôles.
 */
async function verifier(numero: string, montantCents: number, now: Date): Promise<Verdict> {
  // La source de vérité est `lireVirementsAFaire`, pas `payeAt` : après un versement partiel (ligne suspendue
  // puis levée), le numéro reste à virer même si le suivi porte un `payeAt` plus ancien.
  const aFaire = (await lireVirementsAFaire()).find((v) => v.numero === numero);
  if (!aFaire) return { ok: false, motif: "deja", texte: "Déjà traité" };
  if (aFaire.facturesNonCouvertes) {
    return {
      ok: false,
      motif: "console",
      texte: texteConsole("Ne pas virer : encaissement du client non enregistré."),
    };
  }
  if ((await lireSuivi(numero))?.payeAt) {
    return {
      ok: false,
      motif: "console",
      texte: texteConsole("Reste à virer sur cette autofacture (versement partiel)."),
    };
  }
  if (aFaire.totalCents !== montantCents) {
    return {
      ok: false,
      motif: "console",
      texte: texteConsole("Le montant a changé depuis l'annonce."),
    };
  }
  if ((await demandesQuiGelent([aFaire.apporteurId], now)).has(aFaire.apporteurId)) {
    return {
      ok: false,
      motif: "console",
      texte: texteConsole("Virement gelé (changement de compte en cours)."),
    };
  }
  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: aFaire.apporteurId },
    select: { iban: true },
  });
  const comptes = await lireComptesVirement(aFaire.apporteurId, fiche?.iban, now);
  if (comptes.choixExige) {
    return {
      ok: false,
      motif: "console",
      texte: texteConsole("Changement de compte récent : choix du compte à faire."),
    };
  }
  return { ok: true, apporteurId: aFaire.apporteurId };
}

/** Enregistre « Virement fait » par la VRAIE `marquerVerse`, puis met à jour la console et Telegram. */
async function enregistrer(e: {
  numero: string;
  montantCents: number;
  fin4: string | undefined;
  ctx: ContexteAdmin;
  messageConfirmationId: number | null;
  clicId: string | null;
}): Promise<void> {
  const { ctx } = e;
  const fini = async (texte: string) => {
    if (e.messageConfirmationId !== null) await editerSansBoutons(e.messageConfirmationId, texte);
    // Réponse à la demande des 4 caractères : aucun message à éditer, le résultat part en message neuf.
    else if (!e.clicId) await envoyerAvecBoutons({ texte });
    if (e.clicId) await repondre(e.clicId, texte.slice(0, 190));
  };
  const v = await verifier(e.numero, e.montantCents, ctx.now);
  if (!v.ok) return fini(v.texte);

  let r: Awaited<ReturnType<typeof marquerVerse>>;
  try {
    r = await marquerVerse(v.apporteurId, ctx.now, e.numero, {
      acteurId: ctx.adminId,
      montantAttenduCents: e.montantCents,
      ...(e.fin4 !== undefined ? { fin4Lue: e.fin4 } : {}),
    });
    if (!r.ok) return fini(texteConsole(`Refusé : ${r.message}`));
    await noterPaye(e.numero, { via: "telegram", adminId: ctx.adminId, now: ctx.now });
  } catch (err) {
    // Le virement a pu être enregistré ou non : on fige le message, on ne rejoue rien, Sentry sans donnée.
    try {
      Sentry.captureException(erreurNeutre(err, "telegram-paiements-enregistrer"), {
        tags: { route: "telegram-paiements" },
      });
    } catch {
      // jamais bloquant
    }
    return fini("Erreur : vérifie l'état dans la console avant de recommencer.");
  }
  try {
    revalidatePath(adminPath("fr", CHEMIN_CONSOLE));
  } catch {
    // best effort : la page se rafraîchit de toute façon à la prochaine visite
  }
  const suivi = await lireSuivi(e.numero);
  if (suivi && !suivi.payeAt) {
    // Versement partiel : il reste à virer, le suivi est remis à vide et sera réannoncé.
    return fini(`Virement enregistré : ${euros(r.totalCents)}. Il reste un montant à virer.`);
  }
  await editerSansBoutons(
    suivi?.messageId ?? null,
    `✅ Payé le ${jourMois(ctx.now)} par ${ctx.prenom}`,
  );
  await fini(`Virement enregistré : ${euros(r.totalCents)}.`);
}

/** Un clic sur un bouton (`p:`, `o:` ou `n:`). Les contrôles d'accès sont déjà faits par la route. */
export async function traiterClic(
  clic: { clicId: string; data: string; messageId: number | null },
  ctx: ContexteAdmin,
): Promise<void> {
  const cb = lireCallback(clic.data);
  if (!cb) return void (await repondre(clic.clicId, "Bouton inconnu"));
  const jeton = await lireJeton(cb.jeton);

  if (cb.prefixe === "p") {
    // L'annonce n'est PAS consommée : on vérifie sa validité seulement.
    if (!jetonUtilisable(jeton, "payer", ctx.now)) {
      return void (await repondre(clic.clicId, "Bouton expiré ou déjà utilisé"));
    }
    const v = await verifier(jeton.numero, jeton.montantCents, ctx.now);
    if (!v.ok) {
      if (v.motif === "console") {
        await repondre(clic.clicId, "À faire dans la console");
        await envoyerAvecBoutons({
          texte: v.texte,
          ...(clic.messageId !== null ? { repondreA: clic.messageId } : {}),
        });
      } else {
        await repondre(clic.clicId, v.texte);
      }
      return;
    }
    const confirmer = await creerJetonAction({
      action: "confirmer",
      numero: jeton.numero,
      telegramUserId: ctx.fromId,
      montantCents: jeton.montantCents,
      dureeMs: DUREE_CONFIRMATION_MS,
      now: ctx.now,
    });
    if (!confirmer) return void (await repondre(clic.clicId, "À faire dans la console"));
    const qui = await personne(v.apporteurId);
    await repondre(clic.clicId, "Confirme le virement");
    await envoyerAvecBoutons({
      texte: `Confirmer : ${euros(jeton.montantCents)} virés à ${qui} ?`,
      boutons: [
        [
          { texte: "Oui", callbackData: `o:${confirmer}` },
          { texte: "Non", callbackData: `n:${confirmer}` },
        ],
      ],
      ...(clic.messageId !== null ? { repondreA: clic.messageId } : {}),
    });
    return;
  }

  // `o:` et `n:` : même jeton « confirmer », usage unique, lié à la même personne.
  if (!jetonUtilisable(jeton, "confirmer", ctx.now) || jeton.telegramUserId !== ctx.fromId) {
    return void (await repondre(clic.clicId, "Bouton expiré ou déjà utilisé"));
  }
  if (!(await consommerJeton(empreinteDuJeton(cb.jeton), ctx.now))) {
    return void (await repondre(clic.clicId, "Déjà traité"));
  }
  if (cb.prefixe === "n") {
    await editerSansBoutons(clic.messageId, "Annulé");
    return void (await repondre(clic.clicId, "Annulé"));
  }

  // Oui : si l'interrupteur de contrôle du compte est allumé, l'étape des 4 caractères passe d'abord.
  if (changementIbanActif()) {
    const salon = process.env.TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS?.trim() ?? "";
    const demande = await envoyerMessageForceReply({
      texte:
        "Tape les 4 derniers caractères de l'IBAN sur lequel tu as viré (réponds à ce message).",
      placeholder: "4 caractères",
      ...(clic.messageId !== null ? { repondreA: clic.messageId } : {}),
    });
    const cree =
      demande.ok &&
      demande.messageId !== undefined &&
      (await creerJetonDeSaisie({
        chatId: salon,
        messageId: demande.messageId,
        numero: jeton.numero,
        telegramUserId: ctx.fromId,
        montantCents: jeton.montantCents,
        dureeMs: DUREE_SAISIE_MS,
        now: ctx.now,
      }));
    if (!cree) {
      if (demande.ok && demande.messageId !== undefined) await supprimerMessage(demande.messageId);
      await editerSansBoutons(clic.messageId, texteConsole("Contrôle du compte indisponible."));
      return void (await repondre(clic.clicId, "À faire dans la console"));
    }
    await editerSansBoutons(clic.messageId, "En attente des 4 caractères du compte…");
    return void (await repondre(clic.clicId, "Réponds au message du bot"));
  }

  await enregistrer({
    numero: jeton.numero,
    montantCents: jeton.montantCents,
    fin4: undefined,
    ctx,
    messageConfirmationId: clic.messageId,
    clicId: clic.clicId,
  });
}

/**
 * La réponse à la demande des 4 caractères. Le message de l'administrateur est SUPPRIMÉ d'abord, quoi
 * qu'il arrive ; le texte ne sort jamais de cette fonction, sauf vers `marquerVerse`.
 */
export async function traiterReponse(
  rep: {
    messageId: number;
    repondAMessageId: number;
    texte: string;
    chatId: string;
    /** Résultat de la suppression déjà faite par la route ; absent : supprimé ici. */
    dejaSupprime?: boolean;
  },
  ctx: ContexteAdmin,
): Promise<void> {
  const cle = jetonDeSaisie(rep.chatId, rep.repondAMessageId);
  const jeton = await lireJeton(cle);
  // Ce n'est pas une réponse à notre demande : rien à faire (et on ne touche pas au message).
  if (!jeton || jeton.action !== "fin4") {
    // Pas notre demande, mais la route n'a PAS pu supprimer le message (il peut porter les 4 caractères).
    if (rep.dejaSupprime === false) {
      try {
        await envoyerAvecBoutons({
          texte: "Supprime ton message : il peut contenir les 4 caractères du compte.",
        });
      } catch {
        // best effort
      }
    }
    return;
  }
  let supprime = rep.dejaSupprime;
  if (supprime === undefined) {
    try {
      supprime = (await supprimerMessage(rep.messageId)).ok;
    } catch {
      supprime = false; // supprimerMessage ne lève pas ; garde-fou
    }
  }
  const refuserSiVisible = async () => {
    if (supprime) return;
    try {
      await envoyerAvecBoutons({
        texte: "Supprime ton message : il peut contenir les 4 caractères du compte.",
      });
    } catch {
      // best effort
    }
  };
  if (!jetonUtilisable(jeton, "fin4", ctx.now) || jeton.telegramUserId !== ctx.fromId) {
    await refuserSiVisible();
    return;
  }
  if (!(await consommerJeton(empreinteDuJeton(cle), ctx.now))) {
    await refuserSiVisible();
    return;
  }
  await supprimerMessage(rep.repondAMessageId);
  // Les 4 caractères restent lisibles dans le salon : on n'enregistre RIEN, ni ne les valide.
  if (!supprime) {
    await envoyerAvecBoutons({
      texte: `Supprime ton message : contrôle impossible, à faire dans la console : ${lienConsole(CHEMIN_CONSOLE)}`,
    });
    return;
  }

  const fin4 = rep.texte.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(fin4)) {
    await envoyerAvecBoutons({
      texte: texteConsole("Refusé : 4 caractères attendus. Recommence avec le bouton Payé."),
    });
    return;
  }
  await enregistrer({
    numero: jeton.numero,
    montantCents: jeton.montantCents,
    fin4,
    ctx,
    messageConfirmationId: null,
    clicId: null,
  });
}
