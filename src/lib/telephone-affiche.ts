/**
 * Un numéro de téléphone tel qu'on le LIT à l'écran : « 07 43 61 38 73 », même saisi « +33743613873 ».
 * Un numéro étranger ou d'une autre forme est rendu tel quel. Affichage seulement : les liens `tel:`
 * et les PDF gardent la valeur d'origine (une pièce émise se régénère à l'octet).
 */
export function telephoneAffiche(brut: string): string {
  const compact = brut.replace(/[\s.\-()]/g, "");
  const francais = /^(?:\+33|0033)0?([1-9]\d{8})$/.exec(compact);
  const national = francais ? `0${francais[1]}` : compact;
  if (!/^0\d{9}$/.test(national)) return brut.trim();
  return national.replace(/(\d{2})(?=\d)/g, "$1 ");
}
