// Règlement généré pour plusieurs niveaux. Montants, seuils et dates inventés.
import { describe, expect, it } from "vitest";

import {
  ecartsAvecLaSaisie,
  genererReglement,
  niveauxDuReglement,
  validerDefinition,
  validerReglementPaliers,
  type MarcheBrute,
  type TextesSaisis,
} from "../challenge-reglement-genere";
import {
  clauseNonLue,
  empreinteChallenge,
  lireConditionDePrix,
  prixCiteSansEtreLu,
  reglementAttendLeRapport,
  reglementExclutLAutoAchat,
} from "../challenge-regles";

const MARCHES = [
  { seuil: 3, montantHtCents: 11100, typeRecompense: "argent", libelleRecompense: null },
  { seuil: 7, montantHtCents: 44400, typeRecompense: "argent", libelleRecompense: null },
  { seuil: 12, montantHtCents: 1234500, typeRecompense: "argent", libelleRecompense: null },
] as const;

const DEF = {
  debutLe: "2031-05-01",
  finLe: "2031-05-31",
  paiementJusquAu: "2031-07-15",
  marches: MARCHES,
  prixNetMinimumCents: 77700,
  carenceJours: 30,
};

const textes = (p: Partial<TextesSaisis> = {}): TextesSaisis => ({
  titre: "Mai 2031",
  niveau: "mensuel",
  debutLe: "2031-05-01",
  finLe: "2031-05-31",
  paiementJusquAu: "2031-07-15",
  theme: "",
  saison: "",
  couleurFamille: "",
  accrocheEmail: "",
  reglement: "",
  ...p,
});
const marche = (seuil: string, montant: string): MarcheBrute => ({
  seuil,
  montant,
  type: "argent",
  libelle: "",
});

describe("règlement généré", () => {
  const texte = genererReglement(DEF);

  it("écrit chaque niveau et dit que le montant est un total", () => {
    expect(texte).toContain("À partir de 3 Journées : 111 € HT en tout.");
    expect(texte).toContain("À partir de 12 Journées : 12 345 € HT en tout.");
    expect(texte).toContain("Chaque montant est un total.");
    expect(texte).toContain("nous versons seulement la différence");
    expect(ecartsAvecLaSaisie(texte, DEF)).toEqual([]);
  });

  it("dit la date de versement, la contestation, la facture et l'entreprise fermée", () => {
    // Client au plus tard le 15/07 : versement le 10/08.
    expect(texte).toContain(
      "versé au plus tard le 10 août 2031 ou, si la vérification du dernier rapport nécessaire finit après le mois de juillet 2031, au plus tard le 10 du mois qui suit la fin de cette vérification.",
    );
    expect(texte).toContain("cette Journée attend la fin de la contestation");
    expect(texte).toContain("le détail du calcul dès que la vérification est finie");
    expect(texte).toContain("ce délai du 10 ne s’applique pas : nous la payons dans les 30 jours");
    expect(texte).not.toMatch(/35 jours|65 jours|dix jours ouvrés/);
    expect(texte).toContain("parce que votre entreprise a fermé");
    expect(clauseNonLue(texte)).toBeNull();
  });

  it("période longue : une date par niveau", () => {
    const annuel = genererReglement({
      ...DEF,
      debutLe: "2031-01-01",
      finLe: "2031-12-31",
      paiementJusquAu: "2032-02-14",
    });
    expect(annuel).toContain("Chaque niveau a sa propre date");
    expect(annuel).toContain(
      "versé au plus tard le 10 du mois qui suit le paiement en entier de la Journée qui le fait atteindre ou, si elle est plus tardive, la fin de la vérification du dernier rapport nécessaire (30 jours après sa remise).",
    );
    // Aucune date fixe : chaque niveau a la sienne.
    expect(annuel).not.toMatch(/versé au plus tard le \d+(?:er)? [a-zéû]+ \d{4}/);
    expect(annuel).toContain("le mois de la publication remplace celui du paiement");
  });

  it.each([
    ["2031-12-15", "le 10 janvier 2032", "le mois de décembre 2031"],
    ["2031-04-01", "le 10 mai 2031", "le mois d’avril 2031"],
    ["2031-08-31", "le 10 septembre 2031", "le mois d’août 2031"],
    ["2031-10-31", "le 10 novembre 2031", "le mois d’octobre 2031"],
  ])("client au plus tard le %s : versé au plus tard %s", (paiementJusquAu, versement, mois) => {
    const d = { ...DEF, debutLe: "2031-03-01", finLe: "2031-03-31", paiementJusquAu };
    const t = genererReglement(d);
    expect(t).toContain(`versé au plus tard ${versement} ou, si`);
    expect(t).toContain(`finit après ${mois}, au plus tard`);
    expect(ecartsAvecLaSaisie(t, d)).toEqual([]);
  });

  it("sans attente après le rapport : la date seule", () => {
    expect(genererReglement({ ...DEF, carenceJours: null })).toContain(
      "versé au plus tard le 10 août 2031. Il peut être versé plus tôt",
    );
  });

  it("un seul niveau : aucun « niveau plus élevé », aucun « undefined »", () => {
    const seul = genererReglement({ ...DEF, marches: [MARCHES[0]] });
    expect(seul).not.toContain("Versement en plusieurs fois");
    expect(seul).not.toMatch(/undefined|null|NaN/);
  });

  it("passe le filtre des formules de pression", () => {
    expect(validerReglementPaliers("Mai 2031", texte, DEF)).toEqual([]);
  });

  it("porte les clauses que le calcul reconnaît, et seulement si elles sont réglées", () => {
    expect(lireConditionDePrix(texte)).toEqual({ etat: "minimum", cents: 77700 });
    expect(reglementAttendLeRapport(texte)).toBe(true);
    expect(reglementExclutLAutoAchat(texte)).toBe(true);
    const sans = genererReglement({ ...DEF, prixNetMinimumCents: null, carenceJours: null });
    expect(lireConditionDePrix(sans)).toEqual({ etat: "aucune" });
    expect(reglementAttendLeRapport(sans)).toBe(false);
  });

  it("la publication demande les montants de TOUS les niveaux", () => {
    expect(prixCiteSansEtreLu(texte, [MARCHES[0].montantHtCents])).toBe(true);
    expect(
      prixCiteSansEtreLu(
        texte,
        MARCHES.map((m) => m.montantHtCents),
      ),
    ).toBe(false);
  });

  it("ne dit plus « sans inscription » quand une acceptation est demandée", () => {
    expect(genererReglement({ ...DEF, acceptationExigee: true })).not.toContain("sans inscription");
  });

  it.each([
    ["un montant changé", (t: string) => t.replace("111 € HT en tout", "99 € HT en tout"), {}],
    [
      "12 Journées au lieu de 3",
      (t: string) => t.replace("de 3 Journées :", "de 13 Journées :"),
      {},
    ],
    ["un niveau promis, pas saisi", (t: string) => t, { marches: MARCHES.slice(0, 2) }],
    ["une autre période", (t: string) => t, { debutLe: "2031-06-01", finLe: "2031-06-30" }],
    ["une autre date limite", (t: string) => t, { paiementJusquAu: "2031-08-15" }],
    ["un autre prix minimum", (t: string) => t, { prixNetMinimumCents: 70000 }],
    ["prix réglé, absent du texte", (t: string) => t.replace("prix net facturé", "tarif"), {}],
    ["un autre délai après le rapport", (t: string) => t, { carenceJours: 45 }],
    ["achat pour soi-même oublié", (t: string) => t.replace("commandée par vous", "à vous"), {}],
  ])("refuse un écart entre le texte et la saisie : %s", (_nom, retouche, saisie) => {
    expect(ecartsAvecLaSaisie(retouche(texte), { ...DEF, ...saisie })).not.toEqual([]);
  });

  it("lit un texte collé : « Journées IA » ou « Journées », espaces insécables", () => {
    const colle =
      "À partir de 3 Journées IA : 111 € HT.\nÀ partir de 12 Journées : 12\u202f345\u00a0€ HT.";
    expect(niveauxDuReglement(colle)).toEqual([
      { seuil: 3, montantHtCents: 11100 },
      { seuil: 12, montantHtCents: 1234500 },
    ]);
  });

  it("empreinte : les niveaux n'y entrent que s'il y en a plus d'un", () => {
    const regle = {
      titre: "T",
      debutLe: DEF.debutLe,
      finLe: DEF.finLe,
      paiementJusquAu: DEF.paiementJusquAu,
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: 3,
      primeHtCents: 11100,
      reglement: texte,
    };
    const p = MARCHES.map((m, i) => ({ marche: i + 1, ...m }));
    expect(empreinteChallenge(regle, p.slice(0, 1))).toBe(empreinteChallenge(regle));
    expect(empreinteChallenge(regle, p)).not.toBe(empreinteChallenge(regle));
    expect(empreinteChallenge(regle, p)).not.toBe(empreinteChallenge(regle, p.slice(0, 2)));
  });
});

describe("saisie des niveaux", () => {
  it.each([1, 4, 5])("accepte %s niveaux", (n) => {
    const marches = Array.from({ length: n }, (_, i) =>
      marche(String(i + 1), String((i + 1) * 10)),
    );
    expect(validerDefinition(textes(), marches, 10).ok).toBe(true);
  });

  it.each([
    ["seuils non croissants", [marche("5", "10"), marche("5", "20")], 10],
    ["montants non croissants", [marche("1", "20"), marche("2", "20")], 10],
    ["plus de niveaux que permis", [marche("1", "1"), marche("2", "2")], 1],
    ["aucun niveau", [], 10],
    ["montant nul", [marche("1", "0")], 10],
  ] as const)("refuse : %s", (_nom, marches, max) => {
    expect(validerDefinition(textes(), marches, max).ok).toBe(false);
  });

  it("refuse un titre ou un texte de pression", () => {
    expect(
      validerReglementPaliers("Vite", `${genererReglement(DEF)}\nDerniers jours`, DEF),
    ).not.toEqual([]);
  });

  it.each([
    ["mensuel sur deux mois", { finLe: "2031-06-30" }],
    ["sans date limite de paiement", { paiementJusquAu: "" }],
    ["accroche de pression", { accrocheEmail: "Dernière chance" }],
  ])("refuse : %s", (_nom, p) => {
    expect(validerDefinition(textes(p), [marche("1", "10")], 10).ok).toBe(false);
  });

  it("refuse une récompense que rien ne sait encore verser", () => {
    const voyage = { ...marche("1", "10"), type: "voyage" };
    expect(validerDefinition(textes(), [voyage], 10).ok).toBe(false);
  });
});

describe("une seule période, une seule date limite, la bonne date de versement", () => {
  const texte = genererReglement(DEF);
  it.each([
    ["une seconde période", `${texte}\nCelles facturées entre le 1er et le 30 juin 2031 aussi.`],
    ["une seconde date limite", `${texte}\nOu payées en entier au plus tard le 1er août 2031.`],
    ["la date de versement", texte.replace("10 août 2031", "19 août 2031")],
    ["le mois de la vérification", texte.replace("mois de juillet 2031", "mois de juin 2031")],
    ["l'ancien délai", `${texte}\nOu 65 jours après la remise du dernier rapport nécessaire.`],
    ["le délai de vérification", `${texte}\nVérification (45 jours après sa remise).`],
    [
      "la date de l'avenant",
      texte.replace("acceptez, au plus tard le 31 mai", "acceptez, au plus tard le 30 avril"),
    ],
  ])("%s : refusé", (_nom, faux) => {
    expect(faux).not.toBe(texte);
    expect(ecartsAvecLaSaisie(faux, DEF)).toHaveLength(1);
  });
});

describe("cumul des primes, dit comme dans les règlements", () => {
  it("cumul entre challenges et une Journée une seule fois dans chacun, avec ou sans acceptation", () => {
    for (const acceptationExigee of [false, true]) {
      const t = genererReglement({ ...DEF, acceptationExigee }).replace(/’/g, "'");
      expect(t).toContain(
        "Cette prime s'ajoute à vos commissions et aux primes des autres challenges publiés, si vous en remplissez les conditions.",
      );
      expect(t).toContain(
        "Une même Journée peut compter dans plusieurs challenges, mais une seule fois dans chacun.",
      );
      expect(t).not.toMatch(/ne se cumule|vendue/);
      // Entre challenges on ajoute ; entre les niveaux d'un même challenge, jamais.
      expect(t).toMatch(/niveaux[^.]*ne s'additionnent (pas|jamais)/);
    }
  });
});
