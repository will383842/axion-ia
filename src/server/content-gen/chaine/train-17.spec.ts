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
