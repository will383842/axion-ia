/**
 * Service d'invitations à donner un avis (chantier « Avis », lot L8 ; les lots L9 et L10 ne font
 * que l'APPELER depuis la contresignature et la fin de prestation).
 *
 *   · `creerInvitation`            — ligne idempotente (`UNIQUE (public, motif, entité)`) ;
 *   · `envoyerInvitation`          — mise en file de la demande ou de la relance, sous « prise » de la ligne ;
 *   · `demanderAvisCollaborateur`  — la demande à la contresignature (échec doux, jamais d'exception).
 *
 * Garde-fous (non négociables) :
 *   · interrupteur `avis.demandes.collaborateurs.actif` ÉTEINT par défaut ;
 *   · aucune demande rétroactive : `signeParSocieteAt ≥ depuis`, même en cas de rejeu ;
 *   · une invitation par contrat, quoi qu'il arrive (double clic, rejeu, renvoi du contrat) ;
 *   · le lien d'avis est un jeton signé (`jeton-invitation.ts`), jamais d'adresse ni de nom dedans ;
 *   · e-mail et prénom chiffrés au repos ; l'empreinte HMAC sert la règle « une demande / adresse / 90 jours » ;
 *   · rien de personnel dans les journaux ;
 *   · envoi AUTOMATIQUE, jamais `exigerValidation` (décision de Will, C10).
 */

import { randomUUID } from "node:crypto";

import {
  ENTITE_APPORTEUR_RESEAU,
  UNE_DEMANDE_PAR_ADRESSE_JOURS,
  GABARIT_DEMANDE_CLIENT,
  GABARIT_DEMANDE_COLLABORATEUR,
  ajouterJours,
  jobIdDemande,
  jobIdRelance,
  type GabaritAvis,
} from "@/lib/reviews/demandes-avis";
import {
  PROLONGATION_RELANCE_JOURS,
  VALIDITE_INVITATION_CLIENT_JOURS,
  VALIDITE_INVITATION_COLLABORATEUR_JOURS,
} from "@/lib/reviews/config";
import {
  lienInvitation,
  signerInvitation,
  type PublicInvitation,
} from "@/lib/reviews/jeton-invitation";
import { OFFRES } from "@/lib/reviews/offres";
import { estRoleCollaborateur, type RoleCollaborateur } from "@/lib/reviews/roles";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { collaborateurSollicitable } from "./collaborateur-actif";
import { envoyerEmailAvis, type EnvoyerEmailAvis, type StatutEnvoiAvis } from "./envoi-avis";
import { lireInterrupteursDemandes, type InterrupteursDemandes } from "./interrupteurs-demandes";

/** Ligne `review_invitations` telle que ce service la lit. */
export interface LigneInvitation {
  id: string;
  publicCible: string;
  role: string | null;
  motif: string;
  entiteType: string | null;
  entiteId: string | null;
  offre: string | null;
  emailEnc: string;
  emailHash: string;
  prenomEnc: string | null;
  creeAt: Date;
  envoyeeAt: Date | null;
  relanceAt: Date | null;
  relanceCount: number;
  utiliseeAt: Date | null;
  expireAt: Date;
  revoqueeAt: Date | null;
}

export interface BaseInvitations {
  reviewInvitation: {
    createMany(args: {
      data: Array<Record<string, unknown>>;
      skipDuplicates: true;
    }): Promise<{ count: number }>;
    findFirst(args: { where: Record<string, unknown> }): Promise<LigneInvitation | null>;
    updateMany(args: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }): Promise<{ count: number }>;
  };
}

export interface DepsInvitations {
  maintenant?: () => Date;
  envoyer?: EnvoyerEmailAvis;
  interrupteurs?: () => Promise<InterrupteursDemandes>;
  /** Collaborateur encore sollicitable (ni retiré du réseau, ni résilié, ni effacé). */
  collaborateurSollicitable?: (apporteurId: string) => Promise<boolean>;
}

export type EtapeDemande = "demande" | "relance";

/** Registre des rôles de collaborateurs : gabarit de la demande. `formateur` est déclaré, NON branché. */
const GABARIT_PAR_ROLE: Readonly<Record<RoleCollaborateur, GabaritAvis | null>> = {
  apporteur: GABARIT_DEMANDE_COLLABORATEUR,
  formateur: null,
};
export function gabaritDemandePourRole(role: string | null): GabaritAvis | null {
  return estRoleCollaborateur(role) ? GABARIT_PAR_ROLE[role] : null;
}

/** Libellé lu par le gabarit `avis-demande-client` (champ `prestation`) ; `null` si offre inconnue. */
function libelleOffre(offre: string | null): string | null {
  return OFFRES.find((o) => o.value === offre)?.libelle ?? null;
}

export interface NouvelleInvitation {
  publicCible: PublicInvitation;
  role?: RoleCollaborateur | null;
  motif: "contresignature" | "prestation_livree" | "manuel";
  /**
   * Absentes pour une invitation manuelle sans entité : la clé unique ne dédoublonne alors RIEN
   * (en SQL, `NULL` n'est jamais égal à `NULL`), c'est la règle des 90 jours par adresse qui le fait.
   */
  entiteType?: string | null;
  entiteId?: string | null;
  offre?: string | null;
  email: string;
  prenom?: string | null;
  entreprise?: string | null;
  dateExperience?: Date | null;
  creePar?: string | null;
}

/**
 * Crée l'invitation si elle n'existe pas (`skipDuplicates` sur la clé unique). Rend l'identifiant de
 * la ligne qui fait foi et `creee: true` seulement pour le PREMIER passage. `null` : adresse inutilisable.
 */
export async function creerInvitation(
  db: BaseInvitations,
  n: NouvelleInvitation,
  maintenant: Date,
): Promise<{ id: string; creee: boolean } | null> {
  const hash = hashEmailForLookup(n.email);
  if (!hash) return null;
  const jours =
    n.publicCible === "client"
      ? VALIDITE_INVITATION_CLIENT_JOURS
      : VALIDITE_INVITATION_COLLABORATEUR_JOURS;
  const sansEntite = !n.entiteType || !n.entiteId;
  if (sansEntite) {
    // Pas d'entité : une seule demande par adresse sur 90 jours (C11), révoquées exceptées.
    const recente = await db.reviewInvitation.findFirst({
      where: {
        publicCible: n.publicCible,
        emailHash: hash,
        revoqueeAt: null,
        creeAt: { gte: ajouterJours(maintenant, -UNE_DEMANDE_PAR_ADRESSE_JOURS) },
      },
    });
    if (recente) return { id: recente.id, creee: false };
  }
  const id = randomUUID();
  const r = await db.reviewInvitation.createMany({
    data: [
      {
        id,
        publicCible: n.publicCible,
        role: n.role ?? null,
        motif: n.motif,
        entiteType: n.entiteType ?? null,
        entiteId: n.entiteId ?? null,
        offre: n.offre ?? null,
        emailEnc: encryptPii(n.email.trim()),
        emailHash: hash,
        prenomEnc: n.prenom ? encryptPii(n.prenom.trim()) : null,
        entreprise: n.entreprise ?? null,
        dateExperience: n.dateExperience ?? null,
        creeAt: maintenant,
        expireAt: ajouterJours(maintenant, jours),
        creePar: n.creePar ?? null,
      },
    ],
    skipDuplicates: true,
  });
  if (r.count === 1) return { id, creee: true };
  if (sansEntite) return null;
  const existante = await db.reviewInvitation.findFirst({
    where: {
      publicCible: n.publicCible,
      motif: n.motif,
      entiteType: n.entiteType,
      entiteId: n.entiteId,
    },
  });
  return existante ? { id: existante.id, creee: false } : null;
}

/**
 * Met en file la demande (étape `demande`) ou la relance (étape `relance`) d'UNE invitation.
 *
 * « Prise » d'abord (UPDATE conditionnel) : deux passages simultanés ou un rejeu ne peuvent pas
 * envoyer deux fois. Si la mise en file échoue (`echec`), la prise est rendue pour qu'un passage
 * suivant réessaie. `retenu` (opposition) et `gare` ne sont PAS réessayés.
 * Relance : nouvelle échéance (+30 jours) donc NOUVEAU jeton (M09). ⚠️ L'ANCIEN jeton reste valable
 * jusqu'à sa propre échéance (le jeton signe l'échéance, la ligne n'en garde qu'une) : un seul avis
 * par invitation (`utilisee_at`) et la révocation (`revoquee_at`) tuent les deux. Voir la PR #2996.
 */
export async function envoyerInvitation(
  db: BaseInvitations,
  ligne: LigneInvitation,
  etape: EtapeDemande,
  deps: DepsInvitations = {},
): Promise<StatutEnvoiAvis | "deja" | "non_branche"> {
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const envoyer = deps.envoyer ?? envoyerEmailAvis;
  const gabarit =
    ligne.publicCible === "client" ? GABARIT_DEMANDE_CLIENT : gabaritDemandePourRole(ligne.role);
  if (!gabarit) return "non_branche";

  // Réserve 2 (PR #2996) : un collaborateur retiré du réseau, résilié ou effacé ne reçoit NI la
  // demande NI la relance, mêmes refus que `envoyer()` d'`envois.ts`. La ligne est révoquée (jamais
  // reprise par le balayage). Une erreur de lecture lève : rien n'est mis en file, `echec` rend la main.
  if (ligne.publicCible === "collaborateur" && ligne.entiteType === ENTITE_APPORTEUR_RESEAU) {
    let sollicitable = false;
    if (ligne.entiteId) {
      try {
        sollicitable = await (deps.collaborateurSollicitable ?? collaborateurSollicitable)(
          ligne.entiteId,
        );
      } catch {
        return "echec";
      }
    }
    if (!sollicitable) {
      await db.reviewInvitation.updateMany({
        where: { id: ligne.id, utiliseeAt: null, revoqueeAt: null },
        data: { revoqueeAt: maintenant, revocationMotif: "autre" },
      });
      return "retenu";
    }
  }

  const nouvelleEcheance =
    etape === "relance"
      ? ajouterJours(
          ligne.expireAt.getTime() > maintenant.getTime() ? ligne.expireAt : maintenant,
          PROLONGATION_RELANCE_JOURS,
        )
      : ligne.expireAt;

  const prise =
    etape === "demande"
      ? await db.reviewInvitation.updateMany({
          where: { id: ligne.id, envoyeeAt: null, utiliseeAt: null, revoqueeAt: null },
          data: { envoyeeAt: maintenant },
        })
      : await db.reviewInvitation.updateMany({
          where: {
            id: ligne.id,
            relanceCount: 0,
            relanceAt: null,
            envoyeeAt: { not: null },
            utiliseeAt: null,
            revoqueeAt: null,
          },
          data: { relanceAt: maintenant, relanceCount: 1, expireAt: nouvelleEcheance },
        });
  if (prise.count !== 1) return "deja";

  const rendre = async (): Promise<void> => {
    await db.reviewInvitation.updateMany({
      where: { id: ligne.id },
      data:
        etape === "demande"
          ? { envoyeeAt: null }
          : { relanceAt: null, relanceCount: 0, expireAt: ligne.expireAt },
    });
  };

  const jeton = signerInvitation(ligne.id, Math.floor(nouvelleEcheance.getTime() / 1000));
  const email = decryptPii(ligne.emailEnc);
  if (!jeton || !email || email.includes("@") === false) {
    await rendre();
    return "echec";
  }
  const prenom = ligne.prenomEnc ? (decryptPii(ligne.prenomEnc) ?? "") : "";
  let statut: StatutEnvoiAvis;
  try {
    statut = await envoyer({
      gabarit,
      to: email,
      jobId: etape === "demande" ? jobIdDemande(ligne.id) : jobIdRelance(ligne.id),
      entityId: ligne.id,
      payload: {
        prenom,
        lien: lienInvitation(
          ligne.publicCible === "client" ? "client" : "collaborateur",
          ligne.id,
          jeton,
        ),
        etape,
        ...(libelleOffre(ligne.offre) ? { prestation: libelleOffre(ligne.offre) } : {}),
      },
    });
  } catch {
    statut = "echec";
  }
  if (statut === "echec") await rendre();
  return statut;
}

export type ResultatDemandeCollaborateur =
  | "envoyee"
  | "deja_demandee"
  | "interrupteur_eteint"
  | "anterieure_a_la_date"
  | "role_non_branche"
  | "aucune_adresse"
  | "retenue"
  | "en_attente"
  | "erreur";

export interface DemandeCollaborateur {
  role: RoleCollaborateur;
  entiteId: string;
  email: string;
  prenom: string;
  /** Date de contresignature (`signeParSocieteAt`). */
  depuis: Date;
  entiteType?: string;
}

/**
 * La demande d'avis faite à la contresignature. ÉCHEC DOUX : ne lève jamais (le contrat a déjà été
 * contresigné ; rien ne doit l'interrompre). À appeler UNIQUEMENT sur la branche « contresigner »,
 * jamais sur le renvoi du contrat (la clé unique rend de toute façon un rejeu inoffensif).
 */
export async function demanderAvisCollaborateur(
  db: BaseInvitations,
  d: DemandeCollaborateur,
  deps: DepsInvitations = {},
): Promise<ResultatDemandeCollaborateur> {
  try {
    const maintenant = (deps.maintenant ?? (() => new Date()))();
    const interrupteurs = await (deps.interrupteurs ?? lireInterrupteursDemandes)();
    if (!interrupteurs.collaborateurs.actif || !interrupteurs.collaborateurs.depuis) {
      return "interrupteur_eteint";
    }
    if (d.depuis.getTime() < interrupteurs.collaborateurs.depuis.getTime()) {
      return "anterieure_a_la_date";
    }
    if (!gabaritDemandePourRole(d.role)) return "role_non_branche";
    const cree = await creerInvitation(
      db,
      {
        publicCible: "collaborateur",
        role: d.role,
        motif: "contresignature",
        entiteType: d.entiteType ?? ENTITE_APPORTEUR_RESEAU,
        entiteId: d.entiteId,
        email: d.email,
        prenom: d.prenom,
        dateExperience: new Date(Date.UTC(d.depuis.getUTCFullYear(), d.depuis.getUTCMonth(), 1)),
      },
      maintenant,
    );
    if (!cree) return "aucune_adresse";
    const ligne = await db.reviewInvitation.findFirst({ where: { id: cree.id } });
    if (!ligne) return "erreur";
    const r = await envoyerInvitation(db, ligne, "demande", deps);
    if (r === "envoye") return "envoyee";
    if (r === "deja") return "deja_demandee";
    if (r === "retenu") return "retenue";
    if (r === "non_branche") return "role_non_branche";
    // `gare` et `echec` : la ligne reste (échec : prise rendue) ; le balayage rattrapera `echec`.
    return r === "gare" ? "erreur" : "en_attente";
  } catch (err) {
    console.error(
      "[avis] demande collaborateur en échec :",
      err instanceof Error ? err.name : "inconnue",
    );
    return "erreur";
  }
}
