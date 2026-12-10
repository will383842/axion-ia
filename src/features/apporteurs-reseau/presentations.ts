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
import { assurerCodeReservation } from "./code-reservation-base";
import { lienReservationActif } from "./interrupteur-lien-reservation";
import {
  avecRelanceSerialisation,
  ConflitSerialisationError,
  MESSAGE_CONFLIT_SERIALISATION,
  OPTIONS_SERIALIZABLE,
} from "./serialisation";

import { prisma } from "@/lib/prisma";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { normaliserTelephone } from "@/lib/telephone";
import type { StatutPresentation } from "../../../prisma/generated/client";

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
import {
  avecTexteLibre,
  envoyer,
  type EnvoiApporteur,
  type GabaritApporteur,
  type ResultatEnvoi,
} from "./envois";
import { idsPriseDeContactRebondie } from "./rebonds";
import {
  contactPosterieurAuTerme,
  jourParis,
  presentationOccupe,
  termeLePlusTardif,
  termePourNouveauContact,
  versReservationProvisoire,
} from "./regle-attribution";
import { ajouterMois, finDeProtection } from "./regles";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import {
  finReservation,
  optionsFenetre,
  regleDe,
  type FenetrePage,
  type RegleAttribution,
} from "./regle-attribution";
import {
  enregistrerReservation,
  lireIdsEnGrace,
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
import { avoirEuUneFinDOccupationDepuisLEcartement } from "./file-attente-rang-suivant";
import { ordreDeFile } from "./file-attente-regles";
import { MESSAGE_SOCIETE_PREMIERE } from "./validation-rendez-vous";
import { lireAutresOccupants, priseEnChargeSocieteOccupe, type DbSociete } from "./occupation";
import { lireFenetrePage, type DbFenetre } from "./fenetre-page";

// ── Signalements avant de répondre ───────────────────────────────────────

export type Signalement =
  | {
      type: "deja_presentee";
      apporteur: string;
      statut: "reservee" | "confirmee";
      jusquAu: Date | null;
    }
  | { type: "facture_recente"; nombre: number; posterieureA?: Date }
  | { type: "devis_recent"; nombre: number; posterieurA?: Date }
  | { type: "devis_signe_non_facture"; nombre: number };

/** Un devis signé est-il entièrement facturé ? (factures hors avoirs, brouillons et annulées) */
export function devisSigneNonFacture(d: {
  montantTotalHtCents: number;
  facturesHtCents: readonly number[];
}): boolean {
  const facture = d.facturesHtCents.reduce((s, x) => s + x, 0);
  return facture < d.montantTotalHtCents;
}

// `presentationOccupe` vit dans `regle-attribution.ts` (module pur, atteint par le worker) ; ré-exporté ici.
export { presentationOccupe };

const STATUTS_FACTURE_EMISE = ["emise", "partiellement_payee", "en_retard", "payee"] as const;

/** Ce que la console signale avant que Williams réponde. `saufId` : la présentation elle-même. */
export async function lireSignalements(
  siren: string,
  maintenant: Date,
  saufId?: string,
  /** Contrat 2.6 : l'établissement visé ; absent = toute l'entreprise (comportement d'avant). */
  etablissement: Etablissement = { siret: null, entreprise: false, exclus: [] },
  /** E9b : demande venue d'une page ; les devis et factures émis APRÈS cette date sont signalés inopposables. */
  fenetre?: { ouverteAt: Date },
): Promise<Signalement[]> {
  const out: Signalement[] = [];
  const enGrace = await lireIdsEnGrace(maintenant);
  const [presentations, tousClients] = await Promise.all([
    prisma.presentationEntreprise.findMany({
      where: {
        siren,
        // E1 : une réservation terminée sans validation occupe encore 30 jours.
        OR: [
          { statut: { in: ["reservee", "confirmee"] } },
          { statut: "terminee", id: { in: enGrace } },
        ],
        ...(saufId ? { id: { not: saufId } } : {}),
      },
      select: {
        id: true,
        statut: true,
        recueAt: true,
        protegeeJusquAt: true,
        apporteur: { select: { prenom: true, nom: true } },
      },
    }),
    prisma.client.findMany({ where: { siren }, select: { id: true, siret: true } }),
  ]);
  const etabs = await lireEtablissements(presentations.map((p) => p.id));
  // Art. 3.3 (2.6) : l'antériorité se juge par établissement. Une fiche client SANS SIRET compte
  // (on ne sait pas quel établissement elle désigne) : l'indication reste prudente.
  const clients =
    etablissement.siret && !etablissement.entreprise
      ? tousClients.filter((c) => !c.siret || c.siret.replace(/\s+/g, "") === etablissement.siret)
      : tousClients;
  const lignesGrace = await lireReservations(
    presentations.filter((p) => p.statut === "terminee").map((p) => p.id),
  );
  for (const p of presentations) {
    const enFenetre = p.statut === "terminee";
    if (
      !presentationOccupe(
        p,
        maintenant,
        enFenetre ? versReservationProvisoire(p.recueAt, lignesGrace.get(p.id)) : undefined,
      )
    )
      continue;
    if (!memePerimetre(etablissement, etabs.get(p.id)!)) continue;
    out.push({
      type: "deja_presentee",
      apporteur: nomComplet(p.apporteur.prenom, p.apporteur.nom),
      statut: enFenetre ? "reservee" : (p.statut as "reservee" | "confirmee"),
      jusquAu: p.protegeeJusquAt,
    });
  }
  const clientId = { in: clients.map((c) => c.id) };
  if (clients.length === 0) return out;
  const ouverteAt = fenetre?.ouverteAt;
  const [factures, devisRecents, facturesPosterieures, devisPosterieurs, devisSignes] =
    await Promise.all([
      prisma.factureFormation.count({
        where: {
          clientId,
          avoirDeId: null,
          statut: { in: [...STATUTS_FACTURE_EMISE] },
          emiseAt: { gte: ajouterMois(maintenant, -24) },
        },
      }),
      prisma.devis.count({
        where: {
          clientId,
          statut: { not: "brouillon" },
          OR: [
            { sentAt: { gte: ajouterMois(maintenant, -6) } },
            { sentAt: null, createdAt: { gte: ajouterMois(maintenant, -6) } },
          ],
        },
      }),
      ouverteAt
        ? prisma.factureFormation.count({
            where: {
              clientId,
              avoirDeId: null,
              statut: { in: [...STATUTS_FACTURE_EMISE] },
              emiseAt: { gt: ouverteAt },
            },
          })
        : Promise.resolve(0),
      ouverteAt
        ? prisma.devis.count({
            where: {
              clientId,
              statut: { not: "brouillon" },
              OR: [{ sentAt: { gt: ouverteAt } }, { sentAt: null, createdAt: { gt: ouverteAt } }],
            },
          })
        : Promise.resolve(0),
      prisma.devis.findMany({
        where: { clientId, acceptedAt: { not: null } },
        select: {
          montantTotalHtCents: true,
          facturesFormation: {
            where: { avoirDeId: null, statut: { notIn: ["brouillon", "annulee"] } },
            select: { montantHtCents: true },
          },
        },
      }),
    ]);
  // E9b : les émis après la transmission restent AFFICHÉS, mais à part et marqués inopposables.
  const facturesAvant = Math.max(0, factures - facturesPosterieures);
  const devisAvant = Math.max(0, devisRecents - devisPosterieurs);
  if (facturesAvant > 0) out.push({ type: "facture_recente", nombre: facturesAvant });
  if (devisAvant > 0) out.push({ type: "devis_recent", nombre: devisAvant });
  if (ouverteAt && facturesPosterieures > 0)
    out.push({ type: "facture_recente", nombre: facturesPosterieures, posterieureA: ouverteAt });
  if (ouverteAt && devisPosterieurs > 0)
    out.push({ type: "devis_recent", nombre: devisPosterieurs, posterieurA: ouverteAt });
  const nonFactures = devisSignes.filter((d) =>
    devisSigneNonFacture({
      montantTotalHtCents: d.montantTotalHtCents,
      facturesHtCents: d.facturesFormation.map((f) => f.montantHtCents),
    }),
  ).length;
  if (nonFactures > 0) out.push({ type: "devis_signe_non_facture", nombre: nonFactures });
  return out;
}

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

export function libelleSignalement(s: Signalement): string {
  switch (s.type) {
    case "deja_presentee":
      return s.statut === "reservee"
        ? `Déjà présentée par ${s.apporteur} (en attente de réponse)`
        : `Déjà présentée par ${s.apporteur}, protégée${s.jusquAu ? ` jusqu'au ${dateCourte(s.jusquAu)}` : ""}`;
    case "facture_recente":
      return `Déjà cliente : ${s.nombre} facture(s) ces 24 derniers mois${suffixePosterieur(s.posterieureA)}`;
    case "devis_recent":
      return `${s.nombre} devis émis ces 6 derniers mois${suffixePosterieur(s.posterieurA)}`;
    case "devis_signe_non_facture":
      return `${s.nombre} devis signé(s) pas encore entièrement facturé(s)`;
  }
}

// ── Formats ──────────────────────────────────────────────────────────────

export function nomComplet(prenomChiffre: string, nomChiffre: string): string {
  return [decryptPii(prenomChiffre), decryptPii(nomChiffre)].filter(Boolean).join(" ").trim();
}

export function dateCourte(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

/** « 24 janvier 2027 », heure de Paris (fin de réservation de l'accusé « rendez-vous »). */
export function dateLongue(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

/** « lundi 5 octobre », en heure de Paris (format attendu par les gabarits). */
export function dateGabarit(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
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
  "doublon" | "date_nouveau_contact" | "apres_terme" | "coordonnees_apporteur";

export const MESSAGE_DOUBLON_CONSOLE =
  "Cet apporteur a déjà présenté cette entreprise : elle est encore en cours.";
export const MESSAGE_DATE_NOUVEAU_CONTACT = "Indiquez la date du nouveau contact.";
export const MESSAGE_COORDONNEES_APPORTEUR =
  "Indiquez les coordonnées de la personne de l'entreprise.";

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
  const miens = hashEmailForLookup(s.personneEmail);
  if (miens && apporteur.emailHash && miens === apporteur.emailHash) return true;
  const tel = (v: string | null | undefined) => {
    const t = (v ?? "").trim();
    return t ? normaliserTelephone(t) : "";
  };
  const sienT = tel(decryptPii(apporteur.telephone));
  return !!sienT && sienT === tel(s.personneTelephone);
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
  maintenant: Date = new Date(),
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
  | { ok: false; message: string; etatRegistre?: EtatRegistre; refus?: MotifRefusApporteur }
> {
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
    select: { statut: true, signatureApporteur: true, emailHash: true, telephone: true },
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
    return { ok: false, message: MESSAGE_COORDONNEES_APPORTEUR, refus: "coordonnees_apporteur" };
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
  );
  const cree = await avecRelanceSerialisation(() =>
    prisma.$transaction(async (tx) => {
      // Même verrou advisory par SIREN que `prendreEnCharge` : il sérialise les écrivains (une prise en
      // charge de la Société et une saisie d'apporteur sur le même SIREN passent l'une après l'autre).
      // La détection du conflit lecture/écriture vient de Serializable des deux côtés (l'instantané est
      // pris à la première requête, avant l'attente du verrou) ; P2034 est rejoué. Art. 3.5 : une prise
      // en charge de la Société ne refuse plus la saisie, la file d'attente la prend.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${siren}`}))`;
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
        suitRegleRendezVous: regle === "rendez_vous",
        maintenant,
      });
      if (refus) return { refus: refus.refus, motif: refus.motif };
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
      if (regle === "rendez_vous") await enregistrerReservation(c.id, finReservation(recueAt), tx);
      return c;
    }, OPTIONS_SERIALIZABLE),
  ).catch((e: unknown) => {
    if (e instanceof ConflitSerialisationError) return "conflit" as const;
    throw e;
  });
  if (cree === "conflit") return { ok: false, message: MESSAGE_CONFLIT_SERIALISATION };
  if ("motif" in cree) {
    const r = cree as unknown as { refus: string; motif: MotifRefusApporteur };
    return { ok: false, message: r.refus, refus: r.motif };
  }
  // Ne lève jamais : la présentation est déjà écrite.
  await enregistrerConstat(cree.id, constat, maintenant);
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

export async function lirePresentations(onglet: OngletPresentations): Promise<PresentationVue[]> {
  const lignes = await prisma.presentationEntreprise.findMany({
    where: filtreOnglet(onglet),
    orderBy: { recueAt: onglet === "a-traiter" ? "asc" : "desc" },
    take: 300,
    include: { apporteur: { select: { prenom: true, nom: true } } },
  });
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

export async function compterParOnglet(): Promise<Record<OngletPresentations, number>> {
  const [a, p, t] = await Promise.all([
    prisma.presentationEntreprise.count({ where: filtreOnglet("a-traiter") }),
    prisma.presentationEntreprise.count({ where: filtreOnglet("protegees") }),
    prisma.presentationEntreprise.count(),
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

export type ReponsePresentation = "bien_recu" | "deja_connue" | "pas_disponible" | "hors_champ";
export const REPONSES: readonly ReponsePresentation[] = [
  "bien_recu",
  "deja_connue",
  "pas_disponible",
  "hors_champ",
];

export const MESSAGE_DEJA_ATTRIBUEE =
  "Cette entreprise est déjà attribuée à un autre apporteur : aucune seconde prise de contact ne part. Répondez « Pas disponible » à cet apporteur.";

/**
 * Cette entreprise est-elle déjà attribuée à UN AUTRE apporteur ? Oui si, pour le même SIREN,
 * une autre présentation a déjà reçu « Bien reçu » (prise de contact partie) et court encore
 * (réservée ou confirmée). Une seconde prise de contact nommerait un autre apporteur.
 */
export function dejaAttribueeAUnAutre(
  autres: ReadonlyArray<{
    apporteurId: string;
    statut: StatutPresentation;
    contactEnvoyeAt: Date | null;
  }>,
  apporteurId: string,
): boolean {
  return autres.some(
    (a) =>
      a.apporteurId !== apporteurId &&
      a.contactEnvoyeAt !== null &&
      (a.statut === "reservee" || a.statut === "confirmee"),
  );
}

export const MESSAGE_EN_REPOS =
  "Cette entreprise est encore dans ses 30 jours de repos après la réservation d'un autre apporteur : elle n'est pas disponible. Répondez « Pas disponible » à cet apporteur.";

/** Console seulement : la Société occupe l'entreprise, jamais montré à l'apporteur. */
export const MESSAGE_PRISE_EN_CHARGE_SOCIETE =
  "Cette entreprise est prise en charge par la Société : elle n'est pas disponible. Répondez « Pas disponible » à cet apporteur.";

/** Console seulement : ce message n'est jamais montré à l'apporteur. */
export const MESSAGE_FENETRE_PREMIER_RANG =
  "Un apporteur en attente au premier rang dispose encore de son délai de quinze jours (art. 3.5) : répondez « Pas disponible ».";

export const MESSAGE_DECLARATION_PLUS_ANCIENNE =
  "Une déclaration plus ancienne existe encore pour ce SIREN, déposée par un autre apporteur : elle passe en premier (contrat art. 3.5). Traitez d'abord la plus ancienne ; cette entreprise ne peut pas être contactée sur celle-ci tant que l'autre court.";

/**
 * Une déclaration PLUS ANCIENNE (`recueAt`) du même SIREN, d'un autre apporteur, occupe-t-elle
 * encore le SIREN ? Si oui, « Bien reçu » sur la plus récente est refusé (art. 3.5 : la
 * déclaration la plus ancienne est prioritaire). Pur.
 */
export function existeDeclarationPlusAncienne(
  autres: ReadonlyArray<{
    apporteurId: string;
    statut: StatutPresentation;
    protegeeJusquAt?: Date | null;
    recueAt?: Date | null;
    /** Règle par rendez-vous : la réservation de la déclaration, si elle en a une. */
    reservation?: { reserveeJusquAt: Date; rendezVousPrisAt?: Date | null } | null;
  }>,
  moi: { apporteurId: string; recueAt: Date },
  maintenant: Date,
): boolean {
  return autres.some(
    (a) =>
      a.apporteurId !== moi.apporteurId &&
      !!a.recueAt &&
      a.recueAt.getTime() < moi.recueAt.getTime() &&
      presentationOccupe(
        { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt ?? null },
        maintenant,
        a.reservation && a.recueAt ? versReservationProvisoire(a.recueAt, a.reservation) : null,
      ),
  );
}

interface LigneFileAttente {
  id: string;
  siren: string;
  siret: string | null;
  cleFile: string;
  recueAt: Date;
  statut: string;
  clotureeAt?: Date | null;
}

/** La ligne de file vise-t-elle le périmètre de la déclaration répondue ? */
function ligneRecoupePerimetre(l: LigneFileAttente, p: Etablissement): boolean {
  if (p.siret === null || p.entreprise) return true;
  return l.siret === null || l.siret === p.siret;
}

/**
 * Un AUTRE apporteur a-t-il, sur ce périmètre, une déclaration en attente qui serait informée
 * MAINTENANT ? Entre la libération et le passage quotidien (jusqu'à vingt-quatre heures), cette
 * ligne n'est pas encore `informee` : sans ce contrôle, un « Bien reçu » d'un tiers passerait
 * devant le premier rang, qui ne serait jamais prévenu.
 */
async function premierRangEnAttenteQuiSeraitInforme(
  db: Pick<typeof prisma, "presentationEntreprise" | "declarationEnAttente">,
  p: { siren: string; apporteurId: string },
  perimetre: Etablissement,
): Promise<boolean> {
  const file = db.declarationEnAttente as typeof db.declarationEnAttente | undefined;
  // Table absente (fenêtre app/worker) : aucune file, aucun blocage.
  if (!file) return false;
  let lignes: LigneFileAttente[];
  try {
    lignes = (await file.findMany({
      where: {
        siren: p.siren,
        statut: "en_attente",
        apporteurId: { not: p.apporteurId },
      },
      orderBy: [{ recueAt: "asc" }, { id: "asc" }],
      take: 50,
    })) as LigneFileAttente[];
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
  const premier = ordreDeFile(lignes.filter((l) => ligneRecoupePerimetre(l, perimetre)))[0];
  if (!premier) return false;
  try {
    return await avoirEuUneFinDOccupationDepuisLEcartement(db, premier);
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}

/**
 * Le refus éventuel de « Bien reçu » (message), ou `null`. Lu dans `db` : appelé DANS la
 * transaction qui prend la ligne, pour que deux clics simultanés (sur deux apporteurs du même
 * SIREN) ne passent pas tous les deux.
 */
async function refusBienRecu(
  db: Pick<typeof prisma, "presentationEntreprise" | "declarationEnAttente">,
  presentationId: string,
  maintenant: Date,
): Promise<string | null> {
  const p = await db.presentationEntreprise.findUnique({
    where: { id: presentationId },
    select: { siren: true, apporteurId: true, recueAt: true },
  });
  if (!p) return null;
  const { autres, reservations } = await lireAutresOccupants(db, {
    siren: p.siren,
    presentationId,
    saufApporteurId: p.apporteurId,
  });
  if (dejaAttribueeAUnAutre(autres, p.apporteurId)) return MESSAGE_DEJA_ATTRIBUEE;
  // G (art. 3.5) : une prise en charge VIVANTE de la Société occupe le périmètre ; « Bien reçu »
  // laisserait l'apporteur et la Société sur la même entreprise.
  const perimetre = (await lireEtablissements([presentationId])).get(presentationId)!;
  // E9b : ce que la Société a enregistré après la transmission de la demande n'est pas opposable.
  const fenetre = await lireFenetrePage(presentationId, db as unknown as DbFenetre);
  const optionsPage = optionsFenetre(fenetre, p.recueAt);
  // Le verrou advisory par SIREN est pris par l'appelant, en toute première requête de la
  // transaction (`appliquerReponse`) : pris ici, après une lecture, il serait posé sur un snapshot figé.
  if (
    await priseEnChargeSocieteOccupe(
      { siren: p.siren, siret: perimetre.siret, entreprise: perimetre.entreprise },
      maintenant,
      db as unknown as DbSociete,
      optionsPage,
    )
  )
    return MESSAGE_PRISE_EN_CHARGE_SOCIETE;
  // Défense en profondeur : la Société tenait-elle l'entreprise À LA RÉCEPTION de la déclaration ?
  // (créée avant ce correctif, ou par un chemin qui ne passe pas par `creerPresentation`).
  if (
    await priseEnChargeSocieteOccupe(
      { siren: p.siren, siret: perimetre.siret, entreprise: perimetre.entreprise },
      p.recueAt,
      db as unknown as DbSociete,
      optionsPage,
    )
  )
    return MESSAGE_SOCIETE_PREMIERE;
  // Contrat 2.8 (art. 3.2 / 3.5) : une présentation `terminee` encore dans ses 30 jours de repos
  // occupe toujours l'entreprise (même garde que la saisie : `presentationOccupe`).
  const terminees = autres.filter((a) => a.statut === "terminee");
  if (
    terminees.some((a) =>
      presentationOccupe(
        { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt ?? null },
        maintenant,
        versReservationProvisoire(a.recueAt ?? p.recueAt, reservations.get(a.id)),
      ),
    )
  )
    return MESSAGE_EN_REPOS;
  if (
    existeDeclarationPlusAncienne(
      autres,
      { apporteurId: p.apporteurId, recueAt: p.recueAt },
      maintenant,
    )
  )
    return MESSAGE_DECLARATION_PLUS_ANCIENNE;
  // Art. 3.5 : le premier rang de la file d'attente d'une AUTRE déclaration dispose encore de ses 15 jours.
  if (
    await fenetreOuverteParUnAutre(
      { siren: p.siren, apporteurId: p.apporteurId },
      perimetre,
      maintenant,
    )
  )
    return MESSAGE_FENETRE_PREMIER_RANG;
  // Art. 3.5 : le premier rang est prévenu dès la libération ; entre cette libération et le
  // passage quotidien, sa ligne est encore `en_attente` mais lui revient de droit.
  if (
    await premierRangEnAttenteQuiSeraitInforme(
      db,
      { siren: p.siren, apporteurId: p.apporteurId },
      perimetre,
    )
  )
    return MESSAGE_FENETRE_PREMIER_RANG;
  return null;
}

export type Civilite = "" | "Monsieur" | "Madame";

export interface OptionsReponse {
  /** Prise de contact de l'entreprise : « Bonjour Madame Durand » (vide → prénom). */
  civilite: Civilite;
  nomFamille: string;
  /** Textes réécrits par Will, par gabarit (déjà validés). Absent = texte par défaut. */
  textes?: Partial<Record<GabaritApporteur, string>>;
}

interface DonneesEnvoi {
  presentation: {
    id: string;
    denomination: string;
    recueAt: Date;
    personneNom: string;
    personneEmail: string;
  };
  apporteur: { id: string; prenom: string; nom: string; email: string };
  /**
   * La règle de l'apporteur (`regleDe`, calculée au chargement). Absent ou `null` : la règle en
   * vigueur (contrat 2.6, « 30 jours »), textes INCHANGÉS.
   */
  regle?: RegleAttribution;
}

const MOTIF_PAR_REPONSE = {
  deja_connue: "deja-connue",
  pas_disponible: "pas-disponible",
  hors_champ: "hors-champ",
} as const;

/** Les e-mails d'une réponse, dans l'ordre d'envoi. Pur. */
export function construireEnvoisReponse(
  d: DonneesEnvoi,
  reponse: ReponsePresentation,
  o: OptionsReponse,
): EnvoiApporteur[] {
  const nomApporteur = `${d.apporteur.prenom} ${d.apporteur.nom}`.trim();
  const commun = {
    entityType: "PresentationEntreprise" as const,
    entityId: d.presentation.id,
  };
  const versApporteur = {
    destinataire: d.apporteur.email,
    ...commun,
  };
  const datePresentation = dateGabarit(d.presentation.recueAt);
  if (reponse === "bien_recu") {
    return [
      {
        gabarit: "entreprise-prise-de-contact-apporteur",
        destinataire: d.presentation.personneEmail,
        payload: avecTexteLibre(
          {
            ...(o.civilite && o.nomFamille.trim()
              ? { civilite: o.civilite, nomFamille: o.nomFamille.trim() }
              : {}),
            contactName: d.presentation.personneNom,
            nomApporteur,
            entreprise: d.presentation.denomination,
          },
          o.textes?.["entreprise-prise-de-contact-apporteur"],
        ),
        ...commun,
        jobId: `entreprise-contact-apporteur-${d.presentation.id}`,
      },
      d.regle === "rendez_vous"
        ? {
            // Validation par rendez-vous (contrat ≥ 2.8, interrupteur allumé) : l'accusé « 60 jours ».
            // Pas de texte réécrit : le gabarit n'en porte pas (lot 7a, relu par le dirigeant).
            gabarit: "apporteur-presentation-recue-rendez-vous",
            payload: {
              contactName: nomApporteur,
              entreprise: d.presentation.denomination,
              // `finReservation` est déjà la fin du 60e jour (jour 1 = la saisie, minuit Paris, N1).
              dateFinReservation: dateLongue(finReservation(d.presentation.recueAt)),
            },
            ...versApporteur,
            jobId: `apporteur-presentation-recue-${d.presentation.id}`,
          }
        : {
            gabarit: "apporteur-presentation-recue",
            payload: avecTexteLibre(
              {
                contactName: nomApporteur,
                entreprise: d.presentation.denomination,
                datePresentation,
                personnePresentee: d.presentation.personneNom,
              },
              o.textes?.["apporteur-presentation-recue"],
            ),
            ...versApporteur,
            jobId: `apporteur-presentation-recue-${d.presentation.id}`,
          },
    ];
  }
  return [
    {
      gabarit: "apporteur-presentation-refusee",
      payload: avecTexteLibre(
        {
          contactName: nomApporteur,
          entreprise: d.presentation.denomination,
          datePresentation,
          motif: MOTIF_PAR_REPONSE[reponse],
        },
        o.textes?.["apporteur-presentation-refusee"],
      ),
      ...versApporteur,
      jobId: `apporteur-presentation-refusee-${d.presentation.id}`,
    },
  ];
}

async function chargerDonneesEnvoi(id: string): Promise<
  | (DonneesEnvoi & {
      statut: StatutPresentation;
      contactEnvoyeAt: Date | null;
      siren: string;
    })
  | null
> {
  const p = await prisma.presentationEntreprise.findUnique({
    where: { id },
    include: {
      apporteur: {
        select: { id: true, prenom: true, nom: true, email: true, signatureApporteur: true },
      },
    },
  });
  if (!p) return null;
  // L'accusé suit la règle de CETTE présentation : une ligne de réservation « rendez_vous »
  // (déclaration après l'effet de l'avenant, ou présentation basculée) vaut pour un apporteur
  // dont la signature seule est 2.6. Sans ligne : la règle de l'apporteur, inchangée.
  const reservations = await lireReservations([p.id]);
  const regle: RegleAttribution = suitLaRegleRendezVous(reservations.get(p.id))
    ? "rendez_vous"
    : regleDe(p.apporteur.signatureApporteur, validationParRendezVousActive());
  return {
    statut: p.statut,
    contactEnvoyeAt: p.contactEnvoyeAt,
    siren: p.siren,
    presentation: {
      id: p.id,
      denomination: p.denomination,
      recueAt: p.recueAt,
      personneNom: decryptPii(p.personneNom) ?? "",
      personneEmail: decryptPii(p.personneEmail) ?? "",
    },
    apporteur: {
      id: p.apporteur.id,
      prenom: decryptPii(p.apporteur.prenom) ?? "",
      nom: decryptPii(p.apporteur.nom) ?? "",
      email: decryptPii(p.apporteur.email) ?? "",
    },
    regle,
  };
}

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
  return { ok: true, emails };
}

const ATTENTE_PAYLOAD = { en_attente: "conservee", file_complete: "file_complete" } as const;

const PARTI: ReadonlySet<ResultatEnvoi> = new Set(["envoye", "en-validation"]);

export async function appliquerReponse(
  id: string,
  reponse: ReponsePresentation,
  o: OptionsReponse,
  maintenant: Date = new Date(),
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const d = await chargerDonneesEnvoi(id);
  if (!d) return { ok: false, message: "Présentation introuvable." };
  if (!d.presentation.personneEmail && reponse === "bien_recu") {
    return { ok: false, message: "La personne présentée n'a pas d'adresse e-mail lisible." };
  }
  const envois = construireEnvoisReponse(d, reponse, o);
  // 🔑 La ligne est « prise » AVANT tout envoi, par une écriture conditionnelle :
  // deux clics (ou deux onglets) ne répondent jamais deux fois.
  const prendre = (db: Pick<typeof prisma, "presentationEntreprise">) =>
    db.presentationEntreprise.updateMany({
      where: { id, statut: "reservee", contactEnvoyeAt: null },
      data:
        reponse === "bien_recu"
          ? { contactEnvoyeAt: maintenant }
          : {
              // « Pas disponible » : la présentation est refusée (déjà attribuée ou connue).
              statut: reponse === "hors_champ" ? "hors_champ" : "deja_connue",
            },
    });
  let prise: { count: number };
  // Art. 3.5 : « Pas disponible » conserve la déclaration en attente (2 au plus par entreprise).
  let attente: "en_attente" | "file_complete" | null = null;
  if (reponse === "bien_recu" || reponse === "pas_disponible") {
    // « Bien reçu » : vérification (déjà attribuée / déclaration plus ancienne) ET prise de la ligne dans une
    // même transaction sérialisable : deux « Bien reçu » simultanés sur un même SIREN ne passent
    // pas tous les deux (l'un échoue et rend la main).
    // « Pas disponible » : la prise de la ligne ET la mise en attente, dans la même transaction : deux
    // réponses simultanées sur une même entreprise n'excèdent jamais deux déclarations en attente.
    try {
      const r = await prisma.$transaction(
        async (tx) => {
          if (reponse === "pas_disponible") {
            const p = await prendre(tx);
            if (p.count === 1) attente = await mettreEnAttente(tx, id, maintenant);
            return { prise: p } as const;
          }
          // Même verrou advisory par SIREN que `prendreEnCharge` et la saisie : il SÉRIALISE les
          // écrivains, rien de plus. En Serializable l'instantané est pris à la première requête,
          // avant l'attente du verrou : la détection du conflit lecture/écriture avec une prise en
          // charge créée pendant l'attente vient de Serializable des DEUX côtés (`prendreEnCharge`
          // et la saisie le sont aussi) ; le perdant reçoit P2034 (message de réessai ci-dessous).
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${d.siren}`}))`;
          const refus = await refusBienRecu(tx, id, maintenant);
          if (refus) return { refus } as const;
          return { prise: await prendre(tx) } as const;
        },
        { isolationLevel: "Serializable", timeout: 15_000 },
      );
      if ("refus" in r) return { ok: false, message: r.refus };
      prise = r.prise;
    } catch (err) {
      if ((err as { code?: unknown } | null)?.code === "P2034")
        return {
          ok: false,
          message: "Une autre réponse est en cours sur ce SIREN : réessayez dans un instant.",
        };
      throw err;
    }
  } else {
    prise = await prendre(prisma);
  }
  if (prise.count !== 1)
    return { ok: false, message: "Cette présentation a déjà reçu une réponse." };

  if (reponse === "bien_recu") {
    const [versEntreprise, versApporteur] = envois as [EnvoiApporteur, EnvoiApporteur];
    const r1 = await envoyer(versEntreprise);
    if (!PARTI.has(r1)) {
      // Sans prise de contact, le délai de 30 jours ne court pas : on rend la main.
      await prisma.presentationEntreprise.update({
        where: { id },
        data: { contactEnvoyeAt: null },
      });
      return {
        ok: false,
        message: `Le message à l'entreprise n'est pas parti (${r1}). Réessayez plus tard.`,
      };
    }
    const r2 = await envoyer(versApporteur);
    return {
      ok: true,
      message: PARTI.has(r2)
        ? "Entreprise contactée, apporteur prévenu."
        : `Entreprise contactée, mais l'accusé à l'apporteur n'est pas parti (${r2}).`,
    };
  }
  // Champ FACULTATIF de la charge : un worker plus ancien l'ignore.
  const premier = envois[0]!;
  const r = await envoyer(
    attente
      ? { ...premier, payload: { ...premier.payload, attente: ATTENTE_PAYLOAD[attente] } }
      : premier,
  );
  return {
    ok: true,
    message: PARTI.has(r)
      ? "Réponse envoyée à l'apporteur."
      : `Statut enregistré, mais l'e-mail n'est pas parti (${r}).`,
  };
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
