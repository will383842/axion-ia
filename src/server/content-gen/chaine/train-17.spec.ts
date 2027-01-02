/** Train 17 : gains justes, questions répondues, affirmations prouvées. Textes inventés. */
import { describe, expect, it } from "vitest";
import { marquerBlocsExemple } from "../fact-check/blocs-exemple";
import { PROMPT_REDACTEUR_SYSTEME, segmenter } from "./roles/redacteur";
import { SYSTEM_STRATEG } from "./roles/strateg-brief";

// ── A. Les colonnes nomment ce qui change vraiment ──────────────────────────────────────────────

describe("A. consignes : un gain n'est pas attribué à l'IA à tort", () => {
  it.each([
    "nommées d'après ce qui change VRAIMENT",
    "« sans règle » et « avec règle »",
    "« prix actuel » et « prix relevé »",
    "« saisie à la main » et « saisie préparée par l'IA »",
    "« avec l'IA » seulement pour ce que l'outil fait lui-même",
    "le paragraphe d'hypothèses la nomme",
    "« valeur du temps », jamais un coût économisé",
  ])("rédacteur : %s", (consigne) => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(consigne);
  });

  it("stratège : mêmes libellés libres", () => {
    expect(SYSTEM_STRATEG).toContain("nommées d'après ce qui change vraiment");
    expect(SYSTEM_STRATEG).toContain("« avec l'IA » seulement pour ce que l'outil fait lui-même");
    expect(SYSTEM_STRATEG).toContain("« valeur du temps »");
    expect(SYSTEM_STRATEG).not.toContain("sans l'IA (départ) et avec l'IA (proposé)");
  });
});

describe("A. les contrôles du tableau acceptent des libellés de colonne libres", () => {
  const exemple = (a: string, b: string, ligne: string) =>
    `<p>Hypothèses de calcul : 40 dossiers par mois, 300 € de départ.</p><table><tr><th>Poste</th><th>${a}</th><th>${b}</th></tr><tr><td>${ligne}</td><td>300 €</td><td>540 €</td></tr></table><p>Dans cet exemple, la ligne « ${ligne} » donne 540 € dans la colonne « ${b} », contre 300 € dans la colonne « ${a} ».</p>`;

  it.each([
    ["Sans règle", "Avec règle", "Marge"],
    ["Prix actuel", "Prix relevé", "Marge"],
    ["Saisie à la main", "Saisie préparée par l'IA", "Valeur du temps"],
  ])("« %s » / « %s »", (a, b, ligne) => {
    const marques = marquerBlocsExemple(segmenter(exemple(a, b, ligne)));
    expect(marques.at(-1)).toBe(true);
  });
});

// ── B. Une phrase de lecture utile sous le tableau ──────────────────────────────────────────────

const TABLEAU_B =
  "<p>Hypothèses de calcul : 40 dossiers par mois, 6 € de stock oublié par dossier.</p><table><tr><th>Poste</th><th>Sans règle</th><th>Avec règle</th></tr><tr><td>Marge</td><td>300 €</td><td>540 €</td></tr></table>";
const admise = (phrase: string, tableau = TABLEAU_B) =>
  marquerBlocsExemple(segmenter(`${tableau}<p>${phrase}</p>`)).at(-1);

describe("B. phrase de lecture sous le tableau", () => {
  it.each([
    "L'écart de 240 € vient de la nouvelle règle : 40 dossiers à 6 € chacun.",
    "L'écart de marge de 240 € vient de 40 dossiers à 6 € chacun.",
    "L'écart de 240 € représente 6 € par dossier.",
    "Il reste à vérifier les 40 dossiers avant de retenir les 540 € de la colonne « Avec règle ».",
  ])("admise : %s", (phrase) => {
    expect(admise(phrase)).toBe(true);
  });

  it("admise : la colonne de l'outil est citée entre guillemets", () => {
    const tableau = TABLEAU_B.replace("Avec règle", "Saisie préparée par l'IA");
    expect(
      admise(
        "Dans la colonne « Saisie préparée par l'IA », l'écart de 240 € vient des 40 dossiers.",
        tableau,
      ),
    ).toBe(true);
  });

  it.each([
    "L'écart de 250 € vient de la nouvelle règle : 40 dossiers à 6 € chacun.",
    "L'écart de 240 € vient de 40 dossiers à 7 € chacun.",
    "L'écart de 240 € représente 9 € par dossier.",
    "La marge atteint 999 € et il reste à la vérifier.",
    "L'écart de 240 € vient des 40 dossiers, selon une étude.",
    "Chez Durand, l'écart de 240 € vient des 40 dossiers.",
    "L'écart de 240 € vient de Martine et des 40 dossiers.",
    "L'écart de 240 € vient des 40 dossiers, résultat garanti.",
    "Vous gagnez l'écart de 240 € sur les 40 dossiers.",
    "Avec notre audit à 240 €, l'écart vient des 40 dossiers.",
    "L'écart de 240 € vient de l'IA sur les 40 dossiers.",
    "L'écart de 240 € vient d'une hausse de 80 % sur les 40 dossiers.",
  ])("refusée : %s", (phrase) => {
    expect(admise(phrase)).toBe(false);
  });

  it("la consigne demande une lecture utile, avec le modèle en repli", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("d'où vient l'écart");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("quotient arrondi");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(
      "« Dans cet exemple, la ligne « LIGNE » donne MONTANT",
    );
  });
});
