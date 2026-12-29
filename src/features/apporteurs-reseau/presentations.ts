/**
 * Réseau d'apporteurs (démarrage manuel) — les ENTREPRISES PRÉSENTÉES.
 *
 * Williams enregistre chaque présentation à la réception de l'e-mail de l'apporteur
 * (`recueAt` fait foi, contrat v2 art. 3.5), puis choisit une réponse :
 *   · « Bien reçu »   → `reservee`, accusé à l'apporteur ET prise de contact de l'entreprise ;
 *   · « Déjà connue » → `deja_connue`, refus motivé « deja-connue » ;
 *   · « Pas disponible » → `deja_connue`, refus motivé « pas-disponible » (entreprise déjà
 *     attribuée à un autre apporteur : aucune seconde prise de contact) ;
 *   · « Hors champ »  → `hors_champ`, refus motivé « hors-champ ».
 *
 * 🔑 Une présentation « à traiter » est une `reservee` sans `contactEnvoyeAt` : le schéma
 * n'a pas d'état « reçue, pas encore répondue » (voir le rapport). Les signalements
 * (déjà présentée, déjà cliente) ne sont qu'une INDICATION : Williams tranche.
 *
 * ⚠️ Jamais d'e-mail qui dise à un apporteur QUI occupe une entreprise, jamais d'e-mail
 * qui dise à une entreprise qu'on « vérifie » : les gabarits le garantissent, ce module
 * ne leur passe que ce qu'ils doivent dire.
 */

import "server-only";

import { lireRendezVousADecider } from "./validation-rendez-vous";
import { emettreSansContexte } from "@/lib/observability/emettre-sans-contexte";
import { assurerCodeReservation } from "./code-reservation-base";
import { lienReservationActif } from "./interrupteur-lien-reservation";
import { MESSAGE_VAUT_ECHANGE, presentationNeeDUneAcceptation } from "./offre-acceptee";
import {
  avecRelanceSerialisation,
  ConflitSerialisationError,
  MESSAGE_CONFLIT_SERIALISATION,
  OPTIONS_SERIALIZABLE,
} from "./serialisation";

import { prisma } from "@/lib/prisma";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { recouperApporteur } from "@/server/equipe/demandes/recoupement-apporteur";
import type { Prisma, StatutPresentation } from "../../../prisma/generated/client";
import {
  apresDateCroissante,
  apresDateDecroissante,
  cleDecroissante,
  demanderPageConsole,
  secretCurseurConsole,
} from "@/lib/admin/curseur-console";
import { construirePage, type PageCurseur, type RequetePage } from "@/lib/admin/liste-curseur";

import { lireEtablissementParSiret } from "./annuaire";
import { constaterRegistre, enregistrerConstat, type EtatRegistre } from "./registre-presentation";
import {
  enregistrerEtablissement,
  lireEtablissements,
  memePerimetre,
  signeAvant26,
  siretValide,
  type Etablissement,
} from "./etablissement-presentation";
import { apercu, type ApercuRendu } from "./apercu-envoi";
import { signalerErreurReseau } from "./signaler";
import { envoyer } from "./envois";
import { idsPriseDeContactRebondie } from "./rebonds";
import {
  contactPosterieurAuTerme,
  jourParis,
  presentationOccupe,
  termeLePlusTardif,
  termePourNouveauContact,
  versReservationProvisoire,
} from "./regle-attribution";
import { finDeProtection } from "./regles";
import type { FiltrePresentations } from "./filtre-siren";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import { reservationSuffitActive } from "./interrupteur-reservation-suffit";
import { finReservation, optionsFenetre, regleDe, type FenetrePage } from "./regle-attribution";
import {
  enregistrerReservation,
  lireReservations,
  suitLaRegleRendezVous,
  tableAbsente,
} from "./reservation-presentation";
import {
  type CoordonneesPresentation,
  type OrigineAdresse,
  enregistrerCoordonnees,
  lireCoordonnees,
} from "./coordonnees-presentation";
import {
  type AdresseDecoupee,
  composerAdresse,
  decouperAdresseRegistre,
} from "./declaration-champs";
import { annoncerRefus } from "./refus-annonce";
import { annoncerAttribution } from "./attribution-annonce";
import { fenetreOuverteParUnAutre, mettreEnAttente } from "./file-attente";
import {
  apresClotureAutreDeclaration,
  ClotureAppelPerdue,
  cloreDemandesPourAutreDeclaration,
  MESSAGE_CLOTURE_PERDUE,
  estDuTitulaire,
  lireDemandesAppelOuvertes,
  MESSAGE_DEMANDE_EN_COURS,
} from "./cloture-autre-declaration";
import {
  perimetreOccupeParPresentation,
  priseEnChargeSocieteOccupe,
  type DbSociete,
} from "./occupation";

// Déplacés dans `reponse-presentation.ts` (module sans `server-only`, atteint par le worker).
export {
  appliquerReponse,
  renvoyerReponse,
  ATTENTE_PAYLOAD,
  chargerDonneesEnvoi,
  construireEnvoisReponse,
  dateGabarit,
  dateLongue,
  dejaAttribueeAUnAutre,
  existeDeclarationPlusAncienne,
  MESSAGE_DECLARATION_PLUS_ANCIENNE,
  MESSAGE_DEJA_ATTRIBUEE,
  MESSAGE_EN_REPOS,
  MESSAGE_FENETRE_PREMIER_RANG,
  MESSAGE_PRISE_EN_CHARGE_SOCIETE,
  refusBienRecu,
} from "./reponse-presentation";
export type { Civilite, OptionsReponse } from "./reponse-presentation";
import {
  ATTENTE_PAYLOAD,
  chargerDonneesEnvoi,
  construireEnvoisReponse,
  dateGabarit,
  refusBienRecu,
  texteSansSuite,
  type OptionsReponse,
} from "./reponse-presentation";

// ── Signalements avant de répondre ───────────────────────────────────────

export {
  devisSigneNonFacture,
  lireSignalements,
  nomComplet,
  signalementDejaConnue,
} from "./signalements-presentation";
export type { Signalement } from "./signalements-presentation";
import { nomComplet, type Signalement } from "./signalements-presentation";

// `presentationOccupe` vit dans `regle-attribution.ts` (module pur, atteint par le worker) ; ré-exporté ici.
export { presentationOccupe };

/** E9b : « — postérieur à la transmission du JJ/MM : inopposable (avenant …) », heure de Paris. */
function suffixePosterieur(d: Date | undefined): string {
  if (!d) return "";
  const jj = d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Europe/Paris",
  });
  return ` — postérieur à la transmission du ${jj} : inopposable (avenant Demandes reçues par votre page)`;
}

/** « Demande reçue le 12 décembre 2026 à 9 h 30 », heure de Paris. */
export function demandeRecueLe(d: Date): string {
  const o: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d))
    o[p.type] = p.value;
  const heure = `${Number(o["hour"])} h${o["minute"] === "00" ? "" : ` ${o["minute"]}`}`;
  return `Demande reçue le ${dateCourte(d)} à ${heure}`;
}

/** Réception `appel_v4` : l'élément est postérieur, l'équipe juge (jamais « déjà connue » d'office). */
function suffixeReception(d: Date): string {
  return ` — postérieur à la demande, à juger. ${demandeRecueLe(d)}`;
}

export function libelleSignalement(s: Signalement): string {
  switch (s.type) {
    case "deja_presentee":
      return s.statut === "reservee"
        ? `Déjà présentée par ${s.apporteur} (en attente de réponse)`
        : `Déjà présentée par ${s.apporteur}, protégée${s.jusquAu ? ` jusqu'au ${dateCourte(s.jusquAu)}` : ""}`;
    case "facture_recente":
      if (s.demandeRecueLe)
        return `${s.nombre} facture(s) émise(s)${suffixeReception(s.demandeRecueLe)}`;
      return `Déjà cliente : ${s.nombre} facture(s) ces 24 derniers mois${suffixePosterieur(s.posterieureA)}`;
    case "devis_recent":
      if (s.demandeRecueLe) return `${s.nombre} devis émis${suffixeReception(s.demandeRecueLe)}`;
      return `${s.nombre} devis émis ces 6 derniers mois${suffixePosterieur(s.posterieurA)}`;
    case "devis_signe_non_facture":
      if (s.demandeRecueLe)
        return `${s.nombre} devis signé(s) pas encore entièrement facturé(s)${suffixeReception(s.demandeRecueLe)}`;
      if (s.soldeAnnule)
        return `${s.nombre} devis signé(s) dont une facture non payée a été annulée par avoir : à examiner avant de répondre`;
      return `${s.nombre} devis signé(s) pas encore entièrement facturé(s)${suffixePosterieur(s.posterieurA)}`;
    case "deja_cliente":
      return "Déjà cliente : à examiner avant de valider";
  }
}

// ── Formats ──────────────────────────────────────────────────────────────

export function dateCourte(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

/** Le nom de famille deviné dans « Claire Durand » : tout sauf le premier mot. */
export function nomFamilleDe(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  return mots.length > 1 ? mots.slice(1).join(" ") : (mots[0] ?? "");
}

// ── Création ─────────────────────────────────────────────────────────────

export interface SaisiePresentation {
  apporteurId: string;
  /** Contrat 2.6 : le SIRET de l'établissement visité (14 chiffres) ; le SIREN en est déduit. */
  siret: string;
  denomination: string;
  personneNom: string;
  personneFonction: string | null;
  personneEmail: string;
  personneTelephone: string | null;
  besoin: string | null;
  /** « AAAA-MM-JJ », facultatif. */
  dateEchange: string | null;
  /** IGNORÉ depuis le 2026-10-07 : la déclaration est horodatée par le serveur (art. 3.4). */
  recueAt?: Date;
  /**
   * Prénom, nom de famille et adresse (formulaire de l'apporteur, 2026-12-10). Écrits dans la table
   * `presentation_coordonnees`, DANS la transaction. Absent (saisie console) : rien n'est écrit.
   */
  coordonnees?: CoordonneesPresentation;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Adresse comparée sans majuscules, accents, ponctuation ni espaces multiples. */
const normaliserAdresse = (a: string): string =>
  a
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * D'où vient l'adresse saisie, établi par le SERVEUR en la comparant à celle lue au registre :
 * `registre` si identique, `modifiee` si le registre en donne une autre, `saisie` s'il n'en donne pas.
 */
export function origineAdresseServeur(
  saisie: string,
  registre: AdresseDecoupee | null,
): OrigineAdresse {
  if (!registre) return "saisie";
  const lue = composerAdresse(registre.rue, registre.codePostal, registre.ville);
  return normaliserAdresse(lue) === normaliserAdresse(saisie) ? "registre" : "modifiee";
}

/**
 * L'avenant 2.8 ENREGISTRÉ de l'apporteur, ou `null` (absent, non enregistré, table pas encore
 * migrée sur ce conteneur : fenêtre app/worker). Lu pour `regleDe` : à sa date d'effet, la 2.8
 * s'applique aux nouvelles déclarations (art. 13.5).
 */
async function avenantEnregistreDe(apporteurId: string): Promise<unknown> {
  try {
    // Même filtre et mêmes champs que `lireAvenantEnregistre` (`avenant/depot.ts`) : la
    // date d'effet et l'empreinte du contrat 2.8 se lisent au même endroit, sans divergence.
    const lignes = await prisma.apporteurAvenant.findMany({
      where: { apporteurId, statut: "enregistre" },
      orderBy: { enregistreAt: "asc" },
      select: {
        statut: true,
        enregistreAt: true,
        versionCible: true,
        texteAvenant: true,
        texteContratSha256: true,
      },
    });
    return lignes.length > 0 ? lignes : null;
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

/** Pourquoi une déclaration est refusée avant d'être écrite (les messages s'adressent à l'apporteur). */
export type MotifRefusApporteur =
  "doublon" | "date_nouveau_contact" | "apres_terme" | "coordonnees_apporteur" | "demande_en_cours";

export const MESSAGE_DOUBLON_CONSOLE =
  "Cet apporteur a déjà présenté cette entreprise : elle est encore en cours.";
export const MESSAGE_DATE_NOUVEAU_CONTACT = "Indiquez la date du nouveau contact.";
/** Console : l'équipe sait lequel des deux refus s'est produit (l'apporteur, lui, ne reçoit que le message neutre). */
export const MESSAGE_EQUIPE_COORDONNEES_APPORTEUR =
  "Refusée : l'e-mail ou le téléphone de la personne est celui de l'apporteur lui-même.";
export const MESSAGE_EQUIPE_ENTREPRISE_APPORTEUR =
  "Refusée : cette entreprise est celle de l'apporteur (SIREN de sa fiche, ou un autre de ses établissements).";
/**
 * Refus NEUTRE (coordonnées de l'apporteur ou entreprise de l'apporteur) : il ne dit pas lequel des deux, et il
 * n'invite pas à retaper : il renvoie vers Axion-IA.com (recette lot 2, D6).
 */
export const MESSAGE_COORDONNEES_APPORTEUR =
  "Nous ne pouvons pas enregistrer cette déclaration telle quelle. Inutile de la retaper : écrivez-nous à contact@axion-ia.com (Axion-IA.com), nous la regarderons avec vous.";

const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/**
 * Art. 3.4 bis : le message à l'apporteur. Il ne dit rien d'un autre apporteur (art. 3.5) : seule sa
 * propre présentation précédente y figure.
 */
export function messageApresTerme(terme: Date): string {
  const d = FORMAT_JOUR.format(terme);
  return `Vous avez déjà présenté cette entreprise jusqu'au ${d}. Pour la présenter à nouveau, indiquez un nouveau contact avec elle, daté après le ${d}.`;
}

/** « AAAA-MM-JJ » : un jour qui existe au calendrier et qui n'est pas après aujourd'hui (Paris). */
export function jourValide(jour: string, maintenant: Date): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) return false;
  const d = new Date(`${jour}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== jour) return false;
  return jour <= jourParis(maintenant);
}

/** L'e-mail ou le téléphone de la personne présentée est celui de l'apporteur lui-même. */
export function estCoordonneeDeLApporteur(
  s: { personneEmail: string; personneTelephone: string | null },
  apporteur: { emailHash: string | null; telephone: string | null },
): boolean {
  // Par empreinte (HMAC normalisé, comme l'index de recherche) : pas de déchiffrement de l'e-mail.
  return (
    recouperApporteur({
      apporteur: {
        emailHash: apporteur.emailHash,
        telephone: decryptPii(apporteur.telephone),
        siren: null,
      },
      presentee: {
        emailHash: hashEmailForLookup(s.personneEmail),
        telephone: s.personneTelephone,
        siren: null,
      },
    }).certain.length > 0
  );
}

/**
 * Même SIREN que l'entreprise de l'apporteur (SIREN lu côté serveur sur sa fiche, jamais dans le formulaire).
 * Le refus est un cas attendu, pas une panne : trace interne de niveau info, code seul, aucun numéro,
 * aucune donnée de personne, et jamais une erreur Sentry. La décision est calculée hors de toute trace :
 * une panne de la trace ne lève jamais le refus. La trace est émise dans un scope isolé qui retire la
 * requête et l'utilisateur de l'événement (saisie de rattrapage de la console comprise).
 *
 * Choix assumé, ouvert en cas de panne : si le calcul du recoupement lui-même lève, la déclaration PASSE
 * (rien n'est refusé sur une panne) et l'erreur est remontée à l'équipe (captureException, sans donnée de
 * personne). Figé par un test : il rougit si ce `return false` devient `return true`.
 */
export function estEntrepriseDeLApporteur(
  apporteur: { siren: string | null },
  siret: string,
): boolean {
  let refus = false;
  try {
    const r = recouperApporteur({
      apporteur: { emailHash: null, telephone: null, siren: apporteur.siren },
      presentee: { emailHash: null, telephone: null, siren: siret },
    });
    refus = r.certain.includes("meme-siren");
  } catch (e) {
    emettreSansContexte((sentry) =>
      sentry.captureException(e, { tags: { coherence_demande: "panne-recoupement" } }),
    );
    return false;
  }
  if (refus) {
    emettreSansContexte((sentry) =>
      sentry.captureMessage("coherence meme-siren", {
        level: "info",
        tags: { coherence_demande: "meme-siren" },
      }),
    );
  }
  return refus;
}

/**
 * Contrôles qui doivent voir l'état de l'apporteur APRÈS le verrou par SIREN : doublon (réservation ou
 * protection de CET apporteur encore en cours, même périmètre) puis art. 3.4 bis (nouveau contact daté
 * après le terme de sa précédente présentation, règle du rendez-vous seulement). `null` : rien à refuser.
 * Les `terminee` ne comptent pas dans le doublon (les 30 jours de repos ne bloquent que les AUTRES) ;
 * elles ne servent qu'à fixer le terme.
 */
async function refusSousVerrou(e: {
  tx: Pick<
    typeof prisma,
    "presentationEntreprise" | "presentationEtablissement" | "presentationReservation"
  >;
  apporteurId: string;
  siren: string;
  moi: Etablissement;
  dateEchange: string | null;
  suitRegleRendezVous: boolean;
  maintenant: Date;
}): Promise<{ refus: string; motif: MotifRefusApporteur } | null> {
  const siennes = await e.tx.presentationEntreprise.findMany({
    where: {
      apporteurId: e.apporteurId,
      siren: e.siren,
      statut: { in: ["reservee", "confirmee", "terminee"] },
    },
    select: { id: true, statut: true, protegeeJusquAt: true, recueAt: true },
  });
  if (siennes.length === 0) return null;
  const ids = siennes.map((p) => p.id);
  const etabs = await lireEtablissements(ids, e.tx);
  const reservations = await lireReservations(ids, e.tx);
  const dansLePerimetre = siennes.filter((p) => memePerimetre(e.moi, etabs.get(p.id)!));
  if (
    dansLePerimetre.some(
      (p) =>
        p.statut !== "terminee" &&
        presentationOccupe(
          p,
          e.maintenant,
          versReservationProvisoire(p.recueAt, reservations.get(p.id)),
        ),
    )
  )
    return { refus: MESSAGE_DOUBLON_CONSOLE, motif: "doublon" };
  // Apporteur 2.6 sans avenant : sa règle n'a pas ce texte, comportement inchangé.
  if (!e.suitRegleRendezVous) return null;
  const terme = termeLePlusTardif(
    dansLePerimetre.map((p) => {
      const ligne = reservations.get(p.id);
      return termePourNouveauContact(p, suitLaRegleRendezVous(ligne) ? ligne : null, e.maintenant);
    }),
  );
  if (!terme) return null;
  const jour = e.dateEchange && jourValide(e.dateEchange, e.maintenant) ? e.dateEchange : null;
  if (!jour) return { refus: MESSAGE_DATE_NOUVEAU_CONTACT, motif: "date_nouveau_contact" };
  if (!contactPosterieurAuTerme(jour, terme))
    return { refus: messageApresTerme(terme), motif: "apres_terme" };
  return null;
}

export async function creerPresentation(
  s: SaisiePresentation,
  maintenantImpose?: Date,
  options: { refuserSiFerme?: boolean; fenetrePage?: FenetrePage | null } = {},
): Promise<
  | {
      ok: true;
      id: string;
      ville: string | null;
      etatRegistre: EtatRegistre;
      /** Entreprise déjà prise en charge par la Société : la déclaration est en file, ou la file est pleine. */
      attente?: "en_attente" | "file_complete";
    }
  | {
      ok: false;
      message: string;
      /** Console seulement : le motif précis d'un refus neutre (jamais rendu à l'apporteur ni à l'entreprise). */
      messageEquipe?: string;
      etatRegistre?: EtatRegistre;
      refus?: MotifRefusApporteur;
    }
> {
  const maintenant = maintenantImpose ?? new Date();
  const siret = s.siret.replace(/\s+/g, "");
  if (!siretValide(siret))
    return { ok: false, message: "Numéro SIRET invalide : vérifiez les 14 chiffres." };
  const siren = siret.slice(0, 9);
  if (!s.personneNom.trim())
    return { ok: false, message: "Indiquez le nom de la personne présentée." };
  if (!EMAIL.test(s.personneEmail.trim()))
    return { ok: false, message: "Adresse e-mail de la personne invalide." };
  // Contrat 2.3, art. 3.2 et 3.4 (2026-10-07) : une déclaration ne vaut que par le formulaire,
  // et sa durée court de l'HORODATAGE PAR LE SERVEUR. La saisie console n'est qu'un rattrapage :
  // elle est horodatée maintenant, jamais à une date tapée (pas d'antidatage).
  const recueAt = maintenant;
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: s.apporteurId },
    select: {
      statut: true,
      signatureApporteur: true,
      emailHash: true,
      telephone: true,
      siren: true,
    },
  });
  if (!apporteur || apporteur.statut !== "signe") {
    return { ok: false, message: "Choisissez un apporteur dont le contrat est signé." };
  }
  // Avenant 2.8 enregistré : une déclaration reçue à partir de sa date d'effet suit la 2.8.
  const avenant = await avenantEnregistreDe(s.apporteurId);
  // Contrat 2.6 : par établissement — un AUTRE établissement de la même entreprise se déclare.
  // Relecture de a1 (art. 13) : un apporteur au contrat signé AVANT la 2.6 garde l'entreprise
  // entière — la règle d'établissement ne lui est pas opposable sans avenant.
  const entiere = signeAvant26(apporteur.signatureApporteur);
  const moi: Etablissement = { siret, entreprise: entiere, exclus: [] };
  // Anti-abus (2026-12) : on ne présente pas l'apporteur lui-même. E-mail (minuscules) ou téléphone
  // (forme normalisée) de la personne identiques à ceux de l'apporteur : refus, avant toute écriture.
  if (estCoordonneeDeLApporteur(s, apporteur)) {
    return {
      ok: false,
      message: MESSAGE_COORDONNEES_APPORTEUR,
      messageEquipe: MESSAGE_EQUIPE_COORDONNEES_APPORTEUR,
      refus: "coordonnees_apporteur",
    };
  }
  // Même sortie, même message neutre : l'entreprise présentée est celle de l'apporteur (SIREN de sa fiche,
  // SIRET d'un autre établissement compris). Avant toute écriture et toute lecture du registre.
  if (estEntrepriseDeLApporteur(apporteur, siret)) {
    return {
      ok: false,
      message: MESSAGE_COORDONNEES_APPORTEUR,
      messageEquipe: MESSAGE_EQUIPE_ENTREPRISE_APPORTEUR,
      refus: "coordonnees_apporteur",
    };
  }
  // Une seule lecture du registre public par création (plan T2) : nom si champ vide, ville, état.
  let nomRegistre = "";
  let adresseRegistre: AdresseDecoupee | null = null;
  const constat = await constaterRegistre(siret, async (x) => {
    const r = await lireEtablissementParSiret(x);
    if (r.ok) {
      nomRegistre = r.entreprise.denomination ?? "";
      adresseRegistre = decouperAdresseRegistre(
        r.entreprise.adresse,
        r.entreprise.codePostal,
        r.entreprise.ville,
      );
    }
    return r;
  });
  // L'origine de l'adresse est CALCULÉE ICI, jamais crue : la valeur envoyée par le navigateur est ignorée.
  const coordonnees = s.coordonnees
    ? {
        ...s.coordonnees,
        origine: origineAdresseServeur(s.coordonnees.adresse, adresseRegistre),
      }
    : undefined;
  if (options.refuserSiFerme && constat.etat === "fermee")
    return {
      ok: false,
      etatRegistre: "fermee",
      message:
        "Cet établissement est fermé au registre public : vérifiez le SIRET de l'établissement actuel",
    };
  let denomination = s.denomination.trim();
  if (!denomination) denomination = nomRegistre;
  if (!denomination)
    return { ok: false, message: "Indiquez le nom de l'entreprise (registre muet)." };
  const dateEchange =
    s.dateEchange && jourValide(s.dateEchange, maintenant)
      ? new Date(`${s.dateEchange}T00:00:00Z`)
      : null;
  const regle = regleDe(
    apporteur.signatureApporteur,
    validationParRendezVousActive(),
    avenant,
    recueAt,
    { reservationSuffit: reservationSuffitActive() },
  );
  const cree = await avecRelanceSerialisation(() =>
    prisma.$transaction(async (tx) => {
      // Même verrou advisory par SIREN que `prendreEnCharge` : il sérialise les écrivains (une prise en
      // charge de la Société et une saisie d'apporteur sur le même SIREN passent l'une après l'autre).
      // La détection du conflit lecture/écriture vient de Serializable des deux côtés (l'instantané est
      // pris à la première requête, avant l'attente du verrou) ; P2034 est rejoué. Art. 3.5 : une prise
      // en charge de la Société ne refuse plus la saisie, la file d'attente la prend.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${siren}`}))`;
      // Heure du jugement des demandes d'appel (offres et options échues ou non) : prise ICI, dans la fonction relancée,
      // jamais avant la transaction (un rejeu après conflit juge à l'heure du rejeu). Heure imposée (tests) : gardée.
      const jugeAt = maintenantImpose ?? new Date();
      // Contrôles de l'apporteur lui-même, SOUS le verrou : deux envois simultanés de la même
      // déclaration sont départagés par la sérialisation (Serializable + verrou) : celui qui lit un état
      // périmé échoue en P2034 et est REJOUÉ, et voit alors le premier. Ce n'est pas le verrou seul qui
      // le fait voir.
      const refus = await refusSousVerrou({
        tx,
        apporteurId: s.apporteurId,
        siren,
        moi,
        dateEchange: s.dateEchange,
        suitRegleRendezVous: regle !== null,
        maintenant: jugeAt,
      });
      if (refus) return { refus: refus.refus, motif: refus.motif };
      // Régime « appel_v4 » : une proposition ou une option ouverte sur le périmètre refuse son TITULAIRE (il est renvoyé
      // à sa demande). Un AUTRE apporteur déclare normalement ; si sa déclaration réserve l'entreprise, la demande du
      // titulaire est close plus bas, dans cette transaction et sous ce verrou. On ne nomme personne.
      const demandesAppel = await lireDemandesAppelOuvertes(tx, {
        siren,
        siret: moi.entreprise ? null : siret,
        maintenant: jugeAt,
      });
      if (demandesAppel.some((d) => d.bloquante && estDuTitulaire(d, s.apporteurId)))
        return { refus: MESSAGE_DEMANDE_EN_COURS, motif: "demande_en_cours" };
      // Art. 3.5 : une entreprise prise en charge par la Société, À LA DATE DE RÉCEPTION, met
      // l'apporteur en file d'attente. La déclaration naît écartée (`deja_connue`) et en file : elle
      // ne réserve rien, ne peut être payée par aucun chemin (commissions, confirmation tacite,
      // « Bien reçu »), et aucun e-mail ne révèle l'occupant. Contrôle refait APRÈS le verrou.
      const priseEnCharge = await priseEnChargeSocieteOccupe(
        { siren, siret, entreprise: entiere },
        recueAt,
        tx as unknown as DbSociete,
        optionsFenetre(options.fenetrePage, recueAt),
      );
      const c = await tx.presentationEntreprise.create({
        data: {
          apporteurId: s.apporteurId,
          siren,
          ...(priseEnCharge ? { statut: "deja_connue" as const } : {}),
          denomination: denomination.slice(0, 250),
          personneNom: encryptPii(s.personneNom.trim()),
          personneFonction: s.personneFonction?.trim().slice(0, 150) || null,
          personneEmail: encryptPii(s.personneEmail.trim()),
          // Empreinte de recherche : export et effacement RGPD de la personne présentée.
          personneEmailHash: hashEmailForLookup(s.personneEmail.trim()) || null,
          personneTelephone: s.personneTelephone?.trim()
            ? encryptPii(s.personneTelephone.trim())
            : null,
          besoin: s.besoin?.trim() || null,
          dateEchange,
          recueAt,
        },
        select: { id: true },
      });
      await enregistrerEtablissement(c.id, siret, entiere, tx);
      // Écriture dans la même transaction : si elle échoue, la déclaration n'est pas créée à moitié.
      if (coordonnees) await enregistrerCoordonnees(c.id, coordonnees, tx);
      if (priseEnCharge) {
        // « file_complete » (deux déclarations déjà en file) : la déclaration reste écartée, SANS ligne
        // de file ; l'appelant le sait et ne dit pas « conservée ».
        return { ...c, attente: await mettreEnAttente(tx, c.id, recueAt) };
      }
      // Réservation de 60 jours à compter de la saisie. L'écriture ne rattrape RIEN (pas même la
      // table absente) : la transaction s'annule et la création échoue, jamais de repli silencieux
      // vers l'ancienne règle.
      if (regle !== null) await enregistrerReservation(c.id, finReservation(recueAt), tx, regle);
      // `appel_v4` : la déclaration d'un autre RÉSERVE-t-elle l'entreprise ? Oui si aucune présentation d'un autre
      // apporteur ne retient le périmètre à la réception et si aucun premier rang de file d'attente d'un autre n'a ses
      // quinze jours. Alors les demandes ouvertes d'un autre titulaire sont closes, dans cette transaction.
      const aClore = demandesAppel.filter((d) => !estDuTitulaire(d, s.apporteurId));
      if (aClore.length === 0) return c;
      const perimetre = { siren, siret, entreprise: entiere };
      const reserve =
        !(await perimetreOccupeParPresentation(
          tx as unknown as Parameters<typeof perimetreOccupeParPresentation>[0],
          perimetre,
          jugeAt,
          {
            saufApporteurId: s.apporteurId,
          },
        )) &&
        !(await fenetreOuverteParUnAutre(
          { siren, apporteurId: s.apporteurId },
          moi,
          jugeAt,
          tx as never,
        ));
      if (!reserve) return c;
      const closes = await cloreDemandesPourAutreDeclaration(tx, {
        ouvertes: aClore,
        apporteurId: s.apporteurId,
        recueAt,
      });
      return { ...c, closes };
    }, OPTIONS_SERIALIZABLE),
  ).catch((e: unknown) => {
    if (e instanceof ConflitSerialisationError) return "conflit" as const;
    // Une clôture d'une autre demande n'a pas pris : la transaction est annulée, rien n'est écrit.
    if (e instanceof ClotureAppelPerdue) return "cloture_perdue" as const;
    throw e;
  });
  if (cree === "conflit") return { ok: false, message: MESSAGE_CONFLIT_SERIALISATION };
  if (cree === "cloture_perdue") return { ok: false, message: MESSAGE_CLOTURE_PERDUE };
  if ("motif" in cree) {
    const r = cree as unknown as { refus: string; motif: MotifRefusApporteur };
    return { ok: false, message: r.refus, refus: r.motif };
  }
  // Ne lève jamais : la présentation est déjà écrite.
  await enregistrerConstat(cree.id, constat, maintenant);
  // `appel_v4` : demandes d'autres titulaires closes par cette déclaration. Trace après la transaction, jamais
  // bloquante ; l'espace du titulaire dit « Cette demande n'est plus disponible. », sans nom ni cause.
  if ("closes" in cree && cree.closes && cree.closes.length > 0)
    await apresClotureAutreDeclaration(cree.closes);
  // Lien de réservation personnel : code posé APRÈS la création, hors transaction et hors verrou (aucune règle de
  // déclaration n'en dépend). Éteint : rien. Colonne absente ou toute erreur : la déclaration reste créée.
  if (lienReservationActif() && !("attente" in cree && cree.attente)) {
    await assurerCodeReservation(cree.id).catch(() => null);
  }
  // Art. 3.5 : déclaration née écartée sur une entreprise prise en charge par la Société : l'apporteur
  // est informé que l'entreprise n'est pas disponible (sans dire qui l'occupe). Fail-soft.
  if ("attente" in cree && cree.attente) await repondreEntrepriseDejaPrise(cree.id, cree.attente);
  return {
    ok: true,
    id: cree.id,
    ville: constat.ville,
    etatRegistre: constat.etat,
    ...("attente" in cree && cree.attente ? { attente: cree.attente } : {}),
  };
}

// ── Lecture pour la console ──────────────────────────────────────────────

export type OngletPresentations = "a-traiter" | "protegees" | "toutes";

export interface PresentationVue {
  id: string;
  apporteurId: string;
  apporteur: string;
  siren: string;
  denomination: string;
  personneNom: string;
  personneFonction: string | null;
  personneEmail: string;
  personneTelephone: string | null;
  /** Déclarations d'après le 2026-12-10 : prénom et nom de famille séparés ; sinon `null` (jamais découpé). */
  personnePrenom: string | null;
  personneNomFamille: string | null;
  /** Adresse de l'établissement et son origine (registre | modifiee | saisie) ; `null` pour une déclaration d'avant. */
  adresse: string | null;
  adresseOrigine: string | null;
  besoin: string | null;
  dateEchange: Date | null;
  recueAt: Date;
  statut: StatutPresentation;
  contactEnvoyeAt: Date | null;
  confirmeeAt: Date | null;
  confirmationTacite: boolean;
  protegeeJusquAt: Date | null;
  prolongeeAt: Date | null;
  motifProlongation: string | null;
  note: string | null;
  aTraiter: boolean;
  /** La prise de contact est revenue en erreur définitive : adresse à corriger, le délai ne court pas. */
  adresseACorriger: boolean;
  /** Contrat 2.6 : l'établissement déclaré, et son extension éventuelle à toute l'entreprise. */
  etablissement: Etablissement;
}

export function estATraiter(p: {
  statut: StatutPresentation;
  contactEnvoyeAt: Date | null;
}): boolean {
  return p.statut === "reservee" && p.contactEnvoyeAt === null;
}

type LignePresentation = Prisma.PresentationEntrepriseGetPayload<{
  include: { apporteur: { select: { prenom: true; nom: true } } };
}>;

function filtreOnglet(onglet: OngletPresentations) {
  switch (onglet) {
    case "a-traiter":
      return { statut: "reservee" as const, contactEnvoyeAt: null };
    case "protegees":
      return {
        OR: [
          { statut: "reservee" as const, contactEnvoyeAt: { not: null } },
          { statut: "confirmee" as const },
        ],
      };
    default:
      return {};
  }
}

/** CRM5 : ajoute le SIREN à un filtre d'onglet ; sans SIREN, le filtre est rendu tel quel. */
function avecSiren(where: Prisma.PresentationEntrepriseWhereInput, siren: string | undefined) {
  return siren ? { AND: [where, { siren }] } : where;
}

/**
 * Une page de présentations (IMP-20a) : curseur sur `(recueAt, id)`, au plus 100 lignes, et la page dit
 * s'il y a une suite. Fin du plafond silencieux de 300 lignes.
 * « À traiter » : plus ancienne d'abord ; les autres onglets : plus récente d'abord.
 */
export async function lirePresentationsPage(
  onglet: OngletPresentations,
  requete: RequetePage,
  filtreDemande?: FiltrePresentations,
): Promise<PageCurseur<PresentationVue>> {
  const croissant = onglet === "a-traiter";
  const apres = croissant
    ? apresDateCroissante("recueAt", requete.apres)
    : apresDateDecroissante("recueAt", requete.apres);
  const filtre = filtreOnglet(onglet);
  const lues = await prisma.presentationEntreprise.findMany({
    where: apres
      ? {
          AND: [
            filtre,
            { OR: apres },
            ...(filtreDemande?.siren ? [{ siren: filtreDemande.siren }] : []),
          ],
        }
      : avecSiren(filtre, filtreDemande?.siren),
    orderBy: [{ recueAt: croissant ? "asc" : "desc" }, { id: "asc" }],
    take: requete.take,
    include: { apporteur: { select: { prenom: true, nom: true } } },
  });
  const secret = secretCurseurConsole();
  const page = construirePage(
    lues,
    requete,
    (l) => (croissant ? { cle: l.recueAt.getTime(), id: l.id } : cleDecroissante(l.recueAt, l.id)),
    secret,
  );
  return { ...page, lignes: await vuesPresentations(page.lignes) };
}

/** Compatibilité : la première page seulement. */
export async function lirePresentations(onglet: OngletPresentations): Promise<PresentationVue[]> {
  const { requete } = demanderPageConsole(undefined);
  return (await lirePresentationsPage(onglet, requete)).lignes;
}

async function vuesPresentations(lignes: LignePresentation[]): Promise<PresentationVue[]> {
  const rebonds = await idsPriseDeContactRebondie(
    lignes.filter((p) => p.statut === "reservee" && p.contactEnvoyeAt).map((p) => p.id),
  );
  const etabs = await lireEtablissements(lignes.map((p) => p.id));
  const coordonnees = await lireCoordonnees(lignes.map((p) => p.id));
  return lignes.map((p) => ({
    id: p.id,
    apporteurId: p.apporteurId,
    apporteur: nomComplet(p.apporteur.prenom, p.apporteur.nom),
    siren: p.siren,
    denomination: p.denomination,
    personneNom: decryptPii(p.personneNom) ?? "",
    personneFonction: p.personneFonction,
    personneEmail: decryptPii(p.personneEmail) ?? "",
    personneTelephone: decryptPii(p.personneTelephone),
    personnePrenom: coordonnees.get(p.id)?.prenom ?? null,
    personneNomFamille: coordonnees.get(p.id)?.nomFamille ?? null,
    adresse: coordonnees.get(p.id)?.adresse ?? null,
    adresseOrigine: coordonnees.get(p.id)?.origine ?? null,
    besoin: p.besoin,
    dateEchange: p.dateEchange,
    recueAt: p.recueAt,
    statut: p.statut,
    contactEnvoyeAt: p.contactEnvoyeAt,
    confirmeeAt: p.confirmeeAt,
    confirmationTacite: p.confirmationTacite,
    protegeeJusquAt: p.protegeeJusquAt,
    prolongeeAt: p.prolongeeAt,
    motifProlongation: p.motifProlongation,
    note: p.note,
    aTraiter: estATraiter(p),
    adresseACorriger: rebonds.has(p.id),
    etablissement: etabs.get(p.id) ?? { siret: null, entreprise: false, exclus: [] },
  }));
}

export async function compterParOnglet(
  filtreDemande?: FiltrePresentations,
): Promise<Record<OngletPresentations, number>> {
  const siren = filtreDemande?.siren;
  const [a, p, t] = await Promise.all([
    prisma.presentationEntreprise.count({ where: avecSiren(filtreOnglet("a-traiter"), siren) }),
    prisma.presentationEntreprise.count({ where: avecSiren(filtreOnglet("protegees"), siren) }),
    siren
      ? prisma.presentationEntreprise.count({ where: { siren } })
      : prisma.presentationEntreprise.count(),
  ]);
  return { "a-traiter": a, protegees: p, toutes: t };
}

/** Les apporteurs au contrat signé, pour la liste du formulaire. */
export async function lireApporteursSignes(): Promise<Array<{ id: string; nom: string }>> {
  const l = await prisma.apporteurReseau.findMany({
    where: { statut: "signe" },
    select: { id: true, prenom: true, nom: true },
  });
  return l
    .map((a) => ({ id: a.id, nom: nomComplet(a.prenom, a.nom) }))
    .sort((x, y) => x.nom.localeCompare(y.nom, "fr"));
}

// ── Les trois réponses ───────────────────────────────────────────────────

export type { ReponsePresentation } from "./reponse-presentation";
import type { ReponsePresentation } from "./reponse-presentation";
export const REPONSES: readonly ReponsePresentation[] = [
  "bien_recu",
  "deja_connue",
  "pas_disponible",
  "hors_champ",
  "sans_suite",
];

export async function apercuReponse(
  id: string,
  reponse: ReponsePresentation,
  o: OptionsReponse,
): Promise<{ ok: true; emails: ApercuRendu[] } | { ok: false; message: string }> {
  const d = await chargerDonneesEnvoi(id);
  if (!d) return { ok: false, message: "Présentation introuvable." };
  if (!estATraiter(d)) return { ok: false, message: "Cette présentation a déjà reçu une réponse." };
  if (reponse === "bien_recu") {
    const refus = await refusBienRecu(prisma, id, new Date());
    if (refus) return { ok: false, message: refus };
  }
  const emails = await Promise.all(construireEnvoisReponse(d, reponse, o).map((e) => apercu(e)));
  if (reponse !== "sans_suite") return { ok: true, emails };
  // « Modifier le texte » part du texte de « Sans suite », jamais du motif du gabarit.
  const texteDefaut = texteSansSuite(
    d.presentation.denomination,
    dateGabarit(d.presentation.recueAt),
  );
  return { ok: true, emails: emails.map((e) => ({ ...e, texteDefaut })) };
}

/**
 * « Pas disponible » écrit tout de suite à l'apporteur dont la déclaration tombe sur une entreprise déjà
 * prise en charge par la Société : la ligne naît écartée (`deja_connue`) et n'attend donc aucune réponse
 * à la main dans « À traiter ». Même e-mail que « Pas disponible » (motif neutre, jamais l'occupant),
 * même clé d'idempotence : jamais deux fois. Ne lève pas : la déclaration est déjà écrite.
 */
async function repondreEntrepriseDejaPrise(
  id: string,
  attente: "en_attente" | "file_complete",
): Promise<void> {
  try {
    const d = await chargerDonneesEnvoi(id);
    if (!d) return;
    const premier = construireEnvoisReponse(d, "pas_disponible", {
      civilite: "",
      nomFamille: "",
    })[0]!;
    await envoyer({
      ...premier,
      payload: { ...premier.payload, attente: ATTENTE_PAYLOAD[attente] },
    });
  } catch (err) {
    signalerErreurReseau("réponse « pas disponible » (entreprise déjà prise en charge)", err);
  }
}

// ── Actions manuelles ────────────────────────────────────────────────────

/** « L'entreprise a répondu » : confirmée à la date saisie ; protection de 6 mois depuis la DÉCLARATION (2.2). */
export async function confirmerPresentation(
  id: string,
  confirmeeAt: Date,
  maintenant: Date = new Date(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (
    Number.isNaN(confirmeeAt.getTime()) ||
    confirmeeAt.getTime() > maintenant.getTime() + 60_000
  ) {
    return { ok: false, message: "Date de réponse invalide." };
  }
  const p = await prisma.presentationEntreprise.findUnique({
    where: { id },
    select: { recueAt: true },
  });
  if (!p) return { ok: false, message: "Présentation introuvable." };
  const ligne = (await lireReservations([id])).get(id);
  if (suitLaRegleRendezVous(ligne))
    return {
      ok: false,
      message:
        "Cette présentation suit la règle par rendez-vous : elle se valide par un rendez-vous tenu ou une commande signée.",
    };
  if ((await lireRendezVousADecider([id])).has(id))
    return {
      ok: false,
      message:
        "Un rendez-vous réservé attend votre décision pour cette entreprise : validez-le ou écartez-le d'abord.",
    };
  if (confirmeeAt.getTime() < p.recueAt.getTime() - 86_400_000) {
    return { ok: false, message: "La réponse ne peut pas précéder la présentation." };
  }
  // Une réponse saisie au jour de la présentation (midi) ne la précède jamais.
  if (confirmeeAt.getTime() < p.recueAt.getTime()) confirmeeAt = p.recueAt;
  const r = await prisma.presentationEntreprise.updateMany({
    where: { id, statut: "reservee" },
    data: {
      statut: "confirmee",
      confirmeeAt,
      confirmationTacite: false,
      // Contrat 2.2 (art. 3.4) : six mois depuis la déclaration, pas depuis la confirmation.
      protegeeJusquAt: finDeProtection(p.recueAt),
    },
  });
  if (r.count !== 1)
    return { ok: false, message: "Seule une présentation en attente peut être confirmée." };
  // Art. 3.2 : l'attribution devient définitive « dès que la Société la confirme par écrit à
  // l'Apporteur » — cet e-mail EST cette confirmation écrite (relecture de a1, 08/10). Un échec
  // d'envoi ne défait pas la confirmation : il est signalé.
  await annoncerAttribution(id, "confirmee");
  return { ok: true };
}

/** « L'entreprise dit ne pas connaître l'apporteur » (art. 3.7). */
export async function dementirPresentation(
  id: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  // Verdict G1 : une réservation née de l'acceptation d'une offre vaut échange, elle ne peut pas être démentie.
  if (await presentationNeeDUneAcceptation(id)) return { ok: false, message: MESSAGE_VAUT_ECHANGE };
  const r = await prisma.presentationEntreprise.updateMany({
    where: { id, statut: { in: ["reservee", "confirmee"] } },
    data: { statut: "dementie" },
  });
  if (r.count !== 1) return { ok: false, message: "Cette présentation n'est plus en cours." };
  // Facultatif, éteint par défaut (APPORTEURS_EMAIL_REFUS) ; ne lève jamais.
  await annoncerRefus(id, "dementie");
  return { ok: true };
}

export async function noterPresentation(id: string, note: string): Promise<void> {
  await prisma.presentationEntreprise.update({
    where: { id },
    data: { note: note.trim().slice(0, 4000) || null },
  });
}
