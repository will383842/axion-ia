// La date de virement promise, lue dans le texte figé d'un règlement. Règlements et dates d'essai.
import { describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => ({ prime: null as unknown, challenge: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengePrime: { findUnique: async () => base.prime },
    challengeApporteur: { findUnique: async () => base.challenge },
  },
}));
const etats = vi.hoisted(() => ({ lus: [] as Array<{ code: null; pretLe: string | null }> }));
vi.mock("../challenge-controle-comptage", () => ({
  etatDesJournees: async () => etats.lus.map((e) => [e]),
}));

import { datePromise, echeancesPrimes, verifieesAuSeuil } from "../echeance-prime";

const preuve = (payeeIntegralementLe: string | null, journees = 1) => ({
  payeeIntegralementLe,
  journees,
});
const jour = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
const PREUVES = [preuve("2027-02-10"), preuve("2027-01-20"), preuve("2027-03-01")];

describe("date promise par le règlement", () => {
  it("compte à partir de la Journée qui atteint le seuil, dans l'ordre des factures", () => {
    const r = "Versée au plus tard 30 jours après le paiement intégral de la deuxième Journée.";
    expect(jour(datePromise(r, PREUVES, 2))).toBe("2027-02-19");
  });

  it("sans ordre écrit, retient la plus proche : Journée payée ou Journée facturée", () => {
    const r = "Versée au plus tard 30 jours après le paiement intégral de la deuxième Journée.";
    // La deuxième facturée est payée le 10/02 ; deux Journées étaient déjà payées le 20/01.
    const tardive = [preuve("2027-01-05"), preuve("2027-02-10"), preuve("2027-01-20")];
    expect(jour(datePromise(r, tardive, 2))).toBe("2027-02-19");
  });

  it("factures du même jour : la même date, quel que soit l'ordre des preuves", () => {
    const r = "Versée au plus tard 30 jours après le paiement intégral de la deuxième Journée.";
    const f = (numero: string, paye: string) => ({
      ...preuve(paye),
      numero,
      jourFacture: "2027-01-04",
    });
    // Par numéro : 9 (payée le 10/02), 10 (payée le 20/01), 11 (payée le 05/01).
    const [a, b, c] = [f("F-9", "2027-02-10"), f("F-10", "2027-01-20"), f("F-11", "2027-01-05")];
    const ordres = [
      [a, b, c],
      [a, c, b],
      [b, a, c],
      [b, c, a],
      [c, a, b],
      [c, b, a],
    ];
    // Deuxième payée : 20/01. Deuxième facturée : F-10, payée le 20/01 aussi.
    expect(new Set(ordres.map((o) => jour(datePromise(r, o, 2))))).toEqual(new Set(["2027-02-19"]));
    // Troisième payée : 10/02 (12/03). Troisième facturée : F-11, payée le 05/01 (04/02) : la plus proche.
    expect(new Set(ordres.map((o) => jour(datePromise(r, o, 3))))).toEqual(new Set(["2027-02-04"]));
  });

  it("suit l'ordre des paiements quand le règlement le dit", () => {
    const r =
      "Il est versé au plus tard 35 jours après le paiement en entier de la Journée qui le fait atteindre, ou 65 jours après la remise du dernier rapport. Les Journées se comptent dans l’ordre où elles sont payées en entier.";
    expect(jour(datePromise(r, PREUVES, 2))).toBe("2027-03-17");
  });

  it("compte les Journées d'une même commande", () => {
    const r = "au plus tard 10 jours après le paiement en entier de la deuxième Journée";
    expect(jour(datePromise(r, [preuve("2027-01-01", 3)], 2))).toBe("2027-01-11");
  });

  it("lit une date fixe", () => {
    const r = "Chaque niveau atteint est versé au plus tard le 1er décembre 2027, ou plus tard.";
    expect(jour(datePromise(r, [], 2))).toBe("2027-12-01");
  });

  it("ne confond pas la date limite de paiement du client avec la date de versement", () => {
    const r = "Seules comptent les Journées payées par leur client au plus tard le 31 mars 2027.";
    expect(datePromise(r, PREUVES, 2)).toBeNull();
  });

  it("rend null sans délai lisible, sous le seuil ou sans date de paiement", () => {
    const r = "au plus tard 30 jours après le paiement intégral de la deuxième Journée";
    expect(datePromise("Règlement d'essai.", PREUVES, 2)).toBeNull();
    expect(datePromise(r, PREUVES, 4)).toBeNull();
    expect(datePromise(r, [preuve("2027-01-01"), preuve(null)], 2)).toBeNull();
  });

  const VERIF = "Une personne attend 30 jours après la remise du rapport de chaque Journée.";
  const AU_DIX = `${VERIF} Chaque niveau a sa propre date : il est versé au plus tard le 10 du mois qui suit le paiement en entier de la Journée qui le fait atteindre ou, si elle est plus tardive, la fin de la vérification du dernier rapport nécessaire (30 jours après sa remise). Les Journées se comptent dans l’ordre où elles sont payées en entier. Pour un niveau atteint avant la publication de ce règlement, le mois de la publication remplace celui du paiement.`;

  it("fin de vérification et publication plus tardives : la date suit, si le règlement l'écrit", () => {
    const p = [preuve("2027-06-10")];
    expect(jour(datePromise(AU_DIX, p, 1))).toBe("2027-07-10");
    expect(jour(datePromise(AU_DIX, p, 1, { verifieLe: "2027-07-20" }))).toBe("2027-08-10");
    expect(jour(datePromise(AU_DIX, p, 1, { publieLe: "2027-09-02" }))).toBe("2027-10-10");
    const muet = "Versée au plus tard 30 jours après le paiement intégral de la première Journée.";
    const faits = { verifieLe: "2027-12-20", publieLe: "2027-12-20" };
    expect(jour(datePromise(muet, p, 1, faits))).toBe("2027-07-10");
  });

  it("65 jours après le rapport, et date unique repoussée par la vérification", () => {
    const p = [preuve("2027-03-05")];
    const jours = `${VERIF} Il est versé au plus tard 35 jours après le paiement en entier de la Journée qui le fait atteindre, ou 65 jours après la remise du dernier rapport nécessaire.`;
    // Rapport du 03/03, vérifié le 02/04 : 03/03 + 65 jours.
    expect(jour(datePromise(jours, p, 1, { verifieLe: "2027-04-02" }))).toBe("2027-05-07");
    const fixe = `${VERIF} Chaque niveau atteint est versé au plus tard le 10 juin 2027 ou, si la vérification du dernier rapport nécessaire finit après le mois de mai 2027, au plus tard le 10 du mois qui suit la fin de cette vérification.`;
    expect(jour(datePromise(fixe, p, 1, { verifieLe: "2027-05-31" }))).toBe("2027-06-10");
    expect(jour(datePromise(fixe, p, 1, { verifieLe: "2027-06-01" }))).toBe("2027-07-10");
  });

  it("un niveau est vérifié dès qu'assez de Journées le sont, sans attendre les autres", async () => {
    etats.lus = [
      { code: null, pretLe: "2027-05-02" },
      { code: null, pretLe: null },
      { code: null, pretLe: "2027-04-02" },
    ];
    const p = PREUVES.map((x) => ({ ...x, factureId: "11111111-1111-4111-8111-111111111111" }));
    expect(await verifieesAuSeuil(VERIF, p, [1, 2, 3])).toEqual(["2027-04-02", "2027-05-02", null]);
    expect(await verifieesAuSeuil("Sans attente.", p, [1])).toEqual([null]);
  });

  it("une commande étalée : chaque Journée a sa date, inscrite ou lue dans les dossiers", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const commande = { ...preuve("2027-01-05"), journees: 4, factureId: id };
    const inscrites = {
      ...commande,
      rapportsRemisLe: ["2027-01-08", "2027-01-10", "2027-05-12", null],
    };
    // 30 jours après chaque rapport ; la quatrième n'est pas remise.
    expect(await verifieesAuSeuil(VERIF, [inscrites], [1, 2, 3, 4])).toEqual([
      "2027-02-07",
      "2027-02-09",
      "2027-06-11",
      null,
    ]);
    // Inscription d'avant (un seul jour pour toute la commande) : toujours lue.
    const ancienne = { ...commande, rapportRemisLe: "2027-05-12" };
    expect(await verifieesAuSeuil(VERIF, [ancienne], [2, 4])).toEqual(["2027-06-11", "2027-06-11"]);
  });

  it.each([
    [
      "avant le versement mensuel",
      "le 21 avril 2027, ou 65 jours après la remise du dernier rapport nécessaire pour l’atteindre si cette date est plus tardive.",
      // Rapport du 20 mars : 24 mai. Rapport du 1er mai : 5 juillet.
      ["2027-04-21", "2027-05-24", "2027-07-05"],
    ],
    [
      "versement mensuel",
      "le 10 avril 2027 ou, si la vérification du dernier rapport nécessaire finit après le mois de mars 2027, au plus tard le 10 du mois qui suit la fin de cette vérification.",
      // Vérifiées le 19 avril et le 31 mai.
      ["2027-04-10", "2027-05-10", "2027-06-10"],
    ],
  ])("un challenge d'un mois, commande étalée : %s", async (_, quand, attendues) => {
    const texte = `${VERIF} Chaque niveau atteint est versé au plus tard ${quand}`;
    const commande = {
      ...preuve("2027-01-05"),
      journees: 4,
      factureId: "11111111-1111-4111-8111-111111111111",
      rapportsRemisLe: ["2027-01-08", "2027-01-10", "2027-03-20", "2027-05-01"],
    };
    const seuils = [2, 3, 4];
    const verifiees = await verifieesAuSeuil(texte, [commande], seuils);
    expect(
      seuils.map((s, i) => jour(datePromise(texte, [commande], s, { verifieLe: verifiees[i]! }))),
    ).toEqual(attendues);
  });

  it("« du dernier des deux rapports » : la date la plus tardive des deux", () => {
    const presentation = `${VERIF} Chaque prime est versée au plus tard 35 jours après le paiement en entier de la deuxième Journée, ou 65 jours après la remise du dernier des deux rapports si cette date est plus tardive.`;
    const p = [preuve("2027-03-10"), preuve("2027-03-26")];
    // Rapport du 24/03, vérifié le 23/04 : 24/03 + 65 = 28/05, après 26/03 + 35 = 30/04.
    expect(jour(datePromise(presentation, p, 2, { verifieLe: "2027-04-23" }))).toBe("2027-05-28");
    // Rapport remis tôt : le paiement décide.
    expect(jour(datePromise(presentation, p, 2, { verifieLe: "2027-02-20" }))).toBe("2027-04-30");
    // Le même règlement au versement mensuel : le 10 du mois qui suit la plus tardive des deux.
    const mensuel = `${VERIF} Chaque prime est versée au plus tard le 10 du mois qui suit le paiement en entier de la deuxième Journée ou, si elle est plus tardive, la fin de la vérification du dernier des deux rapports (30 jours après sa remise).`;
    expect(jour(datePromise(mensuel, p, 2, { verifieLe: "2027-04-23" }))).toBe("2027-05-10");
    expect(jour(datePromise(mensuel, p, 2, { verifieLe: "2027-02-20" }))).toBe("2027-04-10");
  });

  it("le rapport inscrit à la validation prime sur les dossiers du jour", async () => {
    const p = [
      {
        ...preuve("2027-06-10"),
        factureId: "11111111-1111-4111-8111-111111111111",
        rapportRemisLe: "2027-06-20",
      },
    ];
    // Demande écrite, puis rapport corrigé APRÈS la facture : la date ne bouge pas.
    for (const pretLe of [null, "2027-08-18"]) {
      etats.lus = [{ code: null, pretLe }];
      expect(await verifieesAuSeuil(VERIF, p, [1])).toEqual(["2027-07-20"]);
    }
    // Une Journée sans rapport inscrit se lit encore dans les dossiers.
    const { rapportRemisLe: _, ...sans } = p[0]!;
    etats.lus = [
      { code: null, pretLe: null },
      { code: null, pretLe: "2027-08-18" },
    ];
    expect(await verifieesAuSeuil(VERIF, [p[0]!, sans], [1, 2])).toEqual([
      "2027-07-20",
      "2027-08-18",
    ]);
  });

  it("date unique : la fin de la période compte, sauf si la prime naît au franchissement", async () => {
    const lire = async (finLe: string) => {
      base.prime = { challengeId: "c", preuves: [preuve("2027-03-05")] };
      base.challenge = {
        reglement: "Chaque niveau atteint est versé au plus tard le 10 août 2027.",
        seuil: 1,
        niveau: "temps_fort",
        debutLe: new Date("2027-03-01"),
        finLe: new Date(finLe),
        publieAt: null,
      };
      const ligne = {
        id: "l",
        factureId: "p",
        activite: "prime_challenge",
        palier: null,
        autofactureEmiseAt: null,
        majAt: new Date("2027-05-02"),
      };
      return jour((await echeancesPrimes([ligne]))[0]!.conditionsLe);
    };
    expect(await lire("2027-04-30")).toBe("2027-04-30");
    expect(await lire("2027-05-31")).toBe("2027-03-05");
  });

  it("dit si la vérification a fini après le paiement : jamais pour un challenge de 2026", async () => {
    const lire = async (annee: number, pretLe: string) => {
      etats.lus = [{ code: null, pretLe }];
      base.prime = {
        challengeId: "c",
        preuves: [{ ...preuve("2027-06-10"), factureId: "11111111-1111-4111-8111-111111111111" }],
      };
      base.challenge = {
        reglement: VERIF,
        seuil: 1,
        debutLe: new Date(`${annee}-03-01`),
        finLe: new Date(`${annee}-03-31`),
        publieAt: null,
      };
      const ligne = {
        id: "l",
        factureId: "p",
        activite: "prime_challenge",
        palier: null,
        autofactureEmiseAt: null,
        majAt: new Date("2027-07-25"),
      };
      return (await echeancesPrimes([ligne]))[0]!.verifieeApresPaiement;
    };
    expect(await lire(2027, "2027-07-20")).toBe(true);
    expect(await lire(2027, "2027-06-10")).toBe(false);
    expect(await lire(2026, "2027-07-20")).toBe(false);
  });
});
