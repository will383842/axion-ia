/** REFONTE-513 — données FICTIVES des pièces « autres documents » au nouveau dessin. */
import type { PreuveSignature } from "@/server/qualiopi/documents/base-layout";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

import { IDENTITE_486 } from "./cas-486.spec-util";

export const IDENTITE_513: OrganismeIdentite = IDENTITE_486;

export const preuve513 = (nom: string, i = 0): PreuveSignature => ({
  signataireNom: nom,
  signataireQualite: "Représentant",
  signeAtLisible: "05/11/2026 10:15",
  empreinte: String(i).repeat(64),
  methode: "trace",
  imageSrc: null,
});

const signe = (...parties: string[]): Record<string, PreuveSignature> =>
  Object.fromEntries(parties.map((p, i) => [p, preuve513(`Signataire ${p}`, i)]));

export const CONTRAT_FORMATION_513 = {
  numero: "AXI-DOC-2026-600",
  stagiaire: {
    nomPrenom: "Camille Durand",
    email: "camille@example.fr",
    adresse: "3 rue des Lilas, 42000 Saint-Étienne",
  },
  intitule: "L'IA au quotidien dans votre métier",
  objectifs: [
    "Repérer les tâches à confier à l'IA",
    "Rédiger une demande claire",
    "Contrôler le résultat obtenu",
  ],
  dureeHeures: 14,
  dateDebut: "01/10/2026",
  dateFin: "02/10/2026",
  modalite: "Distanciel",
  lieu: "Distanciel",
  prixNet: 1490,
  dateContrat: "04/09/2026",
  echeancierSolde: [{ dueLeLisible: "01/10/2026", libelle: "Solde", montantEuros: 1043 }],
  mediation: { nom: "Médiateur Exemple", url: "https://www.exemple.fr/mediation" },
  signatures: signe("axionia", "beneficiaire"),
};

export const SOUS_TRAITANCE_513 = {
  numero: "AXI-DOC-2026-601",
  sousTraitant: {
    nom: "Claire Fontaine",
    siret: "98765432100011",
    nda: "84000000001",
    adresse: "8 rue Neuve, 69000 Lyon",
    email: "claire@example.fr",
  },
  missions: ["Animer les modules IA générative", "Adapter les exercices au métier du client"],
  dateDebut: "01/10/2026",
  dateFin: "",
  remuneration: "450 € HT par jour d'animation",
  conformiteVerifieeAt: "10/09/2026",
  dateContrat: "15/09/2026",
  signatures: signe("axionia", "sous_traitant"),
};

export const TRAVAIL_513 = {
  numero: "AXI-DOC-2026-602",
  salarie: {
    nom: "Martin",
    prenom: "Alex",
    dateNaissance: "01/02/1990",
    lieuNaissance: "Lyon",
    adresse: "5 place Verte, 69000 Lyon",
  },
  type: "cdd" as const,
  dateEmbauche: "01/11/2026",
  dateFin: "30/04/2027",
  motifCdd: "Accroissement temporaire d'activité lié au lancement de nouvelles sessions.",
  poste: "Formateur",
  classification: "Cadre, coefficient 100",
  dureeHebdoHeures: "35",
  lieuTravail: "Saint-Étienne",
  periodeEssai: { valeur: 2, unite: "semaines" as const },
  remunerationMensuelle: "2 500,00 €",
  variableActive: true,
  representant: "Camille Martin",
  conventionCollective: "Organismes de formation",
  conventionIdcc: "1516",
  dateContrat: "20/10/2026",
  signatures: signe("axionia", "formateur"),
};

export const RELEVE_513 = {
  numero: "AXI-DOC-2026-603",
  intituleFormation: "L'IA au quotidien dans votre métier",
  plateforme: "Google Meet",
  idReunion: "abc-defg-hij",
  date: "15/09/2026",
  horairesSession: "09h00 – 17h00",
  nomFormateur: "Claire Fontaine",
  dureeMinimaleRequisePercent: 80,
  participants: [
    {
      nomPrenom: "Camille Durand",
      heureConnexion: "09h01",
      heureDeconnexion: "17h02",
      dureeEffective: "7h01",
      presenceValidee: true,
    },
    {
      nomPrenom: "Alex Martin",
      heureConnexion: "09h30",
      heureDeconnexion: "15h00",
      dureeEffective: "4h30",
      presenceValidee: false,
    },
  ],
  signatures: signe("formateur", "responsable_pedagogique"),
};

export const CAPTATION_513 = {
  numero: "AXI-DOC-2026-604",
  personne: { nomPrenom: "Camille Durand", qualite: "Stagiaire", entreprise: "SCI Exemple" },
  intitule: "L'IA au quotidien dans votre métier",
  dateAction: "15/09/2026",
  lieu: "Saint-Étienne",
  dateEdition: "10/09/2026",
  finalites: [
    "Illustrer le site internet de l'organisme",
    "Présenter les formations sur les réseaux sociaux",
  ],
  supports: ["Site internet", "Réseaux sociaux"],
  dureeAnnees: 5,
  signatures: signe("beneficiaire"),
};

export const MANDAT_513 = {
  numero: "AXI-DOC-2026-605",
  entreprise: {
    raisonSociale: "SCI Exemple",
    siret: "98765432100011",
    adresse: "10 avenue du Client, 42000 Saint-Étienne",
    representant: "Claire Fontaine",
    qualiteRepresentant: "Gérante",
  },
  opco: { nom: "OPCO Exemple", adresse: "1 rue de l'Exemple, 75000 Paris" },
  action: {
    intitule: "L'IA au quotidien dans votre métier",
    dateDebut: "01/10/2026",
    dateFin: "02/10/2026",
    dureeHeures: 14,
    stagiaires: ["Camille Durand", "Alex Martin"],
    numeroConvention: "AXI-DOC-2026-500",
  },
  dateMandat: "04/09/2026",
  signatures: signe("client", "axionia"),
};

/** Les six pièces signables de la fiche : type de pièce et version EN SERVICE avant le dessin. */
export const SIGNABLES_513 = [
  { nom: "contrat de formation", type: "contrat", version: 3, data: CONTRAT_FORMATION_513 },
  {
    nom: "contrat de sous-traitance",
    type: "contrat_sous_traitance",
    version: 2,
    data: SOUS_TRAITANCE_513,
  },
  { nom: "contrat de travail", type: "contrat_travail", version: 2, data: TRAVAIL_513 },
  { nom: "relevé de connexion", type: "releve_connexion", version: 2, data: RELEVE_513 },
  {
    nom: "autorisation de captation",
    type: "autorisation_captation",
    version: 1,
    data: CAPTATION_513,
  },
  { nom: "mandat OPCO", type: "mandat_opco", version: 1, data: MANDAT_513 },
] as const;
