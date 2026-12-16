// Cette fiche ressemble-t-elle à un essai ? (2026-12-07, liste des candidats)
//
// Will fait des essais avec ses propres adresses : ils se mêlent aux vrais
// candidats. On les REPÈRE (étiquette « Test ? » et filtre « Tests (n) ») ;
// on ne cache rien, on ne supprime rien : c'est Will qui décide.
//
// Module PUR. Le repérage est volontairement prudent : le mot « test » ou
// « essai » doit être un mot entier (« contest@… », « Testard » ne comptent pas).

/** Le domaine de la maison : toute adresse @axion-ia.com est un essai probable. */
const DOMAINE_MAISON = "@axion-ia.com";

const MOT_D_ESSAI = /(^|[^a-z])(tests?|essais?)([^a-z]|$)/;

function minuscules(v: string | null | undefined): string {
  return (v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function ficheDeTestProbable(p: {
  readonly nom?: string | null;
  readonly email?: string | null;
}): boolean {
  const email = minuscules(p.email).trim();
  if (email.endsWith(DOMAINE_MAISON)) return true;
  return MOT_D_ESSAI.test(minuscules(p.nom)) || MOT_D_ESSAI.test(email);
}
