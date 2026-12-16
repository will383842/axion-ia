// Droits RGPD sur les AVIS (lot L12) : export art. 15 et neutralisation art. 17, par adresse e-mail.
// Trois tables : `customer_reviews`, `collaborator_reviews`, `review_invitations` (jamais mêlées :
// l'export les rend sous trois clés distinctes).
//
// ⛔ AUCUNE SUPPRESSION ici (décision du 11/11/2026 : l'effacement est un geste humain de mise à l'écart).
//   - invitations de la personne : adresse, prénom et entreprise vidés, lien révoqué (la ligne reste,
//     elle garde la clé d'idempotence) ;
//   - avis de la personne : `contact_email_enc` et `ip_hash` vidés ; un avis PUBLIÉ passe « masqué »
//     (retiré du site sur demande, jamais supprimé). Le texte d'un avis jamais publié et sa photo
//     privée partent à 12 mois (`src/server/reviews/purge.ts`), pas ici.
// Les avis clients ne portent pas d'empreinte d'adresse (adresse chiffrée à IV aléatoire) : ils sont
// retrouvés par leur invitation, puis par un balayage borné qui déchiffre l'adresse de contact.
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";

/** Balayage des avis clients sans lien d'invitation : lots de 200, 50 lots au plus (10 000 avis). */
const LOT = 200;
const LOTS_MAX = 50;

export { CONFIRMATION_EFFACEMENT_AVIS } from "@/lib/reviews/motifs-effacement";

export interface ExportAvis {
  readonly avisClients: ReadonlyArray<Record<string, unknown>>;
  readonly avisCollaborateurs: ReadonlyArray<Record<string, unknown>>;
  readonly invitations: ReadonlyArray<Record<string, unknown>>;
  readonly avertissements: readonly string[];
}

export interface PerimetreAvis {
  readonly invitationIds: string[];
  readonly clientIds: string[];
  readonly collaborateurIds: string[];
  readonly avertissements: string[];
}

type LotAvis = ReadonlyArray<{ id: string; contactEmailEnc: string | null }>;

/** Parcourt par lots les avis à adresse chiffrée et ajoute à `ids` ceux dont l'adresse correspond. */
async function balayer(
  lire: (take: number, curseur?: string) => Promise<LotAvis>,
  norm: string,
  ids: string[],
): Promise<void> {
  let curseur: string | undefined;
  for (let n = 0; n < LOTS_MAX; n++) {
    const lot = await lire(LOT, curseur);
    if (lot.length === 0) break;
    for (const r of lot) {
      const clair = r.contactEmailEnc ? decryptPii(r.contactEmailEnc) : null;
      if (clair && normalizeEmail(clair) === norm && !ids.includes(r.id)) ids.push(r.id);
    }
    curseur = lot[lot.length - 1]!.id;
    if (lot.length < LOT) break;
  }
}

/** Retrouve tout ce que l'adresse a laissé dans les trois tables. Ne lève jamais. */
export async function trouverAvisDe(email: string): Promise<PerimetreAvis> {
  const perimetre: PerimetreAvis = {
    invitationIds: [],
    clientIds: [],
    collaborateurIds: [],
    avertissements: [],
  };
  const norm = normalizeEmail(email);
  let empreinte: string | null = null;
  try {
    empreinte = hashEmailForLookup(norm);
  } catch {
    perimetre.avertissements.push("avis : empreinte d'adresse indisponible, recherche partielle.");
  }

  try {
    if (empreinte) {
      const invs = await prisma.reviewInvitation.findMany({
        where: { emailHash: empreinte },
        select: {
          id: true,
          avisClient: { select: { id: true } },
          avisCollaborateur: { select: { id: true } },
        },
      });
      for (const i of invs) {
        perimetre.invitationIds.push(i.id);
        if (i.avisClient) perimetre.clientIds.push(i.avisClient.id);
        if (i.avisCollaborateur) perimetre.collaborateurIds.push(i.avisCollaborateur.id);
      }
    }
  } catch {
    perimetre.avertissements.push("invitations d'avis : lecture impossible, rubrique incomplète.");
  }

  // Avis sans lien d'invitation retrouvable (déposés spontanément, ou invitation purgée à 6 mois :
  // `email_hash` vidé) : balayage borné de l'adresse de contact chiffrée, pour les DEUX tables.
  try {
    await balayer(
      (take, curseur) =>
        prisma.customerReview.findMany({
          where: { contactEmailEnc: { not: null } },
          select: { id: true, contactEmailEnc: true },
          orderBy: { id: "asc" },
          take,
          ...(curseur ? { cursor: { id: curseur }, skip: 1 } : {}),
        }),
      norm,
      perimetre.clientIds,
    );
  } catch {
    perimetre.avertissements.push("avis clients : lecture impossible, rubrique incomplète.");
  }
  try {
    await balayer(
      (take, curseur) =>
        prisma.collaboratorReview.findMany({
          where: { contactEmailEnc: { not: null } },
          select: { id: true, contactEmailEnc: true },
          orderBy: { id: "asc" },
          take,
          ...(curseur ? { cursor: { id: curseur }, skip: 1 } : {}),
        }),
      norm,
      perimetre.collaborateurIds,
    );
  } catch {
    perimetre.avertissements.push("avis collaborateurs : lecture impossible, rubrique incomplète.");
  }
  return perimetre;
}

export async function exporterAvisPour(email: string): Promise<ExportAvis> {
  const p = await trouverAvisDe(email);
  const avertissements = [...p.avertissements];

  const lire = async <T>(nom: string, f: () => Promise<T[]>): Promise<T[]> => {
    try {
      return await f();
    } catch {
      avertissements.push(`${nom} : lecture impossible, rubrique incomplète.`);
      return [];
    }
  };

  const avisClients = await lire("avisClients", () =>
    p.clientIds.length === 0
      ? Promise.resolve([])
      : prisma.customerReview.findMany({
          where: { id: { in: p.clientIds } },
          orderBy: { createdAt: "desc" },
          select: {
            slug: true,
            status: true,
            rating: true,
            title: true,
            comment: true,
            authorFirstName: true,
            authorLastInitial: true,
            companyName: true,
            cityName: true,
            offre: true,
            dateExperience: true,
            origine: true,
            replyBody: true,
            premierePublicationAt: true,
            publishedAt: true,
            consentVersion: true,
            createdAt: true,
          },
        }),
  );
  const avisCollaborateurs = await lire("avisCollaborateurs", () =>
    p.collaborateurIds.length === 0
      ? Promise.resolve([])
      : prisma.collaboratorReview.findMany({
          where: { id: { in: p.collaborateurIds } },
          orderBy: { createdAt: "desc" },
          select: {
            slug: true,
            status: true,
            role: true,
            note: true,
            titre: true,
            commentaire: true,
            auteurPrenom: true,
            auteurInitiale: true,
            villeNom: true,
            collaborateurDepuis: true,
            reponse: true,
            premierePublicationAt: true,
            publishedAt: true,
            consentVersion: true,
            createdAt: true,
          },
        }),
  );
  const lignes = await lire("invitations", () =>
    p.invitationIds.length === 0
      ? Promise.resolve([])
      : prisma.reviewInvitation.findMany({
          where: { id: { in: p.invitationIds } },
          orderBy: { creeAt: "desc" },
          select: {
            publicCible: true,
            motif: true,
            offre: true,
            prenomEnc: true,
            entreprise: true,
            dateExperience: true,
            creeAt: true,
            envoyeeAt: true,
            relanceAt: true,
            utiliseeAt: true,
            expireAt: true,
            revoqueeAt: true,
          },
        }),
  );
  const invitations = lignes.map(({ prenomEnc, ...reste }) => ({
    ...reste,
    prenom: prenomEnc ? decryptPii(prenomEnc) : null,
  }));
  return { avisClients, avisCollaborateurs, invitations, avertissements };
}

export interface BilanNeutralisationAvis {
  readonly invitationsVidees: number;
  readonly avisClientsNeutralises: number;
  readonly avisCollaborateursNeutralises: number;
  /** Avis publiés retirés du site (masqués) à la demande de la personne : jamais supprimés. */
  readonly avisPublieMasques: number;
}

/** Empreinte non réversible qui remplace celle de l'adresse sur une invitation neutralisée. */
function empreinteNeutre(id: string): string {
  return createHash("sha256").update(`efface:${id}`).digest("hex");
}

/** Une ligne de l'aperçu : de quoi reconnaître la personne SANS afficher son adresse. */
export interface LigneApercuAvis {
  readonly id: string;
  readonly nature: "avis_client" | "avis_collaborateur";
  readonly prenom: string | null;
  readonly initiale: string | null;
  readonly date: string; // ISO, jour de dépôt
  readonly publie: boolean;
}

export interface ApercuAvis {
  readonly perimetre: PerimetreAvis;
  readonly lignes: readonly LigneApercuAvis[];
}

/** Aperçu en LECTURE SEULE de ce que l'effacement toucherait. N'écrit rien. */
export async function apercuAvisDe(email: string): Promise<ApercuAvis> {
  const perimetre = await trouverAvisDe(email);
  const lignes: LigneApercuAvis[] = [];
  try {
    if (perimetre.clientIds.length > 0) {
      const l = await prisma.customerReview.findMany({
        where: { id: { in: perimetre.clientIds } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          authorFirstName: true,
          authorLastInitial: true,
          createdAt: true,
        },
      });
      for (const r of l) {
        lignes.push({
          id: r.id,
          nature: "avis_client",
          prenom: r.authorFirstName ?? null,
          initiale: r.authorLastInitial ?? null,
          date: r.createdAt.toISOString().slice(0, 10),
          publie: r.status === "published",
        });
      }
    }
    if (perimetre.collaborateurIds.length > 0) {
      const l = await prisma.collaboratorReview.findMany({
        where: { id: { in: perimetre.collaborateurIds } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          auteurPrenom: true,
          auteurInitiale: true,
          createdAt: true,
        },
      });
      for (const r of l) {
        lignes.push({
          id: r.id,
          nature: "avis_collaborateur",
          prenom: r.auteurPrenom ?? null,
          initiale: r.auteurInitiale ?? null,
          date: r.createdAt.toISOString().slice(0, 10),
          publie: r.status === "published",
        });
      }
    }
  } catch {
    perimetre.avertissements.push("aperçu : lecture des avis impossible, liste incomplète.");
  }
  return { perimetre, lignes };
}

/** Deux périmètres désignent-ils exactement les mêmes lignes ? (ordre indifférent) */
export function memePerimetre(
  a: Pick<PerimetreAvis, "invitationIds" | "clientIds" | "collaborateurIds">,
  b: Pick<PerimetreAvis, "invitationIds" | "clientIds" | "collaborateurIds">,
): boolean {
  const eg = (x: readonly string[], y: readonly string[]): boolean =>
    x.length === y.length && [...x].sort().join("|") === [...y].sort().join("|");
  return (
    eg(a.invitationIds, b.invitationIds) &&
    eg(a.clientIds, b.clientIds) &&
    eg(a.collaborateurIds, b.collaborateurIds)
  );
}

/**
 * `perimetre` : si fourni (écran d'aperçu), on n'efface QUE ces lignes, celles que l'administrateur
 * a vues ; sinon (usage hors console) on retrouve par l'adresse.
 */
export async function neutraliserAvisDe(
  email: string,
  maintenant: Date = new Date(),
  perimetre?: Pick<PerimetreAvis, "invitationIds" | "clientIds" | "collaborateurIds">,
): Promise<BilanNeutralisationAvis> {
  const p = perimetre ?? (await trouverAvisDe(email));
  let invitationsVidees = 0;
  for (const id of p.invitationIds) {
    const r = await prisma.reviewInvitation.updateMany({
      where: { id },
      data: {
        emailEnc: "",
        emailHash: empreinteNeutre(id),
        prenomEnc: null,
        entreprise: null,
        revoqueeAt: maintenant,
      },
    });
    invitationsVidees += r.count;
  }

  let avisPublieMasques = 0;
  let avisClientsNeutralises = 0;
  if (p.clientIds.length > 0) {
    const publies = await prisma.customerReview.updateMany({
      where: { id: { in: p.clientIds }, status: "published" },
      data: { status: "hidden", moderatedAt: maintenant },
    });
    avisPublieMasques += publies.count;
    const r = await prisma.customerReview.updateMany({
      where: { id: { in: p.clientIds } },
      data: { contactEmailEnc: null, ipHash: null },
    });
    avisClientsNeutralises = r.count;
  }
  let avisCollaborateursNeutralises = 0;
  if (p.collaborateurIds.length > 0) {
    const publies = await prisma.collaboratorReview.updateMany({
      where: { id: { in: p.collaborateurIds }, status: "published" },
      data: { status: "hidden", modereAt: maintenant },
    });
    avisPublieMasques += publies.count;
    const r = await prisma.collaboratorReview.updateMany({
      where: { id: { in: p.collaborateurIds } },
      data: { contactEmailEnc: null, ipHash: null },
    });
    avisCollaborateursNeutralises = r.count;
  }
  return {
    invitationsVidees,
    avisClientsNeutralises,
    avisCollaborateursNeutralises,
    avisPublieMasques,
  };
}
