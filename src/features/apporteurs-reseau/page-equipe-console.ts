import "server-only";

/**
 * Lot 39, PR 6 — le bloc « Page équipe » de la fiche apporteur de la console : LECTURE seule.
 *
 * Ne rend que des faits sans donnée personnelle : état de la page, état de la photo, motif de refus (identifiant
 * fermé, rendu en phrase), date de l'accord, cause d'un retrait. Ni nom, ni adresse, ni contenu des réponses.
 */
import { prisma } from "@/lib/prisma";

import { texteMotifRefusPhoto } from "./page-equipe-regles";

export type EtatPageEquipe = "aucune" | "en_relecture" | "en_ligne" | "retiree" | "brouillon";

export interface PageEquipeDeLApporteur {
  readonly etat: EtatPageEquipe;
  /** Identifiant de la fiche collaborateur (lien vers la console), jamais affiché. */
  readonly membreId: string | null;
  readonly slug: string | null;
  readonly photo: "aucune" | "a_valider" | "validee" | "a_refaire";
  /** Une vraie photo est conservée ET n'a pas été retirée de l'affichage : la console peut la montrer. */
  readonly photoAffichee: boolean;
  /** Phrase du motif du dernier refus de photo, tant que la photo est « à refaire ». */
  readonly motifPhoto: string | null;
  readonly accordLe: Date | null;
  /** Version de la clause confirmée (preuve), avec la date. */
  readonly accordVersion: string | null;
  readonly retireLe: Date | null;
  /** `personne` | `fin_contrat` | `retrait_reseau` (ou autre valeur écrite par la console). */
  readonly retirePar: string | null;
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
  return pageEquipeDepuisLigne(l);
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
