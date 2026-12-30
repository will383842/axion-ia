/**
 * Espace client (ADR 0086, lot L10) : la suite des quatre gestes du Responsable. L'adresse de retour ne porte
 * qu'un code de cette liste fermée et, après un envoi, l'identifiant du membre : jamais un nom, une adresse
 * électronique ni la saisie. La page relit le nom dans la liste de SA fiche.
 */
import type { NextResponse } from "next/server";

import { versPage } from "@/server/espace-client/acces/http";
import type {
  ChampInvitation,
  Refuse,
  RefusResponsable,
} from "@/server/espace-client/acces/responsable";
import { lireSession } from "@/server/espace-client/acces/session";
import { CHEMIN_COMPTE } from "@/server/espace-client/lecture/types";

import { CHEMIN_SESSION_FERMEE } from "../../_lire";

/** Ce qui se corrige dans la feuille d'invitation : elle se rouvre, l'erreur reliée à son champ. */
export const CODES_DE_CHAMP = [
  "prenom",
  "nom",
  "email",
  "role",
  "deja_membre",
  "boite_partagee",
] as const;
export type CodeDeChamp = (typeof CODES_DE_CHAMP)[number];

/** Tout le reste se dit en tête de page. */
export const CODES_DE_PAGE = [
  "liste_confirmee",
  "deja_envoye",
  "deja_connecte",
  "quota_atteint",
  "envoi_impossible",
  "dernier_responsable",
  "liste_changee",
  "trop_d_essais",
] as const;
export type CodeDePage = (typeof CODES_DE_PAGE)[number];

export const ACCES_RETIRE = "acces_retire";
/** Seul code qui s'accompagne de l'identifiant du membre (`qui`). */
export const INVITATION_ENVOYEE = "invitation_envoyee";

export const CHEMIN_FEUILLE_INVITER = `${CHEMIN_COMPTE}?feuille=inviter`;

const estDeChamp = (code: string): code is CodeDeChamp =>
  CODES_DE_CHAMP.some((connu) => connu === code);

export function versCompte(code: CodeDeChamp | CodeDePage | typeof ACCES_RETIRE): NextResponse {
  return versPage(
    estDeChamp(code) ? `${CHEMIN_FEUILLE_INVITER}&etat=${code}` : `${CHEMIN_COMPTE}?etat=${code}`,
  );
}

/** `domaine=autre` : l'adresse invitée ne finit pas comme celles de l'entreprise. */
export const AUTRE_DOMAINE = "autre";

export const versInvitationEnvoyee = (membreId: string, autreDomaine = false): NextResponse =>
  versPage(
    `${CHEMIN_COMPTE}?etat=${INVITATION_ENVOYEE}&qui=${membreId}` +
      (autreDomaine ? `&domaine=${AUTRE_DOMAINE}` : ""),
  );

const ORDRE_DES_CHAMPS: readonly ChampInvitation[] = ["prenom", "nom", "email", "role"];

type Reussi = { readonly ok: true };
type RefusRecu = Refuse & { readonly champs?: readonly ChampInvitation[] };

/** `introuvable` ne dit rien : la page relue montre qui est encore là. */
async function suiteDuRefus(jeton: unknown, r: RefusRecu): Promise<NextResponse> {
  const refus: RefusResponsable = r.refus;
  switch (refus) {
    case "non_autorise":
      return versPage((await lireSession(jeton)) === null ? CHEMIN_SESSION_FERMEE : CHEMIN_COMPTE);
    case "introuvable":
      return versPage(CHEMIN_COMPTE);
    case "saisie_invalide":
      return versCompte(ORDRE_DES_CHAMPS.find((c) => r.champs?.includes(c)) ?? "email");
    default:
      return versCompte(refus);
  }
}

/**
 * Joue le geste, puis rend sa suite. Une panne ne montre jamais une erreur brute : elle se dit « n'a pas abouti »,
 * et le journal du serveur ne reçoit que le TYPE de l'erreur, dont le message peut citer une donnée.
 */
export async function suiteDuGeste<R extends Reussi | RefusRecu>(
  jeton: unknown,
  geste: () => Promise<R>,
  reussite: (fait: Extract<R, Reussi>) => NextResponse,
): Promise<NextResponse> {
  try {
    const fait: Reussi | RefusRecu = await geste();
    return fait.ok ? reussite(fait as Extract<R, Reussi>) : await suiteDuRefus(jeton, fait);
  } catch (e) {
    console.error(
      `[espace-client] geste du Responsable en panne (${e instanceof Error ? e.name : "?"})`,
    );
    return versCompte("trop_d_essais");
  }
}
