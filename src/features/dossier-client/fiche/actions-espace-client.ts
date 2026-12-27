"use server";

/**
 * Les gestes de l'onglet « Espace client » (ADR 0086, lot L5). Le droit est REVÉRIFIÉ dans chaque
 * action, avant toute lecture : masquer un bouton n'est pas interdire. Les règles vivent dans
 * `src/server/espace-client/acces/`, sous verrou ; ici, on lit le formulaire et l'on dit l'issue.
 */

import { redirect } from "next/navigation";
import { z } from "zod";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { AccesRefuse } from "@/features/dossier-client/acces";
import { MessagePourWill, messageAffichable } from "@/features/dossier-client/message-affichable";
import { avecMessageDeRetour } from "@/features/dossier-client/message-de-retour";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";
import { avertissementAdresse } from "@/server/espace-client/acces/avertissements";
import { PARAMETRE_CONFIRMATION } from "@/server/espace-client/acces/confirmation-adresse";
import {
  estRoleConnu,
  inviterDepuisLaFiche,
  libelleRole,
} from "@/server/espace-client/acces/console";
import { changerAdresse, changerRole, renvoyerLien } from "@/server/espace-client/acces/modifier";
import { couperTousLesAcces, retirerMembre } from "@/server/espace-client/acces/retirer";

import {
  ADRESSE_RETENUE,
  phraseAccesRemplace,
  phraseDeRemise,
  phraseDuDoute,
  PHRASE_AVERTISSEMENT,
  PHRASE_DU_REFUS,
} from "./messages-espace-client";

const uuid = z.string().uuid();

function champ(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v.trim() : "";
}

/** Un identifiant du formulaire. Illisible : la page affichée est périmée, ou le formulaire forgé. */
function identifiant(fd: FormData, cle: string): string {
  const lu = uuid.safeParse(champ(fd, cle));
  if (!lu.success) throw new MessagePourWill("Demande incomplète. Rechargez la page.");
  return lu.data;
}

const refuser = (refus: keyof typeof PHRASE_DU_REFUS): never => {
  throw new MessagePourWill(PHRASE_DU_REFUS[refus]);
};

/** Porte le sceau jusqu'à l'adresse de retour : la case à cocher n'apparaît qu'avec lui. */
class AdresseAConfirmer extends MessagePourWill {
  constructor(
    message: string,
    readonly sceau: string,
  ) {
    super(message);
  }
}

async function exigerDroit(): Promise<string> {
  const session = await auth();
  const user = session?.user as { id?: string; role?: string | null } | undefined;
  if (!user?.id) throw new AccesRefuse("Votre connexion a expiré : reconnectez-vous.");
  if (!peutEngager(user.role, "gerer_espace_client")) {
    throw new AccesRefuse(MOTIF_REFUS.gerer_espace_client);
  }
  return user.id;
}

async function agir(
  fd: FormData,
  travail: (clientId: string, acteurId: string) => Promise<string>,
): Promise<void> {
  const clientId = champ(fd, "clientId");
  if (!uuid.safeParse(clientId).success) redirect(adminPath("fr", "/qualiopi/clients"));
  const retour = `${adminPath("fr", `/qualiopi/clients/${clientId}`)}?onglet=espace-client`;
  let url: string;
  try {
    const acteurId = await exigerDroit();
    url = avecMessageDeRetour(retour, "message", await travail(clientId, acteurId));
  } catch (e) {
    url = avecMessageDeRetour(retour, "erreur", messageAffichable(e));
    if (e instanceof AdresseAConfirmer) url += `&${PARAMETRE_CONFIRMATION}=${e.sceau}`;
  }
  redirect(url);
}

/** Le message, suivi de la prudence qu'appelle l'adresse. */
function avecPrudence(message: string, email: string): string {
  const avertissement = avertissementAdresse(email);
  return avertissement === null ? message : `${message} ${PHRASE_AVERTISSEMENT[avertissement]}`;
}

export async function inviterEspaceClientFormAction(fd: FormData): Promise<void> {
  await agir(fd, async (clientId, acteurId) => {
    const role = champ(fd, "role");
    if (!estRoleConnu(role)) return refuser("role_inconnu");
    const { resultat, email } = await inviterDepuisLaFiche({
      clientId,
      adresseId: identifiant(fd, "adresseId"),
      role,
      invitePar: acteurId,
    });
    if (!resultat.ok) return refuser(resultat.refus);
    const { ancienRole } = resultat;
    const issue =
      ancienRole === null
        ? "Accès ouvert."
        : phraseAccesRemplace(libelleRole(ancienRole), libelleRole(role));
    return avecPrudence(`${issue} ${phraseDeRemise(resultat)}`, email ?? "");
  });
}

export async function changerRoleEspaceClientFormAction(fd: FormData): Promise<void> {
  await agir(fd, async (clientId, acteurId) => {
    const r = await changerRole({
      clientId,
      membreId: identifiant(fd, "membreId"),
      role: champ(fd, "role"),
      acteurId,
    });
    if (!r.ok) return refuser(r.refus);
    return r.change ? "Rôle changé. L'effet est immédiat." : "Cette personne a déjà ce rôle.";
  });
}

export async function renvoyerLienEspaceClientFormAction(fd: FormData): Promise<void> {
  await agir(fd, async (clientId, acteurId) => {
    const r = await renvoyerLien({ clientId, membreId: identifiant(fd, "membreId"), acteurId });
    if (!r.ok) return refuser(r.refus);
    if (r.adresseRetenue) throw new MessagePourWill(ADRESSE_RETENUE);
    if (!r.emailEnFile) throw new MessagePourWill("L'e-mail n'est pas parti. Réessayez.");
    return "Nouveau lien envoyé.";
  });
}

export async function retirerAccesEspaceClientFormAction(fd: FormData): Promise<void> {
  await agir(fd, async (clientId, acteurId) => {
    const r = await retirerMembre({ clientId, membreId: identifiant(fd, "membreId"), acteurId });
    return r === "retire" ? "Accès retiré. Cette personne ne peut plus entrer." : refuser(r);
  });
}

export async function couperAccesEspaceClientFormAction(fd: FormData): Promise<void> {
  await agir(fd, async (clientId, acteurId) => {
    if (champ(fd, "confirme") !== "oui") {
      throw new MessagePourWill("Cochez la case pour confirmer. Rien n'a été coupé.");
    }
    const n = await couperTousLesAcces(clientId, acteurId);
    if (n === 0) return "Il n'y avait plus aucun accès à couper.";
    return `Tous les accès sont coupés (${n} personne${n > 1 ? "s" : ""}).`;
  });
}

export async function changerAdresseEspaceClientFormAction(fd: FormData): Promise<void> {
  await agir(fd, async (clientId, acteurId) => {
    const r = await changerAdresse({
      clientId,
      membreId: identifiant(fd, "membreId"),
      email: champ(fd, "email"),
      emailRepete: champ(fd, "emailRepete"),
      inviter: champ(fd, "inviter") === "oui",
      rouvrir: champ(fd, "rouvrir") === "oui",
      acteurId,
      confirmation: champ(fd, "verifiee") === "oui" ? champ(fd, "confirmation") : null,
    });
    if (!r.ok) {
      if (r.refus !== "adresse_a_confirmer") return refuser(r.refus);
      throw new AdresseAConfirmer(phraseDuDoute(r.raisons), r.confirmation);
    }
    const suite = r.remise === null ? "Aucun e-mail n'est parti." : phraseDeRemise(r.remise);
    return avecPrudence(`Adresse changée, ancien accès fermé. ${suite}`, r.adresse);
  });
}
