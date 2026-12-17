/**
 * Console apporteurs : registre des interrupteurs du réseau (IMP-42).
 *
 * Deux familles, deux mécanismes, AUCUN changé :
 *  - `equipe.*` : ligne `SiteSetting`, lue par `lireInterrupteursEquipe`, écrite par
 *    `ecrireInterrupteurEquipe` (bascule possible depuis l'écran, super administrateur seul) ;
 *  - `APPORTEUR_*` : variables d'environnement posées dans Coolify. L'écran les LIT, il ne les écrit jamais.
 *
 * Les textes « ce que ça change » des `equipe.*` viennent de `LIBELLES_INTERRUPTEURS` (une seule source).
 * Pur : aucun accès base, aucun import Next.
 */
import { CLES_EQUIPE, type CleEquipe } from "@/server/equipe/interrupteurs";

/** Ce que l'interrupteur touche, quand c'est sensible. */
export type NatureRisque = "argent" | "envois";

export const MESSAGE_RISQUE: Readonly<Record<NatureRisque, string>> = {
  argent:
    "Attention : cet interrupteur touche à l'argent des apporteurs (commissions, primes, paiements ou droits liés).",
  envois:
    "Attention : cet interrupteur peut faire partir des e-mails ou des messages vers des apporteurs ou leurs clients.",
};

/** Interrupteurs `equipe.*` sensibles. Une clé absente de cette table n'a pas d'avertissement. */
export const RISQUES_EQUIPE: Readonly<Partial<Record<CleEquipe, NatureRisque>>> = {
  [CLES_EQUIPE.affectationForcee]: "argent",
  [CLES_EQUIPE.affectationAutoPage]: "argent",
  [CLES_EQUIPE.accordV3]: "argent",
  [CLES_EQUIPE.invitationAuto]: "envois",
  [CLES_EQUIPE.rappels]: "envois",
  [CLES_EQUIPE.invitationGroupee]: "envois",
  [CLES_EQUIPE.informerCollaborateur]: "envois",
  [CLES_EQUIPE.relancesEntreprise]: "envois",
  [CLES_EQUIPE.gardeTemoinClient]: "envois",
  [CLES_EQUIPE.gardeDemandes]: "envois",
  [CLES_EQUIPE.fenetreRappel]: "envois",
};

export interface VariableApporteur {
  nom: string;
  libelle: string;
  effet: string;
  risque?: NatureRisque;
}

/** Variables `APPORTEUR_*` « ENABLED » : vraies seulement si la valeur est exactement « true ». Lecture seule. */
export const VARIABLES_APPORTEUR: readonly VariableApporteur[] = [
  {
    nom: "APPORTEUR_ESPACE_V10_ENABLED",
    libelle: "Nouvel espace apporteur (V10)",
    effet: "Tous les apporteurs voient le nouveau design de leur espace.",
  },
  {
    nom: "APPORTEUR_CONSOLE_V10_ENABLED",
    libelle: "Nouvelle console apporteurs (V10)",
    effet: "La console affiche la nouvelle barre de section et le nouveau fil d'Ariane.",
  },
  {
    nom: "APPORTEUR_ESPACE_DEMARRAGE_ENABLED",
    libelle: "Carte « Bien démarrer »",
    effet: "Le premier jour, l'apporteur voit la carte « Bien démarrer ».",
  },
  {
    nom: "APPORTEUR_CARTE_VISITE_ENABLED",
    libelle: "Carte de visite",
    effet: "L'apporteur accède à sa carte de visite.",
  },
  {
    nom: "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    libelle: "Fiches de supports",
    effet: "Les fiches de supports apparaissent dans « Mes supports ».",
  },
  {
    nom: "APPORTEUR_KIT_RESEAUX_ENABLED",
    libelle: "Kit réseaux",
    effet: "Le kit réseaux sociaux est proposé à l'apporteur.",
  },
  {
    nom: "APPORTEUR_MES_COMMISSIONS_ENABLED",
    libelle: "Page « Mes commissions »",
    effet: "L'apporteur voit ses commissions dans son espace.",
    risque: "argent",
  },
  {
    nom: "APPORTEUR_CHALLENGES_CONSOLE_ENABLED",
    libelle: "Challenges : console",
    effet: "La console propose la gestion des challenges.",
  },
  {
    nom: "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    libelle: "Challenges : espace apporteur",
    effet: "Les challenges publiés sont visibles dans l'espace apporteur.",
  },
  {
    nom: "APPORTEUR_CHALLENGES_PRIMES_ENABLED",
    libelle: "Challenges : primes",
    effet: "Les primes de challenge peuvent être calculées et validées.",
    risque: "argent",
  },
  {
    nom: "APPORTEUR_CHALLENGES_ANNONCE_ENABLED",
    libelle: "Challenges : annonce au réseau",
    effet: "L'annonce d'un challenge peut partir par e-mail à tout le réseau.",
    risque: "envois",
  },
  {
    nom: "APPORTEUR_CHANGEMENT_EMAIL_ENABLED",
    libelle: "Changement d'adresse e-mail",
    effet: "L'apporteur peut demander à changer son adresse e-mail.",
  },
  {
    nom: "APPORTEUR_CHANGEMENT_IBAN_ENABLED",
    libelle: "Changement de compte bancaire",
    effet: "L'apporteur peut demander à changer le compte sur lequel il est payé.",
    risque: "argent",
  },
  {
    nom: "APPORTEUR_COMMISSION_TEST_ENABLED",
    libelle: "Commission d'essai",
    effet: "Le calcul de commission d'essai est disponible.",
    risque: "argent",
  },
  {
    nom: "APPORTEUR_PAIEMENT_TELEGRAM_ENABLED",
    libelle: "Paiement : annonce Telegram",
    effet: "Les paiements sont annoncés sur Telegram.",
    risque: "argent",
  },
  {
    nom: "APPORTEUR_PAIEMENT_TELEGRAM_BOUTON_ENABLED",
    libelle: "Paiement : bouton Telegram",
    effet: "Le bouton de validation d'un paiement fonctionne depuis Telegram.",
    risque: "argent",
  },
  {
    nom: "APPORTEUR_PILOTAGE_CONSOLE_ENABLED",
    libelle: "Pilotage du réseau",
    effet: "La console propose l'écran de pilotage du réseau.",
  },
  {
    nom: "APPORTEUR_RETOURS_ENABLED",
    libelle: "Retours des apporteurs",
    effet: "Les retours des apporteurs sont recueillis et affichés dans la console.",
  },
];

export type EtatBasculeInterrupteur =
  { ok: true; message: string; actif: boolean } | { ok: false; error: string };
