import { CLES_EQUIPE, lireInterrupteursEquipe } from "@/server/equipe/interrupteurs";
import "server-only";

/**
 * Lot 39, PR 6 — le bloc « Page équipe » de la fiche apporteur de la console : LECTURE seule.
 *
 * Ne rend que des faits sans donnée personnelle : état de la page, état de la photo, motif de refus (identifiant
 * fermé, rendu en phrase), date de l'accord, cause d'un retrait. Ni nom, ni adresse, ni contenu des réponses.
 */
import { prisma } from "@/lib/prisma";
import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";
import { empreintePhotoVue } from "@/server/equipe/photo-variantes";

import { maPageV2Active } from "./interrupteur-ma-page-v2";
import { eligibiliteAccordV2, eligibiliteInvitationPage } from "./page-equipe-invitation";
import type { MotifSansInvitation } from "./page-equipe-invitation-motifs";
import { refusActif } from "./page-equipe-refus";
import { texteMotifRefusPhoto } from "./page-equipe-regles";

export type EtatPageEquipe =
  "aucune" | "en_relecture" | "en_ligne" | "retiree" | "brouillon" | "apercu_personne";

export interface PageEquipeDeLApporteur {
  readonly etat: EtatPageEquipe;
  /** Identifiant de la fiche collaborateur (lien vers la console), jamais affiché. */
  readonly membreId: string | null;
  readonly slug: string | null;
  readonly photo: "aucune" | "a_valider" | "validee" | "a_refaire";
  /** Une vraie photo est conservée ET n'a pas été retirée de l'affichage : la console peut la montrer. */
  readonly photoAffichee: boolean;
  /** Repère de la photo montrée (`empreintePhotoVue`), rendu à l'action « Retirer la photo ». */
  readonly photoVue?: string | null;
  /** Phrase du motif du dernier refus de photo, tant que la photo est « à refaire ». */
  readonly motifPhoto: string | null;
  readonly accordLe: Date | null;
  /** Version de la clause confirmée (preuve), avec la date. */
  readonly accordVersion: string | null;
  readonly retireLe: Date | null;
  /** `personne` | `fin_contrat` | `retrait_reseau` (ou autre valeur écrite par la console). */
  readonly retirePar: string | null;
  /** Date du refus actif « Je ne souhaite pas de page », sinon `null` (absent = `null`). */
  readonly refusLe?: Date | null;
  /** [B3a2] Date du dernier e-mail d'invitation à la page réellement parti, sinon `null`. */
  readonly derniereInvitationPage?: Date | null;
  /** [B3a2] « ok » : le bouton « Inviter à créer sa page » est proposé ; sinon le motif, en phrase. */
  readonly invitable?: MotifSansInvitation | "ok";
  /** [B3a2] Le bouton « Demander le nouvel accord » est proposé (fiche non publiée, accord pas encore v2). */
  readonly accordARenouveler?: boolean;
  /** [B3a2] `equipe.ma_page_v2` allumé : sinon le bloc n'affiche aucune invitation. */
  readonly invitationAllumee?: boolean;
  /** [B3b] Invitation automatique : allumée depuis cette date (lecture seule), `null` = éteinte. */
  readonly invitationAutoDepuis?: Date | null;
}

interface Ligne {
  readonly id: string;
  readonly slug: string;
  readonly status: string;
  readonly photoEtat: string;
  readonly photoKind?: string;
  readonly photoUrl256?: string | null;
  readonly photoRefusMotif: string | null;
  readonly pageClauseAccordAt: Date | null;
  readonly pageClauseAccordVersion?: string | null;
  readonly publicationConsentAt: Date | null;
  readonly withdrawnAt: Date | null;
  readonly withdrawnBy: string | null;
}

const VIDE: PageEquipeDeLApporteur = {
  etat: "aucune",
  membreId: null,
  slug: null,
  photo: "aucune",
  photoAffichee: false,
  motifPhoto: null,
  accordLe: null,
  accordVersion: null,
  retireLe: null,
  retirePar: null,
};

/** Pure : ce que la ligne `TeamMember` dit à la console. */
export function pageEquipeDepuisLigne(l: Ligne | null): PageEquipeDeLApporteur {
  if (!l) return VIDE;
  const etat: EtatPageEquipe =
    l.status === "publie"
      ? "en_ligne"
      : l.status === "a_valider"
        ? "en_relecture"
        : l.status === "en_apercu"
          ? "apercu_personne"
          : l.status === "retire"
            ? "retiree"
            : "brouillon";
  const photo =
    l.photoEtat === "a_valider" || l.photoEtat === "validee" || l.photoEtat === "a_refaire"
      ? l.photoEtat
      : "aucune";
  return {
    etat,
    membreId: l.id,
    slug: l.slug,
    photo,
    photoAffichee: photo !== "aucune" && l.photoKind === "reelle" && Boolean(l.photoUrl256),
    photoVue: l.photoUrl256 ? empreintePhotoVue(l.photoUrl256) : null,
    motifPhoto:
      photo === "a_refaire" && l.photoRefusMotif ? texteMotifRefusPhoto(l.photoRefusMotif) : null,
    accordLe: l.pageClauseAccordAt ?? l.publicationConsentAt,
    accordVersion: l.pageClauseAccordAt ? (l.pageClauseAccordVersion ?? null) : null,
    retireLe: l.withdrawnAt,
    retirePar: l.withdrawnBy,
  };
}

export async function lirePageEquipeDeLApporteur(
  apporteurId: string,
): Promise<PageEquipeDeLApporteur> {
  const l = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: apporteurId },
    select: {
      id: true,
      slug: true,
      status: true,
      photoEtat: true,
      photoKind: true,
      photoUrl256: true,
      photoRefusMotif: true,
      pageClauseAccordAt: true,
      pageClauseAccordVersion: true,
      publicationConsentAt: true,
      withdrawnAt: true,
      withdrawnBy: true,
    },
  });
  const refus = await refusActif(apporteurId).catch(() => null);
  const auto = (await lireInterrupteursEquipe([CLES_EQUIPE.invitationAuto]))[
    CLES_EQUIPE.invitationAuto
  ];
  const base = {
    ...pageEquipeDepuisLigne(l),
    refusLe: refus?.depuis ?? null,
    invitationAutoDepuis: auto.actif ? auto.depuis : null,
  };
  // Interrupteur éteint : aucune lecture de plus, aucun bouton.
  if (!(await maPageV2Active())) return { ...base, invitationAllumee: false };
  const [invitation, accord, envoi] = await Promise.all([
    eligibiliteInvitationPage(apporteurId).catch(() => null),
    eligibiliteAccordV2(apporteurId).catch(() => null),
    prisma.emailLog
      .findFirst({
        where: {
          template: "apporteur-page-invitation",
          entityType: "ApporteurReseau",
          entityId: apporteurId,
          status: "sent",
        },
        orderBy: { sentAt: "desc" },
        select: { sentAt: true },
      })
      .catch(() => null),
  ]);
  return {
    ...base,
    invitationAllumee: true,
    derniereInvitationPage: envoi?.sentAt ?? null,
    invitable: invitation === null ? "non_signe" : invitation.ok ? "ok" : invitation.motif,
    accordARenouveler: accord?.ok === true,
  };
}

export interface FicheEquipeALier {
  readonly id: string;
  /** Prénom seulement : la page publique ne porte jamais le nom de famille. */
  readonly prenom: string;
  readonly slug: string;
  readonly statut: string;
}

/** Fiches équipe pas encore reliées à un dossier apporteur (les plus récentes d'abord, 50 au plus). */
export async function lireFichesEquipeALier(): Promise<FicheEquipeALier[]> {
  const lignes = await prisma.teamMember.findMany({
    where: { apporteurReseauId: null, erasureRequestedAt: null, status: { not: "retire" } },
    select: { id: true, firstName: true, slug: true, status: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return lignes.map((l) => ({ id: l.id, prenom: l.firstName, slug: l.slug, statut: l.status }));
}

// ── Colonne « Page » de la liste des apporteurs (CON-2b) : lecture seule, lectures groupées ──

export type EtatColonnePageCle =
  | "en_ligne"
  | "retiree"
  | "a_valider"
  | "en_apercu"
  | "photo_a_refaire"
  | "refus"
  | "invitee"
  | "pas_invitee";

export interface EtatColonnePage {
  readonly etat: EtatColonnePageCle;
  readonly libelle: string;
  readonly le?: Date;
}

const LIBELLES_COLONNE: Record<Exclude<EtatColonnePageCle, "invitee">, string> = {
  en_ligne: "En ligne",
  retiree: "Retirée",
  a_valider: "À valider",
  en_apercu: "Aperçu en relecture",
  photo_a_refaire: "Photo à refaire",
  refus: "Ne souhaite pas de page",
  pas_invitee: "Pas invitée",
};

/** Une table pas encore migrée (fenêtre app/worker) = aucune ligne. */
async function tolerant<T>(lecture: () => Promise<T[]>): Promise<T[]> {
  try {
    return await lecture();
  } catch (e) {
    if (estTableAbsente(e)) return [];
    throw e;
  }
}

function jourMois(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
  });
}

/**
 * Où en est la page de chaque apporteur : au plus quatre requêtes pour toute la liste (fiche,
 * refus, registre des invitations, repli sur les e-mails envoyés). Priorité : en ligne, retirée, à valider, aperçu en relecture,
 * photo à refaire, refus, invitée, pas invitée. Aucun état « ouvert » : aucun suivi de lecture.
 */
export async function lirePagesEquipeDesApporteurs(
  ids: string[],
): Promise<Record<string, EtatColonnePage>> {
  const sortie: Record<string, EtatColonnePage> = {};
  if (ids.length === 0) return sortie;

  const [membres, refus, invitations, envois] = await Promise.all([
    tolerant(() =>
      prisma.teamMember.findMany({
        where: { apporteurReseauId: { in: ids } },
        select: { apporteurReseauId: true, status: true, photoEtat: true },
      }),
    ),
    tolerant(() =>
      prisma.teamPageRefus.findMany({
        where: { apporteurId: { in: ids }, annuleAt: null },
        select: { apporteurId: true, annuleAt: true },
      }),
    ),
    // [CON-2c] Registre des invitations (rang 0, mise en file réussie) : date de mise en file.
    tolerant(() =>
      prisma.teamPageInvitation.findMany({
        where: { apporteurId: { in: ids }, rang: 0, resultat: "envoye" },
        orderBy: { enfileeAt: "desc" },
        select: { apporteurId: true, enfileeAt: true },
      }),
    ),
    // Repli : invitations parties avant la table (aucune ligne de registre).
    tolerant(() =>
      prisma.emailLog.findMany({
        where: {
          template: "apporteur-page-invitation",
          entityType: "ApporteurReseau",
          entityId: { in: ids },
          status: "sent",
        },
        orderBy: { sentAt: "desc" },
        select: { entityId: true, sentAt: true },
      }),
    ),
  ]);

  const fiche = new Map(membres.map((m) => [m.apporteurReseauId, m]));
  const refuse = new Set(refus.filter((r) => r.annuleAt === null).map((r) => r.apporteurId));
  const dernierEnvoi = new Map<string, Date>();
  for (const i of invitations) {
    if (!dernierEnvoi.has(i.apporteurId)) dernierEnvoi.set(i.apporteurId, i.enfileeAt);
  }
  for (const e of envois) {
    if (e.entityId && e.sentAt && !dernierEnvoi.has(e.entityId)) {
      dernierEnvoi.set(e.entityId, e.sentAt);
    }
  }

  for (const id of ids) {
    const m = fiche.get(id);
    const simple = (etat: Exclude<EtatColonnePageCle, "invitee">): EtatColonnePage => ({
      etat,
      libelle: LIBELLES_COLONNE[etat],
    });
    if (m?.status === "publie") sortie[id] = simple("en_ligne");
    else if (m?.status === "retire") sortie[id] = simple("retiree");
    else if (m?.status === "a_valider") sortie[id] = simple("a_valider");
    else if (m?.status === "en_apercu") sortie[id] = simple("en_apercu");
    else if (m?.photoEtat === "a_refaire") sortie[id] = simple("photo_a_refaire");
    else if (refuse.has(id)) sortie[id] = simple("refus");
    else if (dernierEnvoi.has(id)) {
      const le = dernierEnvoi.get(id)!;
      sortie[id] = { etat: "invitee", libelle: `Invitée le ${jourMois(le)}`, le };
    } else sortie[id] = simple("pas_invitee");
  }
  return sortie;
}
