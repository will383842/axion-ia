/** REFONTE-486 — données fictives des conventions, du contrat-cadre et de la lettre de mission. */
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { assemblerLettreV2 } from "@/server/qualiopi/formateurs-independants/lettre-mission-v2-donnees";
import type { ContratCadreData } from "../contrat-cadre";

export const IDENTITE_486 = {
  raisonSociale: "Axion-IA SAS",
  nda: "84000000000",
  qualiopi: "",
  siret: "12345678900011",
  adresseSiege: "1 rue de la Formation, 42000 Saint-Étienne",
  adresseExercice: "1 rue de la Formation, 42000 Saint-Étienne",
  email: "contact@exemple.fr",
  telephone: "+33 4 00 00 00 00",
  site: "https://www.exemple.fr",
  representantLegalNom: "Camille Martin",
  representantLegalQualite: "Présidente",
  capitalSocial: "1 000 €",
  rcsVille: "Saint-Étienne",
  siren: "123456789",
} as OrganismeIdentite;

export const CONVENTION_486 = {
  numero: "AXI-DOC-2026-500",
  client: {
    raisonSociale: "SCI Exemple",
    siret: "98765432100011",
    adresse: "10 avenue du Client, 42000 Saint-Étienne",
    contact: "Claire Fontaine",
  },
  intitule: "L'IA au quotidien dans votre métier",
  objectifs: [
    "Repérer les tâches à confier à l'IA",
    "Rédiger une demande claire",
    "Contrôler le résultat obtenu",
  ],
  publicVise: "Équipes administratives",
  dureeHeures: 14,
  dateDebut: "01/06/2026",
  dateFin: "02/06/2026",
  modalite: "Présentiel" as const,
  lieu: "Dans les locaux de l'entreprise",
  effectif: 2,
  stagiairesNommes: ["Claire Fontaine", "Paul Exemple"],
  prixHt: 1400,
  acomptePercent: 30,
  dateConvention: "05/05/2026",
};

export const TRIPARTITE_486 = {
  ...CONVENTION_486,
  numero: "AXI-DOC-2026-501",
  opco: { nom: "OPCO Exemple", numeroPriseEnCharge: "PEC-000-000" },
  montantPrisEnCharge: 1000,
  resteAChargeClient: 400,
};

export const CONTRAT_486: ContratCadreData = {
  numero: "AXI-DOC-2026-502",
  nature: "independant",
  cocontractant: {
    prenomNom: "Claire Fontaine",
    siret: "98765432100017",
    adresse: "5 chemin des Tilleuls, 69001 Lyon",
    numeroDeclaration: null,
    tvaIntracom: null,
    email: "claire@exemple.fr",
  },
  mandatAutofacturation: true,
  axion: { regionDeclaration: "Auvergne-Rhône-Alpes", adresseFormateurs: "formateurs@exemple.fr" },
  dateContrat: "05/05/2026",
};

export const CONTRAT_ORGANISME_486: ContratCadreData = {
  ...CONTRAT_486,
  numero: "AXI-DOC-2026-503",
  nature: "organisme",
  cocontractant: {
    prenomNom: "Dominique Exemple",
    societe: { denomination: "Organisme Exemple", forme: "SAS", capital: "5 000 €" },
    qualiteRepresentant: "Présidente",
    siret: "98765432100025",
    adresse: "2 place du Marché, 38000 Grenoble",
    numeroDeclaration: "82000000000",
    regionDeclaration: "Auvergne-Rhône-Alpes",
    tvaIntracom: "FR00123456789",
    email: "contact@organisme-exemple.fr",
  },
};

export interface OptionsLettre {
  prenom?: string;
  nom?: string;
  client?: string;
  titre?: string;
  jours?: number;
}

export function lettre486(o: OptionsLettre = {}) {
  const a = assemblerLettreV2({
    numero: "AXI-LM-2026-500",
    trainerId: "t-1",
    trainer: {
      prenom: o.prenom ?? "Claire",
      nom: o.nom ?? "Fontaine",
      statut: "sous_traitant",
      siret: "12345678900012",
      nda: "84380000000",
      regimeTvaHonoraires: "franchise_293b",
      mandatAutofacturationSigneAt: new Date("2026-05-01T00:00:00Z"),
      mandatAutofacturationRevoqueAt: null,
      organismeSousTraitantId: null,
    },
    contratCadre: { version: 4, signeLe: new Date("2026-05-05T10:00:00Z") },
    mission: {
      statut: "acceptee",
      reponduAt: new Date("2026-05-06T07:41:00Z"),
      accordHorsOutilAt: null,
      tarifHtCents: 35_000,
      forfaitDeplacementParJourHtCents: null,
      regimeTvaFige: "franchise_293b",
    },
    session: {
      titre: o.titre ?? "L'IA au quotidien dans votre métier",
      numero: "AXI-SESS-2026-000",
      client: o.client ?? "SCI Exemple",
      stagiaires: 6,
      financeurEnAttente: false,
      lieu: "Lyon",
      distanciel: false,
      affectes: [{ trainerId: "t-1" }],
      jours: Array.from({ length: o.jours ?? 2 }, (_, i) => ({
        date: new Date(Date.UTC(2026, 5, 1 + i)),
        heureDebut: "09:00",
        heureFin: i === 1 ? "12:30" : "17:00",
        trainerId: null,
      })),
    },
    dateMission: new Date("2026-05-06T08:00:00Z"),
  });
  if (!a.ok) throw new Error(a.motif);
  return a.data;
}
