/**
 * [E4b] E-mail au collaborateur : « Une entreprise a écrit depuis votre page » (#7 avec
 * coordonnées, #17 sans).
 *
 * Appelé par `enregistrerDemandePage` quand la décision (E2) permet d'informer. Un seul e-mail par
 * demande (`jobId` déterministe). Pendant un préavis, l'envoi continue (W33) : rien ici ne lit la
 * résiliation. Aucune relance du collaborateur. Les coordonnées ne vont jamais dans le journal.
 */
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { envoyer } from "@/features/apporteurs-reseau/envois";
import type { Informe } from "./decision";
import type { IssuePoseGarde } from "./garde";
import { libelleLimite } from "./garde-libelles";
import { calculerFenetre, fenetreRappelActive, reprendreSansFenetre } from "./fenetre";
import { JOB_ID_DEMANDE_VIA_PAGE } from "./reprise";
import { REGIME_APPEL, emettreOffre } from "./emetteurs-appel";

export interface DemandeAInformer {
  id: string;
  memberId: string;
  apporteurId: string | null;
  siret: string | null;
  informe: Informe;
  avenantPageId: string | null;
  /**
   * Régime écrit sur la ligne à sa création (`appel_v4`, `garde_v3`, ou `null`). Absent : la ligne est relue ; une lecture
   * impossible vaut « ancienne ligne » (seuls des appelants directs omettent ce champ ; `enregistrer.ts` le passe toujours).
   */
  regime?: string | null;
}

export interface DonneesDemande {
  contact: { nom: string; email: string; telephone: string | null };
  message: string;
  ville: string | null;
  entreprise: string | null;
  rappelSouhaite: boolean;
  recueAt: Date;
}

export interface ResultatInformer {
  informe: boolean;
  motif: Informe;
}

const MESSAGE_MAX = 1000;

/** « 5 décembre 2026 à 14 h 10 », heure de Paris. */
function recueLe(d: Date): string {
  const parties = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const v = (t: string) => parties.find((p) => p.type === t)?.value ?? "";
  return `${v("day")} ${v("month")} ${v("year")} à ${v("hour")} h ${v("minute")}`;
}

async function ecrire(
  demande: DemandeAInformer,
  data: { transmiseAt: Date; fenetreRappelFinAt?: Date } | { informe: Informe },
): Promise<void> {
  try {
    await prisma.teamMemberDemande.updateMany({
      where: { id: demande.id, transmiseAt: null },
      data,
    });
  } catch {
    // L'e-mail est parti (ou non) : une écriture manquée ne se rejoue pas ici.
    console.error("[equipe-demande] état d'information non écrit");
  }
}

/** `fenetre` : interrupteur `equipe.fenetre_rappel` allumé (DEM-1f) ; alors pas de fenêtre = reprise. */
async function echec(
  demande: DemandeAInformer,
  motif: Informe,
  recueAt: Date,
  fenetre: boolean,
): Promise<ResultatInformer> {
  await ecrire(demande, { informe: motif });
  if (fenetre) await reprendreSansFenetre(demande, recueAt, true);
  return { informe: false, motif };
}

/**
 * Le régime écrit sur la ligne. Une lecture qui ÉCHOUE lève : on ne se replie pas sur l'ancien parcours (fenêtre de 4 h,
 * coordonnées du client) quand on ignore le régime. L'appelant (`enregistrer.ts`) attrape l'erreur et laisse la main à
 * Axion-IA.com. Une ligne absente vaut « sans régime ».
 */
async function regimeDeLaLigne(id: string): Promise<string | null> {
  const l = await prisma.teamMemberDemande.findUnique({
    where: { id },
    select: { regime: true },
  });
  return l?.regime ?? null;
}

/**
 * Ligne `appel_v4` : l'e-mail d'offre (A1, `demande-appel-offre`), JAMAIS la fenêtre de 4 h ouvrées ni la reprise « sans
 * fenêtre ». L'heure limite et la décision viennent de la LIGNE. Une issue de pose autre que « garde » (prise en charge,
 * doublon, écriture manquée) n'envoie rien ici. `transmiseAt` n'est écrit qu'APRÈS la mise en file. Aucune coordonnée du
 * client dans la charge.
 */
async function informerAppel(
  demande: DemandeAInformer,
  donnees: DonneesDemande,
  maintenant: Date,
  garde: IssuePoseGarde | undefined,
): Promise<ResultatInformer> {
  const non = { informe: false, motif: demande.informe } as const;
  if (garde !== undefined && garde.statut !== "garde") return non;
  let r: Awaited<ReturnType<typeof emettreOffre>>;
  try {
    r = await emettreOffre(demande.id, donnees.entreprise, maintenant);
  } catch {
    r = "indisponible";
  }
  if (r === "ignore" || r === "deja") return non;
  if (r !== "mis-en-file") {
    const motif: Informe = r === "retenu" ? "non_envoye_opposition" : "non_envoye_erreur";
    await ecrire(demande, { informe: motif });
    return { informe: false, motif };
  }
  await ecrire(demande, { transmiseAt: maintenant });
  try {
    await prisma.teamMemberEvent.create({
      data: {
        memberId: demande.memberId,
        action: "demande.information_envoyee",
        actor: "systeme",
        details: { demandeId: demande.id, informe: demande.informe },
      },
    });
  } catch {
    console.error("[equipe-demande] événement non écrit");
  }
  return { informe: true, motif: demande.informe };
}

export async function informerCollaborateur(
  demande: DemandeAInformer,
  donnees: DonneesDemande,
  maintenant: Date = new Date(),
  /** Issue de `poserGarde` (lot L3) : absente ou « hors_regime » = parcours habituel, rien ne change. */
  garde?: IssuePoseGarde,
): Promise<ResultatInformer> {
  const avec = demande.informe === "avec_coordonnees";
  if (
    !avec &&
    demande.informe !== "sans_coordonnees_deja_suivie" &&
    demande.informe !== "sans_coordonnees_sans_siret"
  ) {
    return { informe: false, motif: demande.informe };
  }
  const regime = demande.regime !== undefined ? demande.regime : await regimeDeLaLigne(demande.id);
  if (regime === REGIME_APPEL) return informerAppel(demande, donnees, maintenant, garde);
  const fenetre = await fenetreRappelActive();
  // Régime garde ou appel : l'heure limite remplace la fenêtre de rappel de l'ancien régime (une seule source
  // d'heures : `lib/equipe/garde-demande.ts`). Pas de fenêtre ouverte, pas de reprise « sans fenêtre » après l'envoi.
  // Tout statut posé par `poserGarde` autre que « hors_regime » relève du régime : coordonnées chiffrées,
  // aucune fenêtre de 4 h. Seul « garde » promet une heure limite ; les autres (prise en charge par la Société, doublon) sont
  // « informé sans boutons » (plan § 4).
  // Verdict n° 4 (point 1) : « non_ecrit » vaut toujours « régime écrit sur la ligne » : `enregistrer.ts` écrit le régime
  // aussi quand sa lecture échoue (échec fermé), donc `passerOrphelines` reprend la ligne ; jamais « régime inconnu ».
  // Verdict n° 3 (C3) : « non_ecrit » sous régime est AUSSI du régime : pas de fenêtre de 4 h, pas de coordonnées ; la
  // Société reprend la demande au passage planifié (`passerOrphelines`), ce que l'e-mail annonce donc à juste titre.
  const enGarde = garde !== undefined && garde.statut !== "hors_regime";
  const sansBoutons = enGarde && garde?.statut !== "garde";
  // RGPD C1 (minimisation, art. 5.1.c) : demande déjà prise en charge par la Société, l'apporteur ne peut pas agir.
  // Il apprend seulement qu'une demande est arrivée : ni nom, ni e-mail, ni téléphone, ni message du client.
  // Verdict n° 2 (R1) : « non_ecrit » (écriture de l'offre en échec) alors que le régime s'applique échoue FERMÉ : aucune
  // coordonnée ne part, comme pour une prise en charge. Seul « hors_regime » (ou l'absence d'issue) garde l'ancien envoi.
  const regimeApplique = garde !== undefined && garde.statut !== "hors_regime";
  const sansCoordonnees = garde?.statut === "prise_en_charge" || garde?.statut === "non_ecrit";
  const avecDonnees = avec && !sansCoordonnees;
  // Verdict G4 / avenant [X].18 (b) : sous le régime, AUCUNE coordonnée du client (nom, e-mail, téléphone, message
  // libre) avant l'acceptation. L'e-mail d'offre ne porte que l'entreprise, la ville et l'indication de rappel ;
  // les coordonnées ne viennent qu'après l'acceptation, dans l'espace.
  const recueAt = donnees.recueAt;
  if (!demande.apporteurId) return echec(demande, "non_envoye_erreur", recueAt, fenetre);

  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: demande.apporteurId },
      select: { prenom: true, email: true },
    });
    const destinataire = a ? decryptPii(a.email) : null;
    if (!a || !destinataire) {
      return await echec(demande, "non_envoye_erreur", recueAt, fenetre);
    }
    // DEM-1f : la fenêtre part de l'instant où #7 est mis en file ; sans calcul, pas de fenêtre.
    const ouverte = fenetre && avec && !enGarde ? calculerFenetre(maintenant) : null;

    const payload: Record<string, unknown> = {
      prenom: decryptPii(a.prenom) ?? "",
      avecCoordonnees: avecDonnees,
      recueLe: recueLe(donnees.recueAt),
      demandeId: demande.id,
      rappelSouhaite: donnees.rappelSouhaite,
      // `fenetreFin` : calculée par E9b (absente tant qu'elle n'existe pas).
      ...(ouverte ? { fenetreRappelFin: ouverte.libelle } : {}),
      ...(garde?.statut === "garde"
        ? { gardeJusqu: libelleLimite(garde.gardeJusquAt, maintenant) }
        : {}),
      // Verdict n° 2 (B4) : deux textes distincts, jamais « prise en charge 3.5 » pour un doublon ni pour une entreprise
      // occupée par un autre. `repriseGarde` reste présent (un worker plus ancien ignore `repriseMotif`).
      ...(sansBoutons
        ? {
            repriseGarde: true,
            repriseMotif: garde?.statut === "doublon" ? "doublon" : "occupee",
          }
        : {}),
    };
    if (avecDonnees) {
      // Régime garde : ni nom, ni e-mail, ni téléphone, ni message (il contient souvent des coordonnées).
      Object.assign(payload, {
        entreprise: donnees.entreprise ?? undefined,
        ville: donnees.ville ?? undefined,
      });
      if (!regimeApplique) {
        // Minimisation : le SIRET n'a de finalité qu'hors régime (aucune donnée sans finalité).
        payload.siret = demande.siret ?? undefined;
        // Constat 12 de l'audit : hors régime, l'e-mail transmet les coordonnées comme avant (parcours inchangé).
        Object.assign(payload, {
          contactNom: donnees.contact.nom,
          contactEmail: donnees.contact.email,
          contactTelephone: donnees.contact.telephone ?? undefined,
          message: donnees.message.slice(0, MESSAGE_MAX),
        });
      }
    }

    const r = await envoyer({
      gabarit: "apporteur-demande-via-page",
      destinataire,
      payload,
      entityType: "ApporteurReseau",
      entityId: demande.apporteurId,
      jobId: `${JOB_ID_DEMANDE_VIA_PAGE}${demande.id}`,
    });

    if (r === "envoye" || r === "en-validation") {
      await ecrire(
        demande,
        ouverte
          ? { transmiseAt: maintenant, fenetreRappelFinAt: ouverte.fin }
          : { transmiseAt: maintenant },
      );
      if (fenetre && !ouverte && !enGarde) await reprendreSansFenetre(demande, recueAt, true);
      try {
        await prisma.teamMemberEvent.create({
          data: {
            memberId: demande.memberId,
            action: "demande.information_envoyee",
            actor: "systeme",
            details: { demandeId: demande.id, informe: demande.informe },
          },
        });
      } catch {
        console.error("[equipe-demande] événement non écrit");
      }
      return { informe: true, motif: demande.informe };
    }
    return await echec(
      demande,
      r === "retenu" ? "non_envoye_opposition" : "non_envoye_erreur",
      recueAt,
      fenetre,
    );
  } catch {
    return await echec(demande, "non_envoye_erreur", recueAt, fenetre);
  }
}
