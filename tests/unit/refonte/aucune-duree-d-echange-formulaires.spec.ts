/**
 * Règle de la marque (charte, « Premier contact ») : on n'écrit JAMAIS la durée d'un échange ou d'un appel dans un
 * texte public. Ces quatre fichiers sont lus comme du TEXTE, commentaires compris. Une durée sans nombre (« dans
 * quelques minutes », le délai d'un e-mail) reste permise.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const FICHIERS = [
  "src/components/roi/v2/ReportView.tsx",
  "src/components/roi/v2/ReportEmailForm.tsx",
  "src/components/forms/commercial-application/CommercialApplicationWizard.tsx",
  "src/components/forms/FormulaireFormateurFreelance.tsx",
];

const NOMBRE =
  "(?:\\d+|cinq|dix|quinze|vingt|vingt-cinq|trente|quarante|quarante-cinq|cinquante|soixante)";
/** Espace, retour à la ligne, insécable, `&nbsp;`, `{" "}` ou trait d'union. */
const ESPACE = '(?:\\s|&nbsp;|\\{" "\\}|-)*';
// `(?![-\w])` : la classe Tailwind « w-5 min-h-12 » n'est pas une durée.
const DUREE = new RegExp(
  `${NOMBRE}${ESPACE}(?:minutes?|min|mn)(?![-\\w])` +
    `|quarts?\\s+d(?:['’]|&apos;|&rsquo;)heure|demi(?:e)?[-\\s]heure`,
  "i",
);

describe("aucune durée d'échange dans le simulateur et les formulaires de candidature", () => {
  it.each(FICHIERS)("%s", (fichier) => {
    const texte = readFileSync(resolve(process.cwd(), fichier), "utf8").normalize("NFC");
    expect(texte.match(DUREE)?.[0]).toBeUndefined();
  });

  it.each([
    "En parler vingt minutes",
    "Quinze minutes au téléphone sur votre plan",
    "votre échange de 15 minutes en visio",
    "un échange de 20 minutes",
    "un appel de 15 min.",
    "un appel de 15mn",
    "un échange de 45&nbsp;minutes",
    "un échange de quarante-cinq\n   minutes",
    "un quart d&apos;heure",
    "un quart d’heure",
    "une demi-heure",
  ])("le motif reconnaît « %s »", (phrase) => {
    expect(phrase).toMatch(DUREE);
  });

  it.each(["dans quelques minutes", 'className="w-5 min-h-12"', "Réserver un appel"])(
    "le motif laisse passer « %s »",
    (phrase) => {
      expect(phrase).not.toMatch(DUREE);
    },
  );
});
