/**
 * Émetteurs des e-mails de l'offre de priorité à l'APPORTEUR (arrivée, rappel, fin d'offre). Ils mettent en file par la
 * file existante (`envoyer`) ; les textes sont dans `src/lib/email/templates/demande-garde.tsx`.
 *
 * Décision du 17/12/2026 : AUCUN e-mail de vérification ou de contrôle envers le client (ni « témoin », ni « Rien reçu ? »,
 * ni choix de créneau) ; plus d'e-mail de dérogation ni d'annulation (il n'y a ni blocage ni fausse déclaration).
 *
 * Verdict G4 : AUCUNE coordonnée du client (nom, fonction, téléphone, message) dans ces e-mails : elles ne viennent
 * qu'après l'acceptation, dans l'espace de l'apporteur.
 *
 * ⛔ TOUT est derrière `equipe.garde_demandes`, éteint par défaut (lecture sûre : clé absente ou erreur = éteint) :
 * éteint, retour « interrupteur-eteint », AUCUNE écriture, AUCUN envoi, AUCUNE migration.
 *
 * Aucune donnée personnelle dans les identifiants de job (`<gabarit>-<demandeId>`) ni dans les retours. Les
 * appelants fournissent des valeurs DÉJÀ mises en forme (heures de Paris, dates). Un job par gabarit et par demande
 * (même identifiant = un seul envoi).
 */
import { envoyer, type GabaritApporteur } from "@/features/apporteurs-reseau/envois";
import { type ResultatEnvoi } from "@/server/email/envoi-monde";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const estIdentifiantDemande = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export type RefusEmailGarde = "interrupteur-eteint" | "donnees-manquantes";
export type ResultatEmailGarde = ResultatEnvoi | RefusEmailGarde;

export type GabaritGardeApporteur = Extract<
  GabaritApporteur,
  "garde-collaborateur-arrivee" | "garde-collaborateur-rappel" | "garde-collaborateur-reprise"
>;

/** Champs que les gabarits lisent (valeurs déjà mises en forme ; tout est borné au rendu). */
export interface DonneesGardeApporteur {
  entreprise: string;
  metier?: string;
  villeEntreprise?: string;
  /** Seule indication sur le client avant l'acceptation : a-t-il accepté d'être rappelé ? */
  rappelSouhaite?: boolean;
  limite?: string;
}

/** Champs requis par gabarit : sans eux, rien ne part (jamais un e-mail aux trous). */
const REQUIS: Record<GabaritGardeApporteur, ReadonlyArray<keyof DonneesGardeApporteur>> = {
  "garde-collaborateur-arrivee": ["entreprise", "limite"],
  "garde-collaborateur-rappel": ["entreprise", "limite"],
  "garde-collaborateur-reprise": ["entreprise", "limite"],
};

export async function envoyerEmailApporteurGarde(e: {
  gabarit: GabaritGardeApporteur;
  apporteurId: string;
  destinataire: string;
  demandeId: string;
  donnees: DonneesGardeApporteur;
}): Promise<ResultatEmailGarde> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes))) return "interrupteur-eteint";
  if (!estIdentifiantDemande(e.demandeId) || !e.destinataire) return "donnees-manquantes";
  for (const champ of REQUIS[e.gabarit]) {
    if (!e.donnees[champ]) return "donnees-manquantes";
  }
  return envoyer({
    gabarit: e.gabarit,
    destinataire: e.destinataire,
    entityType: "ApporteurReseau",
    entityId: e.apporteurId,
    jobId: `${e.gabarit}-${e.demandeId}`,
    payload: { ...e.donnees, demandeId: e.demandeId },
  });
}
