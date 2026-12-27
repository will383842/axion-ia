/**
 * Challenges d'apporteurs — ce que le règlement publié dit du CONTRAT (lecture du texte, module pur).
 *
 * Même doctrine que `challenge-regles.ts` : une règle publiée n'est jamais durcie, et une exception ne
 * vaut que si le règlement l'écrit. Un texte qui parle du contrat sans être reconnu est un refus.
 */

const aPlat = (t: string | undefined): string =>
  (t ?? "").replace(/’/g, "'").replace(/\s+/g, " ").toLowerCase();

/**
 * Motif d'attente d'une prime due SANS autofacture : l'apporteur établit lui-même sa facture. Aucune
 * autofacture ne la prend tant que ce motif est posé (`facturation.ts`).
 */
export const MOTIF_FACTURE_APPORTEUR = "la facture à établir par l'apporteur";

/** Lu par l'équipe quand le challenge est fermé à une personne : un fait et l'issue, jamais un reproche. */
export const MESSAGE_CHALLENGE_FERME =
  "Ce challenge n'est pas ouvert à cette personne : elle a préféré ne pas prendre l'avenant avant la publication du règlement, et aucun accord n'est enregistré au plus tard le dernier jour de sa période. Un accord donné au plus tard ce jour-là l'ouvre. Ses commissions ne changent pas.";

/** Aucune version de contrat enregistrée : un avenant ne peut pas être proposé, il faut le contrat. */
export const MESSAGE_CONTRAT_ILLISIBLE =
  "La version du contrat signé n'est pas enregistrée dans ce dossier. La prime reste « à valider » : la personne ne perd rien. Retrouvez le contrat signé, puis prévenez l'équipe technique.";

/** La prime reste-t-elle due sans l'avenant ? Règlement absent ou vide : non, rien n'est supposé. */
export function reglementDuSansAvenant(reglement: string | undefined): boolean {
  const t = aPlat(reglement).trim();
  if (t === "") return false;
  if (/la prime vous reste due/.test(t)) return true;
  return !/avenant|contrats?\b[^.]{0,40}\bprév(?:oi|oy)|nouveau contrat|mandat|version \d/.test(t);
}

/** Le règlement ferme-t-il le challenge à qui a refusé l'avenant avant sa publication ? */
export function reglementFermeAuRefus(reglement: string | undefined): boolean {
  return /si vous avez refusé, avant la publication de ce règlement, l'avenant/.test(
    aPlat(reglement),
  );
}

/** La période est-elle propre à chacun (« le dernier de vos N jours ») ? */
export function reglementPeriodePersonnelle(reglement: string | undefined): boolean {
  return /au plus tard le dernier de vos \d+ jours/.test(aPlat(reglement));
}

/** Le contrat se regarde-t-il le jour où le client signe la commande ? */
export function reglementRegardeLaCommande(reglement: string | undefined): boolean {
  return /en cours le jour où le client signe la commande/.test(aPlat(reglement));
}

/** La prime est-elle versée même si l'entreprise de l'apporteur a fermé ? */
export function reglementPaieEntrepriseFermee(reglement: string | undefined): boolean {
  return /même sans entreprise active/.test(aPlat(reglement));
}
