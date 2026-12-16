/**
 * Ce que l'écran dit d'une réponse écrite à la main : UN SEUL endroit pour les libellés (fil,
 * historique, composeur), lot L4b.
 *
 * ## Honnêteté
 *
 * « Partie » veut dire « acceptée par notre service d'envoi », jamais « arrivée ». Un message n'est
 * « Reçue » que sur PREUVE (la personne a répondu). « Aucun refus signalé » n'est écrit que si le
 * suivi des refus (le webhook du relais) a donné signe de vie dans les 7 derniers jours : s'il est
 * muet, l'absence de refus ne prouve rien et l'écran le dit.
 *
 * Module PUR (aucun accès base, ni réseau, ni horloge cachée) : `maintenant` est un paramètre.
 * Il n'importe que des modules eux-mêmes purs.
 */

import { redactEmail } from "@/lib/pii-redaction";
import { motifDitAdresseInexistante } from "@/server/email/domaine-d-envoi";
import { estIssueInconnue } from "./reponse-manuelle-etat";

/** Le webhook est dit « muet » au-delà de ce délai sans aucun appel (7 jours). */
export const DELAI_WEBHOOK_MUET_MS = 7 * 24 * 3600_000;

/** Passé ce délai sans refus signalé, on écrit « Aucun refus signalé » (72 h). */
export const DELAI_SANS_REFUS_MS = 72 * 3600_000;

export type CodeEtatLivraison =
  | "en-attente"
  | "nouvel-essai"
  | "partie"
  | "aucun-refus"
  | "recue"
  | "retardee"
  | "non-remise-adresse"
  | "non-remise-refusee"
  | "indesirable"
  | "echec"
  | "incertain"
  | "remise";

/** Le ton visuel ; la forme (`symbole`) et le libellé disent la même chose : jamais la couleur seule. */
export type TonEtatLivraison = "neutre" | "succes" | "attention" | "danger";

export interface EtatLivraison {
  code: CodeEtatLivraison;
  /** Le libellé court, en gras à l'écran. */
  libelle: string;
  /** La suite de la phrase (date, explication), ou `null`. */
  precision: string | null;
  /** Avertissement à part (suivi des refus indisponible), ou `null`. */
  avertissement: string | null;
  ton: TonEtatLivraison;
  /** ◌ attente · ✓ partie · ✓✓ reçue · ⏳ retardée · ✕ non remise · ? incertain. */
  symbole: string;
}

/** Les champs d'une `SubmissionReply` dont l'état dépend. Les colonnes L4a peuvent manquer. */
export interface ReponseALire {
  deliveryStatus: string;
  sentAt: Date | null;
  errorMsg: string | null;
  livraisonEvenement?: string | null;
  livraisonMotif?: string | null;
  /** Date de la réponse de la personne, si une ligne reçue est rattachée (lot L5) ; sinon absent. */
  reponseDeLaPersonneLe?: Date | null;
}

export interface ContexteLivraison {
  /** Dernier appel authentifié du webhook (ISO ou `Date`), `null` si jamais vu. */
  dernierAppelWebhook: string | Date | null;
  maintenant: Date;
}

/**
 * Date et heure de Paris en toutes lettres courtes : « le 11/12 à 10 h 30 ».
 * Un seul formateur, pour que l'écran et Telegram disent la même heure (changement d'heure compris).
 */
export function dateHeureParis(d: Date): string {
  const parties = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const v = (type: string): string => parties.find((p) => p.type === type)?.value ?? "";
  // L'heure sans zéro de tête (« 9 h 05 »), quelle que soit la façon dont la locale l'écrit.
  return `le ${v("day")}/${v("month")} à ${Number(v("hour"))} h ${v("minute")}`;
}

function enMs(d: string | Date | null): number | null {
  if (d === null) return null;
  const ms = typeof d === "string" ? Date.parse(d) : d.getTime();
  return Number.isNaN(ms) ? null : ms;
}

/** Le suivi des refus a-t-il donné signe de vie depuis moins de 7 jours ? */
export function webhookVivant(c: ContexteLivraison): boolean {
  const dernier = enMs(c.dernierAppelWebhook);
  if (dernier === null) return false;
  return c.maintenant.getTime() - dernier <= DELAI_WEBHOOK_MUET_MS;
}

const AVERTISSEMENT_SUIVI_INDISPONIBLE = "Suivi des refus indisponible en ce moment.";

const ESSAI_EN_COURS = /^Essai \d+\/\d+/;

/**
 * L'état affiché d'une réponse. Priorité : l'état de la base d'abord (échec, rebond, plainte),
 * puis ce que l'on sait d'une réponse partie.
 */
export function etatLivraison(r: ReponseALire, c: ContexteLivraison): EtatLivraison {
  switch (r.deliveryStatus) {
    case "pending":
      return ESSAI_EN_COURS.test(r.errorMsg ?? "")
        ? etat("nouvel-essai", "Envoi en cours, nouvel essai automatique", "neutre", "◌")
        : etat("en-attente", "En attente d'envoi", "neutre", "◌");
    case "failed":
      return estIssueInconnue(r.errorMsg)
        ? etat(
            "incertain",
            "Envoi incertain : à vérifier dans ZeptoMail avant de renvoyer",
            "attention",
            "?",
          )
        : etat("echec", "Échec : rien n'est parti", "danger", "✕");
    case "bounced":
      return motifDitAdresseInexistante(r.livraisonMotif)
        ? etat("non-remise-adresse", "Non remise : l'adresse n'existe pas", "danger", "✕")
        : etat(
            "non-remise-refusee",
            "Non remise : refusée par la messagerie de la personne",
            "danger",
            "✕",
          );
    case "complained":
      return etat("indesirable", "Signalée comme indésirable par la personne", "danger", "✕");
    case "delivered":
      // Aucun code n'écrit `delivered` tant que le relais n'envoie pas d'événement « remis » :
      // si la valeur est là, c'est qu'un vrai événement l'a posée.
      return etat("remise", "Remise confirmée par la messagerie de la personne", "succes", "✓✓");
    case "sent":
      return etatReponsePartie(r, c);
    default:
      return etat("en-attente", "En attente d'envoi", "neutre", "◌");
  }
}

function etatReponsePartie(r: ReponseALire, c: ContexteLivraison): EtatLivraison {
  // Preuve : la personne a répondu. Rien ne vaut cela.
  if (r.reponseDeLaPersonneLe) {
    return etat(
      "recue",
      "Reçue",
      "succes",
      "✓✓",
      `la personne a répondu ${dateHeureParis(r.reponseDeLaPersonneLe)}`,
    );
  }
  if (r.livraisonEvenement === "rebond-mou") {
    return etat(
      "retardee",
      "Retardée",
      "attention",
      "⏳",
      "boîte pleine ou serveur indisponible ; notre service réessaie",
    );
  }
  const vivant = webhookVivant(c);
  const age = r.sentAt ? c.maintenant.getTime() - r.sentAt.getTime() : 0;
  const acceptee = r.sentAt
    ? `acceptée par notre service d'envoi ${dateHeureParis(r.sentAt)}`
    : "acceptée par notre service d'envoi";
  if (!vivant) {
    return {
      ...etat("partie", "Partie", "neutre", "✓", acceptee),
      avertissement: AVERTISSEMENT_SUIVI_INDISPONIBLE,
    };
  }
  if (age >= DELAI_SANS_REFUS_MS) {
    return etat(
      "aucun-refus",
      "Aucun refus signalé",
      "succes",
      "✓",
      "elle est très probablement arrivée (boîte de réception ou indésirables)",
    );
  }
  return etat("partie", "Partie", "neutre", "✓", acceptee);
}

function etat(
  code: CodeEtatLivraison,
  libelle: string,
  ton: TonEtatLivraison,
  symbole: string,
  precision: string | null = null,
): EtatLivraison {
  return { code, libelle, precision, avertissement: null, ton, symbole };
}

/** Adresse dans un texte libre : tout ce qui entoure un « @ », sans espace ni séparateur courant. */
const ADRESSE_DANS_TEXTE = /[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g;

/**
 * Masque toute adresse d'un diagnostic du serveur distant (« 550 5.1.1 <jean@x.fr>: user unknown »)
 * avant écriture en base : par `redactEmail` (première lettre + `****` + domaine). Borné à
 * 300 caractères. Rend `null` pour un motif vide.
 */
export function masquerMotifLivraison(motif: string | null | undefined): string | null {
  const brut = (motif ?? "").trim();
  if (brut === "") return null;
  return brut.replace(ADRESSE_DANS_TEXTE, (adresse) => redactEmail(adresse)).slice(0, 300);
}
