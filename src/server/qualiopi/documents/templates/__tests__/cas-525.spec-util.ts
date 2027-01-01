/** REFONTE-525 — données FICTIVES de la lettre de mission v1 (et cas limites). */
import type { PreuveSignature } from "@/server/qualiopi/documents/base-layout";

import type { LettreMissionData } from "../lettre-mission";

import { IDENTITE_486 } from "./cas-486.spec-util";

export const IDENTITE_525 = IDENTITE_486;

/** Tracé de signature fictif (PNG d'un pixel sombre). */
export const TRACE_525 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const preuve = (nom: string, i: number): PreuveSignature => ({
  signataireNom: nom,
  signataireQualite: "Représentant",
  signeAtLisible: "05/11/2026 10:15",
  empreinte: String(i).repeat(64),
  methode: "trace",
  imageSrc: TRACE_525,
});

export const LETTRE_525: LettreMissionData = {
  numero: "AXI-DOC-2026-700",
  formateur: {
    nomPrenom: "Claire Fontaine",
    siretOuSirenOuNaf: "84000000001",
    adresse: "8 rue Neuve, 69000 Lyon",
    email: "claire.fontaine@example.fr",
    telephone: "+33 6 00 00 00 00",
    specialite: "Formation Intelligence Artificielle",
    statut: "sous_traitant",
  },
  objetMission:
    "Animation de la formation professionnelle continue dans le cadre du programme pédagogique défini par l'organisme de formation.",
  formations: [
    {
      intitule: "L'IA au quotidien dans votre métier",
      dateDebut: "01/10/2026",
      dateFin: "02/10/2026",
      lieuOuModalite: "Saint-Étienne",
      dureeHeures: 14,
    },
  ],
  tarifJourHt: 450,
  remunerations: [
    { intitule: "L'IA au quotidien dans votre métier", libelle: "450,00 € HT par jour" },
  ],
  dateMission: "15/09/2026",
};

export const CADRE_525: LettreMissionData = {
  ...LETTRE_525,
  numero: "AXI-DOC-2026-701",
  objetMission:
    "Animation et réalisation des prestations listées ci-dessous (formations professionnelles continues, accompagnements individuels, audits le cas échéant), dans le cadre des programmes et référentiels définis par l'organisme de formation.",
  periode: { du: "01/09/2026", au: "31/12/2026" },
  formations: Array.from({ length: 6 }, (_, i) => ({
    intitule: `Prestation exemple ${i + 1} : automatiser les tâches administratives`,
    dateDebut: `0${i + 1}/10/2026`,
    dateFin: `0${i + 1}/10/2026`,
    lieuOuModalite: i % 2 ? "Distanciel" : "Lyon / Présentiel",
    dureeHeures: i === 5 ? 0 : 7,
  })),
  remunerations: [
    { intitule: "Prestation exemple 1", libelle: "450,00 € HT par jour" },
    { intitule: "Prestation exemple 2", libelle: "500,00 € HT par jour" },
  ],
};

export const DIRIGEANT_525: LettreMissionData = {
  ...LETTRE_525,
  numero: "AXI-DOC-2026-702",
  formateur: { ...LETTRE_525.formateur, statut: "dirigeant" },
  tarifJourHt: 0,
  remunerations: [],
};

export const SALARIE_525: LettreMissionData = {
  ...LETTRE_525,
  numero: "AXI-DOC-2026-703",
  formateur: { ...LETTRE_525.formateur, statut: "salarie" },
  remunerations: [],
  tarifJourHt: 0,
};

export const SIGNEE_525: LettreMissionData = {
  ...LETTRE_525,
  numero: "AXI-DOC-2026-704",
  signatures: {
    axionia: preuve("Camille Martin", 1),
    formateur: preuve("Claire Fontaine", 2),
  },
};

export const CAS_525: ReadonlyArray<readonly [string, LettreMissionData]> = [
  ["session", LETTRE_525],
  ["cadre", CADRE_525],
  ["dirigeant", DIRIGEANT_525],
  ["salarie", SALARIE_525],
  ["signee", SIGNEE_525],
  ["copie", { ...SIGNEE_525, estCopie: true }],
  ["essai", { ...LETTRE_525, numero: "AXI-DOC-ESSAI-2026-001" }],
];
