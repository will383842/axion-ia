import { describe, expect, it } from "vitest";
import { verifierReglesMarque } from "./commun";

const refuse = (t: string) => verifierReglesMarque(t).includes("prix_barre");

describe("prix_barre : « ancien prix » affiché avec un montant", () => {
  it.each([
    "Ancien prix : 990 €.",
    "Ancien prix de 1 990 euros.",
    "990 € (ancien prix)",
    "L'ancien prix était de 990 EUR HT.",
    "Ancien prix : 990\u00a0€",
    "Ancien\u00a0prix : 1\u202f990&nbsp;€",
    "<p><strong>Ancien prix</strong> : 990 &euro;</p>",
    "Ancien prix : € 990",
    "<tr><td>Ancien prix</td><td>990 €</td></tr>",
    "<p>Ancien prix :</p><p>990 €</p>",
    "Ancien prix : {{price:journee-ia|flat}}",
    "<s>990 €</s> 790 €",
    "<del>990</del>",
    "Un prix barré attire l'œil.",
  ])("refuse : %s", (t) => expect(refuse(t)).toBe(true));

  it.each([
    "Cette tolérance ne permet pas de recréer librement un ancien prix de référence.",
    "La loi encadre l'annonce d'une réduction et la mention de l'ancien prix.",
    "L'ancien prix est le plus bas pratiqué sur les 30 jours précédents.",
    "<p>La loi définit l'ancien prix.</p><p>La journée coûte 990 €.</p>",
    "La loi définit l'ancien prix. La journée coûte 990 €.",
  ])("accepte : %s", (t) => expect(refuse(t)).toBe(false));

  it("reste en temps linéaire sur un texte hostile", () => {
    const debut = performance.now();
    for (const t of [
      "ancien prix " + "1 ".repeat(100_000),
      "ancien prix" + " ".repeat(100_000) + "x",
      "ancien prix " + ".".repeat(100_000),
      "ancien prix " + "<".repeat(100_000),
      "ancien prix " + ": ".repeat(50_000),
    ])
      refuse(t);
    expect(performance.now() - debut).toBeLessThan(1500);
  });
});
