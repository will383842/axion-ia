import { montantEnLettres } from "../../../../src/features/apporteurs-reseau/challenge-regles";

/**
 * Retire du HTML les montants des challenges PUBLIÉS, dans le seul bloc « Challenges du mois ». Tout autre montant,
 * et tout montant hors du bloc, reste en place pour le contrôle. Un montant n'est retiré qu'entier : « 2 000 € » ne
 * mord pas sur « 12 000 € ». Les espaces insécables sont déjà remplacées par l'appelant.
 */
export function sansMontantsDuChallenge(
  html: string,
  publies: ReadonlyArray<{ paliers: ReadonlyArray<{ montantHtCents: number }> }>,
): string {
  const montants = publies.flatMap((c) =>
    c.paliers.map((p) => montantEnLettres(p.montantHtCents).replace(/\s/g, " ")),
  );
  return html.replace(/<section[^>]*id="challenges-du-mois"[\s\S]*?<\/section>/, (bloc) =>
    montants.reduce(
      (reste, montant) =>
        reste.replace(new RegExp(`(?<![\\d.,]|\\d )${montant.replace(/\./g, "\\.")}`, "g"), ""),
      bloc,
    ),
  );
}
