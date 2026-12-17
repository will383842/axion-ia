/**
 * Émetteurs des 8 e-mails du régime garde (lot L5). Ils mettent en file par la file existante (`envoyer` pour
 * le collaborateur, `enqueueEmail` pour le client) ; les textes sont dans `src/lib/email/templates/demande-garde.tsx`.
 *
 * ⛔ TOUT est derrière les interrupteurs, éteints par défaut (lecture sûre : clé absente ou erreur = éteint) :
 *   · `equipe.garde_demandes`      : les six e-mails du collaborateur et le témoin client ;
 *   · `equipe.garde_temoin_client` : les e-mails et pages du client (et l'e-mail « créneau choisi » du collaborateur,
 *     qui n'existe que si la page client existe).
 * Éteint : retour « interrupteur-eteint », AUCUNE écriture, AUCUN envoi, AUCUNE migration.
 *
 * Aucune donnée personnelle dans les identifiants de job (`<gabarit>-<demandeId>`) ni dans les retours. Les
 * appelants (moteur L3, console) fournissent des valeurs DÉJÀ mises en forme (heures de Paris, dates).
 *
 * Idempotence : un job par gabarit et par demande (même identifiant = un seul envoi), plus, pour le témoin, un
 * marqueur `client_temoin_envoye_at` posé sous condition (`null`).
 */
import { envoyer, type GabaritApporteur } from "@/features/apporteurs-reseau/envois";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import {
  adresseLienClient,
  estIdentifiantDemande,
  signerLienClient,
  type ActionLienClient,
} from "@/lib/equipe/lien-demande-client";
import {
  jobIdSansDeuxPoints,
  resultatDeLEnfilage,
  type ResultatEnvoi,
} from "@/server/email/envoi-monde";
import { enqueueEmail } from "@/server/queue/queues";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

/**
 * Numéro de l'article de l'avenant qui fonde l'annulation (e-mail n° 6). À fixer avec l'avocat : tant qu'il est
 * `null`, cet e-mail NE PART PAS (jamais un numéro inventé, jamais un crochet dans un e-mail).
 */
export const ARTICLE_AVENANT_FAUSSE_DECLARATION: string | null = null;

export type RefusEmailGarde = "interrupteur-eteint" | "donnees-manquantes" | "article-a-fixer";
export type ResultatEmailGarde = ResultatEnvoi | RefusEmailGarde;

export type GabaritGardeApporteur = Extract<
  GabaritApporteur,
  | "garde-collaborateur-arrivee"
  | "garde-collaborateur-rappel"
  | "garde-collaborateur-reprise"
  | "garde-collaborateur-creneau"
  | "garde-collaborateur-derogation"
  | "garde-collaborateur-annulee"
>;
export type GabaritGardeClient = "garde-client-temoin" | "garde-client-message";

/** Champs que les gabarits lisent (valeurs déjà mises en forme ; tout est borné au rendu). */
export interface DonneesGardeApporteur {
  entreprise: string;
  contact?: string;
  fonction?: string;
  metier?: string;
  villeEntreprise?: string;
  telephone?: string;
  message?: string;
  limite?: string;
  rappelA?: string;
  dateFin?: string;
  creneauCourt?: string;
  creneauLong?: string;
  accord?: "f" | "m";
}

/** Champs requis par gabarit : sans eux, rien ne part (jamais un e-mail aux trous). */
const REQUIS: Record<GabaritGardeApporteur, ReadonlyArray<keyof DonneesGardeApporteur>> = {
  "garde-collaborateur-arrivee": ["entreprise", "contact", "limite"],
  "garde-collaborateur-rappel": ["entreprise", "contact", "limite"],
  "garde-collaborateur-reprise": ["entreprise", "limite", "dateFin"],
  "garde-collaborateur-creneau": ["entreprise", "contact", "creneauCourt", "creneauLong"],
  "garde-collaborateur-derogation": ["entreprise", "dateFin"],
  "garde-collaborateur-annulee": ["entreprise"],
};

/** Le gabarit dépend-il aussi de la page client ? Alors il suit `garde_temoin_client`. */
const DEPEND_DU_CLIENT: ReadonlySet<GabaritGardeApporteur> = new Set([
  "garde-collaborateur-creneau",
]);

export async function envoyerEmailApporteurGarde(e: {
  gabarit: GabaritGardeApporteur;
  apporteurId: string;
  destinataire: string;
  demandeId: string;
  donnees: DonneesGardeApporteur;
}): Promise<ResultatEmailGarde> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes))) return "interrupteur-eteint";
  if (
    DEPEND_DU_CLIENT.has(e.gabarit) &&
    !(await interrupteurEquipeActif(CLES_EQUIPE.gardeTemoinClient))
  ) {
    return "interrupteur-eteint";
  }
  if (!estIdentifiantDemande(e.demandeId) || !e.destinataire) return "donnees-manquantes";
  for (const champ of REQUIS[e.gabarit]) {
    if (!e.donnees[champ]) return "donnees-manquantes";
  }
  if (e.gabarit === "garde-collaborateur-annulee" && !ARTICLE_AVENANT_FAUSSE_DECLARATION) {
    return "article-a-fixer";
  }
  return envoyer({
    gabarit: e.gabarit,
    destinataire: e.destinataire,
    entityType: "ApporteurReseau",
    entityId: e.apporteurId,
    jobId: `${e.gabarit}-${e.demandeId}`,
    payload: {
      ...e.donnees,
      demandeId: e.demandeId,
      ...(e.gabarit === "garde-collaborateur-annulee"
        ? { article: ARTICLE_AVENANT_FAUSSE_DECLARATION }
        : {}),
    },
  });
}

export interface DonneesGardeClient {
  /** Prénom du client (salutation). */
  prenom?: string;
  /** Accord du client : « f » = appelée, « m » = appelé. */
  accord?: "f" | "m";
  /** Prénom seul du collaborateur (jamais son nom, jamais son adresse). */
  collaborateur: string;
  accordCollaborateur?: "f" | "m";
  /** « aujourd'hui à 14 h 20 » : requis pour le témoin. */
  appelLe?: string;
}

/**
 * E-mail 7 (témoin) et 8 (message laissé). `recueAt` : date de réception de la demande, qui fixe l'échéance du
 * lien (30 jours). Le témoin pose `client_temoin_envoye_at` sous condition ; rejoué, il rend « deja ».
 */
export async function envoyerEmailClientGarde(e: {
  gabarit: GabaritGardeClient;
  demandeId: string;
  destinataire: string;
  recueAt: Date;
  donnees: DonneesGardeClient;
}): Promise<ResultatEmailGarde | "deja"> {
  if (
    !(await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes)) ||
    !(await interrupteurEquipeActif(CLES_EQUIPE.gardeTemoinClient))
  ) {
    return "interrupteur-eteint";
  }
  if (!estIdentifiantDemande(e.demandeId) || !e.destinataire || !e.donnees.collaborateur) {
    return "donnees-manquantes";
  }
  if (e.gabarit === "garde-client-temoin" && !e.donnees.appelLe) return "donnees-manquantes";

  const action: ActionLienClient = e.gabarit === "garde-client-temoin" ? "rien_recu" : "creneau";
  const jeton = signerLienClient(e.demandeId, action, e.recueAt);
  if (!jeton) return "donnees-manquantes";

  const temoin = e.gabarit === "garde-client-temoin";
  if (temoin) {
    const pris = await prisma.teamMemberDemande.updateMany({
      where: { id: e.demandeId, clientTemoinEnvoyeAt: null },
      data: { clientTemoinEnvoyeAt: new Date() },
    });
    if (pris.count !== 1) return "deja";
  }
  try {
    const r = await enqueueEmail(
      e.gabarit,
      e.destinataire,
      "fr",
      {
        ...e.donnees,
        demandeId: e.demandeId,
        lien: adresseLienClient(SITE_URL, e.demandeId, jeton),
      },
      {
        entityType: "TeamMemberDemande",
        entityId: e.demandeId,
        jobId: jobIdSansDeuxPoints(`${e.gabarit}-${e.demandeId}`) as string,
      },
    );
    const res = resultatDeLEnfilage(r);
    if (temoin && res !== "envoye" && res !== "en-validation") {
      await prisma.teamMemberDemande.updateMany({
        where: { id: e.demandeId },
        data: { clientTemoinEnvoyeAt: null },
      });
    }
    return res;
  } catch {
    if (temoin) {
      await prisma.teamMemberDemande
        .updateMany({ where: { id: e.demandeId }, data: { clientTemoinEnvoyeAt: null } })
        .catch(() => undefined);
    }
    return "indisponible";
  }
}
