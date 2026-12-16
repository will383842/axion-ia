/**
 * [E2] Enregistrement d'une demande venue d'une page de collaborateur.
 *
 * Une ligne `team_member_demandes` par `Submission` ; la décision « informer, avec ou sans
 * coordonnées » est prise ICI, une seule fois, côté application. Rien n'est envoyé : l'e-mail au
 * collaborateur est envoyé par `informerCollaborateur` (E4b) juste après l'écriture ; `informe` vaut
 * `true` seulement si l'e-mail est en file (`transmiseAt` posé). `fenetreFinAt` n'est jamais posé
 * ici (E9b).
 */
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { aAccordPageV2 } from "@/features/apporteurs-reseau/page-equipe-regles";
import { estOpposee } from "@/server/email/opposition";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { decisionInformation, type Informe } from "./decision";
import { entrepriseLibre } from "./entreprise-libre";
import { reprendreSansFenetre } from "./fenetre";
import { informerCollaborateur } from "./informer";
import { lireInformation } from "./reglages";
import { affecterApresDemande } from "@/features/apporteurs-reseau/affectation-demande-page";

export interface MembreDemande {
  id: string;
  slug: string;
  prenom: string;
  apporteurReseauId: string | null;
  publicationConsentVersion: string | null;
}

export interface ArgsEnregistrerDemandePage {
  submissionId: string;
  membre: MembreDemande;
  /** 14 chiffres validés, ou `null`. */
  siret: string | null;
  rappelSouhaite: boolean;
  /** Non stocké ici : seulement pour l'e-mail du collaborateur (E4b). */
  contact: { nom: string; email: string; telephone: string | null };
  /** Non stocké ici. */
  message: string;
  ville: string | null;
  /** Non stocké ici. */
  entreprise: string | null;
}

function codeErreur(e: unknown): string | undefined {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

/** Adresse du collaborateur = e-mail du dossier `ApporteurReseau` (jamais `contactEmailEnc`). */
async function collaborateurOppose(apporteurId: string | null): Promise<boolean> {
  // Pas de dossier, adresse illisible ou contrôle impossible : dans le doute, on n'écrit pas.
  if (!apporteurId) return true;
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { email: true },
    });
    const adresse = a ? decryptPii(a.email) : null;
    if (!adresse) return true;
    return await estOpposee(adresse);
  } catch {
    return true;
  }
}

async function avenantAccepte(apporteurId: string | null): Promise<string | null> {
  if (!apporteurId) return null;
  try {
    const a = await prisma.teamPageAvenant.findFirst({
      where: { apporteurId, statut: "accepte" },
      select: { id: true },
    });
    return a?.id ?? null;
  } catch {
    // P2021 (table absente) ou toute autre erreur : aucun avenant.
    return null;
  }
}

/** E4b : jamais bloquant, la demande est déjà écrite. `true` seulement si l'e-mail est en file. */
async function informer(
  id: string,
  membre: MembreDemande,
  args: ArgsEnregistrerDemandePage,
  motif: Informe,
  avenantPageId: string | null,
  maintenant: Date,
): Promise<boolean> {
  if (
    motif !== "avec_coordonnees" &&
    motif !== "sans_coordonnees_deja_suivie" &&
    motif !== "sans_coordonnees_sans_siret"
  ) {
    // DEM-1f : rien n'est envoyé, donc aucune fenêtre ; Axion-IA.com a la main (interrupteur allumé).
    await reprendreSansFenetre({ id, memberId: membre.id }, maintenant);
    return false;
  }
  try {
    const r = await informerCollaborateur(
      {
        id,
        memberId: membre.id,
        apporteurId: membre.apporteurReseauId,
        siret: args.siret,
        informe: motif,
        avenantPageId,
      },
      {
        contact: args.contact,
        message: args.message,
        ville: args.ville,
        entreprise: args.entreprise,
        rappelSouhaite: args.rappelSouhaite,
        recueAt: maintenant,
      },
      maintenant,
    );
    return r.informe;
  } catch (err) {
    console.error("[equipe-demande] information non envoyée :", codeErreur(err) ?? "erreur");
    await reprendreSansFenetre({ id, memberId: membre.id }, maintenant);
    return false;
  }
}

export async function enregistrerDemandePage(
  args: ArgsEnregistrerDemandePage,
  maintenant: Date = new Date(),
): Promise<{ informe: boolean; avecCoordonnees: boolean }> {
  const { membre, submissionId, siret } = args;

  const [interrupteurInformer, etat, opposeCollaborateur] = await Promise.all([
    interrupteurEquipeActif(CLES_EQUIPE.informerCollaborateur),
    lireInformation(membre.id),
    collaborateurOppose(membre.apporteurReseauId),
  ]);
  const libre = siret ? await entrepriseLibre(siret, maintenant) : null;

  const { motif, avecCoordonnees } = decisionInformation({
    interrupteurInformer,
    reglage: etat.etat,
    accordV2: aAccordPageV2(membre),
    opposeCollaborateur,
    siret,
    entrepriseLibre: libre,
  });
  const avenantPageId = avecCoordonnees ? await avenantAccepte(membre.apporteurReseauId) : null;

  try {
    const ligne = await prisma.teamMemberDemande.create({
      data: {
        submissionId,
        memberId: membre.id,
        apporteurId: membre.apporteurReseauId,
        siret,
        siren: siret ? siret.slice(0, 9) : null,
        rappelSouhaite: args.rappelSouhaite,
        informe: motif satisfies Informe,
        ...(avenantPageId ? { avenantPageId } : {}),
      },
      select: { id: true },
    });
    try {
      await prisma.teamMemberEvent.create({
        data: {
          memberId: membre.id,
          action: "demande.recue",
          actor: "systeme",
          details: { demandeId: ligne.id, informe: motif },
        },
      });
    } catch (err) {
      console.error("[equipe-demande] événement non écrit :", codeErreur(err) ?? "erreur");
    }
    // Partie B : jamais bloquant, interrupteur éteint = aucun effet.
    await affecterApresDemande(ligne.id, maintenant);
    return {
      informe: await informer(ligne.id, membre, args, motif, avenantPageId, maintenant),
      avecCoordonnees,
    };
  } catch (err) {
    if (codeErreur(err) !== "P2002") throw err;
    // Deuxième appel pour la même demande : aucune seconde ligne.
    const existante = await prisma.teamMemberDemande.findUnique({
      where: { submissionId },
      select: { transmiseAt: true, informe: true },
    });
    return {
      informe: existante?.transmiseAt != null,
      avecCoordonnees: existante?.informe === "avec_coordonnees",
    };
  }
}
