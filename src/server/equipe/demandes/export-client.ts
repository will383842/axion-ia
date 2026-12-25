/**
 * RGPD C3 (art. 15) : ce que le régime « garde » écrit sur le CLIENT dans `team_member_demandes`.
 *
 * Neuf champs : l'heure de l'appel déclaré, son issue, le second essai (date, issue), l'heure promise au client, l'e-mail témoin, le créneau choisi et
 * « rien reçu ». Jamais `verification*`, `derogation*` ni l'identifiant de l'apporteur : ce sont des notes internes
 * ou des données sur un tiers (art. 15.4). Lecture seule, aucune écriture.
 */
import { dechiffrerParoleOuNull } from "@/lib/chiffrer-parole";
import {
  estTableAbsente,
  estTableOuColonneAbsente,
} from "@/lib/commercial-application/reponse-entrante";
import { prisma } from "@/lib/prisma";
import { REGIME_APPEL_V4 } from "@/features/apporteurs-reseau/option-appel";

export interface DemandeGardeExportee {
  readonly submissionId: string;
  readonly rappelPersonneAt: Date | null;
  readonly rappelPersonneIssue: string | null;
  readonly secondEssaiAt: Date | null;
  readonly secondEssaiIssue: string | null;
  readonly promesseClientAt: Date | null;
  readonly clientTemoinEnvoyeAt: Date | null;
  readonly clientCreneau: string | null;
  readonly clientCreneauAt: Date | null;
  readonly clientRienRecuAt: Date | null;
}

export async function exporterDemandesGardePour(
  submissionIds: readonly string[],
): Promise<DemandeGardeExportee[]> {
  if (submissionIds.length === 0) return [];
  try {
    const lignes = await prisma.teamMemberDemande.findMany({
      where: { submissionId: { in: [...submissionIds] } },
      select: {
        submissionId: true,
        rappelPersonneAt: true,
        rappelPersonneIssue: true,
        secondEssaiAt: true,
        secondEssaiIssue: true,
        promesseClientAt: true,
        clientTemoinEnvoyeAt: true,
        clientCreneau: true,
        clientCreneauAt: true,
        clientRienRecuAt: true,
      },
    });
    // Une demande sans aucune trace du régime n'apprend rien à la personne : elle ne sort pas.
    return lignes.filter(
      (l) =>
        l.rappelPersonneAt ||
        l.rappelPersonneIssue ||
        l.secondEssaiAt ||
        l.secondEssaiIssue ||
        l.promesseClientAt ||
        l.clientTemoinEnvoyeAt ||
        l.clientCreneau ||
        l.clientCreneauAt ||
        l.clientRienRecuAt,
    );
  } catch (e) {
    if (estTableAbsente(e)) return []; // table pas encore migrée (fenêtre app/worker)
    throw e;
  }
}

/** Une déclaration du journal d'appel, telle que la voit le client : date, moyen, suite, motif, personne jointe, note. */
export interface DeclarationAppelExportee {
  readonly nature: string;
  readonly faitLe: Date;
  readonly moyen: string;
  readonly suite: string | null;
  readonly motifSansSuite: string | null;
  /**
   * Jamais le texte : la personne jointe peut être un tiers (art. 15.4). Seulement l'indication qu'une personne a été
   * jointe, à examiner à la main si la personne le demande.
   */
  readonly personneJointeIndiquee: boolean;
  /** Déchiffrée, seulement pour une ligne saisie par l'apporteur ; NULL quand la note est celle de l'équipe (interne). */
  readonly note: string | null;
  /** Vrai quand un élément a été retenu (note d'équipe, personne jointe) : examen à la main avant tout envoi. */
  readonly elementRetenu: boolean;
}

export interface DemandeAppelExportee {
  readonly submissionId: string;
  readonly etat: string | null;
  readonly jusquLe: Date | null;
  readonly prolongations: number | null;
  readonly prisLe: Date | null;
  readonly declarations: readonly DeclarationAppelExportee[];
  /** Nombre de lignes dont un élément a été retenu : examen à la main. */
  readonly elementsRetenus: number;
}

/**
 * RGPD art. 15 : ses demandes au régime « appel » et les lignes du journal qui les concernent.
 * Jamais l'identité de l'apporteur (ni son identifiant), `saisi_par`, `auteur`, ni `controle_*`, ni la note d'une ligne saisie par l'équipe, ni le texte de la personne jointe (un tiers possible) : retenus et signalés (`elementRetenu`) : notes internes
 * et données sur un tiers (art. 15.4). Lecture seule.
 */
export async function exporterAppelsPour(
  submissionIds: readonly string[],
): Promise<DemandeAppelExportee[]> {
  if (submissionIds.length === 0) return [];
  try {
    const demandes = await prisma.teamMemberDemande.findMany({
      where: { submissionId: { in: [...submissionIds] }, regime: REGIME_APPEL_V4 },
      select: {
        id: true,
        submissionId: true,
        appelEtat: true,
        appelJusquAt: true,
        appelProlongations: true,
        appelPrisAt: true,
      },
    });
    if (demandes.length === 0) return [];
    const lignes = await prisma.teamMemberDemandeAppel.findMany({
      where: { demandeId: { in: demandes.map((d) => d.id) } },
      orderBy: { faitAt: "asc" },
      select: {
        demandeId: true,
        nature: true,
        faitAt: true,
        moyen: true,
        suite: true,
        motifSansSuite: true,
        personneJointe: true,
        note: true,
        // Sert seulement à décider ce qui sort ; jamais rendu.
        saisiPar: true,
      },
    });
    return demandes.map((d) => {
      const declarations = lignes
        .filter((l) => l.demandeId === d.id)
        .map((l) => {
          // Une ligne saisie par l'équipe (`saisiPar` rempli) porte une note interne : retenue (art. 15.4).
          const noteInterne = l.saisiPar != null && l.note != null;
          const personneJointeIndiquee = l.personneJointe != null;
          return {
            nature: l.nature,
            faitLe: l.faitAt,
            moyen: l.moyen,
            suite: l.suite,
            motifSansSuite: l.motifSansSuite,
            personneJointeIndiquee,
            note: l.saisiPar != null ? null : dechiffrerParoleOuNull(l.note),
            elementRetenu: noteInterne || personneJointeIndiquee,
          };
        });
      return {
        submissionId: d.submissionId,
        etat: d.appelEtat,
        jusquLe: d.appelJusquAt,
        prolongations: d.appelProlongations,
        prisLe: d.appelPrisAt,
        declarations,
        elementsRetenus: declarations.filter((x) => x.elementRetenu).length,
      };
    });
  } catch (e) {
    if (estTableOuColonneAbsente(e)) return []; // migration pas encore jouée (fenêtre app/worker)
    throw e;
  }
}
