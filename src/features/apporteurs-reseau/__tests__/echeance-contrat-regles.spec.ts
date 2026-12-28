/** La date limite selon le contrat signé (plan du versement mensuel, § 2.5 et § 6). Montants inventés. */
import { describe, expect, it } from "vitest";

import { dateFr, echeancePaiement } from "../autofacture-donnees";
import { regleEcheance, type ContratLu } from "../echeance-contrat-regles";
import { datePromise, type PreuveDePrime } from "../echeance-prime";

const d = (j: string) => new Date(`${j}T10:00:00Z`);
const avenant = (enregistreAt: unknown) => ({
  statut: "enregistre",
  enregistreAt,
  versionCible: "2.13",
});
const contrat = (version: string, avenants: unknown = null): ContratLu => ({
  signature: { version },
  avenants,
});
/** Facture émise le jour du paiement : la date que la pièce imprime. */
const limite = (c: ContratLu, paye: string) =>
  dateFr(echeancePaiement(d(paye), d(paye), regleEcheance(c, d(paye))));

describe("§ 2.5 : quelle règle pour quelle somme", () => {
  it.each(["2.4", "2.6", "2.8", "2.9", "2.10", "2.11", "2.12"])(
    "contrat %s sans avenant n° 4 : paiement + 30 jours",
    (v) => {
      expect(limite(contrat(v), "2027-01-31")).toBe("2 mars 2027");
      expect(limite(contrat(v), "2027-03-01")).toBe("31 mars 2027");
    },
  );

  it("contrat 2.13 signé directement : le 10 du mois qui suit", () => {
    expect(limite(contrat("2.13"), "2027-01-01")).toBe("10 février 2027");
    expect(limite(contrat("2.13"), "2027-01-31")).toBe("10 février 2027");
    expect(limite(contrat("2.13"), "2027-12-31")).toBe("10 janvier 2028");
  });

  it("avenant n° 4 pris d'effet en janvier : la règle vaut à partir du 1er février", () => {
    const c = contrat("2.12", [avenant(d("2027-01-15"))]);
    expect(limite(c, "2027-01-20")).toBe("19 février 2027");
    expect(limite(c, "2027-01-31")).toBe("2 mars 2027");
    expect(limite(c, "2027-02-01")).toBe("10 mars 2027");
    // Minuit à Paris : le 31/01 à 23 h 01 UTC est déjà le 1er février.
    expect(regleEcheance(c, new Date("2027-01-31T23:01:00Z"))).toBe("dix_du_mois_suivant");
    expect(regleEcheance(c, new Date("2027-01-31T22:59:00Z"))).toBe("trente_jours");
  });

  it("illisible : 30 jours", () => {
    for (const c of [
      contrat("2.12", [avenant("2027-01-15")]),
      contrat("2.12", [{ statut: "propose", enregistreAt: d("2026-12-01"), versionCible: "2.13" }]),
      contrat("2.12", "n'importe quoi"),
      { signature: null, avenants: null },
    ])
      expect(regleEcheance(c, d("2027-03-05"))).toBe("trente_jours");
    expect(regleEcheance(contrat("2.12", [avenant(d("2027-01-15"))]), null)).toBe("trente_jours");
  });

  it("contrat 2.13 sans date de paiement connue : la plus proche des deux dates", () => {
    const le = (j: string) => dateFr(echeancePaiement(d(j), null, "dix_du_mois_suivant"));
    expect(le("2027-01-05")).toBe("4 février 2027");
    expect(le("2027-01-25")).toBe("10 février 2027");
  });
});

describe("§ 6 : les textes de règlement", () => {
  /** Dix Journées : la dixième est payée le 06/04/2027. */
  const preuves: PreuveDePrime[] = Array.from({ length: 10 }, (_, i) => ({
    journees: 1,
    payeeIntegralementLe: i === 9 ? "2027-04-06" : "2027-03-05",
  }));
  const lire = (texte: string) => {
    const p = datePromise(texte, preuves, 10);
    return p ? dateFr(p) : null;
  };
  const DECEMBRE =
    "Elle est versée par virement au plus tard 30 jours après le paiement intégral de la dixième Journée.";
  const PREMIERS_PAS =
    "Quand : rien n'est versé avant que le client ait payé. Chaque niveau a sa propre date : il est versé au plus tard le 10 du mois qui suit le paiement en entier de la Journée qui le fait atteindre ou, si elle est plus tardive, la fin de la vérification du dernier rapport nécessaire (30 jours après sa remise).";
  const EXEMPLE = "Exemple : le niveau est atteint tard. Il est versé au plus tard le 10 mai 2027.";

  it("décembre : inchangé", () => {
    expect(lire(DECEMBRE)).toBe("6 mai 2027");
  });

  it("date fixe", () => {
    expect(lire("Chaque niveau atteint est versé au plus tard le 10 avril 2027.")).toBe(
      "10 avril 2027",
    );
  });

  it("le 10 du mois qui suit le paiement, jamais la date de l'exemple", () => {
    expect(lire(PREMIERS_PAS)).toBe("10 mai 2027");
    const avant = datePromise(`${PREMIERS_PAS}\n\n${EXEMPLE}`, preuves.slice(0, 10), 9);
    expect(avant && dateFr(avant)).toBe("10 avril 2027");
  });

  it("une date donnée seulement en exemple n'est pas lue", () => {
    expect(lire("Exemple : la prime est versée au plus tard le 10 mai 2027.")).toBeNull();
    expect(lire("Par exemple, elle est versée au plus tard le 10 mai 2027.")).toBeNull();
  });
});
