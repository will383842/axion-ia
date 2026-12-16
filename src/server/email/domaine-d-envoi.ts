/**
 * Règles PURES du blocage d'adresse après un rebond dur (aucun import : sûr sur le trajet du
 * worker, comme `verdict-envoi`).
 *
 * 1. Une adresse du DOMAINE D'ENVOI (`axion-ia.com`, ses sous-domaines) n'est JAMAIS bloquée :
 *    ce serait couper toutes les notifications internes (`contact@`…) pour toujours, sur un
 *    rebond qui peut venir d'un changement de MX ou d'une boîte pleine classée 5xx. Alerte seule.
 * 2. Un rebond sans envoi rattaché ne bloque que si le motif dit « adresse ou domaine
 *    inexistant » : un rejet de politique ou de réputation (5.7.x) sur une adresse correcte ne
 *    doit pas la condamner.
 * 3. La levée d'un blocage change `bounceType` de « hard » en « hard_leve » (VarChar(10), sans
 *    migration) : les deux lectures ne cherchent que « hard » et cessent de la voir.
 */

/** Domaine d'envoi : propre à l'organisme, jamais bloqué. */
export const DOMAINE_D_ENVOI = "axion-ia.com";

/** Valeur de `bounceType` d'un blocage levé à la main (9 caractères ≤ VarChar(10)). */
export const BOUNCE_TYPE_LEVE = "hard_leve";

export function estAdresseDuDomaineDEnvoi(adresse: string): boolean {
  const domaine = adresse.trim().toLowerCase().split("@").pop() ?? "";
  return domaine === DOMAINE_D_ENVOI || domaine.endsWith(`.${DOMAINE_D_ENVOI}`);
}

const MOTIF_ADRESSE_INEXISTANTE =
  /user unknown|unknown user|no such (user|recipient|mailbox|domain)|does not exist|doesn'?t exist|mailbox (not found|unavailable|does not exist)|recipient (not found|address rejected: (user|access denied))|invalid (recipient|address|mailbox)|address(e)? (not found|rejected)|host (not found|unknown)|domain (not found|does not exist|name not found)|nxdomain|no mx|null mx|unrouteable|\b5\.1\.[0-2]\b|\b5\.4\.4\b/i;

/** Le motif du serveur dit-il que l'adresse ou son domaine n'existe pas ? */
export function motifDitAdresseInexistante(motif: string | null | undefined): boolean {
  return typeof motif === "string" && MOTIF_ADRESSE_INEXISTANTE.test(motif);
}
