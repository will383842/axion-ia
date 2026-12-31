/** Cas de l'autofacture (REFONTE-484) : tests du dessin et rendus de contrôle. Données FICTIVES. */
import type { OrganismeIdentite } from "../../organisme";
import type { AutofactureData } from "../autofacture-honoraires";

const IDENTITE = {
  raisonSociale: "AXION IA SAS",
  adresseSiege: "12 rue de l'Exemple, 42100 Saint-Étienne",
  siret: "90000000000017",
  siren: "900000000",
  tvaIntracom: "FR00900000000",
  nda: "84420000000",
  email: "contact@exemple.example",
  telephone: "04 00 00 00 00",
  site: "exemple.example",
} as unknown as OrganismeIdentite;

export const FORMATEUR: AutofactureData = {
  numero: "AXI-AUTOF-2026-014",
  dateEmission: "05/11/2026",
  dateEcheance: "05/12/2026",
  contestationAvant: "13/11/2026",
  periodeLabel: "octobre 2026",
  sousTraitant: {
    nom: "Camille Exemple",
    siret: "98765432100011",
    numeroTvaIntracom: null,
    adresseProfessionnelle: "10 avenue du Formateur, 69003 Lyon",
    email: "camille@exemple.example",
  },
  identite: IDENTITE,
  lignes: [{ designation: "Formation collective — 7 h animées", montantHtCents: 63_000 }],
  regimeHonoraires: "franchise_293b",
};

export const APPORTEUR: AutofactureData = {
  ...FORMATEUR,
  numero: "AXI-APP-2026-0014",
  dateEmission: "3 novembre 2026",
  dateEcheance: "3 décembre 2026",
  contestationAvant: "3 décembre 2026",
  datePrestation: "3 novembre 2026",
  periodeLabel: "commissions exigibles au 3 novembre 2026",
  presentation: "apporteur",
  delaiContestationJours: 30,
  libelleIdentifiantFournisseur: "SIREN",
  mandatReference:
    "Mandat de facturation donné par l'apporteur à la Société : annexe 2 du contrat d'apporteur, article 289, I, 2 du code général des impôts.",
  mandatFin:
    "Le mandat de facturation peut être dénoncé par écrit avec un préavis de trente jours (annexe 2 du contrat), sans effet rétroactif sur les factures déjà émises.",
  sousTraitant: { ...FORMATEUR.sousTraitant, siret: "987654321" },
  lignes: [{ designation: "Commission d'apport, Journée IA", montantHtCents: 45_000 }],
};

const lignes = (n: number): AutofactureData["lignes"] =>
  Array.from({ length: n }, (_, i) => ({
    designation: `Commission d'apport, Journée IA (commande fictive ${i + 1})`,
    montantHtCents: 45_000 + i * 1_250,
  }));

const tvaFr = (d: AutofactureData): AutofactureData => ({
  ...d,
  regimeHonoraires: "assujetti_20",
  sousTraitant: { ...d.sousTraitant, numeroTvaIntracom: "FR12987654321" },
});

export const CAS_AUTOFACTURE: ReadonlyArray<readonly [string, AutofactureData]> = [
  ["formateur-franchise", FORMATEUR],
  ["formateur-assujetti", tvaFr(FORMATEUR)],
  ["formateur-exonere", { ...FORMATEUR, regimeHonoraires: "exonere_formation" }],
  ["apporteur-franchise", APPORTEUR],
  ["apporteur-assujetti", tvaFr(APPORTEUR)],
  ["5-lignes", { ...APPORTEUR, lignes: lignes(5) }],
  ["30-lignes", { ...APPORTEUR, lignes: lignes(30) }],
  [
    "nom-adresse-longs",
    {
      ...APPORTEUR,
      sousTraitant: {
        ...APPORTEUR.sousTraitant,
        nom: "Fédération interdépartementale des coopératives agricoles et artisanales du Grand Est et de la Haute-Loire réunies",
        adresseProfessionnelle:
          "Bâtiment B, escalier 3, Zone d'activités des Trois Vallées, 1245 boulevard de la Liberté-et-des-Droits-de-l'Homme, 42100 Saint-Étienne Cedex 2",
      },
    },
  ],
  [
    "prime-challenge",
    {
      ...APPORTEUR,
      lignes: [
        { designation: "Prime de challenge « Mars 2027 : Journées IA »", montantHtCents: 33_300 },
      ],
    },
  ],
  [
    "avoir",
    {
      ...APPORTEUR,
      numero: "AXI-APP-2026-0015",
      periodeLabel: "reprise de commissions au 3 novembre 2026",
      avoir: {
        factureInitiale: "AXI-APP-2026-0009",
        dateFactureInitiale: "3 octobre 2026",
        imputation: "déduit du virement de l'autofacture N° AXI-APP-2026-0014",
      },
    },
  ],
  [
    "identifiant-manquant",
    {
      ...tvaFr(FORMATEUR),
      sousTraitant: {
        ...FORMATEUR.sousTraitant,
        siret: "",
        numeroTvaIntracom: null,
        adresseProfessionnelle: "",
      },
    },
  ],
  ["copie", { ...FORMATEUR, estCopie: true }],
  [
    "specimen",
    { ...FORMATEUR, estSpecimen: true, specimenMotif: "Identité de l'organisme incomplète." },
  ],
  [
    "5-chiffres",
    {
      ...tvaFr(APPORTEUR),
      lignes: [
        { designation: "Commission d'apport, programme pluriannuel", montantHtCents: 4_850_000 },
      ],
    },
  ],
];
