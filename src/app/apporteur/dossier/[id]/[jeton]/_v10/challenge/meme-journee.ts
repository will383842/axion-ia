// « Une même Journée dans deux challenges » : uniquement ce que disent les règlements publiés, déjà lu par les
// fonctions existantes (cumul, « peut compter dans plusieurs challenges », prime du mois comprise, challenge
// réservé). Règlement muet ou clauses contraires : aucune phrase.
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { PHRASE_PLUSIEURS_CHALLENGES } from "@/features/apporteurs-reseau/challenge-encart";

import type { ChallengeVu } from "./lecture";

export function phrasesMemeJournee(
  entrees: ReadonlyArray<{ vue: VueEncartChallenge; c: ChallengeVu | null }>,
): string[] {
  const ouverts = entrees.filter(
    ({ vue, c }) => !vue.suspendu && c?.moment !== "fini" && !c?.arreteLe,
  );
  const phrases: string[] = [];
  let comprise = false;
  for (const { vue, c } of ouverts) {
    if (vue.reserve)
      phrases.push(
        `Une Journée facturée pendant vos jours de Premiers pas ne compte pas pour « ${vue.titre} ».`,
      );
    const ligne = c && c.avancement !== "indisponible" ? c.avancement : null;
    if (ligne?.primeComprise) {
      comprise = true;
      const mois = ligne.primeComprise.mois.split(" ")[0] ?? ligne.primeComprise.mois;
      phrases.push(
        `Des niveaux de « ${vue.titre} » comprennent la prime ${/^[ao]/.test(mois) ? "d'" : "de "}${mois}.`,
      );
    }
  }
  const compatibles =
    ouverts.length > 1 &&
    !comprise &&
    ouverts.every(({ vue }) => !vue.nonCumulAuReglement && !vue.reserve);
  if (compatibles && ouverts.every(({ vue }) => vue.cumulAuReglement))
    return ["Les primes de ces challenges se cumulent."];
  if (compatibles && ouverts.every(({ vue }) => vue.plusieursChallengesAuReglement))
    return [`${PHRASE_PLUSIEURS_CHALLENGES}.`];
  return phrases;
}
