/**
 * Balayage quotidien des invitations d'avis (chantier « Avis », lot L8). Modèle : balayage PILOTÉ PAR
 * L'ÉTAT (comme `qualiopi-formation-crons-worker`) : il relit la base à chaque passage, ne tient
 * aucun état en mémoire, et peut être rejoué sans doublon (chaque envoi passe par la « prise »
 * conditionnelle de `envoyerInvitation` + un `jobId` déterministe).
 *
 * Ce qu'il fait, chaque canal derrière SON interrupteur (éteint par défaut, `avis.demandes.*`) :
 *
 *  CLIENTS (décision de Will C10 : AUTOMATIQUE, aucune corbeille de validation)
 *   · demande à J+3 du signal de fin de prestation (invitation créée par L10) ;
 *   · UNE seule relance à J+10 de la demande (nouveau jeton, échéance repoussée de 30 jours) ;
 *   · au plus une demande par même adresse sur 90 jours (C11) ; jamais deux sollicitations à la
 *     même adresse dans les 24 h (M14 : la demande est reprise au passage suivant).
 *
 *  COLLABORATEURS (la demande initiale part à la contresignature, par `demanderAvisCollaborateur`)
 *   · rattrapage d'une demande initiale restée sans envoi (file indisponible à la contresignature) ;
 *   · UNE seule relance à J+60 (C6), si aucun avis, invitation ni révoquée ni expirée, et le
 *     collaborateur toujours `signe` (ni résilié ni effacé).
 *
 * Jamais rétroactif : une invitation créée avant la date `depuis` de son canal n'est jamais envoyée.
 *
 * Robustesse (plan §3.2) : table absente (`P2021`) ou colonne absente (`P2022`) — le worker a démarré
 * avant la migration — ⇒ état « en_attente_migration », AUCUN envoi, AUCUNE exception.
 * Une panne sur une ligne n'arrête pas les autres. Des NOMBRES seulement dans le bilan : jamais d'adresse.
 */

import {
  CLIENT_ENVOI_APRES_JOURS,
  CLIENT_RELANCE_APRES_JOURS,
  ENTITE_APPORTEUR_RESEAU,
  JOUR_MS,
  UNE_DEMANDE_PAR_ADRESSE_JOURS,
  ajouterJours,
} from "@/lib/reviews/demandes-avis";
import { RELANCE_COLLABORATEUR_JOURS } from "@/lib/reviews/config";
import {
  envoyerInvitation,
  type BaseInvitations,
  type DepsInvitations,
  type EtapeDemande,
  type LigneInvitation,
} from "./invitations";
import { lireInterrupteursDemandes, type InterrupteursDemandes } from "./interrupteurs-demandes";

export interface BaseBalayage extends BaseInvitations {
  reviewInvitation: BaseInvitations["reviewInvitation"] & {
    findMany(args: {
      where: Record<string, unknown>;
      orderBy?: Record<string, "asc" | "desc">;
      take?: number;
    }): Promise<LigneInvitation[]>;
    count(args: { where: Record<string, unknown> }): Promise<number>;
  };
  apporteurReseau: {
    findFirst(args: {
      where: Record<string, unknown>;
      select: { id: true };
    }): Promise<{ id: string } | null>;
  };
}

export type EtatBalayage = "ok" | "eteint" | "en_attente_migration" | "erreur";

export interface BilanBalayage {
  etat: EtatBalayage;
  clientsEnvoyes: number;
  clientsRelances: number;
  collaborateursRattrapes: number;
  collaborateursRelances: number;
  /** Ignorées : doublon d'adresse, collaborateur plus `signe`, rôle non branché, déjà prise… */
  ignorees: number;
  /** Retenues par l'opposition / la liste de suppression (légitime). */
  retenues: number;
  /** Gardées par la corbeille : la ligne de `outbox-policy` manque (anormal, à signaler). */
  garees: number;
  echecs: number;
}

export const LIMITE_PAR_PASSAGE = 200;

export interface DepsBalayage extends DepsInvitations {
  interrupteurs?: () => Promise<InterrupteursDemandes>;
}

function bilanVide(etat: EtatBalayage): BilanBalayage {
  return {
    etat,
    clientsEnvoyes: 0,
    clientsRelances: 0,
    collaborateursRattrapes: 0,
    collaborateursRelances: 0,
    ignorees: 0,
    retenues: 0,
    garees: 0,
    echecs: 0,
  };
}

/** Code Prisma « table / colonne absente » : le worker a devancé la migration. */
export function estMigrationAbsente(err: unknown): boolean {
  const code =
    typeof err === "object" && err !== null ? (err as { code?: unknown }).code : undefined;
  return code === "P2021" || code === "P2022";
}

export async function passerBalayageInvitations(
  db: BaseBalayage,
  deps: DepsBalayage = {},
): Promise<BilanBalayage> {
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const interrupteurs = await (deps.interrupteurs ?? lireInterrupteursDemandes)();
  if (!interrupteurs.clients.actif && !interrupteurs.collaborateurs.actif)
    return bilanVide("eteint");

  const bilan = bilanVide("ok");
  const depsEnvoi: DepsInvitations = { ...deps, maintenant: () => maintenant };

  const traiter = async (
    ligne: LigneInvitation,
    etape: EtapeDemande,
    cible: "client" | "collab",
  ) => {
    try {
      const r = await envoyerInvitation(db, ligne, etape, depsEnvoi);
      if (r === "envoye") {
        if (cible === "client") {
          if (etape === "demande") bilan.clientsEnvoyes++;
          else bilan.clientsRelances++;
        } else if (etape === "demande") bilan.collaborateursRattrapes++;
        else bilan.collaborateursRelances++;
      } else if (r === "retenu") bilan.retenues++;
      else if (r === "gare") bilan.garees++;
      else if (r === "echec") bilan.echecs++;
      else bilan.ignorees++;
    } catch (err) {
      if (estMigrationAbsente(err)) throw err;
      bilan.echecs++;
    }
  };

  try {
    if (interrupteurs.clients.actif && interrupteurs.clients.depuis) {
      await balayerClients(db, maintenant, interrupteurs.clients.depuis, bilan, traiter);
    }
    if (interrupteurs.collaborateurs.actif && interrupteurs.collaborateurs.depuis) {
      await balayerCollaborateurs(
        db,
        maintenant,
        interrupteurs.collaborateurs.depuis,
        bilan,
        traiter,
      );
    }
    return bilan;
  } catch (err) {
    if (estMigrationAbsente(err)) return { ...bilan, etat: "en_attente_migration" };
    console.error("[avis] balayage en échec :", err instanceof Error ? err.name : "inconnue");
    return { ...bilan, etat: "erreur" };
  }
}

type Traiter = (l: LigneInvitation, e: EtapeDemande, c: "client" | "collab") => Promise<void>;

const ACTIVES = (maintenant: Date) => ({
  utiliseeAt: null,
  revoqueeAt: null,
  expireAt: { gt: maintenant },
});

async function balayerClients(
  db: BaseBalayage,
  maintenant: Date,
  depuis: Date,
  bilan: BilanBalayage,
  traiter: Traiter,
): Promise<void> {
  const base = { publicCible: "client", creeAt: { gte: depuis }, ...ACTIVES(maintenant) };

  /** Une autre demande vers la même adresse : 90 jours (définitif) ou 24 h (on reprend demain). */
  const conflit = async (
    l: LigneInvitation,
  ): Promise<"aucun" | "quatre_vingt_dix_jours" | "vingt_quatre_heures"> => {
    const autres = { emailHash: l.emailHash, id: { not: l.id } };
    const recente90 = await db.reviewInvitation.count({
      where: {
        ...autres,
        OR: [
          { envoyeeAt: { gte: ajouterJours(maintenant, -UNE_DEMANDE_PAR_ADRESSE_JOURS) } },
          { relanceAt: { gte: ajouterJours(maintenant, -UNE_DEMANDE_PAR_ADRESSE_JOURS) } },
        ],
      },
    });
    if (recente90 === 0) return "aucun";
    const hier = new Date(maintenant.getTime() - JOUR_MS);
    const veille = await db.reviewInvitation.count({
      where: { ...autres, OR: [{ envoyeeAt: { gte: hier } }, { relanceAt: { gte: hier } }] },
    });
    return veille > 0 ? "vingt_quatre_heures" : "quatre_vingt_dix_jours";
  };

  // 1. Demandes à J+3.
  const aEnvoyer = await db.reviewInvitation.findMany({
    where: {
      ...base,
      envoyeeAt: null,
      creeAt: { gte: depuis, lte: ajouterJours(maintenant, -CLIENT_ENVOI_APRES_JOURS) },
    },
    orderBy: { creeAt: "asc" },
    take: LIMITE_PAR_PASSAGE,
  });
  // L'adresse déjà sollicitée dans les 90 jours ne reçoit pas de seconde demande : on retire la
  // ligne du balayage (révocation « autre ») pour ne pas la réévaluer chaque jour.
  for (const l of aEnvoyer) {
    const c = await conflit(l);
    if (c === "vingt_quatre_heures") {
      bilan.ignorees++;
      continue;
    }
    if (c === "quatre_vingt_dix_jours") {
      await db.reviewInvitation.updateMany({
        where: { id: l.id, envoyeeAt: null, revoqueeAt: null },
        data: { revoqueeAt: maintenant, revocationMotif: "autre" },
      });
      bilan.ignorees++;
      continue;
    }
    await traiter(l, "demande", "client");
  }

  // 2. UNE relance à J+10.
  const aRelancer = await db.reviewInvitation.findMany({
    where: {
      ...base,
      envoyeeAt: { lte: ajouterJours(maintenant, -CLIENT_RELANCE_APRES_JOURS) },
      relanceCount: 0,
      relanceAt: null,
    },
    orderBy: { envoyeeAt: "asc" },
    take: LIMITE_PAR_PASSAGE,
  });
  for (const l of aRelancer) {
    // Seule la règle des 24 h joue sur une relance (la demande initiale est déjà dans les 90 jours).
    const hier = new Date(maintenant.getTime() - JOUR_MS);
    const veille = await db.reviewInvitation.count({
      where: {
        emailHash: l.emailHash,
        id: { not: l.id },
        OR: [{ envoyeeAt: { gte: hier } }, { relanceAt: { gte: hier } }],
      },
    });
    if (veille > 0) {
      bilan.ignorees++;
      continue;
    }
    await traiter(l, "relance", "client");
  }
}

async function collaborateurToujoursSigne(db: BaseBalayage, l: LigneInvitation): Promise<boolean> {
  if (l.entiteType !== ENTITE_APPORTEUR_RESEAU || !l.entiteId) return false;
  const ok = await db.apporteurReseau.findFirst({
    where: { id: l.entiteId, statut: "signe", resilieAt: null },
    select: { id: true },
  });
  return ok !== null;
}

async function balayerCollaborateurs(
  db: BaseBalayage,
  maintenant: Date,
  depuis: Date,
  bilan: BilanBalayage,
  traiter: Traiter,
): Promise<void> {
  const base = { publicCible: "collaborateur", creeAt: { gte: depuis }, ...ACTIVES(maintenant) };

  // 1. Rattrapage d'une demande initiale jamais partie (au plus 7 jours après la contresignature).
  const rattrapage = await db.reviewInvitation.findMany({
    where: {
      ...base,
      envoyeeAt: null,
      creeAt: { gte: new Date(Math.max(depuis.getTime(), ajouterJours(maintenant, -7).getTime())) },
    },
    orderBy: { creeAt: "asc" },
    take: LIMITE_PAR_PASSAGE,
  });
  for (const l of rattrapage) {
    if (!(await collaborateurToujoursSigne(db, l))) {
      bilan.ignorees++;
      continue;
    }
    await traiter(l, "demande", "collab");
  }

  // 2. UNE relance à J+60, seulement si aucun avis n'a été donné (`utiliseeAt` nul).
  const aRelancer = await db.reviewInvitation.findMany({
    where: {
      ...base,
      envoyeeAt: { lte: ajouterJours(maintenant, -RELANCE_COLLABORATEUR_JOURS) },
      relanceCount: 0,
      relanceAt: null,
    },
    orderBy: { envoyeeAt: "asc" },
    take: LIMITE_PAR_PASSAGE,
  });
  for (const l of aRelancer) {
    if (!(await collaborateurToujoursSigne(db, l))) {
      bilan.ignorees++;
      continue;
    }
    await traiter(l, "relance", "collab");
  }
}
