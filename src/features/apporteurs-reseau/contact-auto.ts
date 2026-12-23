/**
 * Réseau d'apporteurs — LOT 4 : l'envoi AUTOMATIQUE « m'a parlé de vous » à l'entreprise déclarée
 * (chantier déclaration d'entreprise → rendez-vous). SANS migration.
 *
 * Une tâche différée de 2 heures est posée à la déclaration (file `apporteur-crons`, `jobId`
 * stable). À l'exécution, l'e-mail ne part QUE si toutes les conditions tiennent ; sinon rien
 * ne part vers l'entreprise :
 *   · interrupteur `APPORTEURS_CONTACT_AUTO` allumé (valeur exacte « true », ÉTEINT par défaut) ;
 *   · règle rendez-vous / réservation (jamais le contrat 2.6) ;
 *   · déclaration encore « à traiter » (`reservee`, `contactEnvoyeAt` nul) ;
 *   · pas un dossier d'essai (SIREN de la Société, nom ou dénomination « ESSAI », adresse « +essai ») ;
 *   · apporteur toujours dans le réseau (non retiré) ;
 *   · aucune indisponibilité (art. 3.5), aucun signalement ;
 *   · adresse hors registre d'opposition ;
 *   · lissage : 10 par jour et par apporteur, le reste les jours suivants.
 *
 * Indisponibilité (déjà réservée par un autre, prise en charge par la Société, 30 jours de repos,
 * file d'attente) : « Pas disponible » / « En attente » SANS clic de Will, mêmes e-mails que la
 * console, jamais d'e-mail à l'entreprise. Déjà cliente (facture < 24 mois, devis < 6 mois, devis
 * signé non facturé) : « Déjà connue » automatique + Telegram à Will.
 *
 * ⚠️ Atteint par le WORKER : AUCUN `server-only` ici ni dans ses imports (verrouillé par
 * `le-worker-n-importe-pas-server-only.spec.ts`).
 * ⛔ Fenêtre app/worker (AGENTS.md) : la tâche ne change aucune forme de charge existante ;
 * un ancien worker ignore le nom inconnu « contact-auto » (journalisé). Allumer l'interrupteur
 * seulement une fois le worker en ligne sur ce commit.
 */

import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { sendTelegramRaw } from "@/server/notifications/channels/telegram";
import { isDuplicate, libererDedup } from "@/server/notifications/dedup";
import { prenomEtInitiale } from "@/server/notifications/personne";
import { resolveTelegramTarget } from "@/server/notifications/routing";
import { apporteurCronsQueue } from "@/server/queue/queues";

import { dejaEnvoye } from "./commissions";
import { estDossierEssai } from "./dossier-essai";
import { lireEtablissements } from "./etablissement-presentation";
import { lireFenetrePage } from "./fenetre-page";
import { appliquerReponse, chargerDonneesEnvoi, refusBienRecu } from "./reponse-presentation";
import { adresseEnOpposition } from "./opposition-adresse";
import { retraitDe } from "./retrait";
import { signalerErreurReseau } from "./signaler";
import { lireReceptionAppel } from "./reception-appel";
import { lireSignalements, signalementDejaConnue } from "./signalements-presentation";

/** Nom du job dans la file `apporteur-crons`. */
export const NOM_JOB_CONTACT_AUTO = "contact-auto";
/** Délai entre la déclaration et l'envoi : deux heures. */
export const DELAI_CONTACT_AUTO_MS = 2 * 3600 * 1000;
/** Lissage : au plus 10 e-mails automatiques par jour (heure de Paris) et par apporteur. */
export const PLAFOND_PAR_JOUR_ET_APPORTEUR = 10;
/** Action tracée au journal d'activité (acteur « systeme »). */
/** Trace de l'écartement automatique « déjà cliente » (cible : la déclaration ; identifiants seulement). */
export const ACTION_DEJA_CLIENTE_AUTO = "apporteur_reseau.contact_auto_deja_cliente";
export const ACTION_CONTACT_AUTO = "apporteur_reseau.contact_auto_envoye";

/** Allumé SEULEMENT si la variable vaut exactement « true ». Lu à chaque appel (site ET worker). */
export function contactAutoActif(): boolean {
  return process.env.APPORTEURS_CONTACT_AUTO === "true";
}

/**
 * Dossier d'essai : SIREN de la Société (apporteur ou déclaration), ou, par prudence, « ESSAI »
 * dans la dénomination ou le nom de la personne, ou « +essai » dans l'adresse. Tout en mémoire,
 * sur les valeurs déjà déchiffrées ; rien n'est journalisé.
 */
export function estEssai(d: {
  siren: string;
  apporteurSiren: string | null;
  presentation: { denomination: string; personneNom: string; personneEmail: string };
}): boolean {
  if (estDossierEssai(d.apporteurSiren) || estDossierEssai(d.siren)) return true;
  const mot = /essai/i;
  return (
    mot.test(d.presentation.denomination) ||
    mot.test(d.presentation.personneNom) ||
    d.presentation.personneEmail.toLowerCase().includes("+essai")
  );
}

/** Clé stable de la tâche : une par déclaration. */
export const jobIdContactAuto = (presentationId: string): string =>
  `contact-auto-${presentationId}`;

export type IssueContactAuto =
  | "eteint"
  | "introuvable"
  | "deja"
  | "regle-2-6"
  | "essai"
  | "retire"
  | "non-disponible"
  | "deja-cliente"
  | "signalement"
  | "sans-adresse"
  | "opposition"
  | "reporte"
  | "envoye"
  | "echec";

/**
 * Pose la tâche différée de 2 heures. N'échoue jamais vers l'appelant (la déclaration est déjà
 * écrite). Éteint, ou file absente : rien. Le `jobId` stable rend la pose idempotente.
 */
export async function programmerContactAuto(
  presentationId: string,
  delaiMs: number = DELAI_CONTACT_AUTO_MS,
  jobId: string = jobIdContactAuto(presentationId),
): Promise<boolean> {
  if (!contactAutoActif() || !apporteurCronsQueue) return false;
  try {
    // Pas de tâche pour le contrat 2.6, ni pour une déclaration née écartée : rien n'y partirait.
    // `d.regle` vient de `chargerDonneesEnvoi`, qui ramène « reservation » (2.11) à « rendez_vous » :
    // la valeur « reservation » n'arrive jamais ici, la 2.11 est donc bien traitée comme la 2.8.
    const d = await chargerDonneesEnvoi(presentationId);
    if (!d || d.statut !== "reservee" || d.regle !== "rendez_vous" || estEssai(d)) return false;
    await apporteurCronsQueue.add(
      NOM_JOB_CONTACT_AUTO,
      { type: NOM_JOB_CONTACT_AUTO, presentationId },
      { jobId, delay: Math.max(0, delaiMs) },
    );
    return true;
  } catch (err) {
    signalerErreurReseau("envoi automatique : tâche non posée", err);
    return false;
  }
}

/** La console des entreprises présentées (onglet « Toutes »), pour le bouton Telegram. */
export function lienConsoleContactAuto(): string {
  return `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", "apporteurs/entreprises?onglet=toutes")}`;
}

/** Début du jour courant à Paris (instant UTC). */
export function debutJourParis(maintenant: Date): Date {
  const jour = maintenant.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
  const [a, m, j] = jour.split("-").map(Number) as [number, number, number];
  // Minuit Paris = minuit UTC moins le décalage de Paris ce jour-là (1 h ou 2 h).
  for (const decalageH of [2, 1]) {
    const essai = new Date(Date.UTC(a, m - 1, j, -decalageH));
    const h = Number(
      essai.toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hour12: false }),
    );
    if (h === 0 || h === 24) return essai;
  }
  return new Date(Date.UTC(a, m - 1, j));
}

/** Le lendemain, 9 h à Paris environ (08:00 UTC) : la suite d'un lissage. */
export function lendemainMatin(maintenant: Date): Date {
  return new Date(debutJourParis(maintenant).getTime() + 33 * 3600 * 1000);
}

async function envoyesAujourdhui(apporteurId: string, maintenant: Date): Promise<number> {
  return prisma.activityLog.count({
    where: {
      action: ACTION_CONTACT_AUTO,
      targetType: "apporteur_reseau",
      targetId: apporteurId,
      createdAt: { gte: debutJourParis(maintenant) },
    },
  });
}

async function tracer(apporteurId: string, presentationId: string): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: null,
        action: ACTION_CONTACT_AUTO,
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        // Identifiants seulement : jamais un nom ni une adresse.
        changes: { acteur: "systeme", presentationId },
      },
    });
  } catch (err) {
    signalerErreurReseau("envoi automatique : trace non écrite", err);
  }
}

/** Telegram à Will : déjà cliente → « Non disponible » posé tout seul, avec le bouton « Rendre disponible ». */
async function alerterDejaCliente(p: {
  presentationId: string;
  denomination: string;
  prenom: string;
  nom: string;
  lienConsole: string;
}): Promise<void> {
  const cle = `contact-auto-cliente-${p.presentationId}`;
  let pose = false;
  try {
    const cible = resolveTelegramTarget("presentations");
    if (!cible) return;
    if (await isDuplicate("apporteurs-telegram", cle, 7 * 86400)) return;
    pose = true;
    const ok = await sendTelegramRaw({
      text: `🚫 Déjà cliente, passée en « Non disponible » toute seule : ${p.denomination} · déclarée par ${prenomEtInitiale(p.prenom, p.nom)}. Aucun e-mail n'est parti vers l'entreprise.`,
      brut: true,
      sansApercuLien: true,
      chatId: cible.chatId,
      botToken: cible.botToken,
      boutons: [{ texte: "Rendre disponible", url: p.lienConsole }],
    });
    if (!ok) {
      await libererDedup("apporteurs-telegram", cle);
      pose = false;
    }
  } catch (err) {
    if (pose) await libererDedup("apporteurs-telegram", cle).catch(() => undefined);
    signalerErreurReseau("envoi automatique : alerte Telegram", err);
  }
}

/**
 * Exécute la tâche d'une déclaration. Idempotente : une déclaration n'envoie qu'une fois
 * (ligne « prise » par écriture conditionnelle + `jobId` de l'e-mail).
 */
export async function passerContactAuto(
  presentationId: string,
  maintenant: Date = new Date(),
  lienConsole = "",
): Promise<IssueContactAuto> {
  if (!contactAutoActif()) return "eteint";
  const d = await chargerDonneesEnvoi(presentationId);
  if (!d) return "introuvable";
  if (d.statut !== "reservee" || d.contactEnvoyeAt !== null) return "deja";
  if (await dejaEnvoye(`entreprise-contact-apporteur-${presentationId}`)) return "deja";
  // Jamais le contrat 2.6 : seule la règle par rendez-vous / réservation envoie automatiquement.
  // (`d.regle` est déjà ramenée de « reservation » à « rendez_vous » par `chargerDonneesEnvoi`.)
  if (d.regle !== "rendez_vous") return "regle-2-6";
  // Dossier d'essai : ni e-mail, ni trace, ni changement de statut.
  if (estEssai(d)) return "essai";
  // Apporteur retiré du réseau depuis la déclaration : rien ne part en son nom.
  // (Aucun état de suspension lisible n'existe pour un apporteur : seul le retrait est contrôlé.)
  if (await retraitDe(d.apporteur.id)) return "retire";

  const reponseNeutre = { civilite: "" as const, nomFamille: "" };
  // Indisponibilité (art. 3.5) : « Pas disponible » / « En attente », sans clic, sans e-mail à l'entreprise.
  const refus = await refusBienRecu(prisma, presentationId, maintenant);
  // Tous les refus de `refusBienRecu` sont des indisponibilités (art. 3.5).
  if (refus) {
    await appliquerReponse(presentationId, "pas_disponible", reponseNeutre, maintenant);
    return "non-disponible";
  }

  // Signalements : déjà cliente → « Déjà connue » automatique ; tout autre signalement : Will tranche.
  const perimetre = (await lireEtablissements([presentationId])).get(presentationId);
  const fenetre = await lireFenetrePage(presentationId);
  const reception = await lireReceptionAppel(presentationId);
  const signalements = await lireSignalements(
    d.siren,
    maintenant,
    presentationId,
    perimetre,
    fenetre ?? undefined,
    reception ? { recueAt: reception } : undefined,
  );
  if (signalements.length > 0) {
    // Un devis ou une facture postérieur à la transmission d'une page est inopposable : pas « cliente ». Postérieur
    // à la réception d'une demande `appel_v4` : l'équipe juge (signalement), jamais « déjà connue » d'office.
    const cliente = signalements.some(signalementDejaConnue);
    if (!cliente) return "signalement";
    const r = await appliquerReponse(presentationId, "deja_connue", reponseNeutre, maintenant);
    if (r.ok) {
      try {
        await prisma.activityLog.create({
          data: {
            adminUserId: null,
            action: ACTION_DEJA_CLIENTE_AUTO,
            targetType: "presentation_entreprise",
            targetId: presentationId,
            changes: { acteur: "systeme", presentationId },
          },
        });
      } catch (err) {
        signalerErreurReseau("envoi automatique : trace « déjà cliente » non écrite", err);
      }
      await alerterDejaCliente({
        presentationId,
        denomination: d.presentation.denomination,
        prenom: d.apporteur.prenom,
        nom: d.apporteur.nom,
        lienConsole,
      });
    }
    return "deja-cliente";
  }

  const adresse = d.presentation.personneEmail;
  if (!adresse) return "sans-adresse";
  // Registre d'opposition (art. 3.3 bis d) : AVANT tout e-mail à l'entreprise.
  if (await adresseEnOpposition(adresse)) return "opposition";

  // Lissage : 10 par jour et par apporteur ; le reste, le lendemain matin.
  if ((await envoyesAujourdhui(d.apporteur.id, maintenant)) >= PLAFOND_PAR_JOUR_ET_APPORTEUR) {
    const demain = lendemainMatin(maintenant);
    await programmerContactAuto(
      presentationId,
      demain.getTime() - maintenant.getTime(),
      `${jobIdContactAuto(presentationId)}-${demain.toISOString().slice(0, 10)}`,
    );
    return "reporte";
  }

  // Texte PAR DÉFAUT : aucun `textes` réécrit à la console ne s'applique à l'envoi automatique.
  const r = await appliquerReponse(presentationId, "bien_recu", reponseNeutre, maintenant);
  if (!r.ok) return "echec";
  await tracer(d.apporteur.id, presentationId);
  return "envoye";
}

/** Statuts d'une ligne de file encore vivante (art. 3.5) : elle occupe une place de l'entreprise. */
const STATUTS_FILE_VIVANTE = ["en_attente", "informee"];

type Lecteur = Pick<typeof prisma, "declarationEnAttente" | "activityLog">;

/**
 * Parmi ces déclarations, celles qu'on peut rendre disponibles : écartées « déjà cliente » par
 * l'envoi automatique (trace lue) ET sans ligne de file vivante. Un « Déjà connue » ou
 * « Pas disponible » répondu à la main (e-mail de refus déjà parti) n'en fait jamais partie.
 */
export async function presentationsRetablissables(
  ids: string[],
  lecteur: Lecteur = prisma,
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const [traces, files] = await Promise.all([
    lecteur.activityLog.findMany({
      where: {
        action: ACTION_DEJA_CLIENTE_AUTO,
        targetType: "presentation_entreprise",
        targetId: { in: ids },
      },
      select: { targetId: true },
    }),
    lecteur.declarationEnAttente.findMany({
      where: { presentationId: { in: ids }, statut: { in: STATUTS_FILE_VIVANTE } },
      select: { presentationId: true },
    }),
  ]);
  const enFile = new Set(files.map((f) => f.presentationId));
  return new Set(
    traces.map((t) => t.targetId).filter((id): id is string => !!id && !enFile.has(id)),
  );
}

/**
 * « Rendre disponible » : une déclaration écartée « déjà cliente » par l'envoi automatique
 * redevient « à traiter » (Will répond ensuite). Refusée s'il existe une ligne de file vivante
 * (B4) ou si l'écartement n'est pas celui de l'envoi automatique : contrôle et écriture
 * conditionnelle dans la même transaction. Branchée sur `rendreDisponibleAction`.
 */
export async function rendreDisponible(presentationId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const ok = await presentationsRetablissables([presentationId], tx as unknown as Lecteur);
    if (!ok.has(presentationId)) return false;
    const r = await tx.presentationEntreprise.updateMany({
      where: { id: presentationId, statut: "deja_connue", contactEnvoyeAt: null },
      data: { statut: "reservee" },
    });
    return r.count === 1;
  });
}
