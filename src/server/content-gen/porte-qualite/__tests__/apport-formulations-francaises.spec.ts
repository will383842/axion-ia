import { describe, expect, it } from "vitest";
import type { ApportMarque } from "../apports";
import { verifierApport } from "../criteres/apport";

const ap = (type: "A" | "C", html: string): ApportMarque => ({ type, html }) as ApportMarque;
const ok = (type: "A" | "C", html: string) =>
  verifierApport(ap(type, html), false, ["axion-ia.com"]);

describe("B07 C : angle français", () => {
  it.each([
    "La réglementation française impose une information claire des salariés avant tout nouveau déploiement.",
    "Le RGPD et la CNIL encadrent ces traitements dès que des noms de clients y figurent.",
    "L'URSSAF et la TVA changent le calcul quand la facture arrive après la fin du mois.",
    "Pour une PME française, le choix est simple si les factures arrivent déjà au format électronique.",
    "Le marché français est mûr pour ces outils, car les comptables les utilisent déjà chaque jour.",
    "Un financement Bpifrance existe pour les entreprises qui lancent un premier projet de ce type.",
    "Le droit français l'exige dès que la décision prise par l'outil touche un salarié ou un client.",
    "Le coût est donné en euros et comprend la mise en place ainsi que la formation des équipes.",
  ])("accepte : %s", (t) => expect(ok("C", `<p>${t}</p>`)).toBeNull());
  it.each([
    "Pensez à la TVA.",
    "Le RGPD compte. Il faut ensuite prévoir du temps, former les équipes et suivre les résultats chaque mois.",
    "L'employeur choisit un outil.",
    "Les entreprises américaines ont une approche.",
    "Une bonne méthode améliore tout.",
  ])("refuse toujours : %s", (t) => expect(ok("C", `<p>${t}</p>`)).not.toBeNull());

  it("une phrase développée dans un texte de plusieurs phrases suffit", () => {
    const t =
      "Voici un point. La TVA sur les notes de frais n'est récupérable que si la facture est conservée.";
    expect(ok("C", `<p>${t}</p>`)).toBeNull();
  });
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
