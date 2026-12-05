// Purge des avis par durée de conservation (lot L12). Aucun `server-only` : tourne dans le WORKER.
//
// Règles (src/lib/reviews/durees.ts, plan §6.12) — et rien d'autre :
//   1. invitation sans avis, créée il y a plus de 6 mois        → supprimée ;
//      invitation reliée à un avis (la ligne doit rester)        → seules ses données de personne
//      (adresse, prénom, entreprise) sont vidées ;
//   2. avis JAMAIS publié (ni `premiere_publication_at`, ni `published_at`), créé il y a plus de
//      12 mois, statut pending/rejected/hidden/archived          → supprimé (+ photo privée) ;
//   3. avis publié il y a plus de 12 mois                        → `contact_email_enc` vidé (le texte
//      public n'est pas touché) ;
//   4. avis publié dont l'expérience date de plus de 5 ans       → passe « archivé » (jamais supprimé).
//
// ⛔ Un avis publié n'est JAMAIS supprimé ici : chaque suppression filtre sur « jamais publié », dans la
// sélection ET dans l'écriture. Mode « essai » : rien n'est écrit, seulement un décompte (sans nom).
// Table absente (migration pas encore passée, P2021) : rien n'est fait, pas d'exception.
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
  invitationsSupprimees: number;
  invitationsVidees: number;
  avisClientsSupprimes: number;
  avisCollaborateursSupprimes: number;
  emailsDeContactVides: number;
  avisArchives: number;
  /** Vrai si une table manquait : aucune règle n'a tourné. */
  enAttenteDeMigration: boolean;
}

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
    invitationsSupprimees: 0,
    invitationsVidees: 0,
    avisClientsSupprimes: 0,
    avisCollaborateursSupprimes: 0,
    emailsDeContactVides: 0,
    avisArchives: 0,
    enAttenteDeMigration: false,
  };
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return bilan;
  const ecrire = mode === "appliquer";

  try {
    // 1. Invitations échues.
    const limiteInv = limiteEcheance(maintenant, DUREE_INVITATION_MOIS);
    const invitations = await prisma.reviewInvitation.findMany({
      where: { creeAt: { lt: limiteInv } },
      select: {
        id: true,
        emailEnc: true,
        avisClient: { select: { id: true } },
        avisCollaborateur: { select: { id: true } },
      },
      orderBy: { creeAt: "asc" },
      take: PURGE_AVIS_MAX_PAR_REGLE,
    });
    const aSupprimer = invitations.filter((i) => !i.avisClient && !i.avisCollaborateur);
    // Déjà vidée (adresse « ») : rien à refaire.
    const aVider = invitations.filter(
      (i) => (i.avisClient || i.avisCollaborateur) && i.emailEnc !== "",
    );
    bilan.invitationsSupprimees = aSupprimer.length;
    bilan.invitationsVidees = aVider.length;
    if (ecrire && aSupprimer.length > 0) {
      // Filtre répété dans l'écriture : une invitation qui vient de recevoir un avis est gardée.
      await prisma.reviewInvitation.deleteMany({
        where: {
          id: { in: aSupprimer.map((i) => i.id) },
          avisClient: { is: null },
          avisCollaborateur: { is: null },
        },
      });
    }
    if (ecrire && aVider.length > 0) {
      await prisma.reviewInvitation.updateMany({
        where: { id: { in: aVider.map((i) => i.id) } },
        data: { emailEnc: "", prenomEnc: null, entreprise: null },
      });
    }

    // 2. Avis jamais publiés, échus.
    const limiteNonPublie = limiteEcheance(maintenant, DUREE_AVIS_NON_PUBLIE_MOIS);
    const filtreNonPublie = {
      status: { in: [...NON_PUBLIES] },
      premierePublicationAt: null,
      publishedAt: null,
      createdAt: { lt: limiteNonPublie },
    };
    const clients = await prisma.customerReview.findMany({
      where: filtreNonPublie,
      select: { id: true, photoStoragePath: true },
      take: PURGE_AVIS_MAX_PAR_REGLE,
    });
    bilan.avisClientsSupprimes = clients.length;
    if (ecrire && clients.length > 0) {
      const r = await prisma.customerReview.deleteMany({
        where: { ...filtreNonPublie, id: { in: clients.map((c) => c.id) } },
      });
      bilan.avisClientsSupprimes = r.count;
      for (const c of clients) await deleteCv(c.photoStoragePath).catch(() => undefined);
    }
    const collabs = await prisma.collaboratorReview.findMany({
      where: filtreNonPublie,
      select: { id: true, photoStoragePath: true },
      take: PURGE_AVIS_MAX_PAR_REGLE,
    });
    bilan.avisCollaborateursSupprimes = collabs.length;
    if (ecrire && collabs.length > 0) {
      const r = await prisma.collaboratorReview.deleteMany({
        where: { ...filtreNonPublie, id: { in: collabs.map((c) => c.id) } },
      });
      bilan.avisCollaborateursSupprimes = r.count;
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
