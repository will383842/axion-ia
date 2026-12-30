// Export art. 15 du réseau d'apporteurs : module à part de `rgpd-dossier-client.ts`, car
// ses colonnes sont chiffrées par `encryptPii` (formulaire), pas par `chiffrer-parole`.

import { autresRubriquesDe, type AutresRubriques } from "@/lib/rgpd-apporteur-autres-rubriques";
import { lireOriginesVentes } from "@/features/apporteurs-reseau/origine-vente-rgpd";
import {
  estTableAbsente,
  estTableOuColonneAbsente,
} from "@/lib/commercial-application/reponse-entrante";
import { dechiffrerParoleOuNull } from "@/lib/chiffrer-parole";
import { decryptPii } from "@/lib/pii-crypto";
import { isCrmSyncReseauEtapesEnabled, isCrmSyncReseauNomsEnabled } from "@/server/crm-sync/config";
import { porteUneEmpreinte } from "@/server/crm-sync/instantane-etape";
import { lireLotsDe } from "@/features/apporteurs-reseau/challenge-recompenses";
import { rappelGardeActif } from "@/server/equipe/demandes/rappel-garde";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

// ═════════════════════════════════════════════════════════════════════════════
// RÉSEAU D'APPORTEURS — démarrage manuel (2026-10-05)
//
// Deux personnes peuvent demander leurs données :
//  · l'APPORTEUR (par son e-mail) : son dossier, ses pièces (liste, sans les octets),
//    les entreprises qu'il a présentées (entreprise et date, SANS les coordonnées de la
//    personne présentée, qui sont celles d'un tiers) ;
//  · la PERSONNE PRÉSENTÉE (par l'empreinte de son e-mail) : qui l'a présentée, quand,
//    et ce que la Société a enregistré sur elle.
// ═════════════════════════════════════════════════════════════════════════════

export interface PreuveSignatureExport {
  readonly nomTape: string | null;
  readonly signeLe: string | null;
  readonly navigateur: string | null;
  readonly empreinteTexte: string | null;
  readonly acceptations: readonly string[];
  readonly declarations: readonly string[];
}

/** La preuve d'un choix fait depuis son espace. Jamais l'empreinte d'IP ni le texte rempli à son nom. */
export interface PreuveChoixExport {
  readonly cases: readonly string[];
  readonly navigateur: string | null;
  readonly empreinteTexte?: string;
  readonly empreinteTexteRempli?: string;
  readonly fin?: {
    readonly initiative: string;
    readonly demandeeLe: string;
    /** Toujours la mention fixe `MOTIF_FIN_SUR_DEMANDE`, jamais le texte saisi. */
    readonly motif: string;
  };
}

export interface FicheCrmProExport {
  /**
   * « recue » : le CRM a la fiche (accusé de réception, ou envoi ignoré parce qu'il l'a déjà ; `recueLe`
   * reste alors nul sans accusé). « envoi_tente » : aucune réponse favorable, il a pu recevoir quand même.
   */
  readonly etat: "recue" | "envoi_tente";
  readonly recueLe: Date | null;
  readonly dernierEnvoiLe: Date | null;
  /** Les informations transmises (`crm-sync/instantane-apporteur.ts`, puis `instantane-etape.ts`). */
  readonly donnees: readonly string[];
}

const DONNEES_TRANSMISES_AU_CRM: readonly string[] = [
  "référence",
  "type (particulier ou société)",
  "statut du contrat (actif ou terminé)",
  "date de signature du contrat",
  "date de fin du contrat",
  "date d'émission de l'envoi",
];

/** Ajoutées quand le CRM a reçu la fiche de suivi par étape (ADR 0051 § m). */
const DONNEES_DES_ETAPES: readonly string[] = [
  "étape du parcours et sa date",
  "empreinte codée de l'adresse e-mail",
];

/** Le prénom et le nom ne partent qu'avec leur propre réglage : la copie dit lequel des deux cas. */
function ligneDesNoms(): string {
  return isCrmSyncReseauNomsEnabled()
    ? "prénom et nom : transmis"
    : "prénom et nom : non transmis à ce jour, ou transmis avant l'arrêt de ce réglage";
}

function donneesDesEtapes(tente: boolean): string[] {
  const lignes = [...DONNEES_DES_ETAPES, ligneDesNoms()];
  // Aucune réponse favorable : le CRM a pu recevoir quand même.
  return tente && isCrmSyncReseauEtapesEnabled()
    ? lignes.map((l) => `a pu recevoir : ${l}`)
    : lignes;
}

export interface ExportReseauApporteur {
  /** Sa fiche de suivi « candidat » dans le CRM (avant tout contrat) ; absente sans envoi tenté. */
  readonly ficheCandidatCrmPro?: FicheCrmProExport;
  readonly apporteur: null | {
    readonly prenom: string;
    readonly nom: string;
    readonly email: string;
    readonly telephone: string | null;
    /** IBAN déchiffré : c'est SA donnée (art. 15). */
    readonly iban: string | null;
    /** Note interne de la Société sur son dossier : c'est une donnée le concernant (art. 15). */
    readonly noteInterne: string | null;
    readonly siren: string | null;
    /** SIRET de l'établissement (plusieurs activités), sinon `null`. */
    readonly siret: string | null;
    readonly entreprise: string | null;
    readonly adresse: string | null;
    readonly statut: string;
    readonly regimeTva: string | null;
    readonly numeroTva: string | null;
    readonly codeNaf: string | null;
    readonly statutJuridique: string | null;
    /** Ses réponses et déclarations du dossier. */
    readonly declarations: unknown;
    /** Dernier message que la Société lui a écrit sur son dossier. */
    readonly dernierMessage: string | null;
    readonly dossierCreeLe: Date;
    readonly refuseLe: Date | null;
    readonly resilieLe: Date | null;
    /** Comptes, TVA, factures, relevés, documents remis, fin de contrat, page. */
    readonly autresRubriques: AutresRubriques;
    /** Son choix « rappel une heure avant la fin d'une offre » (décoché par défaut). */
    readonly rappelAvantFinOffre: boolean;
    readonly signeLe: Date | null;
    readonly contresigneLe: Date | null;
    /** Sa fiche dans le CRM ; absent tant qu'aucun envoi n'a été tenté. */
    readonly ficheCrmPro?: FicheCrmProExport;
    readonly pieces: ReadonlyArray<{
      readonly type: string;
      readonly statut: string;
      readonly deposeeLe: Date;
    }>;
    /** Preuve de sa signature : sans le texte complet du contrat (seulement son empreinte). */
    readonly preuveSignature: PreuveSignatureExport | null;
    /** « Ma liste » : ses entreprises et ses notes ; absent si la liste est vide. */
    readonly maListe?: ReadonlyArray<LigneListeExport>;
    /** Son carnet : entreprise et dates, sans la personne notée ; absent si vide. */
    readonly carnet?: Awaited<ReturnType<typeof carnetDe>>;
    /** « Compléter » : ses propositions ; absent sans proposition. */
    readonly complementsProposes?: ReadonlyArray<ComplementExport>;
    readonly commissions: ReadonlyArray<{
      readonly activite: string;
      readonly parrainage: boolean;
      /** Absent (null) pour une ligne de parrainage : aucun montant par filleul (art. 4.6). */
      readonly factureHtCents: number | null;
      readonly montantCents: number | null;
      readonly statut: string;
      readonly creeLe: Date;
      readonly verseeLe: Date | null;
      readonly autofacture: string | null;
    }>;
    readonly entreprisesPresentees: ReadonlyArray<{
      readonly entreprise: string;
      readonly presenteeLe: Date;
      readonly statut: string;
    }>;
    /** Primes de challenge qui le concernent (statut, jour où le seuil est atteint, nombre de Journées). */
    readonly primesChallenge?: ReadonlyArray<{
      readonly statut: string;
      /** Absents quand la prime vient des Journées d'une personne présentée : son activité ne sort pas. */
      readonly atteintLe?: Date;
      readonly nbJournees?: number;
      readonly creeLe: Date;
      /** Prime née d'une présentation. L'autre personne n'est jamais désignée. */
      readonly nature?: "prime de présentation";
      readonly palierRang?: number;
      readonly montantHtCents?: number;
      readonly versionReglement?: number;
      readonly payableLe?: Date;
      readonly fenetreDebutLe?: Date;
      readonly fenetreFinLe?: Date;
      readonly fenetrePaiementJusquAu?: Date;
      readonly montantCorrigeHtCents?: number;
      readonly correctionCode?: string | null;
      readonly correctionMotif?: string | null;
      readonly corrigeeLe?: Date | null;
    }>;
    /** Règlements de challenge qu'il a acceptés (version, empreinte du texte, date, voie). */
    readonly reglementsAcceptes?: ReadonlyArray<{
      readonly challengeId: string;
      /** Titre du challenge ; `null` s'il ne se lit plus. */
      readonly titre: string | null;
      readonly versionReglement: number;
      readonly empreinteSha256: string;
      readonly accepteLe: Date;
      readonly canal: string;
    }>;
    /** Origine de ses ventes (trouvée par lui ou par Axion) et les écritures qui l'ont changée. */
    /** Accords « faites la facture de ma prime », avec le texte exact accepté. */
    readonly accordsDeFacturationDesPrimes?: ReadonlyArray<{
      readonly challengeId: string;
      readonly titre: string | null;
      readonly versionTexte: number;
      readonly texte: string;
      readonly texteSha256: string;
      readonly donneLe: Date;
      readonly canal: string;
      readonly retireLe: Date | null;
      readonly retireMotif: string | null;
    }>;
    readonly originesVentes?: ReadonlyArray<{
      readonly origine: string;
      readonly preuve: string | null;
      readonly motif: string | null;
      readonly poseeLe: Date;
      readonly historique: ReadonlyArray<{
        readonly avant: unknown;
        readonly apres: unknown;
        readonly evenement: string | null;
        readonly le: Date;
      }>;
    }>;
    /** Lots reçus à la place du virement d'une prime, adresse et preuve de remise comprises. */
    readonly lotsChallenge?: Awaited<ReturnType<typeof lireLotsDe>>;
    /** Journées comptées ou écartées à la main pour ses primes : décision, motif écrit, dates. */
    readonly decisionsJourneesChallenge?: Awaited<ReturnType<typeof lireDecisionsDeJournees>>;
    /** Versements de ses primes à plusieurs niveaux (niveau, montant HT, statut, date). */
    readonly versementsChallenge?: ReadonlyArray<{
      readonly palierRang: number;
      readonly montantHtCents: number;
      readonly statut: string;
      readonly creeLe: Date;
    }>;
    /**
     * Ses « présenter un contact » : date, origine et coupure du lien. Jamais l'identité de la personne présentée
     * (donnée d'un tiers).
     */
    readonly contactsPresentes?: ReadonlyArray<{
      readonly presenteLe: Date;
      readonly source: string;
      readonly coupeLe: Date | null;
    }>;
    /** Son opposition à l'animation du réseau, reçue du CRM. Gardée comme preuve à l'effacement. */
    readonly oppositionReseau?: { readonly opposeeLe: Date; readonly source: string } | null;
    /** Annonces de challenge qui le concernent (une ligne = il a été traité pour ce challenge : issue et date). */
    readonly annoncesChallenge?: ReadonlyArray<{
      readonly issue: string;
      readonly creeLe: Date;
    }>;
    /** Messages reçus de lui (e-mails, demandes d'aide) : objet, date, extrait déchiffré. */
    readonly messagesRecus?: ReadonlyArray<{
      readonly recuLe: Date;
      readonly source: string;
      readonly objet: string;
      readonly extrait: string | null;
    }>;
    /** Retours (suggestion, difficulté, retour client) : type, sujet, texte déchiffré, état et dates. */
    readonly retours?: ReadonlyArray<{
      readonly type: string;
      readonly origine: string;
      readonly sujet: string;
      readonly texte: string | null;
      readonly statut: string;
      readonly creeLe: Date;
      readonly closLe: Date | null;
    }>;
    /** Vérifications d'entreprise (article 3.5) : numéros, réponse, date, écran d'origine. */
    readonly verifications?: ReadonlyArray<{
      readonly le: Date;
      readonly origine: string;
      readonly siren: string | null;
      readonly siret: string | null;
      readonly reponse: string;
    }>;
    /**
     * Ses déclarations d'appel (essai, contact) : SES seules lignes du journal. Le nom du client et la personne jointe
     * sont MASQUÉS (données d'un tiers) ; sa propre note est déchiffrée.
     */
    readonly appelsDeclares?: ReadonlyArray<{
      readonly nature: string;
      readonly faitLe: Date;
      readonly declareLe: Date;
      readonly moyen: string;
      readonly suite: string | null;
      readonly motifSansSuite: string | null;
      readonly note: string | null;
      readonly client: string;
      readonly personneJointe: string;
    }>;
    /** Appels de relance (« À appeler ») : date, joint ou non, notes déchiffrées, décision, date de rappel. */
    readonly appelsRelance?: ReadonlyArray<{
      readonly le: Date;
      readonly joint: boolean;
      readonly notes: string | null;
      readonly decision: string;
      readonly revoirLe: Date | null;
    }>;
    /** Historique de SES photos d'équipe (A0-01) : métadonnées seulement, jamais le fichier ni son chemin. */
    readonly photos?: ReadonlyArray<{
      readonly id: string;
      readonly etat: string;
      readonly origine: string;
      readonly creeLe: Date;
      readonly publieeLe: Date | null;
      readonly retireeLe: Date | null;
    }>;
    /**
     * Ses changements d'adresse e-mail (plan 2026-12-12) : date, origine, état, adresses MASQUÉES (`n***@domaine`),
     * appareil. Jamais l'empreinte d'IP. Ligne neutralisée par l'effacement : masques « [effacé] ».
     */
    readonly changementsEmail?: ReadonlyArray<{
      readonly le: Date;
      readonly origine: string;
      readonly statut: string;
      readonly ancienne: string;
      readonly nouvelle: string;
      readonly confirmeLe: Date | null;
      readonly appareil: string | null;
    }>;
    /**
     * Ses blocages de déclaration (régime garde des demandes) : dates, motif et levée éventuelle. Jamais le SIREN
     * de l'entreprise visée ni l'empreinte d'e-mail.
     */
    readonly blocagesDeclaration?: ReadonlyArray<{
      readonly motif: string;
      readonly debutLe: Date;
      readonly finLe: Date;
      readonly sixMoisLe: Date | null;
      readonly leveLe: Date | null;
    }>;
    /** Ses jours d'absence déclarés (RGPD C2) : dates seulement, aucun motif ; les absences annulées restent. */
    readonly absences?: ReadonlyArray<{
      readonly debutJour: Date;
      readonly finJour: Date;
      readonly declareeLe: Date;
      readonly annuleeLe: Date | null;
    }>;
    /** Ses avenants au contrat : versions, état, dates, empreintes et preuve de SON choix. Jamais le fichier. */
    readonly avenants?: ReadonlyArray<{
      readonly numero: number;
      readonly versionDepart: string;
      readonly versionCible: string;
      readonly statut: string;
      readonly empreinteTexte: string;
      readonly proposeLe: Date;
      readonly relanceLe: Date | null;
      readonly accepteLe: Date | null;
      readonly enregistreLe: Date | null;
      readonly preuve: PreuveChoixExport | null;
    }>;
    /** Ses avenants liés aux demandes reçues par sa page (`version` = type de texte). */
    readonly avenantsPage?: ReadonlyArray<{
      readonly version: string;
      readonly statut: string;
      readonly empreinteTexte: string;
      readonly proposeLe: Date;
      readonly accepteLe: Date | null;
      readonly declineLe: Date | null;
      readonly retireLe: Date | null;
      readonly preuve: PreuveChoixExport | null;
    }>;
    /** Son accord facultatif à la page provisoire : le lieu qu'il a choisi et la preuve. */
    readonly accordPageProvisoire?: {
      readonly accordLe: Date;
      readonly version: string;
      readonly departement: string;
      readonly communeInsee: string | null;
      readonly afficherVille: boolean;
      readonly retireLe: Date | null;
      readonly preuve: PreuveChoixExport | null;
    } | null;
    /** Historique des connexions à son espace (date, événement, appareil…). Jamais l'empreinte d'IP. */
    readonly connexions?: ReadonlyArray<{
      readonly le: Date;
      readonly evenement: string;
      readonly nombre: number;
      readonly appareil: string | null;
      readonly systeme: string | null;
      readonly navigateur: string | null;
      readonly pays: string | null;
      readonly ville: string | null;
    }>;
  };
  /** Réponses en cours de « Ma page » (jamais le chemin de la photo). `null` : aucun dossier, aucune ligne ou table absente. */
  readonly pageBrouillon: {
    readonly reponses: unknown;
    readonly afficherVille: boolean;
    readonly photoEnregistree: boolean;
    readonly majAt: Date;
  } | null;
  /** Refus de page, avec sa date d'annulation éventuelle. */
  readonly pageRefus: { readonly refuseAt: Date; readonly annuleAt: Date | null } | null;
  /** La personne notée dans le carnet d'un apporteur ; absent sans fiche. */
  readonly fichesCarnet?: ReadonlyArray<FicheCarnetExport>;
  /** La personne PRÉSENTÉE à la candidature : qui l'a présentée (origine des données) et quand. */
  readonly presentateurs?: ReadonlyArray<{
    readonly nom: string;
    readonly presenteLe: Date;
    readonly source: string;
  }>;
  readonly presenteePar: ReadonlyArray<{
    readonly entreprise: string;
    readonly nom: string;
    /** Prénom, nom de famille et adresse séparés (déclarations d'après le 2026-12-10), sinon `null`. */
    readonly prenom: string | null;
    readonly nomFamille: string | null;
    readonly adresse: string | null;
    readonly fonction: string | null;
    readonly telephone: string | null;
    readonly presenteeLe: Date;
    /** Date du contact déclarée par l'apporteur (formulaire de déclaration). */
    readonly contactLe: Date | null;
    /** « Compléter » : ce qui a été proposé sur son entreprise ; absent sans proposition. */
    readonly complements?: ReadonlyArray<ComplementExport>;
    /** Démenti CONFIRMÉ de cette présentation : qui le dit, noté le, confirmé le. */
    readonly dementi?: {
      readonly par: string;
      readonly noteLe: Date;
      readonly confirmeLe: Date | null;
    };
  }>;
}

/** Une ligne de « Ma liste », retirées comprises (leur note est alors vide). */
export interface LigneListeExport {
  readonly entreprise: string;
  readonly ville: string | null;
  readonly codePostal: string | null;
  readonly siren: string | null;
  readonly siret: string | null;
  readonly siteWeb: string | null;
  readonly note: string | null;
  readonly ajouteeLe: Date;
  readonly retireeLe: Date | null;
}

/** La personne inscrite dans le carnet d'un apporteur : ce qui a été saisi sur elle, et par qui. */
export interface FicheCarnetExport {
  readonly saisiePar: string | null;
  readonly entreprise: string | null;
  readonly prenom: string | null;
  readonly nom: string | null;
  readonly fonction: string | null;
  readonly email: string | null;
  readonly telephone: string | null;
  readonly saisieLe: Date;
  readonly transmissions: ReadonlyArray<{
    readonly le: Date;
    readonly etat: string;
    readonly contenu: string | null;
  }>;
}

async function listeDe(apporteurId: string): Promise<LigneListeExport[]> {
  const lignes = await lireSiPresente(() =>
    prisma.apporteurListe.findMany({
      where: { apporteurId, effaceLe: null },
      orderBy: { creeLe: "asc" },
    }),
  );
  return lignes.map((l) => ({
    entreprise: l.denomination ?? "",
    ville: l.ville,
    codePostal: l.codePostal,
    siren: l.siren,
    siret: l.siret,
    siteWeb: l.siteWeb,
    note: decryptPii(l.note),
    ajouteeLe: l.creeLe,
    retireeLe: l.retireeLe,
  }));
}

/**
 * Son carnet, côté apporteur : quelle entreprise, quand, et s'il a transmis. Comme pour les entreprises
 * présentées, SANS les coordonnées de la personne notée, qui sont celles d'un tiers.
 */
async function carnetDe(
  apporteurId: string,
): Promise<Array<{ entreprise: string | null; saisiLe: Date; transmisLe: Date[] }>> {
  const fiches = await lireSiPresente(() =>
    prisma.apporteurListeInterlocuteur.findMany({
      where: { apporteurId, effaceLe: null },
      orderBy: { creeLe: "asc" },
      select: { id: true, listeId: true, creeLe: true },
    }),
  );
  if (fiches.length === 0) return [];
  const lignes = await prisma.apporteurListe.findMany({
    where: { apporteurId, id: { in: fiches.map((f) => f.listeId) } },
    select: { id: true, denomination: true },
  });
  const transmissions = await lireSiPresente(() =>
    prisma.apporteurTransmission.findMany({
      where: { apporteurId, effaceLe: null },
      select: { interlocuteurId: true, creeLe: true },
    }),
  );
  return fiches.map((f) => ({
    entreprise: lignes.find((l) => l.id === f.listeId)?.denomination ?? null,
    saisiLe: f.creeLe,
    transmisLe: transmissions.filter((t) => t.interlocuteurId === f.id).map((t) => t.creeLe),
  }));
}

/** Les fiches de carnet qui portent l'adresse de la personne qui demande ses données. */
async function fichesDeCarnetSur(empreinte: string): Promise<FicheCarnetExport[]> {
  const fiches = await lireSiPresente(() =>
    prisma.apporteurListeInterlocuteur.findMany({
      where: { emailHash: empreinte, effaceLe: null },
      orderBy: { creeLe: "asc" },
    }),
  );
  if (fiches.length === 0) return [];
  const lignes = await prisma.apporteurListe.findMany({
    where: { id: { in: fiches.map((f) => f.listeId) } },
    select: { id: true, denomination: true },
  });
  const apporteurs = await prisma.apporteurReseau.findMany({
    where: { id: { in: fiches.map((f) => f.apporteurId) } },
    select: { id: true, prenom: true, nom: true },
  });
  const transmissions = await lireSiPresente(() =>
    prisma.apporteurTransmission.findMany({
      where: { interlocuteurId: { in: fiches.map((f) => f.id) }, effaceLe: null },
      orderBy: { creeLe: "asc" },
      select: { interlocuteurId: true, creeLe: true, etat: true, chargeChiffree: true },
    }),
  );
  return fiches.map((f) => {
    const par = apporteurs.find((a) => a.id === f.apporteurId);
    return {
      saisiePar: par ? `${decryptPii(par.prenom) ?? ""} ${decryptPii(par.nom) ?? ""}`.trim() : null,
      entreprise: lignes.find((l) => l.id === f.listeId)?.denomination ?? null,
      prenom: decryptPii(f.prenom),
      nom: decryptPii(f.nom),
      fonction: decryptPii(f.fonction),
      email: decryptPii(f.emailChiffre),
      telephone: decryptPii(f.telephoneChiffre),
      saisieLe: f.creeLe,
      transmissions: transmissions
        .filter((t) => t.interlocuteurId === f.id)
        .map((t) => ({
          le: t.creeLe,
          etat: t.etat,
          contenu: decryptPii(t.chargeChiffree),
        })),
    };
  });
}

/** « Compléter » : ce qui a été proposé sur une entreprise, sans jamais dire par qui. */
export interface ComplementExport {
  readonly type: string;
  readonly valeur: string | null;
  readonly statut: string;
  readonly proposeLe: Date;
  readonly decideLe: Date | null;
  /** Dénomination de l'entreprise : dans les propositions de l'apporteur seulement. */
  readonly entreprise?: string;
}

async function complementsDe(
  where: { apporteurId: string } | { presentationId: { in: string[] } },
): Promise<Array<ComplementExport & { presentationId: string }>> {
  const lignes = await lireSiPresente(() =>
    prisma.presentationComplement.findMany({
      where,
      orderBy: { proposeLe: "asc" },
      select: {
        presentationId: true,
        type: true,
        valeur: true,
        statut: true,
        proposeLe: true,
        decideLe: true,
      },
    }),
  );
  return lignes.map((l) => ({ ...l, valeur: dechiffrerOuDire(l.valeur) }));
}

/** Une valeur abîmée ne prive pas la personne de toute sa copie : l'export le dit et continue. */
function dechiffrerOuDire(v: string | null): string | null {
  try {
    return decryptPii(v);
  } catch {
    return "(illisible)";
  }
}

/** Table « présenté par » : absente (fenêtre app/worker) = liste vide. */
async function lireSiPresente<T>(lire: () => Promise<T[]>): Promise<T[]> {
  try {
    return await lire();
  } catch (e) {
    if (estTableAbsente(e)) return [];
    throw e;
  }
}

/** Qui a présenté cette personne : par sa fiche, ou par ses candidatures (empreinte de son adresse). */
async function presentateursDe(
  empreinte: string,
  apporteurId: string | null,
): Promise<NonNullable<ExportReseauApporteur["presentateurs"]>> {
  const candidatures = await prisma.submission.findMany({
    where: { contactEmailHash: empreinte },
    select: { id: true },
  });
  // La candidature de la fiche AUSSI : dossier pas rattaché, ou adresse changée depuis.
  const fiche = apporteurId
    ? await prisma.apporteurReseau.findUnique({
        where: { id: apporteurId },
        select: { submissionId: true },
      })
    : null;
  const ou = [
    ...(apporteurId ? [{ presenteId: apporteurId }] : []),
    ...(fiche?.submissionId ? [{ submissionId: fiche.submissionId }] : []),
    ...(candidatures.length > 0 ? [{ submissionId: { in: candidatures.map((c) => c.id) } }] : []),
  ];
  if (ou.length === 0) return [];
  const liens = await lireSiPresente(() =>
    prisma.presentationContact.findMany({
      where: { OR: ou },
      select: { presentateurId: true, presenteLe: true, source: true },
    }),
  );
  const ids = liens.flatMap((l) => (l.presentateurId ? [l.presentateurId] : []));
  if (ids.length === 0) return [];
  const fiches = await prisma.apporteurReseau.findMany({
    where: { id: { in: ids } },
    select: { id: true, prenom: true, nom: true },
  });
  return liens.flatMap((l) => {
    const f = fiches.find((x) => x.id === l.presentateurId);
    if (!f) return [];
    const nom = `${decryptPii(f.prenom) ?? ""} ${decryptPii(f.nom) ?? ""}`.trim();
    return [{ nom, presenteLe: l.presenteLe, source: l.source }];
  });
}

/**
 * La ligne de suivi est écrite AVANT l'appel au CRM : sa seule présence vaut envoi tenté. L'interrupteur
 * d'envoi n'est pas regardé : éteint après usage, le CRM garde la fiche.
 */
async function ficheCrmProDe(apporteurId: string): Promise<FicheCrmProExport | null> {
  const ligne = await Promise.resolve(
    prisma.crmReseauSynchro.findUnique({
      where: { apporteurId },
      select: {
        acquitteLe: true,
        emisLe: true,
        dernierEssaiLe: true,
        dernierCode: true,
        empreinte: true,
      },
    }),
  ).catch((e: unknown) => {
    if (estTableAbsente(e)) return null; // table pas encore migrée (fenêtre app/worker)
    throw e;
  });
  if (!ligne) return null;
  // « 200_ignore » : le CRM a répondu qu'il gardait sa fiche, sans appliquer cet envoi.
  const etat = ligne.acquitteLe || ligne.dernierCode === "200_ignore" ? "recue" : "envoi_tente";
  return {
    etat,
    recueLe: ligne.acquitteLe,
    dernierEnvoiLe: ligne.dernierEssaiLe ?? ligne.emisLe,
    donnees: porteUneEmpreinte(ligne.empreinte)
      ? [...DONNEES_TRANSMISES_AU_CRM, ...donneesDesEtapes(etat === "envoi_tente")]
      : DONNEES_TRANSMISES_AU_CRM,
  };
}

const donneesDuCandidat = (): readonly string[] => [
  "référence",
  "étape du parcours et sa date",
  "empreinte codée de l'adresse e-mail",
  ligneDesNoms(),
  "date d'émission de l'envoi",
];

/** La fiche candidat est retrouvée par l'empreinte de l'adresse, qu'il soit apporteur ou non. */
async function ficheCandidatDe(empreinte: string): Promise<FicheCrmProExport | null> {
  const ligne = await Promise.resolve(
    prisma.crmReseauCandidatSynchro.findUnique({
      where: { clePersonne: empreinte },
      select: { acquitteLe: true, emisLe: true, dernierEssaiLe: true, dernierCode: true },
    }),
  ).catch((e: unknown) => {
    if (estTableAbsente(e)) return null; // table pas encore migrée (fenêtre app/worker)
    throw e;
  });
  if (!ligne || !(ligne.acquitteLe || ligne.dernierEssaiLe)) return null;
  return {
    etat: ligne.acquitteLe || ligne.dernierCode === "200_ignore" ? "recue" : "envoi_tente",
    recueLe: ligne.acquitteLe,
    dernierEnvoiLe: ligne.dernierEssaiLe ?? ligne.emisLe,
    donnees: donneesDuCandidat(),
  };
}

const MOTIF_FIN_SUR_DEMANDE =
  "motif disponible sur demande écrite sous un mois (contact@axion-ia.com)";

/** La preuve de signature, SANS le texte du contrat ni les valeurs d'identité qu'il contient. */
function preuveDeSignature(json: unknown): PreuveSignatureExport | null {
  if (!json || typeof json !== "object") return null;
  const j = json as Record<string, unknown>;
  const chaine = (x: unknown) => (typeof x === "string" ? x : null);
  const liste = (x: unknown) =>
    Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : [];
  return {
    nomTape: chaine(j.nomTape),
    signeLe: chaine(j.signeAt),
    navigateur: chaine(j.navigateur),
    empreinteTexte: chaine(j.texteSha256),
    acceptations: liste(j.acceptations),
    declarations: liste(j.declarations),
  };
}

/** Ne garde de la preuve JSON que les clés utiles à la personne (liste fermée). */
function preuveDeChoix(json: unknown): PreuveChoixExport | null {
  if (!json || typeof json !== "object") return null;
  const j = json as Record<string, unknown>;
  // `cases` : liste de clés (avenants) ; `case` : clé unique, ou `true` (accord de page provisoire).
  const unique = j.case === true ? "accord" : j.case;
  const cases = Array.isArray(j.cases) ? j.cases : typeof unique === "string" ? [unique] : [];
  // Fin demandée (avenant de page). Le motif, texte saisi en console, n'est pas exporté : l'export dit
  // seulement qu'il est disponible sur demande écrite.
  const f = (j.fin && typeof j.fin === "object" ? j.fin : {}) as Record<string, unknown>;
  const fin =
    typeof f.initiative === "string" && typeof f.demandeeAt === "string"
      ? { initiative: f.initiative, demandeeLe: f.demandeeAt, motif: MOTIF_FIN_SUR_DEMANDE }
      : null;
  if (cases.length === 0 && typeof j.navigateur !== "string" && !fin) return null;
  return {
    cases: cases.map(String),
    navigateur: typeof j.navigateur === "string" ? j.navigateur : null,
    ...(typeof j.empreinteTexte === "string" ? { empreinteTexte: j.empreinteTexte } : {}),
    ...(typeof j.texteRempliSha256 === "string"
      ? { empreinteTexteRempli: j.texteRempliSha256 }
      : {}),
    ...(fin ? { fin } : {}),
  };
}

/** Ce qu'on lit de la fiche, que la personne soit retrouvée par son adresse ou par une ancienne adresse. */
export const SELECTION_FICHE = {
  id: true,
  prenom: true,
  nom: true,
  email: true,
  telephone: true,
  iban: true,
  noteInterne: true,
  signatureApporteur: true,
  siren: true,
  denomination: true,
  adresse: true,
  statut: true,
  regimeTva: true,
  numeroTva: true,
  codeNaf: true,
  statutJuridique: true,
  declarations: true,
  dernierMessage: true,
  creeAt: true,
  refuseAt: true,
  resilieAt: true,
  signeParApporteurAt: true,
  signeParSocieteAt: true,
} as const;

const MASQUE_CLIENT = "[masqué]";
const MASQUE_PERSONNE_JOINTE = "[masquée]";

/** Les versements de ses primes (niveaux). Table pas encore migrée : liste vide. */
async function lireVersementsDeChallenge(apporteurId: string) {
  try {
    const primes = await prisma.challengePrime.findMany({
      where: { apporteurId },
      select: { id: true },
    });
    if (primes.length === 0) return [];
    return await prisma.challengePrimeVersement.findMany({
      where: { primeId: { in: primes.map((p) => p.id) } },
      orderBy: { creeAt: "asc" },
      select: { palierRang: true, montantHtCents: true, statut: true, creeAt: true },
    });
  } catch (e) {
    if (estTableOuColonneAbsente(e)) return [];
    throw e;
  }
}

/** Les décisions à la main sur ses Journées. Table pas encore migrée : liste vide. */
async function lireDecisionsDeJournees(apporteurId: string) {
  try {
    return await prisma.challengeDecisionJournee.findMany({
      where: { apporteurId },
      orderBy: { decideeAt: "asc" },
      select: { decision: true, journees: true, motif: true, decideeAt: true, annuleeLe: true },
    });
  } catch (e) {
    if (estTableOuColonneAbsente(e)) return [];
    throw e;
  }
}

/**
 * Ses primes de challenge. Table pas encore migrée (fenêtre app/worker) : liste vide ; colonnes des
 * paliers pas encore migrées : les primes sans elles.
 */
async function lirePrimesDeChallenge(apporteurId: string) {
  const base = { statut: true, atteintLe: true, nbJournees: true, creeAt: true } as const;
  const lire = <S extends Record<string, true>>(select: S) =>
    prisma.challengePrime.findMany({
      where: { apporteurId },
      orderBy: { creeAt: "asc" },
      select,
    });
  try {
    return await lire({
      ...base,
      presenteId: true,
      palierRang: true,
      montantHtCents: true,
      versionReglement: true,
      payableLe: true,
      fenetreDebutLe: true,
      fenetreFinLe: true,
      fenetrePaiementJusquAu: true,
      montantCorrigeHtCents: true,
      correctionCode: true,
      correctionMotif: true,
      corrigeeAt: true,
    });
  } catch (e) {
    if (estTableAbsente(e)) return [];
    if (!estTableOuColonneAbsente(e)) throw e;
    const anciennes = await lire(base);
    return anciennes.map((p) => ({
      ...p,
      presenteId: null,
      palierRang: null,
      montantHtCents: null,
      versionReglement: null,
      payableLe: null,
      fenetreDebutLe: null,
      fenetreFinLe: null,
      fenetrePaiementJusquAu: null,
      montantCorrigeHtCents: null,
      correctionCode: null,
      correctionMotif: null,
      corrigeeAt: null,
    }));
  }
}

export async function exporterReseauApporteurPour(email: string): Promise<ExportReseauApporteur> {
  const empreinte = hashEmailForLookup(email);
  if (!empreinte)
    return { apporteur: null, presenteePar: [], pageBrouillon: null, pageRefus: null };
  const [aParAdresse, presentee] = await Promise.all([
    prisma.apporteurReseau.findUnique({
      where: { emailHash: empreinte },
      select: SELECTION_FICHE,
    }),
    prisma.presentationEntreprise.findMany({
      where: { personneEmailHash: empreinte },
      select: {
        id: true,
        denomination: true,
        personneNom: true,
        personneFonction: true,
        personneTelephone: true,
        dateEchange: true,
        recueAt: true,
      },
    }),
  ]);
  // Jamais de repli par une adresse d'HISTORIQUE (correction de la PR 3592) : l'ancienne adresse d'un apporteur, ou
  // la nouvelle d'un changement remis en arrière, peut être celle d'un TIERS (pirate) ; un export en libre-service
  // lui livrerait l'IBAN, le téléphone et la note interne de l'apporteur. Seule l'adresse que la fiche porte
  // ACTUELLEMENT ouvre l'export ; pour une adresse d'historique, la voie est manuelle (script d'administration, avec
  // vérification d'identité).
  const a = aParAdresse;
  // Prénom, nom de famille et adresse des déclarations d'après le 2026-12-10 (table absente : rien).
  const coordonnees = new Map<
    string,
    { prenom: string | null; nomFamille: string | null; adresse: string | null }
  >();
  try {
    const lignes = await prisma.presentationCoordonnees.findMany({
      where: { presentationId: { in: presentee.map((p) => p.id) } },
      select: {
        presentationId: true,
        personnePrenom: true,
        personneNomFamille: true,
        adresse: true,
      },
    });
    for (const l of lignes)
      coordonnees.set(l.presentationId, {
        prenom: decryptPii(l.personnePrenom),
        nomFamille: decryptPii(l.personneNomFamille),
        adresse: decryptPii(l.adresse),
      });
  } catch (err) {
    if (!estTableAbsente(err)) throw err;
  }
  // Démentis : lus pour la seule personne présentée, jamais pour l'apporteur (savoir qui l'a démenti est la donnée
  // d'un tiers). Confirmés seulement : une saisie dont le démenti a été refusé n'en est pas un, et le statut
  // `dementie` ne suffit pas (un manquement le pose aussi). Table ou colonne pas encore migrée : aucun champ.
  const dementis = new Map<string, ExportReseauApporteur["presenteePar"][number]["dementi"]>();
  if (presentee.length > 0) {
    try {
      const lignes = await prisma.crmReseauDementi.findMany({
        where: { presentationId: { in: presentee.map((p) => p.id) }, confirmeLe: { not: null } },
        select: { presentationId: true, dementiPar: true, saisiLe: true, confirmeLe: true },
      });
      for (const l of lignes)
        dementis.set(l.presentationId, {
          par: l.dementiPar,
          noteLe: l.saisiLe,
          confirmeLe: l.confirmeLe,
        });
    } catch (err) {
      if (!estTableOuColonneAbsente(err)) throw err;
    }
  }
  const complementsPresentes =
    presentee.length > 0
      ? await complementsDe({ presentationId: { in: presentee.map((p) => p.id) } })
      : [];
  const complementsProposes = a ? await complementsDe({ apporteurId: a.id }) : [];
  // Sans la dénomination, l'apporteur ne sait pas sur quelle entreprise portait sa proposition.
  const entreprises = new Map(
    complementsProposes.length > 0
      ? (
          await prisma.presentationEntreprise.findMany({
            where: { id: { in: complementsProposes.map((c) => c.presentationId) } },
            select: { id: true, denomination: true },
          })
        ).map((p) => [p.id, p.denomination])
      : [],
  );
  const sansPresentation = (
    l: ComplementExport & { presentationId: string },
  ): ComplementExport => ({
    type: l.type,
    valeur: l.valeur,
    statut: l.statut,
    proposeLe: l.proposeLe,
    decideLe: l.decideLe,
  });
  const pieces = a
    ? await prisma.pieceApporteur.findMany({
        where: { apporteurId: a.id },
        select: { type: true, statut: true, deposeeAt: true },
      })
    : [];
  const commissions = a
    ? await prisma.commissionApporteur.findMany({
        where: { apporteurId: a.id },
        select: {
          activite: true,
          parrainage: true,
          factureHtCents: true,
          montantCents: true,
          statut: true,
          creeAt: true,
          verseeAt: true,
          autofactureNumero: true,
          avoirNumero: true,
        },
      })
    : [];
  const siennes = a
    ? await prisma.presentationEntreprise.findMany({
        where: { apporteurId: a.id },
        select: { denomination: true, recueAt: true, statut: true },
      })
    : [];
  // Table pas encore migrée (fenêtre app/worker) : liste vide.
  const messages = a
    ? await Promise.resolve(
        prisma.apporteurMessageRecu.findMany({
          where: { apporteurId: a.id },
          orderBy: { receivedAt: "desc" },
          select: { receivedAt: true, source: true, subject: true, excerpt: true },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return []; // table pas encore migrée (fenêtre app/worker)
        throw e;
      })
    : [];
  // Retours (lot 6-E4) : SES lignes. La priorité et l'assignation (suivi interne) ne sont pas lues. Table pas
  // encore migrée : liste vide.
  const retours = a
    ? await Promise.resolve(
        prisma.apporteurRetour.findMany({
          where: { apporteurId: a.id },
          orderBy: { creeAt: "desc" },
          select: {
            type: true,
            origine: true,
            sujet: true,
            texteChiffre: true,
            statut: true,
            creeAt: true,
            closAt: true,
          },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  // Vérifications d'entreprise (article 3.5). Table pas encore migrée : liste vide.
  const verifications = a
    ? await Promise.resolve(
        prisma.apporteurVerification.findMany({
          where: { apporteurId: a.id },
          orderBy: { verifieeAt: "desc" },
          select: { verifieeAt: true, origine: true, siren: true, siret: true, reponse: true },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  // Appels de relance (« À appeler », 2026-12-09). Table pas encore migrée : liste vide.
  const appels = a
    ? await Promise.resolve(
        prisma.apporteurAppel.findMany({
          where: { apporteurId: a.id },
          orderBy: { appeleAt: "desc" },
          select: { appeleAt: true, joint: true, notes: true, decision: true, revoirLe: true },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  // Journal des déclarations d'appel : SES lignes seulement (jamais celles d'un autre apporteur). Ni le client, ni la
  // personne jointe, ni `saisi_par`, ni le contrôle ne sont lus. Table ou colonne pas encore migrée : liste vide.
  const appelsDeclares = a
    ? await Promise.resolve(
        prisma.teamMemberDemandeAppel.findMany({
          where: { apporteurId: a.id, saisiPar: null },
          orderBy: { faitAt: "desc" },
          select: {
            nature: true,
            faitAt: true,
            declareAt: true,
            moyen: true,
            suite: true,
            motifSansSuite: true,
            note: true,
          },
        }),
      ).catch((e: unknown) => {
        if (estTableOuColonneAbsente(e)) return [];
        throw e;
      })
    : [];
  // Photos d'équipe (A0-01) : filtrées par SON identifiant d'apporteur (jamais une autre personne), métadonnées seulement.
  // Table pas encore migrée (fenêtre app/worker) : liste vide.
  // `apporteurId` est nullable (photo de « reprise » portée par sa seule fiche) : on lit aussi les photos de SES fiches.
  const photos = a
    ? await Promise.resolve(
        prisma.teamMember.findMany({
          where: { apporteurReseauId: a.id },
          select: { id: true },
        }),
      )
        .then((fiches) => fiches.map((f) => f.id))
        .then((idsDesFiches) =>
          prisma.teamMemberPhoto.findMany({
            where: { OR: [{ apporteurId: a.id }, { memberId: { in: idsDesFiches } }] },
            orderBy: { creeAt: "asc" },
            select: {
              id: true,
              etat: true,
              origine: true,
              creeAt: true,
              publieeAt: true,
              retireeAt: true,
            },
          }),
        )
        .catch((e: unknown) => {
          if (estTableAbsente(e)) return [];
          throw e;
        })
    : [];
  // Historique des connexions (plan 2026-12-04, lot 7), SANS `ip_hash`. Table pas encore migrée : liste vide.
  const connexions = a
    ? await Promise.resolve(
        prisma.apporteurConnexion.findMany({
          where: { apporteurId: a.id },
          orderBy: { debutAt: "desc" },
          select: {
            debutAt: true,
            evenement: true,
            nombre: true,
            appareil: true,
            systeme: true,
            navigateur: true,
            pays: true,
            ville: true,
          },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return []; // table pas encore migrée (fenêtre app/worker)
        throw e;
      })
    : [];
  // Blocages de déclaration (régime garde, L3) : table pas encore migrée : liste vide.
  const blocages = a
    ? await Promise.resolve(
        prisma.apporteurBlocageDeclaration.findMany({
          where: { apporteurId: a.id },
          orderBy: { debutAt: "asc" },
          select: { motif: true, debutAt: true, finAt: true, sixMoisAt: true, leveAt: true },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  // Absences déclarées (RGPD C2, art. 15) : dates seulement. Table pas encore migrée : liste vide.
  const absences = a
    ? await Promise.resolve(
        prisma.apporteurIndisponibilite.findMany({
          where: { apporteurId: a.id },
          orderBy: { debutJour: "asc" },
          select: { debutJour: true, finJour: true, creeAt: true, annuleeAt: true },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  // Changements d'adresse e-mail (plan 2026-12-12) : lignes MASQUÉES seulement. Table pas encore migrée : liste vide.
  const changementsEmail = a
    ? await Promise.resolve(
        prisma.apporteurChangementEmail.findMany({
          where: { apporteurId: a.id },
          orderBy: { demandeeAt: "asc" },
          select: {
            demandeeAt: true,
            origine: true,
            statut: true,
            ancienMasque: true,
            nouveauMasque: true,
            confirmeeAt: true,
            demandeNavigateur: true,
          },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  // Primes de challenge (lot I, #2464) : table pas encore migrée (fenêtre app/worker) : liste vide.
  const primes = a ? await lirePrimesDeChallenge(a.id) : [];
  // Acceptations de règlement (lot 5-E1) : table pas encore migrée (fenêtre app/worker) : liste vide.
  const acceptations = a
    ? await Promise.resolve(
        prisma.challengeAcceptation.findMany({
          where: { apporteurId: a.id },
          orderBy: { accepteLe: "asc" },
          select: {
            challengeId: true,
            versionReglement: true,
            empreinteSha256: true,
            accepteLe: true,
            canal: true,
          },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  // Accords pour faire la facture d'une prime : table pas encore migrée (fenêtre app/worker) : liste vide.
  // Sans commission de prime ni acceptation, aucun accord ne peut exister : rien n'est lu.
  const mandatsFacture =
    a && (primes.length > 0 || commissions.some((c) => c.activite === "prime_challenge"))
      ? await Promise.resolve(
          prisma.challengeMandatFacture.findMany({
            where: { apporteurId: a.id },
            orderBy: { donneLe: "asc" },
            select: {
              challengeId: true,
              versionTexte: true,
              texte: true,
              texteSha256: true,
              donneLe: true,
              canal: true,
              retireLe: true,
              retireMotif: true,
            },
          }),
        ).catch((e: unknown) => {
          if (estTableAbsente(e)) return [];
          throw e;
        })
      : [];
  // Sans le titre, deux accords en version 1 seraient indiscernables pour la personne.
  const titresAcceptes = new Map(
    acceptations.length === 0 && mandatsFacture.length === 0
      ? []
      : (
          await prisma.challengeApporteur.findMany({
            where: {
              id: { in: [...acceptations, ...mandatsFacture].map((x) => x.challengeId) },
            },
            select: { id: true, titre: true },
          })
        ).map((c) => [c.id, c.titre]),
  );
  const originesVentes = a ? await lireOriginesVentes(a.id) : [];
  // Factures reçues de la personne (lot 4-F1) : table pas encore migrée (fenêtre app/worker) : liste vide.
  // Sans commission de prime, aucune facture ne peut exister : rien n'est lu.
  const facturesRecues =
    a && commissions.some((c) => c.activite === "prime_challenge")
      ? await Promise.resolve(
          prisma.apporteurFactureRecue.findMany({
            where: { apporteurId: a.id },
            orderBy: { saisieAt: "asc" },
            select: {
              numeroFournisseur: true,
              dateFacture: true,
              recueLe: true,
              statut: true,
              totalHtCents: true,
              totalTvaCents: true,
              totalTtcCents: true,
              motifCode: true,
              motif: true,
            },
          }),
        ).catch((e: unknown) => {
          if (estTableAbsente(e)) return [];
          throw e;
        })
      : [];
  const versements = a ? await lireVersementsDeChallenge(a.id) : [];
  const lots = a ? await lireLotsDe(a.id) : [];
  const decisions = a ? await lireDecisionsDeJournees(a.id) : [];
  // Pages des collaborateurs (M1a) : tables pas encore migrées (fenêtre app/worker) : `null`.
  const brouillon = a
    ? await Promise.resolve(
        prisma.teamPageBrouillon.findUnique({ where: { apporteurId: a.id } }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return null;
        throw e;
      })
    : null;
  const refus = a
    ? await Promise.resolve(
        prisma.teamPageRefus.findUnique({ where: { apporteurId: a.id } }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return null;
        throw e;
      })
    : null;
  // Annonces de challenge (fiche A1) : table pas encore migrée (fenêtre app/worker) : liste vide.
  const annonces = a
    ? await Promise.resolve(
        prisma.challengeAnnonce.findMany({
          where: { apporteurId: a.id },
          orderBy: { creeAt: "asc" },
          select: { issue: true, creeAt: true },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  // Avenants et accord de page provisoire : SES lignes seulement, sans fichier ni texte. Table pas encore migrée : rien.
  const avenants = a
    ? await Promise.resolve(
        prisma.apporteurAvenant.findMany({
          where: { apporteurId: a.id },
          orderBy: { numero: "asc" },
          select: {
            numero: true,
            versionDepart: true,
            versionCible: true,
            statut: true,
            texteAvenantSha256: true,
            proposeAt: true,
            relanceAt: true,
            accepteAt: true,
            enregistreAt: true,
            preuve: true,
          },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  const avenantsPage = a
    ? await Promise.resolve(
        prisma.teamPageAvenant.findMany({
          where: { apporteurId: a.id },
          orderBy: { proposeAt: "asc" },
          select: {
            version: true,
            statut: true,
            texteSha256: true,
            proposeAt: true,
            accepteAt: true,
            declineAt: true,
            retireAt: true,
            preuve: true,
          },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return [];
        throw e;
      })
    : [];
  const accordProvisoire = a
    ? await Promise.resolve(
        prisma.apporteurPageProvisoireAccord.findUnique({
          where: { apporteurId: a.id },
          select: {
            accordAt: true,
            version: true,
            departementCode: true,
            communeInsee: true,
            afficherVille: true,
            retireAt: true,
            preuve: true,
          },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return null;
        throw e;
      })
    : null;
  // Opposition « réseau » (art. 15). Table pas encore migrée (fenêtre app/worker) : `null`.
  const opposition = a
    ? await Promise.resolve(
        prisma.apporteurReseauOpposition.findUnique({
          where: { apporteurId: a.id },
          select: { opposeeLe: true, source: true },
        }),
      ).catch((e: unknown) => {
        if (estTableAbsente(e)) return null;
        throw e;
      })
    : null;
  const ficheCrmPro = a ? await ficheCrmProDe(a.id) : null;
  const contactsPresentes = a
    ? await lireSiPresente(() =>
        prisma.presentationContact.findMany({
          where: { presentateurId: a.id },
          orderBy: { presenteLe: "asc" },
          select: { presenteLe: true, source: true, coupeLe: true },
        }),
      )
    : [];
  const autresRubriques = a ? await autresRubriquesDe(a.id) : null;
  const presentateurs = await presentateursDe(empreinte, a?.id ?? null);
  const maListe = a ? await listeDe(a.id) : [];
  const carnet = a ? await carnetDe(a.id) : [];
  const fichesCarnet = await fichesDeCarnetSur(empreinte);
  const ficheCandidatCrmPro = await ficheCandidatDe(empreinte);
  return {
    ...(ficheCandidatCrmPro ? { ficheCandidatCrmPro } : {}),
    ...(fichesCarnet.length > 0 ? { fichesCarnet } : {}),
    presentateurs,
    pageBrouillon: brouillon
      ? {
          reponses: brouillon.reponses,
          afficherVille: brouillon.afficherVille,
          photoEnregistree: brouillon.photoChemin !== null,
          majAt: brouillon.majAt,
        }
      : null,
    pageRefus: refus ? { refuseAt: refus.refuseAt, annuleAt: refus.annuleAt } : null,
    apporteur: a
      ? {
          photos: photos.map((x) => ({
            id: x.id,
            etat: x.etat,
            origine: x.origine,
            creeLe: x.creeAt,
            publieeLe: x.publieeAt,
            retireeLe: x.retireeAt,
          })),
          blocagesDeclaration: blocages.map((b) => ({
            motif: b.motif,
            debutLe: b.debutAt,
            finLe: b.finAt,
            sixMoisLe: b.sixMoisAt,
            leveLe: b.leveAt,
          })),
          absences: absences.map((x) => ({
            debutJour: x.debutJour,
            finJour: x.finJour,
            declareeLe: x.creeAt,
            annuleeLe: x.annuleeAt,
          })),
          contactsPresentes,
          ...(maListe.length > 0 ? { maListe } : {}),
          ...(carnet.length > 0 ? { carnet } : {}),
          ...(complementsProposes.length > 0
            ? {
                complementsProposes: complementsProposes.map((c) => ({
                  ...sansPresentation(c),
                  ...(entreprises.has(c.presentationId)
                    ? { entreprise: entreprises.get(c.presentationId)! }
                    : {}),
                })),
              }
            : {}),
          oppositionReseau: opposition
            ? { opposeeLe: opposition.opposeeLe, source: opposition.source }
            : null,
          avenants: avenants.map((v) => ({
            numero: v.numero,
            versionDepart: v.versionDepart,
            versionCible: v.versionCible,
            statut: v.statut,
            empreinteTexte: v.texteAvenantSha256,
            proposeLe: v.proposeAt,
            relanceLe: v.relanceAt,
            accepteLe: v.accepteAt,
            enregistreLe: v.enregistreAt,
            preuve: preuveDeChoix(v.preuve),
          })),
          avenantsPage: avenantsPage.map((v) => ({
            version: v.version,
            statut: v.statut,
            empreinteTexte: v.texteSha256,
            proposeLe: v.proposeAt,
            accepteLe: v.accepteAt,
            declineLe: v.declineAt,
            retireLe: v.retireAt,
            preuve: preuveDeChoix(v.preuve),
          })),
          accordPageProvisoire: accordProvisoire
            ? {
                accordLe: accordProvisoire.accordAt,
                version: accordProvisoire.version,
                departement: accordProvisoire.departementCode,
                communeInsee: accordProvisoire.communeInsee,
                afficherVille: accordProvisoire.afficherVille,
                retireLe: accordProvisoire.retireAt,
                preuve: preuveDeChoix(accordProvisoire.preuve),
              }
            : null,
          reglementsAcceptes: acceptations.map((x) => ({
            ...x,
            titre: titresAcceptes.get(x.challengeId) ?? null,
          })),
          ...(mandatsFacture.length > 0
            ? {
                accordsDeFacturationDesPrimes: mandatsFacture.map((x) => ({
                  ...x,
                  titre: titresAcceptes.get(x.challengeId) ?? null,
                })),
              }
            : {}),
          ...(originesVentes.length > 0 ? { originesVentes } : {}),
          ...(versements.length
            ? {
                versementsChallenge: versements.map((v) => ({
                  palierRang: v.palierRang,
                  montantHtCents: v.montantHtCents,
                  statut: v.statut,
                  creeLe: v.creeAt,
                })),
              }
            : {}),
          ...(lots.length ? { lotsChallenge: lots } : {}),
          ...(decisions.length ? { decisionsJourneesChallenge: decisions } : {}),
          annoncesChallenge: annonces.map((x) => ({ issue: x.issue, creeLe: x.creeAt })),
          primesChallenge: primes.map((p) => ({
            statut: p.statut,
            ...(p.presenteId == null || p.presenteId === a.id
              ? { atteintLe: p.atteintLe, nbJournees: p.nbJournees }
              : {}),
            creeLe: p.creeAt,
            ...(p.presenteId != null ? { nature: "prime de présentation" as const } : {}),
            // Colonnes des paliers : rendues quand elles sont remplies.
            ...(p.palierRang != null ? { palierRang: p.palierRang } : {}),
            ...(p.montantHtCents != null ? { montantHtCents: p.montantHtCents } : {}),
            ...(p.versionReglement != null ? { versionReglement: p.versionReglement } : {}),
            ...(p.payableLe != null && (p.presenteId == null || p.presenteId === a.id)
              ? { payableLe: p.payableLe }
              : {}),
            ...(p.fenetreDebutLe != null ? { fenetreDebutLe: p.fenetreDebutLe } : {}),
            ...(p.fenetreFinLe != null ? { fenetreFinLe: p.fenetreFinLe } : {}),
            ...(p.fenetrePaiementJusquAu != null
              ? { fenetrePaiementJusquAu: p.fenetrePaiementJusquAu }
              : {}),
            // Montant corrigé à la main avant le versement.
            ...(p.montantCorrigeHtCents != null
              ? {
                  montantCorrigeHtCents: p.montantCorrigeHtCents,
                  correctionCode: p.correctionCode,
                  correctionMotif: p.correctionMotif,
                  corrigeeLe: p.corrigeeAt,
                }
              : {}),
          })),
          prenom: decryptPii(a.prenom) ?? "",
          nom: decryptPii(a.nom) ?? "",
          email: decryptPii(a.email) ?? "",
          telephone: decryptPii(a.telephone),
          iban: decryptPii(a.iban),
          noteInterne: a.noteInterne ?? null,
          preuveSignature: preuveDeSignature(a.signatureApporteur),
          commissions: commissions.map((c) => ({
            // Parrainage : pas même l'activité de la commande du filleul (art. 4.6).
            activite: c.parrainage ? "parrainage" : c.activite,
            parrainage: c.parrainage,
            // Parrainage : ni prix facturé ni palier du filleul (contrat art. 4.6).
            factureHtCents: c.parrainage ? null : c.factureHtCents,
            montantCents: c.montantCents,
            statut: c.statut,
            creeLe: c.creeAt,
            verseeLe: c.verseeAt,
            autofacture: c.autofactureNumero,
            avoir: c.avoirNumero,
          })),
          ...(facturesRecues.length > 0 ? { facturesRecues } : {}),
          siren: a.siren,
          siret:
            (
              await prisma.apporteurReseauSiret.findUnique({
                where: { apporteurId: a.id },
                select: { siret: true },
              })
            )?.siret ?? null,
          entreprise: a.denomination,
          adresse: a.adresse,
          statut: a.statut,
          regimeTva: a.regimeTva,
          numeroTva: a.numeroTva,
          codeNaf: a.codeNaf,
          statutJuridique: a.statutJuridique,
          declarations: a.declarations,
          dernierMessage: a.dernierMessage,
          dossierCreeLe: a.creeAt,
          refuseLe: a.refuseAt,
          resilieLe: a.resilieAt,
          autresRubriques: autresRubriques!,
          rappelAvantFinOffre: await rappelGardeActif(a.id),
          signeLe: a.signeParApporteurAt,
          contresigneLe: a.signeParSocieteAt,
          ...(ficheCrmPro ? { ficheCrmPro } : {}),
          pieces: pieces.map((p) => ({ type: p.type, statut: p.statut, deposeeLe: p.deposeeAt })),
          messagesRecus: messages.map((m) => ({
            recuLe: m.receivedAt,
            source: m.source,
            objet: m.subject,
            extrait: decryptPii(m.excerpt),
          })),
          retours: retours.map((r) => ({
            type: r.type,
            origine: r.origine,
            sujet: r.sujet,
            texte: decryptPii(r.texteChiffre),
            statut: r.statut,
            creeLe: r.creeAt,
            closLe: r.closAt,
          })),
          verifications: verifications.map((v) => ({
            le: v.verifieeAt,
            origine: v.origine,
            siren: v.siren,
            siret: v.siret,
            reponse: v.reponse,
          })),
          appelsDeclares: appelsDeclares.map((x) => ({
            nature: x.nature,
            faitLe: x.faitAt,
            declareLe: x.declareAt,
            moyen: x.moyen,
            suite: x.suite,
            motifSansSuite: x.motifSansSuite,
            note: dechiffrerParoleOuNull(x.note),
            client: MASQUE_CLIENT,
            personneJointe: MASQUE_PERSONNE_JOINTE,
          })),
          appelsRelance: appels.map((x) => ({
            le: x.appeleAt,
            joint: x.joint,
            notes: decryptPii(x.notes),
            decision: x.decision,
            revoirLe: x.revoirLe,
          })),
          changementsEmail: changementsEmail.map((c) => ({
            le: c.demandeeAt,
            origine: c.origine,
            statut: c.statut,
            ancienne: c.ancienMasque,
            nouvelle: c.nouveauMasque,
            confirmeLe: c.confirmeeAt,
            appareil: c.demandeNavigateur,
          })),
          connexions: connexions.map((c) => ({
            le: c.debutAt,
            evenement: c.evenement,
            nombre: c.nombre,
            appareil: c.appareil,
            systeme: c.systeme,
            navigateur: c.navigateur,
            pays: c.pays,
            ville: c.ville,
          })),
          entreprisesPresentees: siennes.map((p) => ({
            entreprise: p.denomination,
            presenteeLe: p.recueAt,
            statut: p.statut,
          })),
        }
      : null,
    presenteePar: presentee.map((p) => ({
      ...(dementis.has(p.id) ? { dementi: dementis.get(p.id)! } : {}),
      ...(complementsPresentes.some((c) => c.presentationId === p.id)
        ? {
            complements: complementsPresentes
              .filter((c) => c.presentationId === p.id)
              .map(sansPresentation),
          }
        : {}),
      entreprise: p.denomination,
      nom: decryptPii(p.personneNom) ?? "",
      prenom: coordonnees.get(p.id)?.prenom ?? null,
      nomFamille: coordonnees.get(p.id)?.nomFamille ?? null,
      adresse: coordonnees.get(p.id)?.adresse ?? null,
      fonction: p.personneFonction,
      telephone: decryptPii(p.personneTelephone),
      presenteeLe: p.recueAt,
      contactLe: p.dateEchange,
    })),
  };
}
