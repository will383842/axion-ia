import { describe, expect, it } from "vitest";
import type { ApportMarque } from "../apports";
import { verifierApport } from "../criteres/apport";

const juger = (t: string) =>
  verifierApport({ type: "C", html: `<p>${t}</p>` } as ApportMarque, false, ["axion-ia.com"]);

describe("B07 C : abréviations et phrase courte suivie", () => {
  it.each([
    "Selon l’art. L. 1222-4 du Code du travail, aucun salarié ne peut être surveillé par un outil sans en être informé.",
    "Le Code du travail, à l’art. L. 1222-4, impose d’informer chaque salarié avant toute surveillance.",
    "La TVA, cf. Bulletin officiel, change le calcul quand la facture arrive après la fin du mois.",
    "La TVA, voir al. Deux du texte, change le calcul quand la facture arrive en retard.",
    "La TVA, au n. Trois de la notice, change le calcul quand la facture arrive en retard.",
    "La TVA que M. Martin déclare change le calcul quand la facture arrive en retard.",
    "La TVA que Mme. Martin déclare change le calcul quand la facture arrive en retard.",
    "La TVA, par ex. Lors d’un achat, change le calcul quand la facture arrive en retard.",
    "La TVA s’applique. Elle change le calcul quand la facture arrive après la fin du mois et doit être corrigée.",
    "L’employeur doit consulter le CSE. Cette obligation s’applique avant tout déploiement d’un outil qui suit le travail des salariés.",
    "Voici le RGPD. Il impose de dire à chaque client quelles données sont gardées et pendant combien de temps.",
  ])("accepte : %s", (t) => expect(juger(t)).toBeNull());

  it.each([
    "Pensez à la TVA.",
    "Le RGPD compte. Il faut ensuite prévoir du temps, former les équipes et suivre les résultats chaque mois.",
    "Le RGPD existe. Une bonne méthode améliore tout le travail des équipes au fil des mois et des projets.",
    "Le RGPD compte. Il ne faut pas oublier de former les équipes et de suivre les résultats chaque mois.",
    "Le RGPD compte. Il s’agit ensuite de former les équipes et de suivre les résultats chaque mois.",
    "Le RGPD compte. Il n’y a plus qu’à former les équipes puis à suivre les résultats chaque mois.",
    "Le RGPD compte. Elle aide.",
    "Le RGPD, etc. Une bonne méthode améliore tout le travail des équipes au fil des mois.",
  ])("refuse : %s", (t) => expect(juger(t)).not.toBeNull());
});
