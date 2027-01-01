/**
 * ⛔ LE DOSSIER CLIENT NE PART PAS AU CRM (chantier visio, PR 2 ; plan PA-12 ;
 * modèle : `les-candidatures-ne-partent-pas-au-crm.spec.ts`).
 *
 * Ordre permanent de Will : rien ne part au CRM Pro sans sa validation. Le
 * dossier client (paroles, faits, comptes rendus) n'a aucune raison d'y
 * aller. Deux fermetures :
 *   1. aucun module du circuit visio n'importe `@/server/crm-sync` ;
 *   2. aucun module de `src/server/crm-sync/**` ne lit une table du dossier
 *      (liste DÉRIVÉE du schéma : annotation `rgpd: dossier-client`).
 *
 * Contre-témoin : les deux formes de faute sont reconnues ; et l'opposition au
 * vivier, qui importe légitimement la synchro, sert de témoin positif du motif.
 * Angle mort avoué : un module hors des deux zones qui lirait le dossier puis
 * appellerait la synchro n'est pas vu.
 */

import { describe, expect, it } from "vitest";
import {
  DOSSIERS_DU_CIRCUIT_ELARGI,
  lire,
  lireModeles,
  sansCommentaires,
  sourcesSous,
} from "./sources-du-circuit-visio";

/**
 * EXCEPTION UNIQUE, voulue par Will (25/10/2026) : la synchro AUTOMATIQUE du
 * dossier client envoie au CRM des champs OBJECTIFS (identité, adresse,
 * contacts, statut, état du questionnaire) — jamais une parole, un fait, un
 * compte rendu, une réponse ni un montant. Elle vit dans UN fichier, qui ne
 * peut lire que ces deux tables en `find*` ; tout autre accès, ou la lecture
 * d'une colonne de contenu, fait échouer la garde ci-dessous.
 */
const FICHIER_DE_LA_SYNCHRO_DU_DOSSIER = "src/server/crm-sync/lire-dossier.ts";
// Lot C1 (fiche complète) : tâches, notes, profil et rôles ne sont lus que pour des NOMBRES, des
// dates et des états (`count`, `findFirst` sur `origine`/`echeanceLe`/`archiveLe`/`role`/`debutPrevu`) ; jamais
// un intitulé, un texte de note ni un libellé. `COLONNES_DE_CONTENU` ci-dessous le garde.
const TABLES_LISIBLES_PAR_CE_FICHIER = [
  "clientContact",
  "questionnaireAvantAudit",
  "clientTache",
  "clientNote",
  "clientProfil",
  "projetContact",
  "rencontre",
];
const COLONNES_DE_CONTENU = /\b(donnees|texte|reponse|reponses|notes|html|destinataire)\s*:\s*true/;

/**
 * SECONDE EXCEPTION (V2-24, décision du propriétaire : la contresignature part au CRM
 * automatiquement, sans IBAN ni commission). La fiche `ApporteurReseau` est annotée dossier-client :
 * UN fichier peut la lire, en `findMany` seulement, avec la seule liste fermée `SELECT_APPORTEUR`
 * (identifiant, statut, dates, forme juridique ; figée par `instantane-apporteur.spec.ts`).
 *
 * V2-27b : pour suspendre au CRM une personne qui a demandé l'effacement, ce fichier lit AUSSI
 * l'empreinte de son adresse, sous deux formes exactes (`LECTURES_DES_EMPREINTES`), une fois
 * chacune. L'empreinte sert à retrouver la demande ; elle ne part jamais.
 */
const FICHIER_DU_RESEAU_APPORTEURS = "src/server/crm-sync/reseau-apporteur.ts";

/**
 * TROISIÈME EXCEPTION : la DÉCLARATION d'entreprise (éteinte par défaut) envoie au CRM l'entreprise
 * présentée et les coordonnées de la personne rencontrée. UN fichier, deux lectures, sous leur
 * forme ENTIÈRE (espaces et virgules finales mis à part), une fois chacune : une colonne, un filtre
 * ou un appel de plus, et la lecture est refusée. Jamais le besoin ni la note.
 */
const FICHIER_DES_DECLARATIONS = "src/server/crm-sync/reseau-declaration.ts";
const LECTURES_DES_DECLARATIONS = [
  `.presentationEntreprise.findMany({
    where: {
      contactEnvoyeAt: { gte: depuis },
      statut: { in: ["reservee", "confirmee"] },
      apporteur: {
        statut: "signe",
        signeParApporteurAt: { not: null },
        signeParSocieteAt: { not: null },
        contratSigneCle: { not: null },
      },
      ...(apres ? { id: { gt: apres } } : seule ? { id: seule } : {}),
    },
    select: {
      id: true,
      apporteurId: true,
      siren: true,
      denomination: true,
      personneNom: true,
      personneFonction: true,
      personneEmail: true,
      personneTelephone: true,
      apporteur: { select: { siren: true } },
    },
    orderBy: { id: "asc" },
    take: PAGE,
  })`,
  `.presentationCoordonnees.findMany({
    where: { presentationId: { in: ids } },
    select: { presentationId: true, personnePrenom: true, personneNomFamille: true, adresse: true },
  })`,
];
const compacter = (code: string) => code.replace(/\s+/g, "").replace(/,(?=[}\])])/g, "");

/** Les lectures du dossier qui sortent de cette exception (vide = conforme). */
function horsExceptionDeclarations(texte: string): string[] {
  const source = LECTURES_DES_DECLARATIONS.reduce(
    (s, forme) => s.replace(compacter(forme), ";"),
    compacter(texte),
  );
  return [...source.matchAll(new RegExp(lectureDuDossier().source, "g"))].map((m) => m[0]);
}

/**
 * QUATRIÈME EXCEPTION : le propriétaire a demandé par écrit que les ventes par apporteur aillent au
 * CRM pour segmenter, sans IBAN ni commission. Ce fichier CALCULE, il n'envoie rien. Il lit la fiche
 * `ApporteurReseau` par deux `findMany` figés (identifiant et adresse, dont seul le département
 * sort ; parrain des filleuls), et par le client Prisma aucune table hors les quatre nommées.
 */
// SITE D : le comptage « Apporteurs au CRM » de la console. Lecture seule, rien n'en part.
const FICHIER_DU_BILAN = "src/server/crm-sync/bilan-etapes.ts";
const FICHIER_DES_VENTES = "src/server/crm-sync/ventes-reseau.ts";
const APPELS_ATTENDUS = [
  "prisma.apporteurReseau.findMany({where:{id:{in:ids}},select:SELECT_IDENTITE_VENTES,})",
  'prisma.apporteurReseau.findMany({where:{parrainId:{in:ids},statut:{in:["signe","resilie"]},signeParSocieteAt:{not:null},},select:SELECT_FILLEUL_VENTES,})',
];
const CONSTANTES_ATTENDUES = {
  SELECT_IDENTITE_VENTES: "={id:true,adresse:true}asconst;",
  SELECT_FILLEUL_VENTES: "={parrainId:true}asconst;",
};

/** Ce qui sort de la quatrième exception (vide = conforme). Source sans commentaires. */
function horsExceptionVentes(source: string): string[] {
  const code = source.replace(/\s+/g, "");
  const fois = (s: string) => code.split(s).length - 1;
  const fautes: string[] = [];
  if (fois("apporteurReseau") !== 2) fautes.push("apporteurReseau cité autrement que 2 fois");
  for (const appel of APPELS_ATTENDUS) if (fois(appel) !== 1) fautes.push(`appel : ${appel}`);
  for (const [nom, valeur] of Object.entries(CONSTANTES_ATTENDUES))
    if (fois(nom) !== 2 || fois(`const${nom}${valeur}`) !== 1) fautes.push(`constante : ${nom}`);
  for (const interdit of [
    /include(?!s)/,
    /\$queryRaw/,
    /\$executeRaw/,
    /prisma\[/,
    /apporteur:(\{|true)/,
    /parrain:/,
    /filleuls:(\{|true)/,
  ])
    if (interdit.test(code)) fautes.push(`interdit : ${interdit.source}`);
  // Toute mention de `prisma` hors l'import exact et les lectures permises (alias,
  // déstructuration…) est refusée.
  const sansImport = code.replace('import{prisma}from"@/lib/prisma";', "");
  const permis =
    /^prisma\.(apporteurReseau|commissionApporteur|factureFormation|devis)\.findMany\(/;
  for (const m of sansImport.matchAll(/prisma/g))
    if (!permis.test(sansImport.slice(m.index)))
      fautes.push(`prisma : ${sansImport.slice(m.index, m.index + 40)}`);
  return fautes;
}

/** Seuls fichiers qui peuvent importer le calcul des ventes. */
const FICHIER_DES_INDICATEURS = "src/server/crm-sync/reseau-indicateurs.ts";
const IMPORTEURS_DES_VENTES = [FICHIER_DES_INDICATEURS];
const IMPORT_DES_VENTES =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["'`][^"'`]*ventes-reseau(?:\.[jt]s)?["'`]/;
const importeursDesVentes = (sources: ReadonlyMap<string, string>) =>
  [...sources].filter(([, code]) => IMPORT_DES_VENTES.test(code)).map(([f]) => f);

/**
 * CINQUIÈME EXCEPTION : l'envoi des indicateurs. Pour savoir à qui envoyer, il lit les identifiants
 * des contresignés, sous UNE forme entière, une seule fois. Aucune autre table du dossier.
 */
const LECTURE_DES_INDICATEURS = `.apporteurReseau.findMany({
    where: {
      signeParSocieteAt: { not: null },
      contratSigneCle: { not: null },
      statut: { in: ["signe", "resilie"] },
      ...(seul ? { id: seul } : apres ? { id: { gt: apres } } : {}),
    },
    select: { id: true },
    orderBy: { id: "asc" },
    take: PAGE,
  })`;

/** Les lectures du dossier qui sortent de cette exception (vide = conforme). */
function horsExceptionIndicateurs(texte: string): string[] {
  const source = compacter(texte).replace(compacter(LECTURE_DES_INDICATEURS), ";");
  return [...source.matchAll(new RegExp(lectureDuDossier().source, "g"))].map((m) => m[0]);
}

/**
 * SIXIÈME EXCEPTION : l'envoi des démentis (éteint par défaut). UN fichier, quatre lectures, sous
 * leur forme ENTIÈRE, une fois chacune : le suivi du démenti, les saisies non confirmées, les
 * présentations démenties, et celles qui ne partiront pas (comptées pour l'alerte, rien n'en
 * sort). Ni nom, ni coordonnée, ni besoin, ni note.
 */
const FICHIER_DES_DEMENTIS = "src/server/crm-sync/reseau-dementi.ts";
const LECTURES_DES_DEMENTIS = [
  `.crmReseauDementi.findMany({
    where: {
      acquitteLe: null,
      refuseLe: null,
      ...(apres ? { presentationId: { gt: apres } } : seule ? { presentationId: seule } : {}),
    },
    select: {
      presentationId: true,
      dementiPar: true,
      confirmeLe: true,
      emisLe: true,
      dernierEssaiLe: true,
      dernierCode: true,
      essais: true,
    },
    orderBy: { presentationId: "asc" },
    take: PAGE,
  })`,
  `.presentationEntreprise.findMany({
    where: { id: { in: nonConfirmees }, statut: "dementie" },
    select: { id: true },
  })`,
  `.presentationEntreprise.findMany({
    where: {
      id: { in: confirmees.map((s) => s.presentationId) },
      statut: "dementie",
      apporteur: {
        statut: "signe",
        signeParApporteurAt: { not: null },
        signeParSocieteAt: { not: null },
        contratSigneCle: { not: null },
      },
    },
    select: { id: true, apporteurId: true, siren: true, apporteur: { select: { siren: true } } },
  })`,
  `.presentationEntreprise.findMany({
    where: { id: { in: suspectes }, statut: "dementie" },
    select: { id: true, apporteurId: true, siren: true, apporteur: { select: { siren: true } } },
  })`,
];

/** Les lectures du dossier qui sortent de cette exception (vide = conforme). */
function horsExceptionDementis(texte: string): string[] {
  const source = LECTURES_DES_DEMENTIS.reduce(
    (s, forme) => s.replace(compacter(forme), ";"),
    compacter(texte),
  );
  return [...source.matchAll(new RegExp(lectureDuDossier().source, "g"))].map((m) => m[0]);
}

/**
 * SEPTIÈME EXCEPTION : la liste « ne pas démarcher » (éteinte par défaut). Elle n'envoie qu'un
 * SIREN ou un SIRET et une date. UN fichier, trois lectures des présentations sous leur forme
 * ENTIÈRE, avec la seule liste fermée ci-dessous : ni nom, ni coordonnée, ni besoin, ni note.
 * Et une lecture des apporteurs : la seule date de résiliation.
 */
const FICHIER_DES_ABSTENTIONS = "src/server/crm-sync/reseau-abstention.ts";
const COLONNES_DES_ABSTENTIONS = `const SELECT_PRESENTATION = {
  id: true,
  apporteurId: true,
  siren: true,
  statut: true,
  recueAt: true,
  confirmeeAt: true,
  protegeeJusquAt: true,
} as const;`;
const LECTURES_DES_ABSTENTIONS = [
  `.presentationEntreprise.findMany({
    where: { id: { in: [...reservations.keys()] }, statut: { in: ["terminee", "confirmee"] } },
    select: SELECT_PRESENTATION,
  })`,
  `.presentationEntreprise.findMany({
    where: { statut: "hors_champ", recueAt: { gte: depuis } },
    select: SELECT_PRESENTATION,
  })`,
  `.presentationEntreprise.findMany({
    where: { siren: { in: [...new Set(refus.map((p) => p.siren))] }, statut: { in: [...OCCUPANTS] } },
    select: SELECT_PRESENTATION,
  })`,
  `.apporteurReseau.findMany({
    where: {
      id: { in: [...new Set(terminees.map((p) => p.apporteurId))] },
      resilieAt: { gte: depuis },
    },
    select: { id: true, resilieAt: true },
  })`,
  // Apporteurs à ne pas démarcher : une lecture par pages, trois colonnes (jamais de nom ni de coordonnée).
  `.apporteurReseau.findMany({
        select: { id: true, siren: true, effaceLe: true },
        orderBy: { id: "asc" },
        take: PAGE_APPORTEURS,
        ...(curseur ? { cursor: { id: curseur }, skip: 1 } : {}),
      })`,
];

/** Ce qui sort de la septième exception (vide = conforme). */
function horsExceptionAbstentions(texte: string): string[] {
  const code = compacter(texte);
  const source = LECTURES_DES_ABSTENTIONS.reduce(
    (s, forme) => s.replace(compacter(forme), ";"),
    code,
  );
  const fautes = [...source.matchAll(new RegExp(lectureDuDossier().source, "g"))].map((m) => m[0]);
  if (code.split(compacter(COLONNES_DES_ABSTENTIONS)).length !== 2) fautes.push("colonnes");
  return fautes;
}

/**
 * HUITIÈME EXCEPTION : l'historique d'attribution (éteint par défaut). Il n'envoie qu'un SIREN ou
 * un SIRET, un état et une date. UN fichier, une seule lecture des présentations et une seule des
 * démentis (l'instant confirmé date la fin), sous leur forme ENTIÈRE : ni nom, ni coordonnée, ni
 * besoin, ni note.
 */
const FICHIER_DE_L_HISTORIQUE = "src/server/crm-sync/reseau-historique.ts";
const LECTURE_DE_L_HISTORIQUE = `.presentationEntreprise.findMany({
    where: {
      recueAt: { gte: depuis },
      statut: { in: ["reservee", "confirmee", "terminee", "dementie"] },
      apporteur: {
        statut: { in: ["signe", "resilie"] },
        signeParApporteurAt: { not: null },
        signeParSocieteAt: { not: null },
        contratSigneCle: { not: null },
      },
      ...(apres ? { id: { gt: apres } } : {}),
    },
    select: {
      id: true,
      apporteurId: true,
      siren: true,
      statut: true,
      recueAt: true,
      confirmeeAt: true,
      protegeeJusquAt: true,
      contactEnvoyeAt: true,
      apporteur: { select: { siren: true, statut: true, resilieAt: true } },
    },
    orderBy: { id: "asc" },
    take: PAGE,
  })`;

const LECTURE_DES_DEMENTIS_DE_L_HISTORIQUE = `.crmReseauDementi.findMany({
    where: { presentationId: { in: dementies } },
    select: { presentationId: true, confirmeLe: true },
  })`;

/** Les lectures du dossier qui sortent de la huitième exception (vide = conforme). */
function horsExceptionHistorique(texte: string): string[] {
  const source = [LECTURE_DE_L_HISTORIQUE, LECTURE_DES_DEMENTIS_DE_L_HISTORIQUE].reduce(
    (s, forme) => s.replace(compacter(forme), ";"),
    compacter(texte),
  );
  return [...source.matchAll(new RegExp(lectureDuDossier().source, "g"))].map((m) => m[0]);
}

/**
 * DIXIÈME EXCEPTION (ADR 0051 § m) : « connu actif ». Une lecture, deux colonnes : l'identifiant
 * et la date de contresignature. Rien n'en sort vers le CRM.
 */
const FICHIER_DES_ACTIFS = "src/server/crm-sync/apporteurs-actifs-connus.ts";
const LECTURES_DES_ACTIFS = [
  `.apporteurReseau.findMany({
    where: { id: { in: lignes.map((l) => l.apporteurId) } },
    select: { id: true, signeParSocieteAt: true },
  })`,
];

/**
 * ONZIÈME EXCEPTION (ADR 0051 § m, décision du propriétaire du 28/12/2026 : le CRM reçoit tous les
 * apporteurs avec leur étape, leur prénom et leur nom ; éteint par défaut). UN fichier, les lectures
 * de la fiche sous leur forme ENTIÈRE : ni téléphone, ni IBAN, ni SIREN, ni adresse postale, ni
 * note. L'adresse e-mail ne sert qu'à calculer l'empreinte envoyée.
 */
const FICHIER_DES_ETAPES = "src/server/crm-sync/reseau-avant-contrat.ts";
const LECTURES_DES_ETAPES = [
  `.apporteurReseau.findMany({
    where: { signeParSocieteAt: null, ...(apres ? { id: { gt: apres } } : {}) },
    select: { id: true },
    orderBy: { id: "asc" },
    take: taille,
  })`,
  `.apporteurReseau.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      statut: true,
      signeParSocieteAt: true,
      signeParApporteurAt: true,
      resilieAt: true,
      effaceLe: true,
      statutJuridique: true,
      emailHash: true,
      email: true,
      prenom: true,
      nom: true,
    },
  })`,
  `.apporteurChangementEmail.findMany({
    where: { apporteurId: { in: ids }, statut: "confirmee" },
    select: { id: true, apporteurId: true, ancienEmail: true, ancienEmailHash: true },
  })`,
  `.empreinteInterdite.findMany({
    where: { empreinte: { in: [...tousHashs, ...empreintesFiche.values()] }, leveeLe: null },
    select: { empreinte: true, nature: true },
  })`,
  `.apporteurResiliation.findMany({
    where: { apporteurId: { in: ids } },
    select: { apporteurId: true, fondement: true, effetLe: true, executeeAt: true },
  })`,
  `.apporteurReseauRetrait.findMany({
    where: { remisLe: null, apporteurId: { in: ids } },
    select: { apporteurId: true, retireAt: true },
  })`,
  `.apporteurConnexion.findMany({
    where: {
      apporteurId: { in: restants.map((f) => f.id) },
      evenement: "ouverture",
      automatique: false,
      appareil: { in: ["telephone", "tablette", "ordinateur"] },
      debutAt: { gte: depuis },
      nombre: { gte: 2 },
    },
    select: { apporteurId: true },
    distinct: ["apporteurId"],
  })`,
];

/**
 * DOUZIÈME EXCEPTION (ADR 0051 § m, prospects et rendez-vous, éteint par défaut) : les personnes pas
 * encore sous contrat. Deux fichiers, chaque lecture sous sa forme ENTIÈRE, colonnes épinglées : ni
 * téléphone, ni IBAN, ni SIREN, ni adresse postale, ni note.
 */
const FICHIER_DES_PROSPECTS = "src/server/crm-sync/reseau-candidat.ts";
const COLONNES_DES_PROSPECTS = [
  `const SELECT_DOSSIER = {
    id: true,
    emailHash: true,
    email: true,
    prenom: true,
    nom: true,
    submissionId: true,
    statut: true,
    signeParApporteurAt: true,
    signeParSocieteAt: true,
    statutJuridique: true,
    effaceLe: true,
    refuseAt: true,
  } as const;`,
  `const SELECT_LIGNE = {
    id: true,
    clePersonne: true,
    submissionId: true,
    empreinte: true,
    emisLe: true,
    acquitteLe: true,
    empreinteRefusee: true,
    refuseLe: true,
    dernierCode: true,
    dernierEssaiLe: true,
    remplaceLe: true,
  } as const;`,
];
const LECTURES_DES_PROSPECTS = [
  `.apporteurReseau.findMany({ where, select: SELECT_DOSSIER })`,
  `.crmReseauCandidatSynchro.findMany({ where, select: SELECT_LIGNE })`,
  `.apporteurChangementEmail.findMany({
    where: { apporteurId: { in: lot }, statut: "confirmee" },
    select: { apporteurId: true, ancienEmailHash: true },
  })`,
  `.empreinteInterdite.findMany({
    where: { empreinte: { in: lot }, leveeLe: null },
    select: { empreinte: true, nature: true },
  })`,
  `.apporteurChangementEmail.findMany({
    where: { ancienEmailHash: { in: [...anciens] }, statut: "confirmee" },
    select: { id: true, ancienEmail: true },
  })`,
  `.crmReseauCandidatSynchro.findFirst({ select: { id: true } })`,
];
const FICHIER_DU_REMPLACEMENT = "src/server/crm-sync/reseau-remplacement.ts";
const LECTURES_DU_REMPLACEMENT = [
  `.apporteurReseau.findMany({
    where: { id: { in: ids } },
    select: { id: true, emailHash: true, submissionId: true },
  })`,
  `.apporteurChangementEmail.findMany({
    where: { apporteurId: { in: ids }, statut: "confirmee" },
    select: { apporteurId: true, ancienEmailHash: true },
  })`,
  `.crmReseauCandidatSynchro.findMany({
    where: {
      remplaceLe: null,
      OR: [{ clePersonne: { in: hashs } }, { submissionId: { in: demandes } }],
    },
    select: {
      id: true,
      clePersonne: true,
      submissionId: true,
      acquitteLe: true,
      dernierEssaiLe: true,
      remplacementTenteLe: true,
    },
  })`,
];

/** Les lectures hors des formes admises, une fois chacune (vide = conforme). */
function horsFormes(texte: string, formes: readonly string[]): string[] {
  const source = formes.reduce((s, forme) => s.replace(compacter(forme), ";"), compacter(texte));
  return [
    ...[...source.matchAll(new RegExp(lectureDuDossier().source, "g"))].map((m) => m[0]),
    ...(/include:|prisma\[|\$(?:queryRaw|executeRaw)/.test(source) ? ["interdit"] : []),
  ];
}

/**
 * La liste fermée doit être CELLE d'`instantane-apporteur` : importée, jamais redéclarée ni
 * remplacée sur place par une liste plus large du même nom.
 */
function listeFermeeImportee(source: string): boolean {
  const importee =
    /\bimport\s*\{(?:[^{}]*,)?\s*SELECT_APPORTEUR\s*(?:,[^{}]*)?\}\s*from\s*["']\.\/instantane-apporteur["']/;
  const redeclaree = /\b(?:const|let|var|function|class)\s+SELECT_APPORTEUR\b/;
  return importee.test(source) && !redeclaree.test(source);
}

/** Formes entières : une colonne, un filtre ou un appel de plus, et la lecture est refusée. */
const LECTURES_DES_EMPREINTES = [
  /\.apporteurReseau\.findMany\(\{\s*where: \{ id: \{ in: ids \} \},\s*select: \{ id: true, emailHash: true, effaceLe: true \},\s*\}\)/,
  /\.empreinteInterdite\.findMany\(\{\s*where: \{\s*empreinte: \{ in: \[\.\.\.adresses, \.\.\.parFiche\]\.map\(\(\[e\]\) => e\) \},\s*nature: "effacement",\s*leveeLe: null,\s*\},\s*select: \{ empreinte: true \},\s*\}\)/,
  /\.apporteurChangementEmail\.findMany\(\{\s*where: \{ apporteurId: \{ in: ids \}, statut: "confirmee" \},\s*select: \{ apporteurId: true, ancienEmailHash: true \},\s*\}\)/,
];

/** Les lectures du dossier qui sortent de cette exception (vide = conforme). */
function horsExceptionReseau(texte: string): string[] {
  // Motifs sans drapeau `g` : chaque forme n'est admise qu'UNE fois.
  const source = LECTURES_DES_EMPREINTES.reduce((s, forme) => s.replace(forme, ";"), texte);
  const lectures = [...source.matchAll(new RegExp(lectureDuDossier().source, "g"))].map(
    (m) => m[0],
  );
  const conformes = source.match(
    /\.apporteurReseau\.findMany\(\{(?:(?!\binclude\b|\bprisma\b)[\s\S])*?select:\s*SELECT_APPORTEUR,/g,
  );
  const fautes = lectures.filter((l) => l !== ".apporteurReseau.findMany");
  if ((conformes?.length ?? 0) !== lectures.length - fautes.length) fautes.push("select");
  return fautes;
}

/**
 * TROISIÈME EXCEPTION (CRM12) : le retour « opposition réseau » du CRM vérifie que l'apporteur
 * désigné existe. Sens ENTRANT : rien ne part. Une seule forme admise, l'identifiant seul, une fois.
 */
const FICHIER_DU_RETOUR_RESEAU = "src/server/crm-sync/retour-reseau.ts";
const LECTURE_DU_RETOUR_RESEAU =
  /\.apporteurReseau\.findUnique\(\{\s*where: \{ id: m\.apporteurId \},\s*select: \{ id: true \},\s*\}\)/;

/**
 * NEUVIÈME EXCEPTION : l'envoi des compléments validés en console (« Compléter », éteint par
 * défaut). Il n'envoie qu'une information sur l'ENTREPRISE (type fermé) et son SIREN. UN
 * fichier, sept lectures sous leur forme ENTIÈRE, une fois chacune. De la personne présentée, seul
 * le téléphone est lu, pour le comparer (effacement demandé), jamais envoyé ; le nom ne sert que de
 * filtre, jamais lu. Ni besoin, ni note.
 */
const FICHIER_DES_COMPLEMENTS = "src/server/crm-sync/reseau-complement.ts";
const LECTURES_DES_COMPLEMENTS = [
  `.presentationComplement.findMany({
    where: {
      statut: "valide",
      valeur: { not: null },
      refuseLe: null,
      OR: [
        { acquitteLe: null },
        { resultat: { startsWith: "corps:" } },
        { resultat: { in: A_REESSAYER } },
      ],
      ...(apres ? { id: { gt: apres } } : seule ? { id: seule } : {}),
    },
    select: SELECTION,
    orderBy: { id: "asc" },
    take: PAGE,
  })`,
  `.presentationEntreprise.findMany({
    where: { siren: { in: sirens } },
    select: { id: true, siren: true },
  })`,
  `.presentationEntreprise.findMany({
    where: {
      siren: { in: sirens },
      statut: { in: ["reservee", "confirmee"] },
      personneNom: { not: EFFACE },
      apporteur: {
        statut: "signe",
        signeParApporteurAt: { not: null },
        signeParSocieteAt: { not: null },
        contratSigneCle: { not: null },
        resilieAt: null,
        effaceLe: null,
      },
    },
    select: { id: true, apporteurId: true },
  })`,
  `.presentationComplement.findMany({
    where: {
      statut: "valide",
      valeur: { not: null },
      presentationId: { in: presentations.map((p) => p.id) },
    },
    select: { id: true, presentationId: true, type: true, acquitteLe: true, refuseLe: true, resultat: true },
    orderBy: [{ decideLe: "desc" }, { proposeLe: "desc" }, { id: "desc" }],
  })`,
  `.presentationEntreprise.findMany({
    where: {
      id: { in: lignes.map((l) => l.presentationId) },
      statut: { in: ["reservee", "confirmee"] },
      personneNom: { not: EFFACE },
      apporteur: {
        statut: "signe",
        signeParApporteurAt: { not: null },
        signeParSocieteAt: { not: null },
        contratSigneCle: { not: null },
        resilieAt: null,
        effaceLe: null,
      },
    },
    select: { id: true, apporteurId: true, siren: true },
  })`,
  `.presentationEntreprise.findMany({
    where: { id: { in: lignes.map((l) => l.presentationId) } },
    select: {
      id: true,
      personneEmailHash: true,
      apporteur: { select: { statut: true, resilieAt: true, effaceLe: true } },
    },
  })`,
  `.presentationEntreprise.findMany({
    where: { personneEmailHash: { in: [...marquees] } },
    select: { personneTelephone: true },
  })`,
];
const COLONNES_DES_COMPLEMENTS = `const SELECTION = {
  id: true,
  presentationId: true,
  apporteurId: true,
  type: true,
  valeur: true,
  emisLe: true,
  acquitteLe: true,
  dernierEssaiLe: true,
  dernierCode: true,
  resultat: true,
  essais: true,
} as const;`;

/** Ce qui sort de la neuvième exception (vide = conforme). */
function horsExceptionComplements(texte: string): string[] {
  const code = compacter(texte);
  const source = LECTURES_DES_COMPLEMENTS.reduce(
    (s, forme) => s.replace(compacter(forme), ";"),
    code,
  );
  const fautes = [...source.matchAll(new RegExp(lectureDuDossier().source, "g"))].map((m) => m[0]);
  if (code.split(compacter(COLONNES_DES_COMPLEMENTS)).length !== 2) fautes.push("colonnes");
  return fautes;
}

const IMPORT_CRM =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["'`][^"'`]*server\/crm-sync(?:\/[^"'`]*)?["'`]/;

function lectureDuDossier(): RegExp {
  const accesseurs = lireModeles()
    .filter((m) => m.annotation === "dossier-client")
    .map((m) => m.accesseur);
  return new RegExp(
    `\\.(${accesseurs.join("|")})\\.(find|count|aggregate|groupBy|createManyAndReturn|updateManyAndReturn)\\w*\\b`,
  );
}

describe("le dossier client ne part pas au CRM", () => {
  it("témoin positif : le motif reconnaît un import réel de la synchro", () => {
    expect(IMPORT_CRM.test(lire("src/server/vivier/opposition.ts"))).toBe(true);
    expect(IMPORT_CRM.test(`const m = await import("@/server/crm-sync/enqueue");`)).toBe(true);
  });

  it("contre-témoin : une lecture du dossier dans la synchro est reconnue", () => {
    expect(lectureDuDossier().test(`await prisma.compteRendu.findFirst({})`)).toBe(true);
    expect(lectureDuDossier().test(`await prisma.client.findFirst({})`)).toBe(false);
    // Une écriture qui rend les lignes est aussi une lecture.
    for (const verbe of ["createManyAndReturn", "updateManyAndReturn"])
      expect(lectureDuDossier().test(`await prisma.compteRendu.${verbe}({})`), verbe).toBe(true);
  });

  it("aucun module du circuit visio n'importe @/server/crm-sync", () => {
    const fautifs = sourcesSous(DOSSIERS_DU_CIRCUIT_ELARGI).filter((f) =>
      IMPORT_CRM.test(sansCommentaires(lire(f))),
    );
    expect(fautifs, "le dossier client ne part pas au CRM (PA-12) :").toEqual([]);
  });

  it("l'exception des compléments : sept lectures, sous leur forme entière", () => {
    const source = sansCommentaires(lire(FICHIER_DES_COMPLEMENTS));
    expect(lectureDuDossier().test(source)).toBe(true);
    expect(horsExceptionComplements(source)).toEqual([]);
    for (const faute of [
      source.replace("essais: true,", "essais: true, decideParId: true,"),
      source.replaceAll("personneNom: { not: EFFACE },", ""),
      source.replace(
        "select: { id: true, apporteurId: true, siren: true },",
        "select: { id: true, apporteurId: true, siren: true, personneNom: true },",
      ),
      `${source}\nawait prisma.presentationCoordonnees.findMany({});`,
    ])
      expect(horsExceptionComplements(faute), faute.slice(-200)).not.toEqual([]);
    expect(source).not.toMatch(/\$(?:queryRaw|executeRaw)/);
  });

  it("le comptage de la console ne lit du dossier que identifiants, statut et contresignature", () => {
    const code = sansCommentaires(lire(FICHIER_DU_BILAN));
    const lectures = [...code.matchAll(new RegExp(lectureDuDossier().source, "g"))];
    expect(lectures.map((m) => m[0])).toEqual([
      ".apporteurReseau.findMany",
      ".apporteurReseau.findMany",
    ]);
    const colonnes = [...code.matchAll(/select: \{([^{}]*)\}/g)].map((m) => m[1]!.trim());
    expect(colonnes).toEqual(["id: true, signeParSocieteAt: true", "id: true"]);
    expect(code).not.toMatch(COLONNES_DE_CONTENU);
  });

  it("aucun module de la synchro CRM ne lit le dossier client", () => {
    const fichiers = sourcesSous(["src/server/crm-sync"]);
    expect(fichiers).toContain("src/server/crm-sync/enqueue.ts");
    const motif = lectureDuDossier();
    const fautifs = fichiers
      .filter(
        (f) =>
          f !== FICHIER_DE_LA_SYNCHRO_DU_DOSSIER &&
          f !== FICHIER_DU_RESEAU_APPORTEURS &&
          f !== FICHIER_DES_DECLARATIONS &&
          f !== FICHIER_DES_VENTES &&
          f !== FICHIER_DES_INDICATEURS &&
          f !== FICHIER_DU_RETOUR_RESEAU &&
          f !== FICHIER_DES_DEMENTIS &&
          f !== FICHIER_DES_ABSTENTIONS &&
          f !== FICHIER_DE_L_HISTORIQUE &&
          f !== FICHIER_DES_COMPLEMENTS &&
          f !== FICHIER_DES_ACTIFS &&
          f !== FICHIER_DES_ETAPES &&
          f !== FICHIER_DU_BILAN &&
          f !== FICHIER_DES_PROSPECTS &&
          f !== FICHIER_DU_REMPLACEMENT,
      )
      .filter((f) => motif.test(sansCommentaires(lire(f))));
    expect(fautifs, "la synchro CRM lit le dossier client (PA-12) :").toEqual([]);
  });

  it.each([
    [FICHIER_DES_ACTIFS, LECTURES_DES_ACTIFS],
    [FICHIER_DES_ETAPES, LECTURES_DES_ETAPES],
  ])("l'exception des étapes (%s) : lectures fermées", (fichier, formes) => {
    const source = sansCommentaires(lire(fichier));
    expect(horsFormes(source, formes)).toEqual([]);
    // Contre-témoins : une colonne de plus, une lecture de plus.
    for (const faute of [
      source.replace("id: true,", "id: true, iban: true,"),
      `${source}\nawait prisma.apporteurReseau.findMany({});`,
    ])
      expect(horsFormes(faute, formes), faute.slice(-200)).not.toEqual([]);
  });

  it.each([
    [FICHIER_DES_PROSPECTS, LECTURES_DES_PROSPECTS, COLONNES_DES_PROSPECTS],
    [FICHIER_DU_REMPLACEMENT, LECTURES_DU_REMPLACEMENT, []],
  ])("l'exception des prospects (%s) : lectures fermées", (fichier, formes, colonnes) => {
    const source = sansCommentaires(lire(fichier));
    expect(horsFormes(source, formes)).toEqual([]);
    for (const c of colonnes) expect(compacter(source)).toContain(compacter(c));
    for (const faute of [
      source.replace("id: true, emailHash: true", "id: true, iban: true, emailHash: true"),
      `${source}\nawait prisma.apporteurReseau.findMany({});`,
    ])
      if (faute !== source) expect(horsFormes(faute, formes), faute.slice(-200)).not.toEqual([]);
  });

  it("l'exception du réseau apporteurs : la fiche seule, par la liste fermée", () => {
    const source = sansCommentaires(lire(FICHIER_DU_RESEAU_APPORTEURS));
    expect(lectureDuDossier().test(source)).toBe(true);
    expect(horsExceptionReseau(source)).toEqual([]);
    expect(listeFermeeImportee(source)).toBe(true);
    // Contre-témoins : redéclarée, venue d'ailleurs, renommée à l'import, ou les deux.
    const bon = `import { SELECT_APPORTEUR, corpsReseau } from "./instantane-apporteur";`;
    expect(listeFermeeImportee(bon)).toBe(true);
    for (const faute of [
      "const SELECT_APPORTEUR = { iban: true };",
      `import { SELECT_APPORTEUR } from "./autre";`,
      `import { AUTRE as SELECT_APPORTEUR } from "./instantane-apporteur";`,
      `${bon}\nconst SELECT_APPORTEUR = { iban: true };`,
    ])
      expect(listeFermeeImportee(faute), faute).toBe(false);
    // Contre-témoins : autre table, autre verbe, sans liste fermée, avec `include`.
    for (const faute of [
      "prisma.compteRendu.findMany({ select: SELECT_APPORTEUR, })",
      "prisma.apporteurReseau.findFirst({ select: SELECT_APPORTEUR, })",
      "prisma.apporteurReseau.findMany({ where: {} })",
      "prisma.apporteurReseau.findMany({ select: { iban: true }, })",
      "prisma.apporteurReseau.findMany({ include: { pieces: true }, select: SELECT_APPORTEUR, })",
    ])
      expect(horsExceptionReseau(faute), faute).not.toEqual([]);
  });

  it("l'exception du réseau apporteurs : l'empreinte d'adresse, sous deux formes exactes", () => {
    const fiche =
      "prisma.apporteurReseau.findMany({ where: { id: { in: ids } }, select: { id: true, emailHash: true, effaceLe: true }, })";
    const changement =
      'prisma.apporteurChangementEmail.findMany({ where: { apporteurId: { in: ids }, statut: "confirmee" }, select: { apporteurId: true, ancienEmailHash: true }, })';
    expect(horsExceptionReseau(`${fiche};${changement}`)).toEqual([]);
    // Contre-témoins : lue deux fois, colonne de plus, autre verbe, filtre retiré.
    for (const faute of [
      `${fiche};${fiche}`,
      `${changement};${changement}`,
      fiche.replace("effaceLe: true", "effaceLe: true, iban: true"),
      fiche.replace("findMany", "findFirst"),
      changement.replace("ancienEmailHash: true", "ancienEmailHash: true, ancienEmail: true"),
      changement.replace(', statut: "confirmee"', ""),
    ])
      expect(horsExceptionReseau(faute), faute).not.toEqual([]);
  });

  it("l'exception des déclarations : deux lectures, sous leur forme entière", () => {
    const source = sansCommentaires(lire(FICHIER_DES_DECLARATIONS));
    expect(lectureDuDossier().test(source)).toBe(true);
    expect(horsExceptionDeclarations(source)).toEqual([]);
    const [fiche, coordonnees] = LECTURES_DES_DECLARATIONS as [string, string];
    expect(horsExceptionDeclarations(`${fiche};${coordonnees}`)).toEqual([]);
    // Contre-témoins : lue deux fois, colonne de plus, autre verbe, filtre retiré, autre table.
    for (const faute of [
      `${fiche};${fiche}`,
      fiche.replace("personneNom: true,", "personneNom: true, besoin: true,"),
      fiche.replace("findMany", "findFirst"),
      fiche.replace('statut: { in: ["reservee", "confirmee"] },', ""),
      coordonnees.replace("adresse: true", "adresse: true, adresseOrigine: true"),
      "prisma.compteRendu.findMany({})",
      // La relecture avant envoi passe par la MÊME lecture : une lecture à part est refusée.
      "prisma.presentationEntreprise.findUnique({ where: { id: seule } })",
      fiche.replace("seule ? { id: seule } : {}", "{}"),
      "prisma.presentationCoordonnees.updateManyAndReturn({ data: {} })",
    ])
      expect(horsExceptionDeclarations(faute), faute).not.toEqual([]);
    // Et aucun SQL écrit à la main, que les motifs ci-dessus ne verraient pas.
    const sqlBrut = /\$(?:queryRaw|executeRaw)/;
    expect(sqlBrut.test(source)).toBe(false);
    expect(sqlBrut.test("await prisma.$queryRaw`SELECT 1`")).toBe(true);
  });

  it("l'exception « ne pas démarcher » : cinq lectures, colonnes fermées", () => {
    const source = sansCommentaires(lire(FICHIER_DES_ABSTENTIONS));
    expect(lectureDuDossier().test(source)).toBe(true);
    expect(horsExceptionAbstentions(source)).toEqual([]);
    for (const faute of [
      source.replace("protegeeJusquAt: true,", "protegeeJusquAt: true, personneNom: true,"),
      source.replace('statut: "hors_champ", ', ""),
      source.replace("resilieAt: true }", "resilieAt: true, nom: true }"),
      source.replace("siren: true, effaceLe: true", "siren: true, effaceLe: true, email: true"),
      `${source}\nawait prisma.presentationEntreprise.findMany({ select: SELECT_PRESENTATION });`,
      `${source}\nawait prisma.presentationCoordonnees.findMany({});`,
    ])
      expect(horsExceptionAbstentions(faute), faute.slice(-200)).not.toEqual([]);
    expect(source).not.toMatch(/\$(?:queryRaw|executeRaw)/);
  });

  it("l'exception de l'historique : deux lectures, sous leur forme entière", () => {
    const source = sansCommentaires(lire(FICHIER_DE_L_HISTORIQUE));
    expect(lectureDuDossier().test(source)).toBe(true);
    expect(horsExceptionHistorique(source)).toEqual([]);
    for (const faute of [
      `${LECTURE_DE_L_HISTORIQUE};${LECTURE_DE_L_HISTORIQUE}`,
      `${LECTURE_DES_DEMENTIS_DE_L_HISTORIQUE};${LECTURE_DES_DEMENTIS_DE_L_HISTORIQUE}`,
      LECTURE_DES_DEMENTIS_DE_L_HISTORIQUE.replace(
        "confirmeLe: true",
        "confirmeLe: true, dementiPar: true",
      ),
      LECTURE_DE_L_HISTORIQUE.replace("siren: true,", "siren: true, personneNom: true,"),
      LECTURE_DE_L_HISTORIQUE.replace("contratSigneCle: { not: null },", ""),
      "prisma.presentationCoordonnees.findMany({})",
    ])
      expect(horsExceptionHistorique(faute), faute).not.toEqual([]);
    expect(source).not.toMatch(/\$(?:queryRaw|executeRaw)/);
  });

  it("l'exception du retour réseau : l'identifiant seul, sous une forme exacte", () => {
    const source = sansCommentaires(lire(FICHIER_DU_RETOUR_RESEAU));
    expect(LECTURE_DU_RETOUR_RESEAU.test(source)).toBe(true);
    expect(lectureDuDossier().test(source.replace(LECTURE_DU_RETOUR_RESEAU, ";"))).toBe(false);
    const bon =
      "prisma.apporteurReseau.findUnique({ where: { id: m.apporteurId }, select: { id: true }, })";
    expect(LECTURE_DU_RETOUR_RESEAU.test(bon)).toBe(true);
    expect(LECTURE_DU_RETOUR_RESEAU.test(bon.replace("id: true }", "id: true, iban: true }"))).toBe(
      false,
    );
  });

  it("l'exception des ventes : deux lectures de la fiche, figées mot pour mot", () => {
    const source = sansCommentaires(lire(FICHIER_DES_VENTES));
    expect(lectureDuDossier().test(source)).toBe(true);
    expect(horsExceptionVentes(source)).toEqual([]);
    // Contre-témoins : chaque faute, greffée sur le vrai fichier, doit être refusée.
    const remplacer = (avant: string | RegExp, apres: string) => {
      const faute = source.replace(avant, apres);
      expect(faute, `greffe sans effet : ${apres}`).not.toBe(source);
      return faute;
    };
    const ajouter = (code: string) => `${source}\n${code}`;
    const appel = "apporteurReseau.findMany";
    const select = "select: SELECT_IDENTITE_VENTES";
    const relation = "prisma.commissionApporteur.findMany({ select: { apporteur:";
    for (const faute of [
      remplacer(appel, "apporteurReseau.findFirst"),
      remplacer(appel, "apporteurReseau.update"),
      remplacer(select, "select: { iban: true }"),
      remplacer(select, "select: { ...x }"),
      remplacer(select, `include: { pieces: true }, ${select}`),
      remplacer("id: { in: ids } }", "id: { in: ids }, ...x }"),
      remplacer("adresse: true }", "adresse: true, iban: true }"),
      remplacer("{ parrainId: true }", "{ parrainId: true, ...x }"),
      remplacer(/signeParSocieteAt: \{ not: null \},/, ""),
      ajouter("prisma.apporteurReseau.findMany({ select: SELECT_IDENTITE_VENTES });"),
      ajouter("prisma.compteRendu.findMany({});"),
      ajouter(`${relation} { select: { iban: true } } } });`),
      ajouter(`${relation} true } });`),
      ajouter("const { compteRendu } = prisma;"),
      ajouter("const p = prisma;"),
      ajouter('prisma["compteRendu"].findMany({});'),
      ajouter("prisma.$queryRaw`SELECT iban`;"),
      ajouter("prisma.$executeRaw`DELETE`;"),
      ajouter("Object.assign(SELECT_IDENTITE_VENTES, { iban: true });"),
    ])
      expect(horsExceptionVentes(faute), faute.slice(-200)).not.toEqual([]);
  });

  it("l'exception des indicateurs : les identifiants des contresignés, rien d'autre", () => {
    const source = sansCommentaires(lire(FICHIER_DES_INDICATEURS));
    expect(lectureDuDossier().test(source)).toBe(true);
    expect(horsExceptionIndicateurs(source)).toEqual([]);
    for (const faute of [
      `${LECTURE_DES_INDICATEURS};${LECTURE_DES_INDICATEURS}`,
      LECTURE_DES_INDICATEURS.replace("{ id: true }", "{ id: true, iban: true }"),
      LECTURE_DES_INDICATEURS.replace("findMany", "findFirst"),
      LECTURE_DES_INDICATEURS.replace("signeParSocieteAt: { not: null },", ""),
      "prisma.compteRendu.findMany({})",
    ])
      expect(horsExceptionIndicateurs(faute), faute).not.toEqual([]);
    expect(source).not.toMatch(/\$(?:queryRaw|executeRaw)/);
  });

  it("l'exception des démentis : quatre lectures, sous leur forme entière", () => {
    const source = sansCommentaires(lire(FICHIER_DES_DEMENTIS));
    expect(lectureDuDossier().test(source)).toBe(true);
    expect(horsExceptionDementis(source)).toEqual([]);
    const [suivi, saisies, fiches] = LECTURES_DES_DEMENTIS as [string, string, string];
    for (const faute of [
      `${suivi};${suivi}`,
      suivi.replace("findMany", "findFirst"),
      saisies.replace("select: { id: true }", "select: { id: true, personneNom: true }"),
      fiches.replace('statut: "dementie",', ""),
      fiches.replace("siren: true,", "siren: true, personneEmail: true,"),
      "prisma.presentationCoordonnees.findMany({})",
      "prisma.compteRendu.findMany({})",
    ])
      expect(horsExceptionDementis(faute), faute).not.toEqual([]);
    expect(source).not.toMatch(/\$(?:queryRaw|executeRaw)/);
  });

  it("le calcul des ventes n'est importé que par les fichiers nommés", () => {
    const fichiers = sourcesSous(["src", "scripts"]);
    expect(fichiers).toContain(FICHIER_DES_VENTES);
    const sources = new Map(fichiers.map((f) => [f, sansCommentaires(lire(f))]));
    expect(importeursDesVentes(sources)).toEqual(IMPORTEURS_DES_VENTES);
    // Contre-témoin : un importeur de plus est vu, sous chaque forme d'import.
    for (const faute of [
      `import { calculerVentesReseau } from "@/server/crm-sync/ventes-reseau";`,
      `const m = await import("./ventes-reseau");`,
      `export * from "./ventes-reseau.ts";`,
    ])
      expect(importeursDesVentes(new Map([...sources, ["src/autre.ts", faute]])), faute).toContain(
        "src/autre.ts",
      );
  });

  it("l'exception : un seul fichier, des tables nommées, aucune colonne de contenu", () => {
    const source = sansCommentaires(lire(FICHIER_DE_LA_SYNCHRO_DU_DOSSIER));
    const lues = [...source.matchAll(new RegExp(lectureDuDossier().source, "g"))].map((m) => m[1]);
    for (const table of lues) expect(TABLES_LISIBLES_PAR_CE_FICHIER).toContain(table);
    expect(lues.length).toBeGreaterThan(0);
    expect(COLONNES_DE_CONTENU.test(source)).toBe(false);
    // Contre-témoin : la colonne qui contient les réponses est reconnue.
    expect(COLONNES_DE_CONTENU.test("select: { donnees: true }")).toBe(true);
  });
});
