import { describe, expect, it } from "vitest";

import { releverPhrasesSansPreuve } from "../phrases-sans-preuve";

const releve = (phrase: string) => releverPhrasesSansPreuve(`<p>${phrase}</p>`).map((p) => p.genre);

describe("promesses courtes sans chiffres en chiffres", () => {
  it.each([
    "Divisez vos coûts par deux.",
    "Divisez par trois vos charges.",
    "Vous divisez vos dépenses par deux.",
    "Réduisez vos charges de moitié.",
    "Diminuez vos frais d'un tiers.",
    "Vous gagnez deux heures par jour.",
    "Gagnez une journée par semaine.",
    "Vous économisez des heures chaque semaine.",
    "Vos gains de temps sont assurés.",
    "Le gain de temps est garanti.",
  ])("relevée : %s", (phrase) => {
    expect(releve(phrase)).toEqual(["promesse"]);
  });

  it.each([
    "Un client a doublé ses ventes en un an.",
    "Une cliente a divisé ses coûts par deux.",
    "Un artisan a triplé son chiffre d'affaires.",
  ])("client sans preuve : %s", (phrase) => {
    expect(releve(phrase)).toEqual(["client-nomme"]);
  });

  it.each([
    "Divisez la tâche en deux étapes.",
    "Divisez votre temps en deux blocs.",
    "Réduisez vos dépenses inutiles.",
    "Vous gagnez à commencer petit.",
    "Notez les heures passées par jour.",
    "Si vous divisez vos coûts par deux, vérifiez la qualité.",
    "Vous ne gagnez pas deux heures par jour en un clic.",
    "Vos gains de temps ne sont pas assurés.",
    "Divisez-vous vos coûts par deux ?",
    "Quand un client a des questions, répondez vite.",
    "Un client attend une réponse sur les délais.",
  ])("honnête : %s", (phrase) => {
    expect(releve(phrase)).toEqual([]);
  });
});
