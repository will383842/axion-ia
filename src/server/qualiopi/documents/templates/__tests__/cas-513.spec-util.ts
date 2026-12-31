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

export const KIT_OPCO_513 = {
  numero: "AXI-DOC-2026-610",
  dateEmission: "05/11/2026",
  identite: IDENTITE_513,
  nomOpco: "OPCO Exemple",
  numeroDossier: "OPCO-2026-123",
  intituleFormation: "L'IA au quotidien dans votre métier",
  dateDebut: "01/10/2026",
  dateFin: "02/10/2026",
  ventilation: [
    {
      nomParticipant: "Camille Durand",
      heuresRealisees: 14,
      baremePrisEnChargeHeureCents: 3000,
      montantPrisEnChargeCents: 42000,
      resteAChargeCents: 5000,
    },
    {
      nomParticipant: "Alex Martin",
      heuresRealisees: 7,
      baremePrisEnChargeHeureCents: 3000,
      montantPrisEnChargeCents: 21000,
      resteAChargeCents: 2500,
    },
  ],
  totalPrisEnChargeCents: 63000,
  totalResteAChargeCents: 7500,
  pieces: [
    { libelle: "Convention de formation signée", presente: true, detail: "AXI-DOC-2026-500" },
    { libelle: "Programme de formation", presente: false, detail: "à générer depuis la session" },
  ],
  encartDepot: {
    titre: "Comment déposer chez OPCO Exemple",
    qui: "L'entreprise adhérente",
    portail: "Portail entreprise de l'OPCO",
    portailUrl: null,
    delai: "Avant le début de la formation",
    dateLimite: "20/09/2026",
    regime: "Remboursement à l'entreprise",
    etatFonds: null,
  },
};

export const KIT_FT_513 = {
  numero: "AXI-DOC-2026-611",
  dateEmission: "05/11/2026",
  identite: IDENTITE_513,
  dispositif: "POEI" as const,
  beneficiaire: { nom: "Durand", prenom: "Camille", identifiantPoleEmploi: "1234567X" },
  intituleFormation: "L'IA au quotidien dans votre métier",
  dateDebut: "01/10/2026",
  dateFin: "02/10/2026",
  numeroDossierFranceTravail: "FT-2026-42",
  entreprisePoei: {
    raisonSociale: "SCI Exemple",
    siret: "98765432100011",
    offreEmploiReference: "OFF-123",
  },
  montants: {
    montantAideFranceTravailCents: 100000,
    resteAChargeCents: 40000,
    coutTotalCents: 140000,
  },
};

export const KIT_CPF_513 = {
  numero: "AXI-DOC-2026-612",
  dateEmission: "05/11/2026",
  identite: IDENTITE_513,
  beneficiaire: { nom: "Durand", prenom: "Camille", numeroEdof: "EDOF-000" },
  codeCpf: "RS0000",
  intituleFormation: "L'IA au quotidien dans votre métier",
  dateDebut: "01/10/2026",
  dateFin: "02/10/2026",
  montantCpfCents: 100000,
  resteAChargeCents: 10000,
  coutTotalCents: 110000,
};

export const CV_513 = {
  dateEdition: "05/11/2026",
  nom: "Fontaine",
  prenom: "Claire",
  email: "claire@example.fr",
  telephone: "+33 6 00 00 00 00",
  statut: "sous_traitant",
  dateEmbauche: "01/09/2026",
  domainesCompetences: [
    { domaine: "IA générative en entreprise", niveauMaitrise: "Expert", verifiedAt: "10/09/2026" },
    { domaine: "Automatisation des tâches", niveauMaitrise: "Avancé", verifiedAt: "" },
  ],
  formationsHabilitees: [
    "L'IA au quotidien dans votre métier",
    "Rédiger une demande claire à l'IA",
  ],
  cvJoint: true,
  pieceCompetences: "cv_televerse" as const,
  actionsDeveloppement: [
    {
      date: "12/06/2026",
      type: "Formation suivie",
      description: "Veille sur les modèles de langage",
    },
  ],
  sousTraitantNda: "84000000001",
  sousTraitantVerifieAt: "10/09/2026",
};

export const LISTE_513 = {
  numero: "AXI-DOC-2026-613",
  dateEdition: "05/11/2026",
  formateurs: [
    {
      nomPrenom: "Camille Martin",
      statut: "dirigeant",
      domaines: ["IA générative", "Organisation"],
      nbHabilitations: 12,
      exemplesHabilitations: ["L'IA au quotidien dans votre métier"],
      cvAuDossier: true,
      depuis: "01/01/2026",
    },
    {
      nomPrenom: "Claire Fontaine",
      statut: "sous_traitant",
      domaines: ["Automatisation"],
      nbHabilitations: 3,
      exemplesHabilitations: ["Rédiger une demande claire à l'IA"],
      cvAuDossier: false,
      sousTraitantNda: "84000000001",
      depuis: "01/09/2026",
    },
  ],
};

export const FICHE_513 = {
  dateEdition: "05/11/2026",
  nomStagiaire: "Durand",
  prenomStagiaire: "Camille",
  intituleSession: "L'IA au quotidien dans votre métier",
  datesSession: "01/10/2026 – 02/10/2026",
  adaptationsRealisees:
    "Supports remis en gros caractères et pauses plus fréquentes, à la demande de la personne.",
  referentHandicapNom: "Camille Martin",
  referentHandicapEmail: "handicap@axion-ia.com",
  referentHandicapTelephone: "",
  referentHandicapDelaiReponseH: 48,
};

export const PROCEDURE_513 = {
  numero: "AXI-DOC-2026-614",
  version: "1.0",
  applicableLe: "01/10/2026",
  signataireNom: "Camille Martin",
  signataireQualite: "Présidente",
};

export const INVENTAIRE_513 = {
  numero: "AXI-DOC-2026-615",
  dateEdition: "05/11/2026",
  moyens: [
    {
      categorie: "salle" as const,
      libelle: "Salle de formation",
      description: "Huit postes, écran de projection",
      localisation: "Saint-Étienne",
      actif: true,
      dateVerification: "01/09/2026",
    },
    {
      categorie: "materiel" as const,
      libelle: "Ordinateurs portables",
      description: "Parc de huit postes",
      localisation: "Saint-Étienne",
      actif: true,
      dateVerification: "01/09/2026",
    },
    {
      categorie: "plateforme" as const,
      libelle: "Visioconférence",
      description: "Salle virtuelle avec partage d'écran",
      localisation: "En ligne",
      actif: true,
      dateVerification: "",
    },
    {
      categorie: "humain" as const,
      libelle: "Référente handicap",
      description: "Adaptation des parcours",
      localisation: "Saint-Étienne",
      actif: false,
      dateVerification: "01/09/2026",
    },
  ],
};

export const REGISTRE_513 = {
  titre: "Registre des réclamations",
  sousTitre: "Réclamations reçues et suites données.",
  colonnes: ["Date", "Origine", "Objet", "Analyse", "Action", "Clôture"],
  lignes: Array.from({ length: 6 }, (_, i) => [
    `0${i + 1}/10/2026`,
    "Stagiaire",
    "Horaires de la seconde demi-journée",
    "Décalage annoncé tardivement",
    "Horaires rappelés sur la convocation",
    i % 2 === 0 ? "10/10/2026" : "",
  ]),
  mentionBasDePage: "Registre tenu au titre du référentiel national qualité.",
  dateEdition: "05/11/2026",
};
