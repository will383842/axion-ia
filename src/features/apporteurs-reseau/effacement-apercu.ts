// Ce que l'effacement d'un apporteur videra et ce que la loi fait garder, AVANT le geste. Lecture seule : des
// libellés et des nombres, jamais une valeur. Le verdict « gardé ou non » est celui de l'effacement lui-même.

import { prisma } from "@/lib/prisma";
import { pagePubliqueEnLigne } from "@/lib/rgpd-page-publique";
import { jugerConservation } from "@/lib/rgpd-apporteur-conservation";

import { argentEnJeu } from "./retrait";

export interface LigneApercu {
  readonly libelle: string;
  /** Nombre de lignes ; absent pour un champ de la fiche. */
  readonly nombre?: number;
}

export interface ApercuEffacement {
  /** `conserve` : un contrat ou une commission oblige à garder l'identité de facturation. */
  readonly issue: "efface" | "conserve";
  /** Verrou : le geste ne part que si le dossier est encore celui qui a été montré. */
  readonly version: number;
  readonly dejaEffaceLe: Date | null;
  readonly vide: readonly LigneApercu[];
  readonly garde: readonly LigneApercu[];
  readonly avertissements: readonly string[];
}

export async function apercuEffacement(apporteurId: string): Promise<ApercuEffacement | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      statut: true,
      emailHash: true,
      telephone: true,
      adresse: true,
      iban: true,
      siren: true,
      denomination: true,
      numeroTva: true,
      statutJuridique: true,
      declarations: true,
      noteInterne: true,
      signatureApporteur: true,
      contratCle: true,
      contratSigneCle: true,
      signeParApporteurAt: true,
      signeParSocieteAt: true,
      versionLien: true,
      effaceLe: true,
      _count: { select: { commissions: true, presentations: true, relevesMensuels: true } },
    },
  });
  if (!a) return null;
  const where = { apporteurId };
  const [
    page,
    argent,
    pieces,
    messages,
    retours,
    appels,
    liste,
    carnet,
    connexions,
    changementsEmail,
    verifications,
    comptes,
    factures,
    virements,
    avenants,
  ] = await Promise.all([
    pagePubliqueEnLigne({ emailHash: a.emailHash, apporteurId }),
    argentEnJeu(apporteurId),
    prisma.pieceApporteurContenu.count({ where: { piece: where } }),
    prisma.apporteurMessageRecu.count({
      where: { OR: [where, { fromEmailHash: a.emailHash }] },
    }),
    prisma.apporteurRetour.count({ where: { ...where, texteChiffre: { not: "" } } }),
    prisma.apporteurAppel.count({ where: { ...where, notes: { not: null } } }),
    prisma.apporteurListe.count({ where: { ...where, effaceLe: null } }),
    prisma.apporteurListeInterlocuteur.count({ where: { ...where, effaceLe: null } }),
    prisma.apporteurConnexion.count({ where: { ...where, allegeeAt: null } }),
    prisma.apporteurChangementEmail.count({ where: { ...where, effaceAt: null } }),
    prisma.apporteurVerification.count({ where: { ...where, effaceeAt: null } }),
    prisma.apporteurIbanHistorique.count({ where: { ...where, ibanPurgeAt: null } }),
    prisma.pieceAutofactureApporteur.count({ where }),
    prisma.apporteurVirementCompte.count({ where }),
    prisma.apporteurAvenant.count({ where: { ...where, accepteAt: { not: null } } }),
  ]);
  const { conserver, sansPdf } = jugerConservation({
    signeParSocieteAt: a.signeParSocieteAt,
    contratSigneCle: a.contratSigneCle,
    noteInterne: a.noteInterne,
    commissions: a._count.commissions,
  });

  const champ = (present: unknown, libelle: string): LigneApercu[] =>
    present ? [{ libelle }] : [];
  const compte = (nombre: number, libelle: string): LigneApercu[] =>
    nombre > 0 ? [{ libelle, nombre }] : [];

  const identite = [
    { libelle: "Prénom, nom et adresse e-mail" },
    ...champ(a.adresse, "Adresse postale"),
    ...champ(a.siren, "SIREN et SIRET"),
    ...champ(a.denomination, "Nom de l'entreprise"),
    ...champ(a.numeroTva, "Numéro de TVA"),
    ...champ(a.statutJuridique, "Statut juridique"),
    ...champ(a.declarations, "Réponses et déclarations du dossier"),
    ...champ(a.iban, "Compte bancaire de la fiche"),
    ...compte(comptes, "Anciens comptes bancaires"),
    ...champ(a.signatureApporteur || a.contratCle || a.contratSigneCle, "Contrat et signature"),
  ];
  const partout = [
    ...champ(page, "Page publique : retirée du site"),
    ...champ(a.telephone, "Téléphone"),
    ...champ(a.noteInterne, "Note interne"),
    ...compte(pieces, "Fichiers des pièces déposées"),
    ...compte(messages, "Messages reçus"),
    ...compte(retours, "Textes des retours"),
    ...compte(appels, "Notes d'appel"),
    ...compte(liste, "Entreprises de sa liste"),
    ...compte(carnet, "Personnes de son carnet"),
    ...compte(connexions, "Détails de connexion"),
    ...compte(changementsEmail, "Changements d'adresse e-mail"),
    ...compte(verifications, "Numéros d'entreprises vérifiées"),
  ];
  return {
    issue: conserver ? "conserve" : "efface",
    version: a.versionLien,
    dejaEffaceLe: a.effaceLe,
    vide: conserver ? partout : [...identite, ...partout],
    garde: [
      ...(conserver ? identite : []),
      ...compte(avenants, "Avenants acceptés"),
      ...compte(factures, "Factures et avoirs émis en son nom"),
      ...compte(a._count.commissions, "Commissions"),
      ...compte(virements, "Virements"),
      ...compte(a._count.relevesMensuels, "Relevés mensuels"),
      ...compte(a._count.presentations, "Entreprises présentées"),
      { libelle: "Dates, états et journal des gestes, sans texte sur la personne" },
    ],
    avertissements: [
      ...(a.statut === "signe"
        ? [
            "Son contrat est en cours : l'effacement n'y met pas fin. Résiliez-le d'abord si c'est ce que la personne demande.",
          ]
        : []),
      ...(!conserver && a.signeParApporteurAt
        ? ["La personne a signé, vous n'avez pas contresigné : sa signature sera effacée."]
        : []),
      ...(argent
        ? ["Une commission reste à verser. Le compte bancaire est gardé, mais son lien s'arrête."]
        : []),
      ...(sansPdf
        ? ["Le fichier du contrat signé manque : le dossier est gardé par prudence."]
        : []),
    ],
  };
}
