// @vitest-environment node
/**
 * Règle de la maison : on n'annonce JAMAIS la durée d'un échange ou d'un appel
 * (charte § 13 bis : « Jamais de durée »). Ce test lit le texte source des
 * landings apporteurs et du formulaire de dossier, et échoue si une durée revient.
 *
 * Restent permises les durées qui ne sont pas celles d'un échange : le dossier de
 * « 3 minutes », les horaires de la Journée IA.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// `src/content/recrutement/**` n'est pas listé : corrigé par la PR n° 4870, à ajouter après sa fusion.
const FICHIERS = [
  "src/components/recrutement/landings/SectionsPrincipale.tsx",
  "src/components/recrutement/landings/SectionsDossier.tsx",
  "src/components/recrutement/landings/SectionsPub.tsx",
  "src/components/recrutement/landings/faq.tsx",
  "src/components/recrutement/landings/faq-pages.tsx",
  "src/app/[locale]/devenir-commercial-ia/candidature/page.tsx",
  "src/app/[locale]/devenir-commercial-ia/candidature/_v2027/Corps.tsx",
  "src/components/forms/commercial-application/CommercialApplicationWizard.tsx",
];

const DUREE_D_ECHANGE =
  /\b(?:1[05]|20|30|45)\s?(?:min|minutes)\b|\b(?:quinze|vingt|trente|quarante-cinq)\sminutes\b|\bquarts?\sd.heure\b|\bdemi-heure\b/gi;

/**
 * Le texte affiché : commentaires retirés, espaces (retours à la ligne du JSX,
 * `&nbsp;`, `{" "}`) ramenés à un seul, pour qu'une durée coupée en deux lignes
 * par Prettier reste visible. Le `//` d'une adresse (`https://`) n'est pas un commentaire.
 */
function texteAffiche(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|\s)\/\/.*$/gm, " ")
    .replace(/&nbsp;|\{" "\}/g, " ")
    .replace(/\s+/g, " ");
}

const durees = (source: string) => texteAffiche(source).match(DUREE_D_ECHANGE) ?? [];

describe("aucune durée d'échange dans les pages d'accueil des apporteurs", () => {
  it.each(FICHIERS)("%s", (fichier) => {
    const source = readFileSync(join(process.cwd(), fichier), "utf8");
    // La lecture porte bien sur du texte affiché, pas sur un fichier vidé.
    expect(texteAffiche(source).length).toBeGreaterThan(500);
    expect(durees(source)).toEqual([]);
  });

  it.each([
    "<h3>Un échange de 15 minutes</h3>",
    "<p>\n  Un échange de 15\n  minutes en visio\n</p>",
    "Un appel de 20&nbsp;min",
    "`Un échange de 30 minutes en visio.`",
    "Un quart d’heure avec l’équipe",
  ])("témoin : la garde voit la durée dans %j", (texte) => {
    expect(durees(texte)).toHaveLength(1);
  });

  it.each([
    "Le dossier de 3 minutes",
    "Trois minutes, sans CV.",
    "13 h 30 – 17 h 30",
    "// un échange de 15 minutes, en commentaire",
  ])("témoin : la garde laisse passer %j", (texte) => {
    expect(durees(texte)).toEqual([]);
  });
});
