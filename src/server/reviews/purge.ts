// Purge des avis par durée de conservation (lot L12). Aucun `server-only` : tourne dans le WORKER.
//
// Règles (src/lib/reviews/durees.ts, plan §6.12) — et rien d'autre :
//   1. invitation créée il y a plus de 6 mois                    → adresse, empreinte de l'adresse, prénom, entreprise VIDÉS (la ligne n'est jamais supprimée) ;
//   2. avis JAMAIS publié (ni `premiere_publication_at`, ni `published_at`), créé il y a plus de
//      12 mois, statut pending/rejected/hidden/archived          → NEUTRALISÉ (nom, texte, titre,
//      entreprise, adresse, IP remplacés ; photo privée retirée ; statut « archivé ») ;
//   3. avis publié il y a plus de 12 mois                        → `contact_email_enc` vidé (le texte
//      public n'est pas touché) ;
//   4. avis publié dont l'expérience date de plus de 5 ans       → passe « archivé » (jamais supprimé).
//
// ⛔ AUCUN `delete` : le plan dit « supprimé » pour 1 et 2, mais la règle du propriétaire (cliquet 39-5,
// `tests/unit/ci/rgpd-les-suppressions-ne-font-que-baisser.spec.ts`) est « on neutralise, on ne supprime
// pas ». Passer à la suppression dure est une décision de Will (et un relèvement du cliquet), pas de ce lot.
// Un avis PUBLIÉ n'est jamais neutralisé : la sélection ET l'écriture exigent « jamais publié ».
// Mode « essai » : rien n'est écrit, seulement un décompte (sans nom). Table absente (P2021) : rien.
import { prisma } from "@/lib/prisma";
import { deleteCv } from "@/server/careers/cv-storage";
import {
  aArchiverApresCinqAns,
  DUREE_AFFICHAGE_ANS,
  DUREE_AVIS_NON_PUBLIE_MOIS,
  DUREE_EMAIL_CONTACT_APRES_PUBLICATION_MOIS,
  DUREE_INVITATION_MOIS,
  limiteEcheance,
} from "@/lib/reviews/durees";

export type ModePurgeAvis = "essai" | "appliquer";

/** Lot maximal par règle et par passage : une purge ne doit jamais monopoliser la base. */
export const PURGE_AVIS_MAX_PAR_REGLE = 200;

export interface BilanPurgeAvis {
  mode: ModePurgeAvis;
  invitationsVidees: number;
  avisClientsNeutralises: number;
  avisCollaborateursNeutralises: number;
  emailsDeContactVides: number;
  avisArchives: number;
  /** Vrai si une table manquait : aucune règle n'a tourné. */
  enAttenteDeMigration: boolean;
}

/** Texte qui remplace le nom et l'avis d'un avis jamais publié échu. */
export const MARQUE_NEUTRALISE = "[effacé]";

const NON_PUBLIES = ["pending", "rejected", "hidden", "archived"] as const;

function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

export async function purgerAvis(
  mode: ModePurgeAvis,
  maintenant: Date = new Date(),
): Promise<BilanPurgeAvis> {
  const bilan: BilanPurgeAvis = {
    mode,
    invitationsVidees: 0,
    avisClientsNeutralises: 0,
    avisCollaborateursNeutralises: 0,
    emailsDeContactVides: 0,
    avisArchives: 0,
    enAttenteDeMigration: false,
  };
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return bilan;
  const ecrire = mode === "appliquer";

  try {
    // 1. Invitations échues : les données de personne partent, la ligne (clé d'idempotence) reste.
    const limiteInv = limiteEcheance(maintenant, DUREE_INVITATION_MOIS);
    const invitations = await prisma.reviewInvitation.findMany({
      where: { creeAt: { lt: limiteInv }, NOT: { emailEnc: "" } },
      select: { id: true },
      orderBy: { creeAt: "asc" },
      take: PURGE_AVIS_MAX_PAR_REGLE,
    });
    bilan.invitationsVidees = invitations.length;
    if (ecrire && invitations.length > 0) {
      await prisma.reviewInvitation.updateMany({
        where: { id: { in: invitations.map((i) => i.id) } },
        data: { emailEnc: "", emailHash: "", prenomEnc: null, entreprise: null },
      });
    }

    // 2. Avis jamais publiés, échus : neutralisés (déjà neutralisé = exclu, donc idempotent).
    const limiteNonPublie = limiteEcheance(maintenant, DUREE_AVIS_NON_PUBLIE_MOIS);
    const filtreNonPublie = {
      status: { in: [...NON_PUBLIES] },
      premierePublicationAt: null,
      publishedAt: null,
      createdAt: { lt: limiteNonPublie },
    };
    const clients = await prisma.customerReview.findMany({
      where: { ...filtreNonPublie, NOT: { comment: MARQUE_NEUTRALISE } },
      select: { id: true, photoStoragePath: true },
      take: PURGE_AVIS_MAX_PAR_REGLE,
    });
    bilan.avisClientsNeutralises = clients.length;
    if (ecrire && clients.length > 0) {
      const r = await prisma.customerReview.updateMany({
        where: { ...filtreNonPublie, id: { in: clients.map((c) => c.id) } },
        data: {
          authorFirstName: MARQUE_NEUTRALISE,
          authorLastInitial: "",
          comment: MARQUE_NEUTRALISE,
          title: null,
          companyName: null,
          contactEmailEnc: null,
          ipHash: null,
          photoStoragePath: null,
          photoUrl: null,
          status: "archived",
        },
      });
      bilan.avisClientsNeutralises = r.count;
      for (const c of clients) await deleteCv(c.photoStoragePath).catch(() => undefined);
    }
    const collabs = await prisma.collaboratorReview.findMany({
      where: { ...filtreNonPublie, NOT: { commentaire: MARQUE_NEUTRALISE } },
      select: { id: true, photoStoragePath: true },
      take: PURGE_AVIS_MAX_PAR_REGLE,
    });
    bilan.avisCollaborateursNeutralises = collabs.length;
    if (ecrire && collabs.length > 0) {
      const r = await prisma.collaboratorReview.updateMany({
        where: { ...filtreNonPublie, id: { in: collabs.map((c) => c.id) } },
        data: {
          auteurPrenom: MARQUE_NEUTRALISE,
          auteurInitiale: "",
          commentaire: MARQUE_NEUTRALISE,
          titre: null,
          villeNom: null,
          contactEmailEnc: null,
          ipHash: null,
          photoStoragePath: null,
          photoUrl: null,
          status: "archived",
        },
      });
      bilan.avisCollaborateursNeutralises = r.count;
      for (const c of collabs) await deleteCv(c.photoStoragePath).catch(() => undefined);
    }

    // 3. Adresse de contact des avis publiés depuis plus de 12 mois.
    const limiteEmail = limiteEcheance(maintenant, DUREE_EMAIL_CONTACT_APRES_PUBLICATION_MOIS);
    const filtreEmail = {
      contactEmailEnc: { not: null },
      OR: [
        { premierePublicationAt: { lt: limiteEmail } },
        { premierePublicationAt: null, publishedAt: { lt: limiteEmail } },
      ],
    };
    const [nbClients, nbCollabs] = await Promise.all([
      prisma.customerReview.count({ where: filtreEmail }),
      prisma.collaboratorReview.count({ where: filtreEmail }),
    ]);
    bilan.emailsDeContactVides = nbClients + nbCollabs;
    if (ecrire && bilan.emailsDeContactVides > 0) {
      await prisma.customerReview.updateMany({
        where: filtreEmail,
        data: { contactEmailEnc: null },
      });
      await prisma.collaboratorReview.updateMany({
        where: filtreEmail,
        data: { contactEmailEnc: null },
      });
    }

    // 4. Archivage (jamais suppression) des avis clients dont l'expérience a plus de 5 ans.
    const publies = await prisma.customerReview.findMany({
      where: {
        status: "published",
        dateExperience: { lt: limiteEcheance(maintenant, DUREE_AFFICHAGE_ANS * 12) },
      },
      select: { id: true, dateExperience: true },
      orderBy: { dateExperience: "asc" },
      take: PURGE_AVIS_MAX_PAR_REGLE,
    });
    const anciens = publies.filter((p) => aArchiverApresCinqAns(p.dateExperience, maintenant));
    bilan.avisArchives = anciens.length;
    if (ecrire && anciens.length > 0) {
      await prisma.customerReview.updateMany({
        where: { id: { in: anciens.map((a) => a.id) }, status: "published" },
        data: { status: "archived" },
      });
    }
  } catch (err) {
    if (tableAbsente(err)) return { ...bilan, enAttenteDeMigration: true };
    throw err;
  }
  return bilan;
}
