// E-mails — le RÉSEAU D'APPORTEURS EN DÉMARRAGE MANUEL (2026-10-05).
//
// Tant que l'espace apporteur (Axion Partners) n'est pas ouvert, Will gère les
// apporteurs signés depuis la console : les présentations arrivent par le formulaire
// « Déclarer une entreprise » du lien personnel (contrat 2.2, art. 3.2), et la console
// envoie les réponses. Quatre messages, un seul fichier :
//   · `apporteur-contrat-signe`        — le contrat est signé : comment nous présenter une entreprise ;
//   · `apporteur-presentation-recue`   — « bien reçu, elle vous est réservée » ;
//   · `apporteur-presentation-refusee` — déjà connue / pas disponible / hors champ ;
//   · `entreprise-confirmation-apporteur` — à la PERSONNE PRÉSENTÉE : confirmez-vous
//     avoir échangé avec l'apporteur ? (contrat, art. 3.2 et 3.7).
//
// Ils ne partent JAMAIS seuls : Will clique, relit l'aperçu (ce rendu exact),
// puis confirme — comme les issues de l'échange (`apporteur-issue-echange`).
//
// Même châssis que l'e-mail « Bienvenue » de l'issue retenue : famille B,
// sans rangée sociale, vouvoiement, signature du fondateur (§6.1, sans téléphone).
//
// ── Vocabulaire (anti-requalification) ────────────────────────────────────
// « présenter », « mettre en relation », « apporteur indépendant », « commission ».
// JAMAIS « mission », « objectif », « prospecter pour nous », « suivi du client » :
// l'apporteur n'a aucune obligation d'activité ni de suivi (contrat, art. 1.1 et 2.2).
//
// ── Ce que l'apporteur ne doit JAMAIS apprendre ───────────────────────────
// Qui occupe une entreprise « pas disponible » (contrat, art. 3.5). Le motif dit
// la catégorie, jamais l'occupant.

import { phrasePiecesJointes } from "./_annexes-jointes";
import { Text } from "@react-email/components";
import { Fragment, type ReactElement } from "react";

import { EmailLayout, emailStyles } from "./_layout";
import { assemblerParagraphes, listeTexte } from "../texte-par-defaut";
import { paragraphesLibres } from "./texte-libre-reseau";
import {
  DUREE_DU_CONTRAT,
  lireDepart,
  type DepartSixMois,
} from "@/features/apporteurs-reseau/depart-six-mois";
import { objetLibreOuNull, remplirModele, type ValeursModele } from "./objet-libre-reseau";
import { ligneAPreparer } from "./_bareme-apporteur";
import { PARRAINAGE_BPS, PARRAINAGE_MOIS } from "@/features/apporteurs-reseau/regles";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { FENETRE_ATTRIBUTION_APPORTEUR_MOIS } from "@/lib/commercial-application/kit-apporteur";
import { IDENTITE_LEGALE, adresseSiegeSansComplement } from "@/lib/identite-legale-ssot";
import { SITE_URL as SITE_URL_BRUT } from "@/lib/site-url";
import type { Locale } from "../../../../prisma/generated/client";

/** Délai de la confirmation réputée acquise (contrat, art. 3.2 — CONFIRMATION_TACITE_JOURS). */
export const CONFIRMATION_TACITE_JOURS = 30;
/** Délai de réponse à une contestation (contrat, art. 3.3 : « dans les trente jours »). */
const REPONSE_CONTESTATION_JOURS = 30;

// Le filet anti-localhost de `site-url.ts` : jamais un lien localhost dans un e-mail de prod.
const SITE_URL = SITE_URL_BRUT.replace(/\/+$/, "");
// Le champ `code_reservation` n'existe pas encore au schéma Prisma : le bouton garde le lien du
// Diagnostic IA (`rdv=diagnostic`) ; le lien de déclaration `/rdv/<code>` viendra avec ce champ.
const LIEN_RENDEZ_VOUS = `${SITE_URL}/fr/appel?rdv=diagnostic&depuis=email-apporteur`;
// Analyse du 09/10 (point 19) : l'e-mail au prospect renvoie à SA section, pas à celle des candidats.
const LIEN_POLITIQUE = `${SITE_URL}/fr/politique-confidentialite#personnes-presentees-par-un-apporteur`;

const PCT_PARRAINAGE = PARRAINAGE_BPS / 100;

export type MotifRefus = "deja-connue" | "pas-disponible" | "hors-champ";

interface Payload {
  /** La pièce redemandée est le RIB : le bouton mène à « Mon compte bancaire ». */
  compteBancaire?: unknown;
  /** « Contrat signé », « Commande signée » : le contrat promet le 10 du mois suivant. Facultatif. */
  auDix?: boolean;
  /** « Contrat signé » : `true` seulement si la règle par rendez-vous s'applique (`regleDe`). Absent : ancien texte. */
  regleRendezVous?: boolean;
  /** « Contrat signé » : point de départ des 6 mois (`DepartSixMois`). Absent : « selon votre contrat ». */
  departSixMois?: string;
  /** « Non commissionné » : article du contrat de la personne. Absent : « annexe 1 ». */
  articleContrat?: string;
  /** « Contrat signé » : `true` seulement si la fonction « page équipe » est allumée (phrase vers l'espace). */
  pageEquipeProposee?: boolean;
  /** Manquement (art. 4.5 bis) : les faits, tels que saisis dans la console. */
  faits?: string;
  /** Manquement : avis au PARRAIN dont la part est retirée (sans les faits). */
  parrain?: boolean;
  /** Manquement : envoi de l'avoir de neutralisation seul (rattrapage de sa pièce). */
  avoirSeul?: boolean;
  /** Suspension d'une commission (art. 4.2 bis) : « suspendue » puis « levee ». */
  etat?: string;
  /** Lien du dossier et rappels : annexes réellement jointes (facultatif, ignoré s'il est absent). */
  annexesJointes?: string[];
  /**
   * Challenge du mois (facultatif) : lu en base au moment de l'envoi. Titre, période et règlement
   * publiés. Absent, incomplet, ou refusé par le filtre des formules de pression : aucun bloc —
   * l'e-mail ne porte jamais d'objectif imposé, de classement ni de pression.
   */
  challengeDuMois?: {
    titre?: string;
    periode?: string;
    reglement?: string;
    /** « Premiers pas » ouvert (facultatif) : ignoré d'un gabarit plus ancien. Aucun montant. */
    premiersPas?: { titre: string; dureeJours: number } | null;
  };
  /** Nom de l'apporteur (ou de la personne présentée) : seul le premier mot est dit, sauf `civilite`. */
  contactName?: string;
  /** Entreprise présentée, telle que saisie. */
  entreprise?: string;
  /** « lundi 5 octobre », déjà formaté en heure de Paris. */
  datePresentation?: string;
  /** Personne présentée : « Claire Durand ». */
  personnePresentee?: string;
  /** Refus seulement. */
  motif?: MotifRefus;
  /** Refus « pas-disponible » seulement (art. 3.5) : facultatif, un gabarit plus ancien l'ignore. */
  attente?: "conservee" | "file_complete";
  /** Refus « Sans suite » seulement : personne au registre d'opposition. Facultatif, ignoré d'un gabarit plus ancien. */
  opposition?: boolean;
  /** A1.7 : motif de la constatation « produit non commissionné ». */
  motifNonCommissionne?: string;
  /** Lien du dossier seulement : 1 = rappel J+3, 2 = rappel J+7 (absent = premier envoi). */
  rappel?: number;
  /** Lien du dossier, rappel 2 : « JJ/MM » de fin de validité (30 jours). Ignoré s'il n'a pas cette forme. */
  lienValableJusquAu?: string;
  /** Lien du dossier : `true` quand la personne l'a redemandé (lien expiré). */
  nouveauLien?: boolean;
  /** Confirmation seulement : « Monsieur » / « Madame », et le nom de famille. */
  civilite?: string;
  nomFamille?: string;
  /** Confirmation seulement : prénom et nom de l'apporteur (art. 3.2 : ils sont communiqués). */
  nomApporteur?: string;
  /** Quelques mots de Will, ajoutés en haut du message. Facultatif. */
  motPersonnel?: string;
  /** Lien personnel du dossier en ligne. */
  dossierUrl?: string;
  /** « À compléter » : les pièces à retransmettre, déjà formulées (« RIB : illisible »). */
  piecesARetransmettre?: string[];
  /** Lignes de la demande de pièces (gabarit « pièces à renvoyer »). */
  piecesARenvoyer?: string[];
  /** Vigilance : `premiere` (approche de 5 000 €) ou `renouvellement` (6 mois). */
  variante?: string;
  /**
   * Commission touchée par l'avoir du client (art. 4.5) : montants déjà formatés (jamais de centimes
   * bruts) et date de l'avoir en clair. Variante : `retenue` (défaut), `reduite`, `annulee`, `reprise`.
   */
  avant?: string;
  apres?: string;
  repris?: string;
  annulationLe?: string;
  /** Commission facturée : montant formaté, numéro d'autofacture, échéance de paiement (J+30). */
  montant?: string;
  echeance?: string;
  /** Vrai : la pièce, le virement ou la suspension ne porte que des primes. Un ancien worker l'ignore. */
  prime?: boolean;
  /** Commission facturée avec reprise : lignes « avoir imputé » et somme réellement virée. */
  avoirs?: string[];
  sommeVirement?: string;
  /** Régime de TVA de la pièce (figé à son émission) : dit si la somme virée est « TVA comprise ». */
  regimeTva?: "assujetti" | "franchise_293b";
  /** Changement de régime de TVA : régime, n° de TVA, date d'effet en clair, variante annulation. */
  regime?: string;
  numeroTva?: string;
  effetAu?: string;
  annule?: boolean;
  /** Relevé : compensation intégrale par les reprises (art. 12.4), rien à virer. */
  compense?: boolean;
  numeroAutofacture?: string;
  /** Jour de l'accord « faites la facture de ma prime », déjà écrit en français. */
  accordDonneLe?: string;
  /** Virement fait : « n° AXI-APP-2026-0003 » (ou « n° A, n° B ») et « 7 octobre 2026 ». */
  numeros?: string;
  dateVirement?: string;
  /** Lot 7 : 4 derniers caractères du compte payé (facultatif). */
  compteFin?: string;
  /** Interne : lien de la fiche de l'apporteur dans la console. */
  lienConsole?: string;
  /**
   * Texte principal réécrit par Will (paragraphes séparés par une ligne vide). Quand il
   * est présent il REMPLACE le corps par défaut (et prime sur `rappel`/`motPersonnel`) ;
   * le bonjour, le bouton d'action, les pièces à retransmettre, l'information RGPD et la
   * signature sont conservés. Rendu comme du texte (échappé), jamais en HTML.
   */
  texteLibre?: string;
  /** Préheader facultatif (gabarit « pièces à renvoyer ») ; un ancien worker l'ignore et garde le sien. */
  preview?: string;
  /** « Kbis à déposer » : 1 = la relance unique (J+7). « Vigilance » : numéro de la relance (1 à 3). */
  relance?: number;
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

function texteOuNull(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  return s === "" ? null : s;
}

function prenomDe(p: Payload): string {
  return (texteOuNull(p.contactName) ?? "").split(/\s+/)[0] ?? "";
}

const bonjour = (n: string) => (n ? `Bonjour ${n},` : "Bonjour,");

// ── Textes ───────────────────────────────────────────────────────────────

/**
 * « octobre 2026 » → « d'octobre 2026 » ; « novembre 2026 » → « de novembre 2026 ».
 * L'élision ne vaut que devant une voyelle (avril, août, octobre).
 */
export function moisAvecArticle(m: string): string {
  const t = m.trim();
  return /^[aeiouyàâéèêîôû]/i.test(t) ? `d'${t}` : `de ${t}`;
}

/**
 * La date du virement d'une commission dépend du contrat de CHAQUE personne : 30 jours après le paiement
 * intégral du client (art. 4.2, 4.3 et 5.3 ; jamais « après réception de la facture », plus tardif), ou le 10
 * du mois suivant (contrat 2.13, signé d'origine ou par avenant). `auDix` absent de la charge : la phrase
 * dit les deux cas, elle n'est fausse pour personne.
 */
export const PHRASE_VIREMENT = {
  trenteJours: "nous faisons le virement au plus tard 30 jours après ce paiement.",
  dixDuMois:
    "nous faisons un seul virement par mois, au plus tard le 10 du mois qui suit ce paiement.",
  selonContrat:
    "nous faisons le virement au plus tard 30 jours après ce paiement ; si votre contrat, ou un avenant que vous avez accepté, prévoit un seul virement par mois, au plus tard le 10 du mois qui suit ce paiement.",
} as const;

export function phraseVirement(auDix: unknown): string {
  if (auDix === true) return PHRASE_VIREMENT.dixDuMois;
  if (auDix === false) return PHRASE_VIREMENT.trenteJours;
  return PHRASE_VIREMENT.selonContrat;
}

/** Contrats 2.8 et suivants : le point de départ des 6 mois selon la version signée. */
function ensuiteAttribution(mois: number, depart: DepartSixMois): string {
  const suivi = "Vous n'avez pas à suivre le client : nous nous en occupons.";
  const grille = "toute commande d'une prestation de votre grille, signée pendant";
  if (depart === "reservation")
    return `Elle vous est attribuée dès qu'un premier rendez-vous avec nous est réservé pendant ces 60 jours (même s'il a lieu plus tard), ou dès qu'elle signe une commande pendant ces 60 jours. Ensuite, ${grille} les ${mois} mois qui suivent cette réservation ou cette commande, vous est commissionnée. ${suivi}`;
  if (depart === "rendez_vous")
    return `Elle vous est attribuée dès son premier rendez-vous avec nous, s'il a été pris pendant ces 60 jours (même s'il a lieu après ; un rendez-vous annulé par Axion-IA.com compte comme tenu), ou dès qu'elle signe une commande pendant ces 60 jours. Ensuite, ${grille} les ${mois} mois qui suivent ce rendez-vous ou cette commande, vous est commissionnée. ${suivi}`;
  return `Elle vous est attribuée selon les règles écrites dans votre contrat. Ensuite, ${grille} ${DUREE_DU_CONTRAT}, vous est commissionnée. ${suivi}`;
}

export const COPY_DEMARRAGE = {
  contratSigne: {
    // ≤ 45 caractères (§3.4).
    subject: "Votre contrat est signé : à vous de jouer",
    title: "Vous pouvez nous présenter des entreprises",
    preview:
      "Comment nous présenter une entreprise, ce qui se passe ensuite et quand vous êtes payé.",
    merci:
      "Votre contrat d'apporteur d'affaires est signé : merci, et bienvenue officiellement dans le réseau d'Axion-IA.com.",
    presenterTitre: "Pour nous présenter une entreprise",
    presenter:
      "Ouvrez votre lien personnel, celui de votre dossier : le formulaire « Déclarer une entreprise » vous y attend. Il demande :",
    cta: "Déclarer une entreprise",
    champs: [
      "le nom de l'entreprise et le numéro SIRET de l'établissement visité ;",
      "la personne rencontrée : son prénom, son nom, son poste, son e-mail, sa ligne directe ou son portable et l'adresse de l'établissement ;",
      "la date de votre échange.",
    ],
    prevenir:
      "Prévenez simplement la personne que vous nous transmettez ses coordonnées : nous prendrons contact avec elle de votre part.",
    ensuiteTitre: "Ensuite",
    ensuite: [
      "Nous vous répondons pour vous confirmer que c'est noté.",
      "L'entreprise vous est réservée 60 jours à partir de votre déclaration.",
      // Selon le contrat de la personne (`departSixMois` de la charge).
      (mois: number, depart: DepartSixMois = "contrat") => ensuiteAttribution(mois, depart),
    ],
    // Règle du silence (contrats antérieurs à la 2.8, ou drapeau éteint) : texte d'origine.
    ensuiteSilence: [
      "Nous vous répondons pour vous confirmer que c'est noté.",
      "L'entreprise vous est réservée : la date de votre déclaration fait foi.",
      (mois: number) =>
        `Une fois l'entreprise attribuée, toute commande d'une prestation de votre grille, signée pendant les ${mois} mois qui suivent votre déclaration, vous est commissionnée. Vous n'avez pas à suivre le client : nous nous en occupons.`,
    ],
    parrainage: (pct: string, mois: number) =>
      `Parrainage : si vous présentez une personne qui devient elle-même apporteur, vous touchez ${pct} des commissions nées de ses commandes signées pendant les ${mois} mois qui suivent la signature de son contrat par Axion-IA.com.`,
    paiement: (auDix?: unknown) =>
      `Votre commission vous est due dès que le client a payé l'intégralité de sa commande, même si la prestation n'est pas encore livrée : nous établissons votre facture pour vous et nous vous l'envoyons par e-mail, puis ${phraseVirement(auDix)}`,
    fiche:
      "Votre contrat signé des deux parties est en pièce jointe. Vos documents à jour (fiche des commissions, livret d'accueil, guide de démarrage) sont dans votre espace : ",
    ficheLien: "Mes documents",
    pageEquipe:
      "Si vous le souhaitez, vous pouvez créer votre page sur le site d'Axion-IA.com depuis votre espace, rubrique « Ma page web ». Elle est facultative.",
  },
  presentationRecue: {
    subject: (e: string) =>
      e
        ? `${e} : c'est noté, elle vous est réservée`
        : "C'est noté, l'entreprise vous est réservée",
    title: "Bien reçu : elle est à vous",
    preview: "Voici ce qui se passe maintenant, et ce que vous n'avez pas à faire.",
    recu: (e: string, d: string | null) =>
      `Nous avons bien reçu votre présentation de ${e || "l'entreprise"}${d ? ` du ${d}` : ""} : nous la réservons à votre nom.`,
    suiteTitre: "La suite",
    confirmation: (personne: string | null) =>
      `Nous prenons contact avec ${personne ?? "la personne que vous avez rencontrée"} de votre part : nous lui indiquons que c'est vous qui nous avez parlé d'elle (votre prénom et votre nom, jamais vos coordonnées).`,
    protection: (mois: number, jours: number) =>
      `Dès qu'elle nous répond, ou au plus tard ${jours} jours après notre message, l'entreprise vous est attribuée : toute commande d'une prestation de votre grille, signée pendant les ${mois} mois qui suivent votre déclaration, vous est commissionnée.`,
    relais: "Nous prenons le relais : vous n'avez rien d'autre à faire.",
  },
  presentationRefusee: {
    subject: (e: string) => (e ? `Votre présentation de ${e}` : "Votre présentation"),
    title: "Cette entreprise n'est pas disponible",
    preview: "Merci pour votre présentation. Voici pourquoi nous ne pouvons pas vous la réserver.",
    // « Sans suite » (personne au registre d'opposition) : ce n'est pas l'entreprise qui est indisponible.
    opposition: {
      title: "Nous ne pouvons pas y donner suite",
      preview: "Merci pour votre présentation. Voici pourquoi nous ne pouvons pas y donner suite.",
    },
    merci: (e: string, d: string | null) =>
      `Merci pour votre présentation de ${e || "l'entreprise"}${d ? ` du ${d}` : ""}.`,
    motif: {
      "deja-connue":
        "Nous ne pouvons pas vous la réserver : elle est déjà cliente d'Axion-IA.com, ou elle a reçu un devis de notre part récemment.",
      "pas-disponible":
        "Nous ne pouvons pas vous la réserver : cette entreprise est déjà suivie par Axion-IA.com, et nous ne pouvons pas la rattacher à votre déclaration.",
      "hors-champ":
        "Nous ne pouvons pas vous la réserver : il s'agit d'un organisme avec lequel Axion-IA.com travaille déjà directement (administration, organisme public ou organisme de formation), ou d'une entreprise qui a cessé son activité.",
    } satisfies Record<MotifRefus, string>,
    contester: (j: number) =>
      `Si vous pensez qu'il y a une erreur, dites-le-nous en répondant à cet e-mail : nous vous répondrons dans les ${j} jours.`,
    // Art. 3.5 (file d'attente) : phrase de plus, seulement si la charge porte `attente` (« pas-disponible »).
    attente: {
      conservee:
        "Nous gardons votre déclaration en attente pendant douze mois. Si l'entreprise redevient disponible et que votre déclaration est la première en attente, nous vous écrirons.",
      file_complete: "Nous ne pouvons pas garder votre déclaration en attente.",
    },
    sansConsequence:
      "Cela n'a aucune conséquence pour vous, et vous pouvez nous présenter d'autres entreprises quand vous le souhaitez.",
  },
  confirmation: {
    // Une PRISE DE CONTACT de Williams, jamais un contrôle (Will, 2026-10-05 :
    // « il ne faut jamais dire que nous vérifions, c'est contre-vendeur »).
    // La confirmation se lit dans ce que fait la personne : elle prend rendez-vous
    // ou répond, ou cite l'apporteur au rendez-vous (« qui vous a parlé de nous ? »).
    // Règle par rendez-vous / réservation : la déclaration se valide par un rendez-vous tenu ou une
    // commande signée, jamais par le silence. Le « réputée confirmée au bout de 30 jours » ne vaut
    // que pour le contrat 2.6 (`CONFIRMATION_TACITE_JOURS`), et ce texte ne le dit pas.
    subject: (a: string) => (a ? `${a} m'a parlé de vous` : "On m'a parlé de vous"),
    title: "Faisons connaissance",
    preview: "Quelques mots sur Axion-IA.com, et la possibilité d'un premier échange gratuit.",
    bonjour: (civ: string | null, nom: string | null, prenom: string) =>
      civ && nom ? `Bonjour ${civ} ${nom},` : bonjour(prenom),
    presentation: (a: string, e: string | null) =>
      `${a || "Une personne de notre réseau"} m'a parlé de vous${e ? ` et de votre entreprise, ${e}` : ""}, et je me permets de vous écrire pour me présenter.`,
    quiSommesNous: `Je dirige Axion-IA.com. ${SLOGAN_AXION_COURT} Le but : de meilleures marges et plus d'activité, sans recruter au même rythme. Nous partons de vos comptes et de votre façon de travailler, nous formons vos équipes, puis nous mettons en place ce qui vous est utile.`,
    proposition:
      "Si vous le souhaitez, je vous propose un premier échange, en visio ou par téléphone, gratuit : vous me dites où vous en êtes, je vous dis ce qui est possible.",
    info: (responsable: string, adresse: string) =>
      `Vos coordonnées nous ont été transmises par la personne citée plus haut. Qui les traite : ${responsable}, ${adresse}. ` +
      "Pourquoi : vous présenter nos services et suivre notre relation avec la personne qui nous a mis en relation. " +
      "Sur quelle base : notre intérêt légitime à présenter nos services aux professionnels (RGPD, art. 6.1.f). " +
      "Vos droits : accès, rectification, effacement, opposition, et réclamation auprès de la CNIL. " +
      "Tout est détaillé dans notre ",
    infoLien: "politique de confidentialité",
    desinscription:
      "Si vous ne souhaitez plus recevoir de message de notre part, un clic suffit : le lien est en bas de ce message.",
    cta: "Prendre rendez-vous",
  },
  dossierLien: {
    subject: "Votre contrat d'apporteur, en ligne",
    title: "Votre dossier et votre contrat",
    preview:
      "Environ 10 minutes : vos informations, deux documents, puis votre signature en ligne.",
    intro:
      "Voici votre lien personnel pour compléter votre dossier d'apporteur d'affaires et signer votre contrat en ligne. Comptez environ 10 minutes ; vous pouvez vous arrêter et reprendre plus tard.",
    etapes: [
      "vos coordonnées, déjà remplies ;",
      "votre numéro SIRET : nous retrouvons le reste dans le registre officiel ;",
      "votre pièce d'identité et votre RIB, en photo ou en PDF ;",
      "la lecture de votre contrat, puis votre signature.",
    ],
    ensuite:
      "Nous vérifions ensuite votre dossier et contresignons votre contrat : vous recevez alors votre exemplaire signé des deux parties.",
    cta: "Compléter mon dossier et signer mon contrat",
  },
  dossierRappel: {
    title: "Votre dossier vous attend",
    preview: "Votre lien personnel est toujours actif : une dizaine de minutes suffisent.",
    intro1:
      "Petit rappel : votre dossier d'apporteur d'affaires n'est pas encore complété. Votre lien personnel est toujours actif ; vous pouvez reprendre là où vous vous êtes arrêté.",
    intro2:
      "Dernier rappel de notre part : votre dossier d'apporteur d'affaires n'est pas encore complété. Votre lien personnel reste actif ; si vous ne souhaitez pas donner suite, vous n'avez rien à faire.",
  },
  aCompleter: {
    subject: "Votre dossier d'apporteur : un complément",
    title: "Il nous manque un élément",
    preview: "Quelques éléments à reprendre dans votre dossier, puis une nouvelle signature.",
    intro:
      "Merci pour votre dossier. Avant de contresigner votre contrat, nous avons besoin d'un complément :",
    note: "Notre message :",
    suite:
      "Votre lien personnel ouvre de nouveau votre dossier : corrigez ce qui est indiqué, puis signez à nouveau votre contrat.",
    cta: "Reprendre mon dossier",
  },
  piecesARenvoyer: {
    subject: "Votre dossier : des pièces à nous renvoyer",
    title: "Il nous manque des pièces",
    preview: "Quelques documents à déposer pour que nous puissions contresigner votre contrat.",
    intro: "Merci pour votre contrat signé. Avant de le contresigner, il nous manque :",
    note: "Notre message :",
    suite:
      "Votre lien personnel ouvre votre dossier : déposez simplement les documents indiqués, sans rien resigner.",
    cta: "Déposer mes documents",
    ctaCompte: "Ouvrir mon compte bancaire",
  },
  refuse: {
    subject: "Votre dossier d'apporteur d'affaires",
    title: "Merci pour votre intérêt",
    preview: "Notre réponse à votre dossier d'apporteur d'affaires.",
    texte:
      "Merci pour le temps consacré à votre dossier. Après examen, nous ne sommes pas en mesure de donner suite : votre contrat ne sera pas contresigné et ne prendra pas effet.",
    fin: "Nous vous souhaitons une belle réussite dans vos projets.",
  },
  vigilance: {
    subject: "Deux documents pour vos commissions",
    // Relance (1 à 3) : même demande, même base légale, mêmes pièces ; seuls l'objet, le titre et la
    // phrase d'ouverture changent, comme pour la relance du Kbis (« Petit rappel »).
    subjectRelance: "Petit rappel : deux documents pour vos commissions",
    title: "Deux documents à nous transmettre",
    titleRelance: "Petit rappel : deux documents à nous transmettre",
    preview:
      "Votre attestation URSSAF et votre justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE), à déposer avec votre lien personnel.",
    premiere:
      "Bonne nouvelle : vos commissions approchent 5 000 €. À partir de ce montant, la loi nous demande deux documents (articles L.8222-1 et D.8222-5 du code du travail) :",
    premiereRelance:
      "Petit rappel : vos commissions approchent 5 000 €, et ces deux documents nous manquent encore. À partir de ce montant, la loi nous les demande (articles L.8222-1 et D.8222-5 du code du travail) :",
    renouvellement:
      "Votre attestation URSSAF de vigilance arrive à échéance : elle se renouvelle tous les six mois. Merci de nous transmettre la nouvelle :",
    documents: [
      "votre attestation URSSAF de vigilance, de moins de 6 mois (gratuite, dans votre espace URSSAF) ;",
      "un justificatif d'immatriculation de moins de 3 mois : extrait Kbis, extrait du Registre national des entreprises (RNE) ou avis de situation SIRENE, téléchargeable en ligne en quelques minutes. Pour une société, envoyez un Kbis ou un extrait RNE (ils listent les dirigeants) ; l'avis SIRENE suffit pour une entreprise individuelle (micro-entreprise).",
    ],
    documentsRenouvellement: [
      "votre attestation URSSAF de vigilance, de moins de 6 mois (gratuite, dans votre espace URSSAF).",
    ],
    rassurer:
      "Vos commissions restent acquises : seul leur versement attend ces documents. Vous continuez à nous présenter des entreprises normalement.",
    cta: "Déposer mes documents",
  },
  commandeNonAttribuee: {
    // Contrat 2.6, art. 3.1 (relecture de a1) : une commande qui ne lui est pas attribuée est
    // notifiée à l'apporteur, MOTIVÉE, contestable. ⛔ Jamais l'identité d'un autre apporteur.
    subject: (e: string) =>
      e
        ? `Une commande de ${e} ne vous est pas attribuée`
        : "Une commande ne vous est pas attribuée",
    title: "Commande non attribuée",
    preview: "Notre décision, son motif, et comment la contester.",
    texte: (e: string) =>
      `${e || "Une entreprise que vous nous avez présentée"} a passé une commande qui ne correspond pas à l'établissement qui vous est attribué. Comme le prévoit votre contrat (article 3.1), nous avons examiné son rattachement : elle ne vous est pas attribuée, pour le motif suivant :`,
    suite:
      "Vous pouvez contester cette décision en répondant simplement à cet e-mail : nous vous répondrons de façon motivée dans les trente jours.",
  },
  commandeSignee: {
    subject: (e: string) =>
      e ? `Bonne nouvelle : ${e} a signé` : "Bonne nouvelle : une commande signée",
    title: "Une commande vient d'être signée",
    preview:
      "Votre commission vous sera due dès que le client aura payé l'intégralité de sa commande.",
    texte: (e: string) =>
      `${e || "Une entreprise que vous nous avez présentée"} vient de signer une commande avec Axion-IA.com. Merci pour cette mise en relation.`,
    suite: (auDix?: unknown) =>
      `Votre commission vous sera due dès que le client aura payé l'intégralité de sa commande, même si la prestation n'est pas encore livrée ; nous établissons alors votre facture en votre nom et nous vous l'envoyons par e-mail, puis ${phraseVirement(auDix)}`,
  },
  releve: {
    subject: "Votre commission est facturée",
    title: "Votre commission est facturée",
    preview: "Votre facture, établie par nos soins, est jointe à ce message.",
    texte: (montant: string) =>
      `Votre commission de ${montant || "la somme indiquée en pièce jointe"} hors taxes est facturée en votre nom et pour votre compte : la facture est jointe à ce message.`,
    echeance: (d: string) => (d ? `Échéance de paiement : ${d}.` : ""),
    // Régime de TVA de la pièce (champ facultatif : absent = texte d'avant).
    somme: (s: string, regime?: string) =>
      regime === "assujetti"
        ? `Somme virée : ${s}, TVA comprise.`
        : regime === "franchise_293b"
          ? `Somme virée : ${s} (TVA non applicable, article 293 B du CGI).`
          : `Somme virée : ${s}.`,
    compense: (montant: string) =>
      `Votre commission de ${montant || "la somme indiquée en pièce jointe"} hors taxes est facturée en votre nom et pour votre compte : la facture est jointe à ce message. Les reprises en cours sur votre compte (article 4.5) s'imputent sur cette commission par compensation (article 12.4 de votre contrat) : l'avoir correspondant est joint.`,
    net: "Net : 0,00 €, rien à virer. Le solde des reprises qui n'ont pas encore été imputées s'imputera sur vos prochaines commissions.",
    facture: (n: string) =>
      `Votre facture${n ? ` n° ${n}` : ""} est établie en votre nom par Axion-IA.com (mandat d'autofacturation, annexe 2 de votre contrat). Vous disposez de trente jours pour la contester ; à défaut, elle est réputée acceptée.`,
    /** Prime facturée avec l'accord donné depuis l'espace (et non avec le mandat du contrat). */
    factureAccord: (n: string, date: string) =>
      `Votre facture${n ? ` n° ${n}` : ""} est établie en votre nom par Axion-IA.com, avec l'accord que vous avez donné le ${date}. Vous avez trente jours pour la contester ; à défaut, elle est réputée acceptée.`,
  },
  // Les mêmes e-mails quand ils ne portent QUE des primes de challenge : le mot « prime » y est dit.
  relevePrime: {
    title: "Votre prime est facturée",
    texte: (montant: string) =>
      `Votre prime de ${montant || "la somme indiquée en pièce jointe"} hors taxes est facturée en votre nom et pour votre compte : la facture est jointe à ce message.`,
    compense: (montant: string) =>
      `Votre prime de ${montant || "la somme indiquée en pièce jointe"} hors taxes est facturée en votre nom et pour votre compte : la facture est jointe à ce message. Les reprises en cours sur votre compte (article 4.5) s'imputent sur cette prime par compensation (article 12.4 de votre contrat) : l'avoir correspondant est joint.`,
  },
  virementPrime: {
    title: "Votre prime est virée",
    preview: "Le virement de votre prime vient de partir.",
    texte: (montant: string, numeros: string, date: string, compteFin = "") =>
      `Le virement de votre prime${montant ? ` (${montant})` : ""}${numeros ? ` correspondant à votre facture ${numeros}` : ""} est parti${date ? ` le ${date}` : ""}${/^[A-Z0-9]{4}$/.test(compteFin) ? ` sur votre compte qui se termine par ${compteFin}` : ""}.`,
  },
  suspensionPrime: {
    subjectSuspendue: "Une de vos primes est suspendue",
    subjectLevee: "Votre prime reprend son cours",
    titleSuspendue: "Prime suspendue",
    titleLevee: "Prime libérée",
    suspendue:
      "Une prestation comptée pour votre prime de challenge est contestée par écrit par le client. La prime correspondante est suspendue pendant cette contestation : elle n'est ni facturée ni versée.",
    suspendueSuite: "Nous vous écrirons dès l'issue de la contestation.",
    levee: "La contestation du client est close : votre prime reprend son cours.",
  },
  manquement: {
    // Contrat 2.3, art. 4.5 bis : notification avec les faits, contestation écrite, réponse
    // motivée dans les trente jours.
    subject: "Manquement constaté sur votre déclaration",
    title: "Manquement constaté",
    preview: "Les faits, leurs conséquences et la façon de contester.",
    intro:
      "Au sujet d'une entreprise que vous nous avez présentée, nous constatons un manquement à votre contrat (article 4.5 bis). Les faits sont les suivants :",
    consequences:
      "En conséquence, aucune commission n'est due au titre de cette affaire. Celles qui vous ont déjà été versées font l'objet d'une reprise, dans les conditions de l'article 4.5.",
    contester:
      "Vous pouvez contester ce constat par écrit, en répondant simplement à cet e-mail. Nous vous répondrons de façon motivée dans les trente jours.",
    subjectParrain: "Une part de parrainage est retirée",
    subjectAvoir: "Votre avoir d'autofacture",
    avoir:
      "Vous trouverez ci-joint l'avoir d'autofacture annoncé dans notre précédent message, au sujet du manquement constaté (article 4.5 bis du contrat).",
    parrain:
      "Une affaire apportée par une personne que vous avez parrainée ne donne finalement lieu à aucune commission (article 4.5 bis du contrat). La part de parrainage qui en découlait est donc retirée ; si elle vous avait déjà été versée, elle fait l'objet d'une reprise, dans les conditions de l'article 4.5.",
  },
  nonCommissionne: {
    // Annexe 1, A1.7 : constatation écrite, avec son motif, portée à la connaissance de l'apporteur.
    subject: "Une prestation n'est pas commissionnée",
    title: "Prestation non commissionnée",
    preview: "La décision et son motif.",
    texte: (article: string) =>
      `Une entreprise que vous nous avez présentée a commandé un produit créé après la signature de votre contrat, qui ne figure pas dans votre grille de commissions. Comme le prévoit votre contrat (${article}), nous avons décidé que ce produit n'est pas commissionné, pour le motif suivant :`,
    suite:
      "Cette décision ne concerne que ce produit : vos autres commissions et vos attributions en cours ne changent pas.",
  },
  commissionSuspension: {
    // Contrat 2.3, art. 4.2 bis : l'apporteur est informé de la suspension et de son issue.
    // ⛔ Aucun délai promis ; aucun nom de client ni montant (le décompte suivra).
    subjectSuspendue: "Une de vos commissions est suspendue",
    subjectLevee: "Votre commission reprend son cours",
    titleSuspendue: "Commission suspendue",
    titleLevee: "Commission libérée",
    previewSuspendue: "Le client conteste par écrit la prestation ou sa facture.",
    previewLevee: "La contestation du client est close.",
    suspendue:
      "Le client d'une entreprise que vous nous avez présentée conteste par écrit la prestation ou sa facture. Comme le prévoit votre contrat (article 4.2 bis), la commission correspondante est suspendue pendant cette contestation : elle n'est ni facturée ni versée.",
    suspendueSuite:
      "Elle vous reste attachée. Nous vous écrirons dès l'issue de la contestation : la commission sera alors versée, ou ajustée selon le prix finalement conservé.",
    levee:
      "La contestation du client est close : votre commission reprend son cours. Elle vous sera facturée et versée dans les conditions habituelles ; si le prix conservé a changé, le décompte vous l'indiquera.",
  },
  regimeTva: {
    // Contrat 2.8, art. 4.7 et 6.3 : l'apporteur est prévenu du changement de son régime de TVA.
    // ⛔ Aucun montant (la commission reste hors taxes) ; jamais de « débits » ; pas de gabaritRepli.
    subject: "Votre régime de TVA est mis à jour",
    subjectAnnule: "Votre changement de régime de TVA est annulé",
    title: "Régime de TVA mis à jour",
    titleAnnule: "Changement de régime annulé",
    preview: "Votre nouveau régime s'applique aux autofactures établies à partir de cette date.",
    previewAnnule: "Votre régime actuel reste le même, vous n'avez rien à faire.",
    // Chaque morceau est facultatif : une valeur absente ne laisse jamais de virgule ni d'espace orphelin.
    texte: (regime: string, numero: string, effet: string) => {
      const quand = effet ? `à compter du ${effet}, ` : "";
      const detail =
        regime === "assujetti"
          ? `${quand}vous facturez la TVA${numero ? ` (n° ${numero})` : ""}`
          : regime === "franchise_293b"
            ? `${quand}vous ne facturez pas la TVA (franchise en base, article 293 B du CGI)`
            : "";
      return `Nous avons enregistré votre changement de régime de TVA${detail ? ` : ${detail}` : ""}. Il s'applique aux autofactures établies à partir de cette date (article 4.7 de votre contrat). Les factures déjà émises ne sont pas modifiées. Si ce changement est inexact, répondez à ce message (article 6.3).`;
    },
    annule: (effet: string) =>
      `Le changement de régime de TVA prévu${effet ? ` à compter du ${effet}` : ""} est annulé : votre régime actuel reste inchangé. Si vous ne l'attendiez pas, répondez à ce message.`,
  },
  commissionAvoirClient: {
    // Art. 4.5 : la facture du client a été annulée par un avoir ALORS QUE la commission était
    // déjà facturée (pas encore versée) : elle est neutralisée par un avoir d'autofacture, joint.
    // ⛔ Aucun nom de client ni délai promis ; ce n'est PAS un manquement (pas de « faits »).
    subject: "Commission annulée : avoir joint",
    title: "Commission annulée",
    preview: "La facture du client a été annulée par un avoir.",
    texte:
      "La facture d'une commande qui vous ouvrait droit à commission a été annulée par un avoir. Comme le prévoit votre contrat (article 4.5), la somme correspondante, déjà facturée mais pas encore versée, est annulée : vous trouverez ci-joint l'avoir d'autofacture qui la neutralise.",
    suite: "Cela ne change rien à vos autres commissions.",
    // Variantes SANS pièce jointe (lot « annonces de l'avoir client ») : aucune somme n'est demandée.
    // ⛔ Les montants viennent du payload (chaînes déjà formatées) : jamais écrits ici. Pas de délai
    // en jours : des dates. Un payload sans variante, ou de variante inconnue, garde le texte ci-dessus.
    variantes: {
      // EN (non câblé) : Subject « Your commission is reduced » / title « Commission reduced » / body « The client received a credit note on ${annulationLe} for an order on which you earned a commission. As provided by your contract (article 4.5), your commission is recalculated on the price actually paid, rounded to the nearest cent: it goes from ${avant} to ${apres} excluding VAT. It had not yet been invoiced: nothing is asked of you. Your other commissions are unchanged. »
      reduite: {
        subject: "Votre commission est réduite",
        title: "Commission réduite",
        preview: "Votre commission est recalculée sur le prix réellement payé.",
        texte: (avant: string, apres: string, le: string) =>
          `Le client a reçu un avoir${le ? ` le ${le}` : ""} sur une commande qui vous ouvrait droit à commission. Comme le prévoit votre contrat (article 4.5), votre commission est recalculée sur le prix réellement payé, arrondie au centime le plus proche : elle passe de ${avant} à ${apres} hors taxes. Elle n'avait pas encore été facturée : aucune somme ne vous est demandée.`,
      },
      // EN (non câblé) : Subject « Your commission is cancelled » / title « Commission cancelled » / body « The client received a credit note on ${annulationLe} cancelling an order on which you earned a commission. As provided by your contract (article 4.5), the related commission (${avant} excluding VAT) is cancelled. It had not yet been invoiced: nothing is asked of you. »
      annulee: {
        subject: "Votre commission est annulée",
        title: "Commission annulée",
        preview: "Le client a reçu un avoir qui annule la commande.",
        texte: (avant: string, _apres: string, le: string) =>
          `Le client a reçu un avoir${le ? ` le ${le}` : ""} qui annule une commande qui vous ouvrait droit à commission. Comme le prévoit votre contrat (article 4.5), la commission correspondante (${avant} hors taxes) est annulée. Elle n'avait pas encore été facturée : aucune somme ne vous est demandée.`,
      },
      // EN (non câblé) : Subject « Deduction from a commission already paid » / title « Commission taken back » / body « The client received a credit note on ${annulationLe} for an order whose commission has already been paid to you. As provided by your contract (article 4.5), ${repris} excluding VAT are taken back, rounded to the nearest cent. This amount will be deducted from your next commissions, and the matching self-billing credit note will be sent to you then (articles 4.5 and 12.4). »
      reprise: {
        subject: "Une somme à déduire de vos commissions",
        title: "Montant à déduire",
        preview: "Une somme sera déduite de vos prochaines commissions.",
        texte: (repris: string, _apres: string, le: string) =>
          `Le client a reçu un avoir${le ? ` le ${le}` : ""} sur une commande pour laquelle votre commission vous a déjà été versée. Comme le prévoit votre contrat (article 4.5), ${repris} hors taxes sont à déduire, arrondis au centime le plus proche. Cette somme sera déduite de vos prochaines commissions, et l'avoir d'autofacture correspondant vous sera envoyé à ce moment-là (articles 4.5 et 12.4).`,
      },
    },
    suiteVariante:
      "Cela ne change rien à vos autres commissions. Si vous avez une question, écrivez-nous depuis votre espace.",
    // La somme est justement déduite de vos autres commissions : jamais « ne change rien ».
    suiteReprise:
      "Si vous avez une question sur ce montant à déduire, écrivez-nous depuis votre espace.",
  },
  dossierRecu: {
    // ⛔ Aucun délai promis : la vérification dépend des pièces reçues.
    subject: "Votre dossier d'apporteur est bien reçu",
    title: "Dossier bien reçu",
    preview: "Votre dossier et votre contrat signé nous sont bien parvenus.",
    texte: "Merci : votre dossier et votre contrat signé nous sont bien parvenus.",
    suite:
      "Nous vérifions votre dossier ; vous recevrez votre contrat contresigné par e-mail. Si un élément manque, nous vous le dirons par e-mail.",
    lien: "Votre lien personnel reste disponible pour suivre votre dossier.",
    cta: "Voir mon dossier",
  },
  virementFait: {
    // ⛔ Jamais de date d'arrivée sur le compte : elle dépend de la banque de l'apporteur.
    subject: "Votre commission est virée",
    title: "Votre commission est virée",
    preview: "Le virement de votre commission vient de partir.",
    // `compteFin` (lot 7) : facultatif, les 4 derniers caractères seulement ; absent = phrase d'avant.
    texte: (montant: string, numeros: string, date: string, compteFin = "") =>
      `Le virement${montant ? ` de ${montant}` : " de votre commission"}${numeros ? ` correspondant à votre facture ${numeros}` : ""} est parti${date ? ` le ${date}` : ""}${/^[A-Z0-9]{4}$/.test(compteFin) ? ` sur votre compte qui se termine par ${compteFin}` : ""}.`,
    suite:
      "Selon les délais de votre banque, il apparaîtra sur votre compte dans les prochains jours. Si vous ne le voyez pas d'ici une semaine, répondez simplement à ce message.",
    merci: "Merci pour votre confiance.",
  },
  interneAVerifier: {
    subject: (n: string) =>
      n ? `Dossier apporteur à vérifier : ${n}` : "Un dossier apporteur à vérifier",
    title: "Un dossier apporteur est signé",
    preview: "Pièces à vérifier, puis oui, à compléter ou non, depuis la console.",
    texte: (n: string) =>
      `${n || "Un apporteur"} a complété son dossier et signé son contrat. Il reste à vérifier ses pièces, puis à contresigner, demander un complément ou refuser.`,
    cta: "Ouvrir sa fiche",
  },
  // Chantier Kbis (#39, PR 1) : demande d'un extrait Kbis / RNE quand le registre public ne
  // confirme pas l'entreprise. Ton courtois et chaleureux, vouvoiement. ⛔ Aucun montant, aucune
  // mention de pays ; `{lien}` = le bouton (jamais une URL dans le texte, l'adresse porte un jeton).
  kbisADeposer: {
    subject: "Votre dossier : un justificatif et on repart",
    subjectRelance: "Petit rappel : votre justificatif",
    title: "Un justificatif d'immatriculation et on repart",
    titleRelance: "Petit rappel : votre justificatif d'immatriculation",
    preview: "Un justificatif d'immatriculation suffit pour finaliser votre dossier.",
    previewRelance:
      "Votre justificatif d'immatriculation est la seule pièce qui nous manque pour avancer.",
    paragraphes: [
      "Merci pour votre dossier ! Pour le finaliser, il nous manque simplement un justificatif d'immatriculation de moins de 3 mois.",
      "Vous pouvez nous envoyer un extrait Kbis, un extrait du Registre national des entreprises (RNE) ou un avis de situation SIRENE, téléchargeable en ligne en quelques minutes. Pour une société, envoyez un Kbis ou un extrait RNE (ils listent les dirigeants) ; l'avis SIRENE suffit pour une entreprise individuelle (micro-entreprise). Un PDF ou une photo bien lisible convient.",
      "{lien}",
      "Il arrive directement dans votre dossier, et nous reprenons dès réception. Merci !",
    ],
    paragraphesRelance: [
      "Petit rappel amical : votre dossier d'apporteur attend encore un justificatif d'immatriculation de moins de 3 mois (extrait Kbis, extrait du Registre national des entreprises ou avis de situation SIRENE). C'est la seule pièce qui nous manque pour avancer de notre côté.",
      "{lien}",
    ],
    cta: "Déposer mon justificatif",
    ceBouton: "le bouton ci-dessous",
    sansBouton: "votre lien personnel",
  },
} as const;

// ── Morceaux communs ─────────────────────────────────────────────────────

const intertitre: React.CSSProperties = {
  ...emailStyles.paragraphStyle,
  fontWeight: 700,
  margin: "20px 0 8px",
};

const puce: React.CSSProperties = { ...emailStyles.paragraphStyle, margin: "0 0 6px" };

/** « 30 % » — la typographie française. */
const pourcent = (n: number): string => `${n} %`;

function MotPersonnel({ p }: { p: Payload }): ReactElement | null {
  const mot = texteOuNull(p.motPersonnel);
  if (!mot) return null;
  return <Text style={{ ...emailStyles.paragraphStyle, whiteSpace: "pre-line" }}>{mot}</Text>;
}

/** Le texte réécrit de Will, rendu paragraphe par paragraphe (échappé par React). */
function TexteLibre({ paragraphes }: { paragraphes: string[] }): ReactElement {
  return (
    <>
      {paragraphes.map((t, i) => (
        <Text key={i} style={{ ...emailStyles.paragraphStyle, whiteSpace: "pre-line" }}>
          {t}
        </Text>
      ))}
    </>
  );
}

/** Le lien d'espace suivi de la rubrique que le bouton annonce (`/entreprises#declarer`, `#depot`…). */
const vers = (url: string, rubrique: string): string =>
  `${url.replace(/#.*$/, "").replace(/\/+$/, "")}${rubrique}`;

// ── Contrat signé ────────────────────────────────────────────────────────

export const apporteurContratSigneSubject = (_locale: Locale): string =>
  COPY_DEMARRAGE.contratSigne.subject;

export function ApporteurContratSigneEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.contratSigne;
  const [e1, e2, e3] = p.regleRendezVous === true ? t.ensuite : t.ensuiteSilence;
  const libres = paragraphesLibres(p.texteLibre);
  // Le lien du dossier porte le formulaire de déclaration : bouton quand on l'a.
  const url = texteOuNull(p.dossierUrl);
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(url
        ? { cta: { label: t.cta, href: vers(url, "/entreprises#declarer") }, ctaSecret: true }
        : {})}
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      {libres ? (
        <TexteLibre paragraphes={libres} />
      ) : (
        <>
          <MotPersonnel p={p} />
          <Text style={emailStyles.paragraphStyle}>{t.merci}</Text>

          <Text style={intertitre}>{t.presenterTitre}</Text>
          <Text style={puce}>{t.presenter}</Text>
          {t.champs.map((c) => (
            <Text key={c} style={puce}>
              • {c}
            </Text>
          ))}
          <Text style={emailStyles.paragraphStyle}>{t.prevenir}</Text>

          <Text style={intertitre}>{t.ensuiteTitre}</Text>
          <Text style={puce}>1. {e1}</Text>
          <Text style={puce}>2. {e2}</Text>
          <Text style={emailStyles.paragraphStyle}>
            3. {e3(FENETRE_ATTRIBUTION_APPORTEUR_MOIS, lireDepart(p.departSixMois))}
          </Text>

          <Text style={puce}>• {t.parrainage(pourcent(PCT_PARRAINAGE), PARRAINAGE_MOIS)}</Text>
          <Text style={emailStyles.paragraphStyle}>{t.paiement(p.auDix)}</Text>
        </>
      )}
      {/* Hors du texte réécrivable : la fiche reste jointe même quand Will réécrit le message. */}
      <Text style={emailStyles.paragraphStyle}>
        {t.fiche}
        {url ? (
          <a
            href={`${url.replace(/\/+$/, "")}/documents`}
            style={{ color: emailStyles.COLORS.terracotta }}
          >
            {t.ficheLien}
          </a>
        ) : (
          t.ficheLien
        )}
      </Text>
      {p.pageEquipeProposee === true ? (
        <Text style={emailStyles.paragraphStyle}>{t.pageEquipe}</Text>
      ) : null}
    </EmailLayout>
  );
}

// ── Présentation reçue ───────────────────────────────────────────────────

export const apporteurPresentationRecueSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  COPY_DEMARRAGE.presentationRecue.subject(
    texteOuNull((payload as Payload | undefined)?.entreprise) ?? "",
  );

export function ApporteurPresentationRecueEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.presentationRecue;
  const libres = paragraphesLibres(p.texteLibre);
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      {libres ? (
        <TexteLibre paragraphes={libres} />
      ) : (
        <>
          <MotPersonnel p={p} />
          <Text style={emailStyles.paragraphStyle}>
            {t.recu(texteOuNull(p.entreprise) ?? "", texteOuNull(p.datePresentation))}
          </Text>
          <Text style={intertitre}>{t.suiteTitre}</Text>
          <Text style={emailStyles.paragraphStyle}>
            {t.confirmation(texteOuNull(p.personnePresentee))}
          </Text>
          <Text style={emailStyles.paragraphStyle}>
            {t.protection(FENETRE_ATTRIBUTION_APPORTEUR_MOIS, CONFIRMATION_TACITE_JOURS)}
          </Text>
          <Text style={emailStyles.paragraphStyle}>{t.relais}</Text>
        </>
      )}
    </EmailLayout>
  );
}

// ── Présentation refusée ─────────────────────────────────────────────────

export const apporteurPresentationRefuseeSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  COPY_DEMARRAGE.presentationRefusee.subject(
    texteOuNull((payload as Payload | undefined)?.entreprise) ?? "",
  );

function lireMotif(v: unknown): MotifRefus {
  return v === "pas-disponible" || v === "hors-champ" ? v : "deja-connue";
}

export function ApporteurPresentationRefuseeEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.presentationRefusee;
  const libres = paragraphesLibres(p.texteLibre);
  const entete = p.opposition === true ? t.opposition : t;
  return (
    <EmailLayout
      famille="B"
      preview={entete.preview}
      title={entete.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      {libres ? (
        <TexteLibre paragraphes={libres} />
      ) : (
        <>
          <MotPersonnel p={p} />
          <Text style={emailStyles.paragraphStyle}>
            {t.merci(texteOuNull(p.entreprise) ?? "", texteOuNull(p.datePresentation))}
          </Text>
          <Text style={emailStyles.paragraphStyle}>{t.motif[lireMotif(p.motif)]}</Text>
          {lireMotif(p.motif) === "pas-disponible" && p.attente && t.attente[p.attente] ? (
            <Text style={emailStyles.paragraphStyle}>{t.attente[p.attente]}</Text>
          ) : null}
          <Text style={emailStyles.paragraphStyle}>{t.contester(REPONSE_CONTESTATION_JOURS)}</Text>
          <Text style={emailStyles.paragraphStyle}>{t.sansConsequence}</Text>
        </>
      )}
    </EmailLayout>
  );
}

// ── Confirmation demandée à l'entreprise ─────────────────────────────────

export const entrepriseConfirmationApporteurSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  COPY_DEMARRAGE.confirmation.subject(
    texteOuNull((payload as Payload | undefined)?.nomApporteur) ?? "",
  );

export function EntrepriseConfirmationApporteurEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.confirmation;
  const nomApporteur = texteOuNull(p.nomApporteur) ?? "";
  const libres = paragraphesLibres(p.texteLibre);
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur"
      cta={{ label: t.cta, href: LIEN_RENDEZ_VOUS }}
    >
      <Text style={emailStyles.paragraphStyle}>
        {t.bonjour(texteOuNull(p.civilite), texteOuNull(p.nomFamille), prenomDe(p))}
      </Text>
      {libres ? (
        <TexteLibre paragraphes={libres} />
      ) : (
        <>
          <Text style={emailStyles.paragraphStyle}>
            {t.presentation(nomApporteur, texteOuNull(p.entreprise))}
          </Text>
          <Text style={emailStyles.paragraphStyle}>{t.quiSommesNous}</Text>
          <Text style={emailStyles.paragraphStyle}>{t.proposition}</Text>
        </>
      )}
      {/* Petit, après le corps : l'information de l'art. 14 RGPD (l'adresse vient
          d'un tiers). ⛔ AUCUNE question de contrôle : on ne dit jamais à
          l'entreprise qu'on vérifie (Will, 2026-10-05 : « contre-vendeur »). */}
      <Text
        style={{
          ...emailStyles.paragraphStyle,
          fontSize: "13px",
          color: emailStyles.COLORS.textMuted,
        }}
      >
        {t.info(IDENTITE_LEGALE.legalName, adresseSiegeSansComplement())}
        <a href={LIEN_POLITIQUE} style={{ color: emailStyles.COLORS.terracotta }}>
          {t.infoLien}
        </a>
        . {t.desinscription}
      </Text>
    </EmailLayout>
  );
}

// ── Lien du dossier ──────────────────────────────────────────────────────

export const apporteurDossierLienSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  payload?.["rappel"] === 1
    ? "Rappel : votre contrat d'apporteur vous attend"
    : payload?.["rappel"] === 2
      ? "Dernier rappel : votre contrat d'apporteur"
      : COPY_DEMARRAGE.dossierLien.subject;

/** « JJ/MM » seulement : toute autre forme est ignorée (jamais de texte libre dans l'e-mail). */
function phraseFinValidite(v: unknown): string | null {
  return typeof v === "string" && /^\d{2}\/\d{2}$/.test(v)
    ? `Ce lien restera valable jusqu'au ${v}.`
    : null;
}

const INTRO_NOUVEAU_LIEN =
  "Voici votre nouveau lien personnel, comme demandé. Il est valable 30 jours ; vos informations déjà saisies sont conservées.";

/** L'introduction du lien du dossier : nouveau lien > rappel 2 (+ date de fin) > rappel 1 > premier envoi. */
function introDossierLien(p: Payload): string {
  const t = COPY_DEMARRAGE.dossierLien;
  const r = COPY_DEMARRAGE.dossierRappel;
  if (p.nouveauLien === true) return INTRO_NOUVEAU_LIEN;
  if (p.rappel === 1) return r.intro1;
  if (p.rappel === 2) {
    const fin = phraseFinValidite(p.lienValableJusquAu);
    return fin ? `${r.intro2} ${fin}` : r.intro2;
  }
  return t.intro;
}

/**
 * Le bloc « Le challenge du mois », ou `null` : titre, période et règlement non vides ET sans
 * formule de pression (même filtre que la console et l'espace). Pure : le gabarit ne fait jamais
 * confiance au payload pour un texte qui engage la maison.
 */
function blocChallengeDuMois(
  v: unknown,
): { titre: string; periode: string; reglement: string } | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const texte = (x: unknown): string | null => {
    const s = typeof x === "string" ? x.trim() : "";
    return s === "" ? null : s;
  };
  const titre = texte(o["titre"]);
  const periode = texte(o["periode"]);
  const reglement = texte(o["reglement"]);
  if (!titre || !periode || !reglement) return null;
  if ([titre, periode, reglement].some((t) => formulesInterdites(t).length > 0)) return null;
  return { titre, periode, reglement };
}

/** La durée de « Premiers pas » lue dans la charge, ou `null`. La durée vient toujours de la base. */
function dureePremiersPas(v: unknown): number | null {
  const p = (v as { premiersPas?: { dureeJours?: unknown } | null } | null | undefined)
    ?.premiersPas;
  const n = p?.dureeJours;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null;
}

export function ApporteurDossierLienEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.dossierLien;
  const url = texteOuNull(p.dossierUrl);
  // Rappel (1 = J+3, 2 = J+7) : même sujet et mêmes étapes, seul l'en-tête change.
  const rappel = p.rappel === 1 || p.rappel === 2 ? p.rappel : null;
  const r = COPY_DEMARRAGE.dossierRappel;
  const libres = paragraphesLibres(p.texteLibre);
  const piecesJointes = phrasePiecesJointes(p.annexesJointes);
  const challenge = blocChallengeDuMois(p.challengeDuMois);
  const premiersPas = dureePremiersPas(p.challengeDuMois);
  return (
    <EmailLayout
      famille="B"
      preview={rappel ? r.preview : t.preview}
      title={rappel ? r.title : t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(url ? { cta: { label: t.cta, href: url }, ctaSecret: true } : {})}
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      {libres ? (
        <TexteLibre paragraphes={libres} />
      ) : (
        <>
          <MotPersonnel p={p} />
          <Text style={emailStyles.paragraphStyle}>{introDossierLien(p)}</Text>
          {t.etapes.map((e, i) => (
            <Text key={e} style={puce}>
              {i + 1}. {e}
            </Text>
          ))}
          <Text style={emailStyles.paragraphStyle}>{t.ensuite}</Text>
        </>
      )}
      {piecesJointes ? <Text style={emailStyles.paragraphStyle}>{piecesJointes}</Text> : null}
      <Text style={puce}>{ligneAPreparer()}</Text>
      {premiersPas !== null ? (
        <>
          <Text style={intertitre}>Pour bien commencer : Premiers pas</Text>
          <Text style={emailStyles.paragraphStyle}>
            {`Pendant vos ${premiersPas} premiers jours, vos premières Journées IA payées donnent une prime, en plus de la commission. Vos ${premiersPas} jours commencent le jour où Axion-IA.com signe à son tour votre contrat. Le règlement est dans votre espace.`}
          </Text>
        </>
      ) : null}
      {challenge ? (
        <>
          <Text style={intertitre}>Le challenge du mois</Text>
          <Text style={emailStyles.paragraphStyle}>{challenge.titre}</Text>
          <Text style={emailStyles.paragraphStyle}>{challenge.periode}</Text>
          {/* Un <br> par retour à la ligne : le HTML ET la version texte les gardent (un simple
              « pre-line » n'agit que sur le HTML ; le texte brut recollait les lignes). */}
          <Text style={emailStyles.paragraphStyle}>
            {challenge.reglement.split("\n").map((ligne, i) => (
              <Fragment key={i}>
                {i > 0 ? <br /> : null}
                {ligne}
              </Fragment>
            ))}
          </Text>
        </>
      ) : null}
    </EmailLayout>
  );
}

// ── À compléter ──────────────────────────────────────────────────────────

export const apporteurDossierACompleterSubject = (_locale: Locale): string =>
  COPY_DEMARRAGE.aCompleter.subject;

export function ApporteurDossierACompleterEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.aCompleter;
  const url = texteOuNull(p.dossierUrl);
  const pieces = Array.isArray(p.piecesARetransmettre)
    ? p.piecesARetransmettre.filter((x): x is string => typeof x === "string" && x.trim() !== "")
    : [];
  const libres = paragraphesLibres(p.texteLibre);
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(url ? { cta: { label: t.cta, href: url }, ctaSecret: true } : {})}
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      {libres ? (
        <>
          <TexteLibre paragraphes={libres} />
          {/* Les pièces à retransmettre restent listées sous le texte réécrit. */}
          {pieces.map((x) => (
            <Text key={x} style={puce}>
              • {x}
            </Text>
          ))}
        </>
      ) : (
        <>
          <Text style={emailStyles.paragraphStyle}>{t.intro}</Text>
          {pieces.map((x) => (
            <Text key={x} style={puce}>
              • {x}
            </Text>
          ))}
          {texteOuNull(p.motPersonnel) ? (
            <>
              <Text style={intertitre}>{t.note}</Text>
              <MotPersonnel p={p} />
            </>
          ) : null}
          <Text style={emailStyles.paragraphStyle}>{t.suite}</Text>
        </>
      )}
    </EmailLayout>
  );
}

// ── Pièces à renvoyer (dossier signé, en attente de vérification) ────────

export const apporteurPiecesARenvoyerSubject = (_locale: Locale): string =>
  COPY_DEMARRAGE.piecesARenvoyer.subject;

export function ApporteurPiecesARenvoyerEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.piecesARenvoyer;
  const url = texteOuNull(p.dossierUrl);
  const pieces = Array.isArray(p.piecesARenvoyer)
    ? p.piecesARenvoyer.filter((x): x is string => typeof x === "string" && x.trim() !== "")
    : [];
  const libres = paragraphesLibres(p.texteLibre);
  return (
    <EmailLayout
      famille="B"
      preview={typeof p.preview === "string" && p.preview.trim() !== "" ? p.preview : t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(url
        ? {
            cta: {
              // Le RIB se change dans « Mon compte bancaire », pas au dépôt des pièces.
              label: p.compteBancaire === true ? t.ctaCompte : t.cta,
              href: vers(url, p.compteBancaire === true ? "#compte" : "#depot"),
            },
            ctaSecret: true,
          }
        : {})}
    >
      {libres ? (
        <>
          <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
          <TexteLibre paragraphes={libres} />
          {/* Les pièces demandées restent listées sous le texte réécrit. */}
          {pieces.map((x) => (
            <Text key={x} style={puce}>
              • {x}
            </Text>
          ))}
        </>
      ) : (
        <>
          {/* Salutation et information sur la MÊME ligne (résumés de la boîte de réception). */}
          <Text style={emailStyles.paragraphStyle}>{`${bonjour(prenomDe(p))} ${t.intro}`}</Text>
          {pieces.map((x) => (
            <Text key={x} style={puce}>
              • {x}
            </Text>
          ))}
          {texteOuNull(p.motPersonnel) ? (
            <>
              <Text style={intertitre}>{t.note}</Text>
              <MotPersonnel p={p} />
            </>
          ) : null}
          <Text style={emailStyles.paragraphStyle}>{t.suite}</Text>
        </>
      )}
    </EmailLayout>
  );
}

// ── Refus ────────────────────────────────────────────────────────────────

export const apporteurDossierRefuseSubject = (_locale: Locale): string =>
  COPY_DEMARRAGE.refuse.subject;

export function ApporteurDossierRefuseEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.refuse;
  const libres = paragraphesLibres(p.texteLibre);
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      {libres ? (
        <TexteLibre paragraphes={libres} />
      ) : (
        <>
          <Text style={emailStyles.paragraphStyle}>{t.texte}</Text>
          <MotPersonnel p={p} />
          <Text style={emailStyles.paragraphStyle}>{t.fin}</Text>
        </>
      )}
    </EmailLayout>
  );
}

// ── Vigilance (5 000 €, puis tous les 6 mois) ────────────────────────────

const estRelanceVigilance = (p: Payload | undefined): boolean =>
  typeof p?.relance === "number" && p.relance >= 1 && p.variante !== "renouvellement";

export const apporteurVigilanceSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  estRelanceVigilance(payload as Payload | undefined)
    ? COPY_DEMARRAGE.vigilance.subjectRelance
    : COPY_DEMARRAGE.vigilance.subject;

export function ApporteurVigilanceEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.vigilance;
  const url = texteOuNull(p.dossierUrl);
  const renouvellement = p.variante === "renouvellement";
  const relance = estRelanceVigilance(p);
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={relance ? t.titleRelance : t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(url ? { cta: { label: t.cta, href: vers(url, "#depot") }, ctaSecret: true } : {})}
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {renouvellement ? t.renouvellement : relance ? t.premiereRelance : t.premiere}
      </Text>
      {(renouvellement ? t.documentsRenouvellement : t.documents).map((d) => (
        <Text key={d} style={puce}>
          • {d}
        </Text>
      ))}
      <Text style={emailStyles.paragraphStyle}>{t.rassurer}</Text>
    </EmailLayout>
  );
}

// ── Commande non attribuée (contrat 2.6, art. 3.1) ─────────────────────

export const apporteurCommandeNonAttribueeSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  COPY_DEMARRAGE.commandeNonAttribuee.subject(
    texteOuNull((payload as Payload | undefined)?.entreprise) ?? "",
  );

export function ApporteurCommandeNonAttribueeEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.commandeNonAttribuee;
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      <Text style={emailStyles.paragraphStyle}>{t.texte(texteOuNull(p.entreprise) ?? "")}</Text>
      <Text style={{ ...emailStyles.paragraphStyle, fontStyle: "italic" }}>
        « {texteOuNull(p.motif) ?? ""} »
      </Text>
      <Text style={emailStyles.paragraphStyle}>{t.suite}</Text>
    </EmailLayout>
  );
}

// ── Commande signée ──────────────────────────────────────────────────────

export const apporteurCommandeSigneeSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  COPY_DEMARRAGE.commandeSignee.subject(
    texteOuNull((payload as Payload | undefined)?.entreprise) ?? "",
  );

export function ApporteurCommandeSigneeEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.commandeSignee;
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      <Text style={emailStyles.paragraphStyle}>{t.texte(texteOuNull(p.entreprise) ?? "")}</Text>
      <Text style={emailStyles.paragraphStyle}>{t.suite(p.auDix)}</Text>
    </EmailLayout>
  );
}

// ── Commission facturée (autofacture envoyée dès l'encaissement) ───────────────────────────────────────────────────────

export const apporteurReleveSubject = (
  _locale: Locale,
  _payload?: Record<string, unknown>,
): string =>
  (_payload as Payload | undefined)?.prime === true
    ? COPY_DEMARRAGE.relevePrime.title
    : COPY_DEMARRAGE.releve.subject;

export function ApporteurReleveEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t =
    p.prime === true
      ? { ...COPY_DEMARRAGE.releve, ...COPY_DEMARRAGE.relevePrime }
      : COPY_DEMARRAGE.releve;
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {p.compense
          ? t.compense(texteOuNull(p.montant) ?? "")
          : t.texte(texteOuNull(p.montant) ?? "")}
      </Text>
      {Array.isArray(p.avoirs)
        ? p.avoirs.map((a) => (
            <Text key={a} style={emailStyles.paragraphStyle}>
              {texteOuNull(a)}
            </Text>
          ))
        : null}
      {p.compense ? (
        <Text style={emailStyles.paragraphStyle}>{t.net}</Text>
      ) : texteOuNull(p.sommeVirement) ? (
        <Text style={emailStyles.paragraphStyle}>
          {t.somme(texteOuNull(p.sommeVirement) ?? "", texteOuNull(p.regimeTva) ?? undefined)}
        </Text>
      ) : null}
      {texteOuNull(p.echeance) ? (
        <Text style={emailStyles.paragraphStyle}>{t.echeance(texteOuNull(p.echeance) ?? "")}</Text>
      ) : null}
      <Text style={emailStyles.paragraphStyle}>
        {texteOuNull(p.accordDonneLe)
          ? t.factureAccord(
              texteOuNull(p.numeroAutofacture) ?? "",
              texteOuNull(p.accordDonneLe) ?? "",
            )
          : t.facture(texteOuNull(p.numeroAutofacture) ?? "")}
      </Text>
    </EmailLayout>
  );
}

// ── Manquement ou fraude (contrat 2.3, art. 4.5 bis) ─────────────────────

export const apporteurManquementSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  (payload as Payload | undefined)?.avoirSeul
    ? COPY_DEMARRAGE.manquement.subjectAvoir
    : (payload as Payload | undefined)?.parrain
      ? COPY_DEMARRAGE.manquement.subjectParrain
      : COPY_DEMARRAGE.manquement.subject;

export function ApporteurManquementEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.manquement;
  return (
    <EmailLayout
      famille="B"
      preview={p.parrain ? t.subjectParrain : t.preview}
      title={p.parrain ? "Part de parrainage retirée" : t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      {p.avoirSeul ? (
        <>
          <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
          <Text style={emailStyles.paragraphStyle}>{t.avoir}</Text>
        </>
      ) : null}
      {p.avoirSeul ? null : (
        <>
          <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
          {p.parrain ? <Text style={emailStyles.paragraphStyle}>{t.parrain}</Text> : null}
          {p.parrain ? null : <Text style={emailStyles.paragraphStyle}>{t.intro}</Text>}
          {p.parrain ? null : (
            <Text style={{ ...emailStyles.paragraphStyle, fontStyle: "italic" }}>
              « {p.faits ?? ""} »
            </Text>
          )}
          {p.parrain ? null : <Text style={emailStyles.paragraphStyle}>{t.consequences}</Text>}
          {p.parrain ? null : <Text style={emailStyles.paragraphStyle}>{t.contester}</Text>}
        </>
      )}
    </EmailLayout>
  );
}

// ── Produit non commissionné (annexe 1, A1.7) ────────────────────────────

export const apporteurNonCommissionneSubject = (): string => COPY_DEMARRAGE.nonCommissionne.subject;

export function ApporteurNonCommissionneEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.nonCommissionne;
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {t.texte(texteOuNull(p.articleContrat) ?? "annexe 1")}
      </Text>
      <Text style={{ ...emailStyles.paragraphStyle, fontStyle: "italic" }}>
        « {texteOuNull(p.motifNonCommissionne) ?? ""} »
      </Text>
      <Text style={emailStyles.paragraphStyle}>{t.suite}</Text>
    </EmailLayout>
  );
}

// ── Commission suspendue, puis libérée (contrat 2.3, art. 4.2 bis) ──────

export const apporteurCommissionSuspensionSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string => {
  const p = payload as Payload | undefined;
  const t =
    p?.prime === true ? COPY_DEMARRAGE.suspensionPrime : COPY_DEMARRAGE.commissionSuspension;
  return p?.etat === "levee" ? t.subjectLevee : t.subjectSuspendue;
};

export function ApporteurCommissionSuspensionEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t =
    p.prime === true
      ? { ...COPY_DEMARRAGE.commissionSuspension, ...COPY_DEMARRAGE.suspensionPrime }
      : COPY_DEMARRAGE.commissionSuspension;
  const levee = p.etat === "levee";
  return (
    <EmailLayout
      famille="B"
      preview={levee ? t.previewLevee : t.previewSuspendue}
      title={levee ? t.titleLevee : t.titleSuspendue}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      <Text style={emailStyles.paragraphStyle}>{levee ? t.levee : t.suspendue}</Text>
      {levee ? null : <Text style={emailStyles.paragraphStyle}>{t.suspendueSuite}</Text>}
    </EmailLayout>
  );
}

// ── Changement de régime de TVA (contrat 2.8, art. 4.7 et 6.3) ───────────

export const apporteurRegimeTvaSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  (payload as Payload | undefined)?.annule
    ? COPY_DEMARRAGE.regimeTva.subjectAnnule
    : COPY_DEMARRAGE.regimeTva.subject;

export function ApporteurRegimeTvaEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.regimeTva;
  const annule = p.annule === true;
  return (
    <EmailLayout
      famille="B"
      preview={annule ? t.previewAnnule : t.preview}
      title={annule ? t.titleAnnule : t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      {/* Salutation ET information sur la même ligne (aperçu de la boîte de réception, §3.6). */}
      <Text style={emailStyles.paragraphStyle}>
        {`${bonjour(prenomDe(p))} ${
          annule
            ? t.annule(texteOuNull(p.effetAu) ?? "")
            : t.texte(
                texteOuNull(p.regime) ?? "",
                texteOuNull(p.numeroTva) ?? "",
                texteOuNull(p.effetAu) ?? "",
              )
        }`}
      </Text>
    </EmailLayout>
  );
}

// ── Commission annulée après l'avoir du client (art. 4.5) ───────────────

type VarianteAvoirClient = "reduite" | "annulee" | "reprise";

/** Variante demandée par le payload ; toute autre valeur (ou aucune) = le texte « retenue » actuel. */
function varianteAvoirClient(p: Payload | undefined): VarianteAvoirClient | null {
  const v = p?.variante;
  return v === "reduite" || v === "annulee" || v === "reprise" ? v : null;
}

export const apporteurCommissionAvoirClientSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string => {
  const v = varianteAvoirClient(payload as Payload | undefined);
  return v
    ? COPY_DEMARRAGE.commissionAvoirClient.variantes[v].subject
    : COPY_DEMARRAGE.commissionAvoirClient.subject;
};

export function ApporteurCommissionAvoirClientEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.commissionAvoirClient;
  const v = varianteAvoirClient(p);
  const variante = v ? t.variantes[v] : null;
  const corps = variante
    ? variante.texte(
        texteOuNull(v === "reprise" ? p.repris : p.avant) ?? "la somme concernée",
        texteOuNull(p.apres) ?? "",
        texteOuNull(p.annulationLe) ?? "",
      )
    : t.texte;
  return (
    <EmailLayout
      famille="B"
      preview={variante ? variante.preview : t.preview}
      title={variante ? variante.title : t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      <Text style={emailStyles.paragraphStyle}>{corps}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {v === "reprise" ? t.suiteReprise : variante ? t.suiteVariante : t.suite}
      </Text>
    </EmailLayout>
  );
}

// ── Dossier bien reçu (à la signature de l'apporteur) ────────────────────

export const apporteurDossierRecuSubject = (
  _locale: Locale,
  _payload?: Record<string, unknown>,
): string => COPY_DEMARRAGE.dossierRecu.subject;

export function ApporteurDossierRecuEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.dossierRecu;
  const url = texteOuNull(p.dossierUrl);
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(url ? { cta: { label: t.cta, href: url }, ctaSecret: true } : {})}
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      <Text style={emailStyles.paragraphStyle}>{t.texte}</Text>
      <Text style={emailStyles.paragraphStyle}>{t.suite}</Text>
      {url ? <Text style={emailStyles.paragraphStyle}>{t.lien}</Text> : null}
    </EmailLayout>
  );
}

// ── Virement fait (bouton « Virement fait » de la console) ───────────────

export const apporteurVirementFaitSubject = (
  _locale: Locale,
  _payload?: Record<string, unknown>,
): string =>
  (_payload as Payload | undefined)?.prime === true
    ? COPY_DEMARRAGE.virementPrime.title
    : COPY_DEMARRAGE.virementFait.subject;

export function ApporteurVirementFaitEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t =
    p.prime === true
      ? { ...COPY_DEMARRAGE.virementFait, ...COPY_DEMARRAGE.virementPrime }
      : COPY_DEMARRAGE.virementFait;
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{bonjour(prenomDe(p))}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {t.texte(
          texteOuNull(p.montant) ?? "",
          texteOuNull(p.numeros) ?? "",
          texteOuNull(p.dateVirement) ?? "",
          texteOuNull(p.compteFin) ?? "",
        )}
      </Text>
      <Text style={emailStyles.paragraphStyle}>{t.suite}</Text>
      <Text style={emailStyles.paragraphStyle}>{t.merci}</Text>
    </EmailLayout>
  );
}

// ── Interne : un dossier à vérifier ──────────────────────────────────────

export const apporteurDossierAVerifierSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  COPY_DEMARRAGE.interneAVerifier.subject(
    texteOuNull((payload as Payload | undefined)?.contactName) ?? "",
  );

export function ApporteurDossierAVerifierEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.interneAVerifier;
  const url = texteOuNull(p.lienConsole);
  return (
    <EmailLayout
      famille="A"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      {...(url ? { cta: { label: t.cta, href: url }, ctaSecret: true } : {})}
    >
      <Text style={emailStyles.paragraphStyle}>{t.texte(texteOuNull(p.contactName) ?? "")}</Text>
    </EmailLayout>
  );
}

// ── Kbis à déposer (chantier #39, PR 1) ──────────────────────────────────

export const apporteurKbisADeposerSubject = (
  _locale: Locale,
  payload?: Record<string, unknown>,
): string =>
  (payload as Payload | undefined)?.relance === 1
    ? COPY_DEMARRAGE.kbisADeposer.subjectRelance
    : COPY_DEMARRAGE.kbisADeposer.subject;

const textePrincipalKbis = (p: Payload): string =>
  (p.relance === 1
    ? COPY_DEMARRAGE.kbisADeposer.paragraphesRelance
    : COPY_DEMARRAGE.kbisADeposer.paragraphes
  ).join("\n\n");

/**
 * Le texte (par défaut ou réécrit) découpé autour du bouton. `{lien}` seul dans un paragraphe
 * place le bouton À CET ENDROIT (ce qui précède, puis le bouton, puis `apres`) ; `{lien}` au
 * milieu d'une phrase devient « le bouton ci-dessous ». Aucune URL n'entre jamais dans le texte.
 */
function decouperAutourDuBouton(
  paragraphes: string[],
  avecBouton: boolean,
): { avant: string[]; apres: string[] } {
  const t = COPY_DEMARRAGE.kbisADeposer;
  const mot = avecBouton ? t.ceBouton : t.sansBouton;
  const seul = (x: string) => x.trim() === "{lien}";
  const pos = avecBouton ? paragraphes.findIndex(seul) : -1;
  const net = (xs: string[]) => xs.filter((x) => !seul(x)).map((x) => x.replace(/\{lien\}/g, mot));
  if (pos < 0) return { avant: net(paragraphes), apres: [] };
  return { avant: net(paragraphes.slice(0, pos)), apres: net(paragraphes.slice(pos + 1)) };
}

/** La salutation ouvre le message, SEULE sur sa ligne : une seule forme pour toute la famille apporteur. */
const avecSalutation = (salut: string, paragraphes: string[]): string[] => [salut, ...paragraphes];

export function ApporteurKbisADeposerEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.kbisADeposer;
  const relance = p.relance === 1;
  const url = texteOuNull(p.dossierUrl);
  const prenom = prenomDe(p);
  const brut = paragraphesLibres(p.texteLibre) ?? paragraphesLibres(textePrincipalKbis(p)) ?? [];
  const { avant, apres } = decouperAutourDuBouton(
    brut.map((x) => remplirModele(x, { prenom })),
    url !== null,
  );
  return (
    <EmailLayout
      famille="B"
      preview={relance ? t.previewRelance : t.preview}
      title={relance ? t.titleRelance : t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(url ? { cta: { label: t.cta, href: vers(url, "#depot") }, ctaSecret: true } : {})}
      {...(apres.length > 0 ? { apresCta: <TexteLibre paragraphes={apres} /> } : {})}
    >
      <TexteLibre paragraphes={avecSalutation(bonjour(prenom), avant)} />
    </EmailLayout>
  );
}

/**
 * Les valeurs des variables d'un modèle, lues dans la charge d'un envoi : `{prenom}` (premier mot),
 * `{entreprise}`, `{date}`, `{motif}` (la phrase du motif de refus, avec l'attente s'il y en a une),
 * `{personne}`, `{apporteur}`. Une valeur absente est une chaîne vide (le repli du texte par défaut
 * s'applique). Pur.
 */
export function valeursModele(payload: Record<string, unknown>): ValeursModele {
  const p = payload as Payload;
  const t = COPY_DEMARRAGE.presentationRefusee;
  const m = lireMotif(p.motif);
  const attente = m === "pas-disponible" && p.attente ? t.attente[p.attente] : undefined;
  return {
    prenom: prenomDe(p),
    entreprise: texteOuNull(p.entreprise) ?? "",
    date: texteOuNull(p.datePresentation) ?? "",
    motif: [t.motif[m], attente].filter(Boolean).join(" "),
    personne: texteOuNull(p.personnePresentee) ?? "",
    apporteur: texteOuNull(p.nomApporteur) ?? "",
  };
}

/**
 * L'objet réécrit d'un gabarit MODIFIABLE (`objetLibre`), variables remplies ; `null` pour tout
 * autre gabarit ou un objet vide (l'objet par défaut s'applique). Pur.
 */
export function objetLibrePourGabarit(
  gabarit: string,
  payload: Record<string, unknown>,
): string | null {
  if (!estTexteModifiable(gabarit)) return null;
  const objet = objetLibreOuNull(payload.objetLibre);
  if (objet === null) return null;
  return objetLibreOuNull(remplirModele(objet, valeursModele(payload)));
}

// ── Texte par défaut (pré-remplit la zone « Modifier le texte » de la console) ──

/** Gabarits dont Will peut réécrire le texte principal avant l'envoi. */
export const GABARITS_TEXTE_MODIFIABLE = [
  "apporteur-dossier-lien",
  "apporteur-dossier-a-completer",
  "apporteur-pieces-a-renvoyer",
  "apporteur-dossier-refuse",
  "apporteur-contrat-signe",
  "apporteur-presentation-recue",
  "apporteur-presentation-refusee",
  "entreprise-prise-de-contact-apporteur",
  "apporteur-kbis-a-deposer",
] as const;

export type GabaritTexteModifiable = (typeof GABARITS_TEXTE_MODIFIABLE)[number];

export function estTexteModifiable(g: string): g is GabaritTexteModifiable {
  return (GABARITS_TEXTE_MODIFIABLE as readonly string[]).includes(g);
}

/**
 * Le texte principal du gabarit, en texte brut, tel que l'e-mail le dit par défaut :
 * paragraphes séparés par une ligne vide, SANS le « Bonjour » (le gabarit l'ajoute),
 * sans le bouton, la signature, ni l'information RGPD (conservés autour du texte).
 * Pur. `null` pour un gabarit dont le texte n'est pas modifiable.
 */
export function texteParDefaut(gabarit: string, payload: Record<string, unknown>): string | null {
  if (!estTexteModifiable(gabarit)) return null;
  const p = payload as Payload;
  const mot = texteOuNull(p.motPersonnel);
  const avecMot = assemblerParagraphes;
  const liste = listeTexte;

  switch (gabarit) {
    case "apporteur-dossier-lien": {
      const t = COPY_DEMARRAGE.dossierLien;
      const intro = introDossierLien(p);
      return avecMot([mot, intro, liste(t.etapes, true), t.ensuite]);
    }
    case "apporteur-dossier-a-completer": {
      // Les pièces à retransmettre restent listées par le gabarit, sous ce texte.
      const t = COPY_DEMARRAGE.aCompleter;
      return avecMot([t.intro, mot ? `${t.note} ${mot}` : null, t.suite]);
    }
    case "apporteur-pieces-a-renvoyer": {
      // Les pièces demandées restent listées par le gabarit, sous ce texte.
      const t = COPY_DEMARRAGE.piecesARenvoyer;
      return avecMot([t.intro, mot ? `${t.note} ${mot}` : null, t.suite]);
    }
    case "apporteur-dossier-refuse": {
      const t = COPY_DEMARRAGE.refuse;
      return avecMot([t.texte, mot, t.fin]);
    }
    case "apporteur-contrat-signe": {
      const t = COPY_DEMARRAGE.contratSigne;
      const [e1, e2, e3] = payload.regleRendezVous === true ? t.ensuite : t.ensuiteSilence;
      return avecMot([
        mot,
        t.merci,
        `${t.presenterTitre}\n${t.presenter}\n${liste(t.champs)}`,
        t.prevenir,
        `${t.ensuiteTitre}\n1. ${e1}\n2. ${e2}\n3. ${e3(FENETRE_ATTRIBUTION_APPORTEUR_MOIS, lireDepart(payload.departSixMois))}`,
        `• ${t.parrainage(pourcent(PCT_PARRAINAGE), PARRAINAGE_MOIS)}`,
        t.paiement(p.auDix),
        "Votre contrat signé des deux parties est en pièce jointe.",
      ]);
    }
    case "apporteur-presentation-recue": {
      const t = COPY_DEMARRAGE.presentationRecue;
      return avecMot([
        mot,
        t.recu(texteOuNull(p.entreprise) ?? "", texteOuNull(p.datePresentation)),
        `${t.suiteTitre}\n${t.confirmation(texteOuNull(p.personnePresentee))}`,
        t.protection(FENETRE_ATTRIBUTION_APPORTEUR_MOIS, CONFIRMATION_TACITE_JOURS),
        t.relais,
      ]);
    }
    case "apporteur-presentation-refusee": {
      const t = COPY_DEMARRAGE.presentationRefusee;
      return avecMot([
        mot,
        t.merci(texteOuNull(p.entreprise) ?? "", texteOuNull(p.datePresentation)),
        t.motif[lireMotif(p.motif)],
        ...(lireMotif(p.motif) === "pas-disponible" && p.attente && t.attente[p.attente]
          ? [t.attente[p.attente]]
          : []),
        t.contester(REPONSE_CONTESTATION_JOURS),
        t.sansConsequence,
      ]);
    }
    case "entreprise-prise-de-contact-apporteur": {
      const t = COPY_DEMARRAGE.confirmation;
      return avecMot([
        t.presentation(texteOuNull(p.nomApporteur) ?? "", texteOuNull(p.entreprise)),
        t.quiSommesNous,
        t.proposition,
      ]);
    }
    case "apporteur-kbis-a-deposer":
      // `{lien}` = le bouton (le gabarit le place) ; jamais d'URL dans le texte.
      return textePrincipalKbis(p);
  }
}

/**
 * Le texte par défaut ÉCRIT EN VARIABLES (`{entreprise}`, `{date}`, `{motif}`, `{personne}`,
 * `{apporteur}`) : ce que la console propose à l'édition d'un modèle. Aucune valeur d'exemple n'y
 * entre jamais. Pur. `null` pour un gabarit dont le texte n'est pas modifiable.
 */
export function texteParDefautEnVariables(gabarit: string): string | null {
  if (!estTexteModifiable(gabarit)) return null;
  if (gabarit === "apporteur-presentation-refusee") {
    const t = COPY_DEMARRAGE.presentationRefusee;
    return assemblerParagraphes([
      t.merci("{entreprise}", "{date}"),
      "{motif}",
      t.contester(REPONSE_CONTESTATION_JOURS),
      t.sansConsequence,
    ]);
  }
  return texteParDefaut(gabarit, {
    entreprise: "{entreprise}",
    datePresentation: "{date}",
    personnePresentee: "{personne}",
    nomApporteur: "{apporteur}",
    regleRendezVous: true,
  });
}

/** Les variables que chaque gabarit sait remplir (en plus de `{prenom}`, et de `{lien}` pour le Kbis). */
export const VARIABLES_DU_GABARIT: Record<GabaritTexteModifiable, readonly string[]> = {
  "apporteur-dossier-lien": ["{prenom}"],
  "apporteur-dossier-a-completer": ["{prenom}"],
  "apporteur-pieces-a-renvoyer": ["{prenom}"],
  "apporteur-dossier-refuse": ["{prenom}"],
  "apporteur-contrat-signe": ["{prenom}"],
  "apporteur-presentation-recue": ["{prenom}", "{entreprise}", "{date}", "{personne}"],
  "apporteur-presentation-refusee": ["{prenom}", "{entreprise}", "{date}", "{motif}"],
  "entreprise-prise-de-contact-apporteur": ["{prenom}", "{entreprise}", "{apporteur}"],
  "apporteur-kbis-a-deposer": ["{prenom}", "{lien}"],
};
