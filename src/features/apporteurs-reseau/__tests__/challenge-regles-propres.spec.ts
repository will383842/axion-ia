// « Premiers pas » et « Présenter un contact » : le règlement généré, et le contrôle unique qui le compare
// à ce que le calcul lira. Montants, durées et dates INVENTÉS.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { regleProprePourChacun } from "../challenge-niveaux";
import { niveauPubliable } from "../challenge-paliers";
import {
  colonnesPropres,
  ecrireReglement,
  erreursDesReglesPropres,
  erreursDuReglement,
  refusDePublier,
} from "../challenge-regles-propres";
import {
  niveauxAProposer,
  validerDefinition,
  type Marche,
  type TextesSaisis,
} from "../challenge-reglement-genere";
import { accordDuReglement, clauseNonLue, prixCiteSansEtreLu } from "../challenge-regles";
import { datePromise } from "../echeance-prime";

const marche = (seuil: number, montantHtCents: number): Marche => ({
  seuil,
  montantHtCents,
  typeRecompense: "argent",
  libelleRecompense: null,
});
const AUCUNE = {
  dureeIndividuelleJours: null,
  departAuPlusTotLe: null,
  entrantsJusquAu: null,
  fenetreMois: null,
  plafondBeneficiaires: null,
};
const PAS = {
  niveau: "demarrage",
  debutLe: "2031-02-01",
  finLe: "2031-11-28",
  paiementJusquAu: "2031-12-28",
  marches: [marche(1, 11_100), marche(3, 33_300)],
  prixNetMinimumCents: 77_700,
  carenceJours: 20,
  propres: {
    ...AUCUNE,
    dureeIndividuelleJours: 90,
    departAuPlusTotLe: "2031-02-01",
    entrantsJusquAu: "2031-08-30",
  },
};
const CONTACT = {
  niveau: "cooptation",
  debutLe: "2031-02-01",
  finLe: "2031-11-30",
  paiementJusquAu: "2032-05-31",
  marches: [marche(2, 11_100)],
  prixNetMinimumCents: 77_700,
  carenceJours: 20,
  propres: { ...AUCUNE, fenetreMois: 4, plafondBeneficiaires: 7 },
};
const TYPES = [
  ["Premiers pas", PAS],
  ["Présenter un contact", CONTACT],
] as const;

afterEach(() => vi.unstubAllEnvs());

describe("règlement généré", () => {
  it.each(TYPES)("%s : passe tous les contrôles de la publication", (_n, d) => {
    const texte = ecrireReglement(d);
    const primes = d.marches.map((m) => m.montantHtCents);
    expect(erreursDuReglement("Essai", texte, d)).toEqual([]);
    expect(prixCiteSansEtreLu(texte, primes)).toBe(false);
    expect(clauseNonLue(texte)).toBeNull();
    expect(accordDuReglement(texte)).toBe("aucun");
    expect(texte).not.toMatch(/null|undefined|NaN/);
  });

  it("Premiers pas : la période de chacun, ses exemples et le délai de paiement se recalculent", () => {
    const t = ecrireReglement(PAS);
    expect(t).toContain("période du 1er février au 2 mai 2031");
    expect(t).toContain("période du 10 février au 11 mai 2031");
    expect(t).toContain("au plus tard 30 jours après le dernier d’entre eux");
    expect(t).toContain("au plus tard le 1er juin 2031 et le 10 juin 2031");
    expect(t).toContain(
      "au plus tard le 10 du mois qui suit le paiement en entier de la Journée qui le fait atteindre ou, si elle est plus tardive, la fin de la vérification du dernier rapport nécessaire (20 jours après sa remise).",
    );
  });

  it("Présenter un contact : le versement au 10 du mois, au caractère près", () => {
    expect(ecrireReglement(CONTACT).split("\n\n")).toContain(
      "Quand : rien n’est versé avant que les clients aient payé. Chaque prime est versée au plus tard le 10 du mois qui suit le paiement en entier de la deuxième Journée ou, si elle est plus tardive, la fin de la vérification du dernier des deux rapports (20 jours après sa remise). Les Journées se comptent dans l’ordre où elles sont payées en entier. Elle peut être versée plus tôt : nous réunissons les versements de chacun une fois par mois, au début du mois. Si l’un de vous accepte l’avenant après cette date, les primes sont versées dans les cinq jours ouvrés qui suivent sa prise d’effet.",
    );
  });

  it.each(TYPES)("%s : plus aucun délai de versement en jours", (_n, d) => {
    expect(ecrireReglement(d)).not.toMatch(
      /35 jours|55 jours|jours après (?:le paiement|la remise du dernier)/,
    );
  });

  it("Présenter un contact : l'outil lit la date promise dans ce texte", () => {
    const preuves = [
      { journees: 1, payeeIntegralementLe: "2031-06-01" },
      { journees: 1, payeeIntegralementLe: "2031-06-10" },
    ];
    expect(datePromise(ecrireReglement(CONTACT), preuves, 2)?.toISOString().slice(0, 10)).toBe(
      "2031-07-10",
    );
  });
});

describe("🔴 un texte qui promet autre chose que la saisie est refusé", () => {
  it.each<[string, Partial<typeof CONTACT>]>([
    ["le montant", { marches: [marche(2, 22_200)] }],
    ["la fin des signatures", { finLe: "2031-12-31" }],
    ["la date de paiement", { paiementJusquAu: "2032-06-30" }],
    ["les mois pour commander", { propres: { ...CONTACT.propres, fenetreMois: 6 } }],
    ["le plafond", { propres: { ...CONTACT.propres, plafondBeneficiaires: 8 } }],
    ["le prix minimum", { prixNetMinimumCents: 70_000 }],
    ["l'attente après le rapport", { carenceJours: 30 }],
  ])("Présenter un contact : %s", (_n, change) => {
    const texte = ecrireReglement(CONTACT);
    expect(erreursDuReglement("Essai", texte, { ...CONTACT, ...change })).not.toEqual([]);
  });

  it.each([
    "La prime est aussi due après 9 mois.",
    "Une prime de 555 € HT s’ajoute.",
    "Les contrats signés le 3 mars 2033 comptent.",
    "À partir de 3 Journées : 111 € HT en tout.",
    "Cette prime vaut pour 50 personnes.",
    "Elle est versée au plus tard 35 jours après le paiement en entier de la deuxième Journée.",
    "Ou 55 jours après la remise du dernier des deux rapports.",
  ])("Présenter un contact, phrase ajoutée : « %s »", (phrase) => {
    const texte = `${ecrireReglement(CONTACT)}\n\n${phrase}`;
    expect(erreursDuReglement("Essai", texte, CONTACT)).not.toEqual([]);
  });

  it.each<[string, Partial<typeof PAS>]>([
    ["la durée", { propres: { ...PAS.propres, dureeIndividuelleJours: 80 } }],
    ["le départ", { propres: { ...PAS.propres, departAuPlusTotLe: "2031-02-02" } }],
    ["la dernière signature", { propres: { ...PAS.propres, entrantsJusquAu: "2031-08-01" } }],
    ["le délai de paiement", { paiementJusquAu: "2031-12-31" }],
    ["un niveau", { marches: [marche(1, 11_100), marche(3, 44_400)] }],
  ])("Premiers pas : %s", (_n, change) => {
    const texte = ecrireReglement(PAS);
    expect(erreursDuReglement("Essai", texte, { ...PAS, ...change })).not.toEqual([]);
  });

  it.each(TYPES)("%s : formule de pression et texte vide", (_n, d) => {
    expect(erreursDuReglement("Essai", `${ecrireReglement(d)}\nDernière chance.`, d)).toHaveLength(
      1,
    );
    expect(erreursDuReglement("Essai", "", d)).toEqual(["Le règlement est obligatoire."]);
  });
});

describe("définition refusée avant tout texte", () => {
  it.each([
    ["trois Journées", { ...CONTACT, marches: [marche(3, 11_100)] }],
    ["deux niveaux", { ...CONTACT, marches: [marche(2, 11_100), marche(4, 22_200)] }],
    ["mois absents", { ...CONTACT, propres: { ...CONTACT.propres, fenetreMois: null } }],
    ["plafond absent", { ...CONTACT, propres: { ...CONTACT.propres, plafondBeneficiaires: 0 } }],
    ["sans prix minimum", { ...CONTACT, prixNetMinimumCents: null }],
    ["sans attente", { ...CONTACT, carenceJours: 0 }],
    ["durée absente", { ...PAS, propres: { ...PAS.propres, dureeIndividuelleJours: null } }],
    ["départ avant le premier jour", { ...PAS, debutLe: "2031-02-02" }],
    // Les derniers signés n'auraient pas leur durée entière.
    ["dernier jour trop tôt", { ...PAS, finLe: "2031-11-27" }],
    [
      "signature avant le départ",
      { ...PAS, propres: { ...PAS.propres, entrantsJusquAu: "2031-01-01" } },
    ],
  ])("%s", (_n, d) => {
    expect(erreursDesReglesPropres(d)).not.toEqual([]);
    expect(erreursDuReglement("Essai", "Texte.", d)).toEqual(erreursDesReglesPropres(d));
  });
});

describe("formulaire", () => {
  const textes = (niveau: string, plus: Partial<TextesSaisis> = {}): TextesSaisis => ({
    titre: "Essai",
    niveau,
    debutLe: "2031-02-01",
    finLe: "2031-11-30",
    paiementJusquAu: "2032-05-31",
    theme: "",
    saison: "",
    couleurFamille: "",
    accrocheEmail: "",
    reglement: "",
    fenetreMois: "4",
    plafondBeneficiaires: "7",
    dureeIndividuelleJours: "90",
    ...plus,
  });
  const brutes = [{ seuil: "2", montant: "111", type: "argent", libelle: "" }];

  it("🔴 « Présenter un contact » : ni proposé ni accepté, réglage éteint", () => {
    expect(niveauxAProposer(false).map((n) => n.value)).not.toContain("cooptation");
    expect(niveauxAProposer(true).map((n) => n.value)).toContain("cooptation");
    expect(validerDefinition(textes("cooptation"), brutes, 3).ok).toBe(false);
    expect(validerDefinition(textes("cooptation"), brutes, 3, true).ok).toBe(true);
  });

  it("ne garde que les champs du type choisi", () => {
    const r = validerDefinition(textes("cooptation"), brutes, 3, true);
    expect(r.ok && r.valeur.propres).toEqual({
      ...AUCUNE,
      fenetreMois: 4,
      plafondBeneficiaires: 7,
    });
    const m = validerDefinition(textes("annuel"), brutes, 3, true);
    expect(m.ok && m.valeur.propres).toEqual(AUCUNE);
  });
});

describe("publication", () => {
  const jour = (j: string | null) => (j ? new Date(`${j}T00:00:00Z`) : null);
  const ligne = (d: typeof PAS | typeof CONTACT) => ({
    titre: "Essai",
    niveau: d.niveau,
    debutLe: jour(d.debutLe)!,
    finLe: jour(d.finLe)!,
    paiementJusquAu: jour(d.paiementJusquAu),
    reglement: ecrireReglement(d),
    prixNetMinimumCents: d.prixNetMinimumCents,
    carenceJours: d.carenceJours,
    ...colonnesPropres(d.niveau, d.propres),
  });

  it.each(TYPES)("%s : accepté le premier jour ; colonne changée depuis, refusé", (_n, d) => {
    expect(refusDePublier(ligne(d), d.marches, "2031-02-01")).toBeNull();
    expect(refusDePublier({ ...ligne(d), carenceJours: 45 }, d.marches, "2031-02-01")).toBe(
      "regle_propre_differente",
    );
  });

  it("🔴 Présenter un contact avant son premier jour : le texte compterait des signatures que le calcul écarte", () => {
    expect(refusDePublier(ligne(CONTACT), CONTACT.marches, "2031-01-31")).toBe(
      "presentation_trop_tot",
    );
    expect(refusDePublier(ligne(PAS), PAS.marches, "2031-01-31")).toBeNull();
  });

  it("un autre type n'est pas concerné", () => {
    expect(refusDePublier({ ...ligne(PAS), niveau: null }, [], "2031-01-01")).toBeNull();
  });

  it("chaque type attend ses réglages", () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
    expect([niveauPubliable("demarrage"), niveauPubliable("cooptation")]).toEqual([false, false]);
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    expect([niveauPubliable("demarrage"), niveauPubliable("cooptation")]).toEqual([true, true]);
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "");
    expect([niveauPubliable("demarrage"), niveauPubliable("cooptation")]).toEqual([true, false]);
    expect(niveauPubliable("entrants_decembre")).toBe(false);
    expect(regleProprePourChacun({ niveau: null })).toBe(false);
  });
});

describe("phrases dont le nombre vient d'une constante", () => {
  it("restent identiques au caractère près", () => {
    const durees = erreursDesReglesPropres({
      ...PAS,
      propres: { ...PAS.propres, dureeIndividuelleJours: null },
    });
    expect(durees).toEqual([
      "Premiers pas : indiquez la durée pour chacun (1 à 366 jours), le départ au plus tôt et la dernière signature.",
    ]);
    const paragraphes = ecrireReglement(CONTACT).split("\n\n");
    expect(paragraphes.find((p) => p.startsWith("Combien : "))).toContain(
      "Votre part de 10 % prévue par votre contrat ne change pas : elle est versée à part, selon votre contrat.",
    );
    expect(paragraphes).toContain(
      "Informations pour le versement : pour chacun de vous, comme pour les commissions, il faut une entreprise active au registre public, un régime de TVA déclaré, un compte bancaire à son nom et les autres pièces prévues par son contrat. S’il en manque une, le versement attend ; la prime n’est pas perdue. Si un contrat a pris fin parce que l’entreprise a fermé, la prime est versée comme le prévoit ce contrat pour les commissions, même sans entreprise active. Le versement a lieu au plus tard le 10 du mois qui suit la réception de ce qui manquait ou la fin d’une contestation, ou à la date de versement ci-dessus si elle est plus tardive.",
    );
  });
});
