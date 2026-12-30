/**
 * Cas des pièces comptables (REFONTE-481) : reproductibilité des v8 / v4 archivées, comparaison des
 * mots entre l'ancien et le nouveau dessin, et images rendues. Données fictives seulement.
 */
import type { DevisData } from "../devis";
import type { FactureData } from "../facture";
import type { OrganismeIdentite } from "../../organisme";
import { offreFictive } from "@/server/qualiopi/devis/offre-fixtures.spec-util";
import { vueFormules } from "@/server/qualiopi/devis/vue-formules";
import { CAS_FACTURE, IDENTITE_FACTURE } from "./facture-cas.spec-util";

const IDENTITE: OrganismeIdentite = { ...IDENTITE_FACTURE };

const DEVIS: DevisData = {
  numero: "AXI-DEV-2026-014",
  dateEmission: "05/11/2026",
  dateValidite: "05/12/2026",
  identite: IDENTITE,
  client: {
    raisonSociale: "SCI Exemple",
    siret: "98765432100011",
    adresse: "10 avenue du Client, 75008 Paris",
    email: "contact@exemple.example",
  },
  lignes: [{ designation: "Atelier IA, 2 jours", quantite: 1, prixUnitaireHtCents: 280000 }],
  regimeTva: "assujetti",
  tauxTvaStandardPercent: 20,
};

const INTITULES = [
  "Cadrage des besoins et entretiens avec les équipes",
  "Atelier de prise en main des assistants",
  "Automatisation des relances de factures",
  "Automatisation de la saisie des demandes",
  "Formation des référents internes",
  "Documentation et remise des supports",
];

const lignes = (n: number): DevisData["lignes"] =>
  Array.from({ length: n }, (_, i) => ({
    designation: `${INTITULES[i % INTITULES.length]} (étape ${i + 1})`,
    quantite: (i % 3) + 1,
    prixUnitaireHtCents: 45000 + i * 1250,
  }));

const TRES_LONG_NOM =
  "Fédération interdépartementale des coopératives agricoles et artisanales du Grand Est et de la Haute-Loire réunies";
const ADRESSE_LONGUE =
  "Bâtiment B, escalier 3, Zone d'activités des Trois Vallées, 1245 boulevard de la Liberté-et-des-Droits-de-l'Homme, 42100 Saint-Étienne Cedex 2";
const CONDITIONS_LONGUES = Array.from(
  { length: 9 },
  (_, i) =>
    `Article ${i + 1}. Les ateliers ont lieu dans les locaux du client, qui fournit un accès au réseau, une salle équipée et la liste des personnes présentes au plus tard dix jours avant la première séance.`,
).join("\n\n");
const PRIMAUTE = "En cas de contradiction, les conditions particulières priment sur les CGV.";

function offre() {
  const o = offreFictive();
  o.achat!.lignes = [{ libelle: "Ligne A", quantite: 1, prixHtCents: 100000, tauxTvaBps: 2000 }];
  o.achat!.phases = [
    { rang: 1, libelle: "Acompte", pourcentage: 30, declencheur: "signature" },
    { rang: 2, libelle: "Solde", pourcentage: 70, declencheur: "livraison" },
  ];
  o.abonnement!.engagementMois = 12;
  o.abonnement!.preavisMois = 2;
  o.servicesTiers = [
    { nom: "Serveur dédié", obligatoire: true, estimationHtCents: 1500, rythme: "mensuel" },
  ];
  o.plafondAConfirmer = { montantHtCents: 50000, texte: "Frais d'infrastructure" };
  return o;
}

const PREUVE = {
  signataireNom: "Camille Exemple",
  signataireQualite: "Gérante",
  signeAtLisible: "05/11/2026 10:15",
  empreinte: "a".repeat(64),
  methode: "trace" as const,
  imageSrc: null,
  imagePurgee: false,
};

export const CAS_DEVIS_481: ReadonlyArray<readonly [string, DevisData]> = [
  ["1-ligne", DEVIS],
  ["3-lignes", { ...DEVIS, lignes: lignes(3) }],
  ["12-lignes", { ...DEVIS, lignes: lignes(12) }],
  ["40-lignes", { ...DEVIS, lignes: lignes(40) }],
  [
    "noms-longs",
    {
      ...DEVIS,
      client: { ...DEVIS.client, raisonSociale: TRES_LONG_NOM },
      refClient: "BC-2026-0000000000-DIRECTION-GENERALE",
      activiteLabel: "Formation et accompagnement à l'automatisation des tâches",
      lignes: [
        {
          designation:
            "Accompagnement à la mise en place d'assistants internes pour les équipes commerciales, administratives et logistiques, avec recette et transfert de compétences",
          quantite: 1,
          prixUnitaireHtCents: 640000,
        },
      ],
    },
  ],
  ["adresse-longue", { ...DEVIS, client: { ...DEVIS.client, adresse: ADRESSE_LONGUE } }],
  [
    "multi-tva-remise",
    {
      ...DEVIS,
      lignes: [
        { designation: "Atelier", quantite: 1, prixUnitaireHtCents: 100000, tauxTvaPercent: 20 },
        { designation: "Support", quantite: 3, prixUnitaireHtCents: 5000, tauxTvaPercent: 5.5 },
        { designation: "Livre", quantite: 2, prixUnitaireHtCents: 2000, tauxTvaPercent: 10 },
        { designation: "Remise commerciale 10 %", quantite: 1, prixUnitaireHtCents: -10000 },
      ],
    },
  ],
  [
    "financement",
    {
      ...DEVIS,
      financementSuggere: "OPCO",
      montantOpcoEstimeCents: 140000,
      resteAChargeCents: 196000,
    },
  ],
  [
    "conditions-longues",
    { ...DEVIS, conditionsParticulieres: CONDITIONS_LONGUES, phrasePrimaute: PRIMAUTE },
  ],
  [
    "6-chiffres",
    {
      ...DEVIS,
      lignes: [
        { designation: "Programme pluriannuel", quantite: 1, prixUnitaireHtCents: 48500000 },
      ],
    },
  ],
  ["formules", { ...DEVIS, lignes: [], formules: vueFormules(offre()) }],
  [
    "siret-nda-absents",
    {
      ...DEVIS,
      identite: { ...IDENTITE, siret: "", nda: "" },
      client: { raisonSociale: "SCI Exemple" },
    },
  ],
  [
    "particulier-franchise",
    {
      ...DEVIS,
      regimeTva: "franchise_293b",
      client: {
        raisonSociale: "Jeanne Exemple",
        adresse: "3 rue des Lilas, 42100 Saint-Étienne",
        estPersonnePhysique: true,
      },
    },
  ],
  ["copie", { ...DEVIS, estCopie: true }],
  [
    "signe",
    { ...DEVIS, signatures: { client: PREUVE, axionia: { ...PREUVE, provider: "docuseal" } } },
  ],
  ["essai", { ...DEVIS, numero: "AXI-ESSAI-DEV-2026-001" }],
];

const FACTURE = CAS_FACTURE[0]![1];

export const CAS_FACTURE_481: ReadonlyArray<readonly [string, FactureData]> = [
  ["1-ligne", FACTURE],
  ["3-lignes", { ...FACTURE, lignes: lignes(3) }],
  ["12-lignes", { ...FACTURE, lignes: lignes(12) }],
  ["40-lignes", { ...FACTURE, lignes: lignes(40) }],
  [
    "noms-longs",
    {
      ...FACTURE,
      refClient: "BC-2026-0000000000-DIRECTION-GENERALE",
      client: { ...FACTURE.client, raisonSociale: TRES_LONG_NOM, adresse: ADRESSE_LONGUE },
    },
  ],
  ["multi-tva-rib", CAS_FACTURE[1]![1]],
  ["remise", CAS_FACTURE[2]![1]],
  ["avoir", CAS_FACTURE[3]![1]],
  ["subrogation-opco", CAS_FACTURE[4]![1]],
  ["particulier-copie", CAS_FACTURE[5]![1]],
  ["arrondi", CAS_FACTURE[6]![1]],
  [
    "acompte",
    {
      ...FACTURE,
      lignes: [
        {
          designation: "Acompte de 30 % sur le devis AXI-DEV-2026-014",
          quantite: 1,
          prixUnitaireHtCents: 84000,
        },
      ],
      rib: {
        iban: "FR76 3000 6000 0112 3456 7890 189",
        bic: "AGRIFRPP",
        titulaire: "Axion-IA SAS",
      },
    },
  ],
  [
    "solde",
    {
      ...FACTURE,
      lignes: [
        { designation: "Atelier IA, 2 jours", quantite: 1, prixUnitaireHtCents: 280000 },
        {
          designation: "Déduction de l'acompte facture AXI-FACT-2026-013",
          quantite: 1,
          prixUnitaireHtCents: -84000,
        },
      ],
    },
  ],
  [
    "plan-recurrent",
    {
      ...FACTURE,
      periodePrestation: "du 01/11/2026 au 30/11/2026",
      lignes: [
        {
          designation: "Maintenance des automatisations, période de novembre 2026",
          quantite: 1,
          prixUnitaireHtCents: 40000,
        },
      ],
      rib: {
        iban: "FR76 3000 6000 0112 3456 7890 189",
        bic: "AGRIFRPP",
        titulaire: "Axion-IA SAS",
        banque: "Banque Exemple",
      },
    },
  ],
  [
    "6-chiffres",
    {
      ...FACTURE,
      lignes: [
        { designation: "Programme pluriannuel", quantite: 1, prixUnitaireHtCents: 48500000 },
      ],
    },
  ],
  [
    "avoir-motif-long",
    {
      ...CAS_FACTURE[3]![1],
      numero: "AXI-AVOIR-2026-003",
      motifAvoir:
        "Annulation d'une journée de formation à la suite de l'absence justifiée de la moitié des participants inscrits, report convenu entre les deux parties à une date ultérieure, les autres prestations restant dues en totalité conformément au devis accepté.",
    },
  ],
  [
    "siret-nda-absents",
    {
      ...FACTURE,
      identite: { ...IDENTITE, siret: "", nda: "" },
      client: { raisonSociale: "SCI Exemple" },
    },
  ],
  [
    "specimen",
    { ...FACTURE, estSpecimen: true, specimenMotif: "Identité de l'organisme incomplète." },
  ],
];
