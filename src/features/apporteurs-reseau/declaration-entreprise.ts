/**
 * Réseau d'apporteurs (démarrage manuel) — la DÉCLARATION D'ENTREPRISE par formulaire.
 *
 * L'apporteur au contrat SIGNÉ déclare une entreprise sur son lien personnel
 * (`/apporteur/dossier/<id>/<jeton>`, contrat v2 art. 3.2). Cette déclaration :
 *   · crée une `PresentationEntreprise` dans l'état « à traiter » EXISTANT
 *     (`reservee`, sans prise de contact : `estATraiter`), `recueAt` = l'instant de
 *     réception, via `creerPresentation` (même validation que la saisie de la console) ;
 *   · n'envoie RIEN à l'entreprise : Williams répond ensuite d'un clic « Bien reçu »
 *     (`appliquerReponse`), seul chemin qui contacte l'entreprise ;
 *   · prévient Williams par un e-mail INTERNE sans aucune donnée sur la personne,
 *     et par un message Telegram dans le salon DÉDIÉ « Entreprise présentée par
 *     apporteur » (prénom + initiale seulement, jamais le nom complet).
 *
 * Doublons : une entreprise que l'apporteur a DÉJÀ déclarée et qui occupe encore son
 * SIREN (`presentationOccupe`) n'est pas redéclarée. Une entreprise déjà attribuée à un
 * AUTRE apporteur est reçue comme les autres : Williams voit l'indication
 * (`lireSignalements`) et tranche ; l'apporteur n'apprend jamais rien sur un autre.
 *
 * Aucune donnée personnelle dans les logs ni dans Sentry.
 */

import "server-only";

import * as Sentry from "@sentry/nextjs";

import { signalerErreurReseau } from "./signaler";
import { etapeDeVente, type EtapeVente } from "./etape-vente";
import { adminPath } from "@/lib/admin-path";
import { lirePii } from "@/lib/pii-lisible";
import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { prisma } from "@/lib/prisma";
import { normaliserTelephone } from "@/lib/telephone";
import { SITE_URL } from "@/lib/site-url";
import { enqueueEmail } from "@/server/queue/queues";

import { alerterEntreprisePresentee } from "./alerte-telegram";
import { nomAffiche } from "./coordonnees-presentation";
import {
  aujourdhuiParis,
  composerAdresse,
  etatAvantReponse,
  etatPourApporteur,
  validerDeclaration,
  type EtatDeclaration,
} from "./declaration-regles";
import { espaceV10Pour } from "./design-v10/interrupteur-espace-v10";
import { lireDemandeDeclarable, lireFenetreDemandeDuSiret, uuidOuNull } from "./fenetre-page";
import { envoyerAccuseDeclaration } from "./emails-reservation";
import { consommerSiRedeclaration, lireIdsEnAttente, lireRedeclarables } from "./file-attente";
import { lireEtablissements, memePerimetre } from "./etablissement-presentation";
import { programmerContactAuto } from "./contact-auto";
import { creerPresentation, presentationOccupe } from "./presentations";
import { MESSAGE_CONFLIT_SERIALISATION } from "./serialisation";
import {
  avenantEnVigueur,
  reservationPourAffichage,
  versReservationProvisoire,
  versionAuMoins,
} from "./regle-attribution";
import { lireAvenantsEnregistres } from "./avenant/depot";
import { lireRendezVousPris } from "./rendez-vous-pris";
import { lireReservations } from "./reservation-presentation";
import {
  etatPrestation,
  horsGrilleEnCours,
  lireCommissionsDesPresentations,
  type EtatPrestation,
} from "./prestation-presentation";

/** `contactAuto` : l'e-mail automatique à l'entreprise est programmé (interrupteur allumé). */
export type ResultatDeclaration =
  { ok: true; contactAuto?: boolean } | { ok: false; message: string };

/**
 * Un établissement fermé au registre : false = accepter et signaler dans l'alerte ; true = refuser.
 * La saisie console (`creerPresentationAction`) ne passe jamais cette option : jamais bloquée.
 */
export const REFUSER_SI_FERME = false;

export const MESSAGE_NEUTRE = "Cette déclaration n'a pas pu être enregistrée.";
export const MESSAGE_DEJA = "Vous avez déjà déclaré cet établissement.";

/** Une déclaration de l'apporteur, telle qu'il la voit. */
export interface DeclarationVue {
  id: string;
  denomination: string;
  recueAt: Date;
  etat: EtatDeclaration;
  /** Fin de la réservation (réservée ou expirée), sinon `null`. */
  jusquAu: Date | null;
  /** Jours de Paris restant pour un rendez-vous (0 = dernier jour) ; `null` hors « Réservée ». */
  joursRestants: number | null;
  /** Réservée, avec un rendez-vous pris et pas encore validé : plus de compte à rebours. */
  rendezVousPris?: true;
  /**
   * La prestation commandée (contrat 2.3, art. 4.2) : « en attente de réalisation » tant
   * qu'elle n'est pas marquée réalisée, puis « réalisée ». `null` : aucune commande encore.
   */
  prestation: EtatPrestation;
  /** Déclarée sous un avenant qui ne lie plus la commission à la réalisation : pas de ligne « prestation ». */
  sansRealisation?: true;
  /** A1.7 : une commission de cette entreprise attend sa qualification « hors grille ». */
  horsGrille: boolean;
  /** En attente, mais l'entreprise s'est libérée : dernier instant pour la déclarer à nouveau. */
  redeclarableJusquAu?: Date;
  /** Nouvel espace : l'étape de la vente (`etape-vente.ts`) ; absente hors du chemin. */
  etape?: EtapeVente;
  /** Nouvel espace : le SIRET de l'établissement déclaré (absent avant le contrat 2.6). */
  siret?: string;
}

/** Les déclarations d'UN apporteur (jamais celles des autres), de la plus récente. */
export async function lireDeclarationsDe(apporteurId: string): Promise<DeclarationVue[]> {
  const l = await prisma.presentationEntreprise.findMany({
    where: { apporteurId },
    orderBy: { recueAt: "desc" },
    take: 100,
    select: {
      id: true,
      denomination: true,
      recueAt: true,
      statut: true,
      contactEnvoyeAt: true,
      protegeeJusquAt: true,
    },
  });
  const commissions = await lireCommissionsDesPresentations(l.map((p) => p.id));
  const enAttente = await lireIdsEnAttente(l.map((p) => p.id));
  const redeclarables =
    enAttente.size > 0
      ? await lireRedeclarables(apporteurId, [...enAttente], new Date())
      : new Map<string, Date>();
  const reservations = await lireReservations(l.map((p) => p.id));
  const rendezVousPris = await lireRendezVousPris(
    reservations,
    l.filter((p) => p.statut === "reservee").map((p) => p.id),
  );
  const avenants = (await lireAvenantsEnregistres([apporteurId])).get(apporteurId);
  const v10 = espaceV10Pour(apporteurId);
  // Le SIRET n'est qu'un détail de la carte : une lecture en panne ne fait pas tomber la liste.
  const etablissements = v10
    ? await (async () => lireEtablissements(l.map((p) => p.id)))().catch((err: unknown) => {
        signalerErreurReseau("déclarations : lecture des établissements impossible", err);
        return null;
      })
    : null;
  const out: DeclarationVue[] = [];
  for (const p of l) {
    const e = enAttente.has(p.id)
      ? ({ etat: "en_attente", jusquAu: null, joursRestants: undefined } as const)
      : etatPourApporteur(
          p,
          new Date(),
          reservationPourAffichage(p.recueAt, reservations.get(p.id)),
        );
    // Terme passé mais rendez-vous à trancher : l'échéance est suspendue, l'entreprise reste réservée.
    const suspendue = e?.etat === "expiree" && reservations.has(p.id);
    const pris = (e?.etat === "reservee" || suspendue) && rendezVousPris.has(p.id);
    const etatVu = !e
      ? null
      : pris
        ? ("reservee" as const)
        : v10
          ? etatAvantReponse(e.etat, p.contactEnvoyeAt, pris)
          : e.etat;
    const etape = v10 && etatVu ? etapeDeVente(etatVu, pris, commissions.get(p.id) ?? []) : null;
    const siret = etablissements?.get(p.id)?.siret;
    if (e && etatVu)
      out.push({
        ...(etape ? { etape } : {}),
        ...(siret ? { siret } : {}),
        id: p.id,
        denomination: p.denomination,
        recueAt: p.recueAt,
        etat: etatVu,
        jusquAu: pris && suspendue ? null : e.jusquAu,
        joursRestants: pris ? null : (e.joursRestants ?? null),
        ...(pris ? { rendezVousPris: true as const } : {}),
        ...(redeclarables.has(p.id) ? { redeclarableJusquAu: redeclarables.get(p.id)! } : {}),
        prestation: etatPrestation(commissions.get(p.id) ?? []),
        horsGrille: horsGrilleEnCours(commissions.get(p.id) ?? []),
        // Avenant en vigueur le jour de CETTE déclaration (13.5) : les anciennes gardent leur règle.
        ...(versionAuMoins(null, "2.8", avenantEnVigueur(avenants, p.recueAt))
          ? { sansRealisation: true as const }
          : {}),
      });
  }
  return out;
}

export async function declarerEntreprise(
  apporteurId: string,
  brut: Record<string, unknown>,
  maintenant: Date = new Date(),
): Promise<ResultatDeclaration> {
  const v = validerDeclaration(brut, maintenant);
  if (!v.ok) return { ok: false, message: v.message };
  const d = v.valeur;

  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, prenom: true, nom: true },
  });
  if (!apporteur || apporteur.statut !== "signe") return { ok: false, message: MESSAGE_NEUTRE };

  // Aucun plafond par apporteur (contrat art. 3.7 : « aucun seuil ») ; la limite par adresse IP
  // hachée, anti-robot, vit côté route.

  // Doublon de l'apporteur lui-même : il a déjà déclaré CET établissement (contrat 2.6), ou une
  // déclaration couvre toute l'entreprise. Un autre établissement de l'entreprise se déclare.
  // Pré-contrôle SANS verrou, pour le message rapide : la vérité (doublon et art. 3.4 bis) est dans
  // `creerPresentation`, sous le verrou par SIREN. Les `terminee` n'y servent qu'au terme.
  const siennes = await prisma.presentationEntreprise.findMany({
    where: {
      apporteurId,
      siren: d.siret.slice(0, 9),
      // Contrat 2.8, art. 3.2 et 3.4 bis : les 30 jours après la fin d'une réservation ne bloquent
      // que les AUTRES ; l'apporteur peut redéclarer, sans délai d'attente.
      statut: { in: ["reservee", "confirmee", "terminee"] },
    },
    select: { id: true, statut: true, protegeeJusquAt: true, recueAt: true },
  });
  const etabs = await lireEtablissements(siennes.map((p) => p.id));
  const reservations = await lireReservations(siennes.map((p) => p.id));
  if (
    siennes.some(
      (p) =>
        p.statut !== "terminee" &&
        presentationOccupe(
          p,
          maintenant,
          versReservationProvisoire(p.recueAt, reservations.get(p.id)),
        ) &&
        memePerimetre({ siret: d.siret, entreprise: false, exclus: [] }, etabs.get(p.id)!),
    )
  ) {
    return { ok: false, message: MESSAGE_DEJA };
  }

  // Art. 3.5 : la déclaration est toujours enregistrée, aucun indice sur l'occupant. Si la Société a déjà
  // pris l'entreprise en charge à la date de réception, `creerPresentation` l'écarte (`deja_connue`) et
  // la met en file d'attente d'emblée (2 au plus ; au-delà elle n'est pas conservée) ; si c'est un
  // autre apporteur qui la retient, elle reste « réservée » et la console répond « Pas disponible »
  // (`refusBienRecu`), ce qui la met en file.
  // E9b : la demande venue d'une page, même SIRET, fenêtre ouverte et non retirée (la plus ancienne).
  // E9c : si le formulaire pré-rempli donne `demandeId`, elle doit être celle de CET apporteur, au même
  // SIRET (sinon ignorée : déclaration ordinaire). Le contact doit être daté du jour de la
  // transmission ou après : sinon, droit commun.
  const demandeId = uuidOuNull(brut.demandeId);
  const designee = demandeId ? await lireDemandeDeclarable(demandeId, apporteurId, d.siret) : null;
  const parSiret = designee?.fenetre
    ? null
    : await lireFenetreDemandeDuSiret(apporteurId, d.siret, maintenant);
  const candidate = designee?.fenetre
    ? { demandeId: designee.id, fenetre: designee.fenetre }
    : parSiret;
  const fenetreApplicable =
    candidate && d.dateContact >= aujourdhuiParis(candidate.fenetre.ouverteAt) ? candidate : null;
  // Le lien est posé si la fenêtre s'applique, ou si la demande désignée n'en porte aucune (sans
  // avenant, retirée) : il ne change alors rien aux contrôles. Contact antérieur à la transmission :
  // pas de lien, car il rouvrirait la fenêtre dans les contrôles (`lireFenetrePage`).
  const lien = fenetreApplicable
    ? { demandeId: fenetreApplicable.demandeId, memberId: designee?.memberId ?? null }
    : designee && !designee.fenetre
      ? { demandeId: designee.id, memberId: designee.memberId }
      : null;
  const r = await creerPresentation(
    {
      apporteurId,
      siret: d.siret,
      denomination: d.denomination,
      // L'ancien champ garde « Prénom Nom » (e-mails, console, exports d'avant inchangés) ;
      // le prénom et le nom de famille séparés vont dans `presentation_coordonnees`.
      personneNom: nomAffiche(d.personnePrenom, d.personneNomFamille),
      coordonnees: {
        prenom: d.personnePrenom,
        nomFamille: d.personneNomFamille,
        adresse: composerAdresse(d.adresseRue, d.adresseCodePostal, d.adresseVille),
        origine: d.adresseOrigine,
      },
      personneFonction: d.personneFonction,
      personneEmail: d.personneEmail,
      personneTelephone: d.personneTelephone ? normaliserTelephone(d.personneTelephone) : null,
      besoin: null,
      dateEchange: d.dateContact,
      recueAt: maintenant,
    },
    maintenant,
    fenetreApplicable
      ? { refuserSiFerme: REFUSER_SI_FERME, fenetrePage: fenetreApplicable.fenetre }
      : { refuserSiFerme: REFUSER_SI_FERME },
  );
  if (!r.ok) {
    // Refus propres à l'apporteur lui-même (jamais un indice sur un autre, art. 3.5) : son message
    // lui est rendu tel quel. Le refus passe AVANT `consommerSiRedeclaration` : une déclaration
    // refusée ne consomme aucune place en file.
    if (r.refus === "doublon") return { ok: false, message: MESSAGE_DEJA };
    if (r.refus) return { ok: false, message: r.message };
    return {
      ok: false,
      message:
        r.etatRegistre === "fermee" || r.message === MESSAGE_CONFLIT_SERIALISATION
          ? r.message
          : MESSAGE_NEUTRE,
    };
  }

  if (lien) {
    // Le lien demande ↔ présentation est ce qui rend la fenêtre lisible par les contrôles ensuite.
    try {
      const n = await prisma.teamMemberDemande.updateMany({
        where: { id: lien.demandeId, apporteurId, presentationId: null },
        data: { presentationId: r.id, declareeAt: maintenant },
      });
      if (n.count === 1) await tracerDeclaration(lien, r.id);
    } catch {
      console.error("[declaration] lien avec la demande non posé");
    }
  }

  // Art. 3.5 : si le déclarant était informé au premier rang, sa nouvelle déclaration consomme son délai.
  await consommerSiRedeclaration({
    id: r.id,
    apporteurId,
    siren: d.siret.slice(0, 9),
    siret: d.siret,
    recueAt: maintenant,
  });
  // Lot 4 : l'e-mail « m'a parlé de vous » part 2 h plus tard, si l'interrupteur est allumé et que
  // tout est en règle à ce moment-là (`contact-auto.ts`). Ne lève jamais : la déclaration est écrite.
  const contactAuto = await programmerContactAuto(r.id);
  // Chiffrés en base ; illisibles = vides, la déclaration écrite n'échoue pas pour autant.
  const prenom = lirePii(apporteur.prenom) ?? "";
  const nom = lirePii(apporteur.nom) ?? "";
  await prevenirWilliams(r.id, d.denomination, [prenom, nom].filter(Boolean).join(" ").trim());
  try {
    // Accusé « {Entreprise} vous est réservée jusqu'au {date} » (éteint par défaut) : jamais pour
    // une déclaration conservée en attente (art. 3.5), et la date est relue en base.
    if (!(await lireIdsEnAttente([r.id])).has(r.id)) await envoyerAccuseDeclaration(r.id);
  } catch {
    // Fail-soft : une déclaration déjà écrite ne doit pas échouer pour un accusé.
  }
  try {
    await alerterEntreprisePresentee({
      presentationId: r.id,
      denomination: d.denomination,
      ville: villeAlerte(r.ville, r.etatRegistre),
      recueAt: maintenant,
      prenom,
      nom,
      lienConsole: lienConsoleEntreprises(),
    });
  } catch {
    // Le fail-soft de `alerterEntreprisePresentee` est déjà total ; cette garde couvre
    // une panne inattendue : une déclaration déjà écrite ne doit pas échouer pour Telegram.
  }
  return contactAuto ? { ok: true, contactAuto: true } : { ok: true };
}

/** [E9c] Trace du lien : identifiants seulement, jamais un nom ni une coordonnée. */
async function tracerDeclaration(
  lien: { demandeId: string; memberId: string | null },
  presentationId: string,
): Promise<void> {
  try {
    const memberId =
      lien.memberId ??
      (
        await prisma.teamMemberDemande.findFirst({
          where: { id: lien.demandeId },
          select: { memberId: true },
        })
      )?.memberId;
    if (!memberId) return;
    await prisma.teamMemberEvent.create({
      data: {
        memberId,
        action: "demande.declaree",
        actor: "apporteur",
        details: { demandeId: lien.demandeId, presentationId },
      },
    });
  } catch {
    // La trace manque, le lien est posé : on ne défait rien.
  }
}

/** Ville pour l'alerte : null (« ville inconnue ») si le registre n'en donne pas ; signale un établissement fermé. */
function villeAlerte(ville: string | null, etat: string): string | null {
  const v = ville && ville.trim() ? ville.trim() : null;
  if (etat !== "fermee") return v;
  return `${v ?? "ville inconnue"} (établissement fermé au registre)`;
}

/** La console des entreprises présentées — même lien que l'e-mail interne. */
function lienConsoleEntreprises(): string {
  return `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", "apporteurs/entreprises?onglet=a-traiter")}`;
}

/**
 * Alerte interne. Une panne de file ne fait pas échouer une déclaration déjà écrite :
 * elle part chez Sentry, sans valeur saisie. Enfilée SANS `clientId`.
 */
async function prevenirWilliams(
  presentationId: string,
  entreprise: string,
  apporteur: string,
): Promise<void> {
  try {
    const consoleUrl = lienConsoleEntreprises();
    await enqueueEmail(
      "apporteur-declaration-recue",
      destinataireAlertesInternes(),
      "fr",
      { entreprise, apporteur, consoleUrl },
      {
        jobId: `apporteur-declaration-recue-${presentationId}`,
        entityType: "PresentationEntreprise",
        entityId: presentationId,
        clientId: null,
      },
    );
  } catch (e) {
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-declaration : alerte non enfilée (${nom})`), {
      tags: { service: "apporteur-declaration", etape: "alerte" },
      extra: { presentationId },
    });
  }
}
