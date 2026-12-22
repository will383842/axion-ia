import { describe, expect, it } from "vitest";
import type { ApportMarque } from "../apports";
import { verifierApport } from "../criteres/apport";

const ap = (type: "A" | "C", html: string): ApportMarque => ({ type, html }) as ApportMarque;
const ok = (type: "A" | "C", html: string) =>
  verifierApport(ap(type, html), false, ["axion-ia.com"]);

describe("B07 C : angle français", () => {
  it.each([
    "La réglementation française impose une information.",
    "Le RGPD et la CNIL encadrent ces traitements.",
    "L'URSSAF et la TVA changent le calcul.",
    "Pour une PME française, le choix est simple.",
    "Le marché français est mûr.",
    "Un financement Bpifrance existe.",
    "Le droit français l'exige.",
    "Le coût est donné en euros.",
  ])("accepte : %s", (t) => expect(ok("C", `<p>${t}</p>`)).toBeNull());
  it.each([
    "L'employeur choisit un outil.",
    "Les entreprises américaines ont une approche.",
    "Une bonne méthode améliore tout.",
  ])("refuse toujours : %s", (t) => expect(ok("C", `<p>${t}</p>`)).not.toBeNull());
});

describe("B07 A : effectif en lettres", () => {
  const fin = " Exemple type : gain de 6 heures par semaine.";
  it.each([
    "Une entreprise de vingt salariés",
    "Une PME de quarante-cinq collaborateurs",
    "Une PME de soixante et un salariés",
    "Un cabinet d'une quinzaine de personnes",
    "Une équipe d'une vingtaine de salariés",
  ])("accepte : %s", (t) => expect(ok("A", `<p>${t}.${fin}</p>`)).toBeNull());
  it.each([
    "Une entreprise sans effectif précisé",
    "Les vingt meilleures idées",
    "Un cabinet de quelques personnes",
  ])("refuse toujours : %s", (t) =>
    expect(ok("A", `<p>${t}.${fin}</p>`)).toBe("exemple sans effectif de l'entreprise"),
  );
});
