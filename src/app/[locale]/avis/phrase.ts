/** Libellé au milieu d'une phrase : initiale en minuscule, sauf si le premier mot est un sigle (« BTP », « RH »). */
export const enPhrase = (l: string): string =>
  /^\p{Lu}{2}/u.test(l) ? l : l.charAt(0).toLowerCase() + l.slice(1);
