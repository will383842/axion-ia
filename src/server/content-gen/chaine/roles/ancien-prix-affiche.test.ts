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
    "<table><tr><th>Ancien prix</th><th>Nouveau prix</th></tr><tr><td>1 200 €</td><td>990 €</td></tr></table>",
    "<h3>Ancien prix</h3><p>1 200 € au lieu de 990 €</p>",
    "<p>Ancien prix</p><p>1 200 €</p>",
    "<li>Ancien prix</li><li>1 200 €</li>",
    "L'ancien prix était de mille deux cents euros.",
    "Ancien prix : 1 200 HT.",
    "Ancien prix : 1 200 TTC.",
    "Anciens prix : 1 200 euros.",
  ])("refuse : %s", (t) => expect(refuse(t)).toBe(true));

  it.each([
    // Sans montant, on en parle seulement : ce n'est pas un prix barré affiché.
    "Un prix barré attire l'œil.",
    "Cette tolérance ne permet pas de recréer librement un ancien prix de référence.",
    "La loi encadre l'annonce d'une réduction et la mention de l'ancien prix.",
    "L'ancien prix est le plus bas pratiqué sur les 30 jours précédents.",
    "<p>La loi définit l'ancien prix.</p><p>La journée coûte 990 €.</p>",
    "La loi définit l'ancien prix. La journée coûte 990 €.",
    "<table><tr><th>Ancien prix</th></tr><tr><td>Le plus bas des 30 derniers jours.</td></tr></table>",
    "<h3>Ancien prix</h3><p>La loi le définit sur les 30 jours précédents.</p>",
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
