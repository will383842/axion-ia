/**
 * Espace client (ADR 0086, lots L7 et L10) : « Mon compte », des lectures à l'écran. Présentation seulement, côté
 * serveur : aucune requête. Une feuille ouverte est un état de l'adresse, chaque geste un formulaire POST : tout
 * marche sans JavaScript.
 */
import {
  ChampsInvitation,
  Compte,
  type CompteProps,
  type ErreurInvitation,
  type FeuilleCompte,
  type PersonneEspace,
} from "@/components/espace-client/v2027/Compte";
import { BoutonAction } from "@/components/espace-client/v2027/Elements";
import { dayKeyInParis } from "@/lib/calendar-grid";
import { NOM_NON_RENSEIGNE } from "@/server/espace-client/acces/membre";
import type { MembreConnecte } from "@/server/espace-client/acces/session";
import type { MesPersonnes, PersonneLue } from "@/server/espace-client/lecture/personnes";
import { CHEMIN_COMPTE, type MonCompte } from "@/server/espace-client/lecture/types";
import {
  CHEMIN_CONFIRMER,
  CHEMIN_DEMANDER,
  CHEMIN_INVITER,
  CHEMIN_QUITTER,
  CHEMIN_QUITTER_PARTOUT,
  CHEMIN_RENVOYER,
  CHEMIN_RETIRER,
} from "@/server/espace-client/routes";

import {
  ACCES_RETIRE,
  AUTRE_DOMAINE,
  CHEMIN_FEUILLE_INVITER,
  CODES_DE_CHAMP,
  CODES_DE_PAGE,
  INVITATION_ENVOYEE,
  type CodeDeChamp,
  type CodeDePage,
} from "../compte/acces/_retour";
import { cadreDe, plage } from "./Espace";

/** Ce que l'adresse demande. Toute valeur inconnue, ou répétée, vaut « rien ». */
export type DemandeCompte = Readonly<Record<string, string | readonly string[] | undefined>>;

const ERREUR_DE_CHAMP: Readonly<Record<CodeDeChamp, ErreurInvitation>> = {
  prenom: { champ: "prenom", texte: "Écrivez son prénom en lettres, sans chiffre." },
  nom: { champ: "nom", texte: "Écrivez son nom en lettres, sans chiffre." },
  email: { champ: "email", texte: "Vérifiez son adresse e-mail." },
  role: { champ: "role", texte: "Choisissez son rôle." },
  deja_membre: { champ: "email", texte: "Cette adresse a déjà un accès. Elle est dans la liste." },
  boite_partagee: {
    champ: "email",
    texte: "Choisissez une adresse personnelle pour un responsable.",
  },
};

/** `envoi_impossible` ne dit jamais pourquoi : la cause reste au journal du serveur. */
const AVIS: Readonly<Record<CodeDePage, NonNullable<CompteProps["avis"]>>> = {
  liste_confirmee: { ton: "ok", titre: "C’est noté\u00a0: la liste est à jour." },
  deja_envoye: { ton: "neu", titre: "Déjà envoyé." },
  deja_connecte: { ton: "neu", titre: "Cette personne a déjà ouvert son espace." },
  quota_atteint: {
    ton: "err",
    titre: "Les 10 envois du jour sont atteints. Réessayez demain.",
  },
  envoi_impossible: { ton: "err", titre: "L’invitation n’a pas pu partir.", ecrire: true },
  dernier_responsable: {
    ton: "err",
    titre: "Un autre responsable doit d’abord ouvrir son espace.",
  },
  liste_changee: { ton: "err", titre: "La liste a changé. Vérifiez-la de nouveau." },
  trop_d_essais: { ton: "err", titre: "L’action n’a pas abouti. Réessayez plus tard." },
};

const parmi = <C extends string>(codes: readonly C[], valeur: unknown): C | undefined =>
  codes.find((c) => c === valeur);

const initiales = (nom: string): string =>
  nom
    .split(/\s+/)
    .slice(0, 2)
    .map((mot) => mot.charAt(0).toUpperCase())
    .join("");

const feuilleDe = (id: string): string => `${CHEMIN_COMPTE}?personne=${id}`;

function versPersonne(p: PersonneLue, maintenant: Date): PersonneEspace {
  const venue = p.derniereConnexionLe;
  return {
    cle: p.id,
    nom: p.nom,
    initiales: initiales(p.nom),
    role: p.role,
    vous: p.vous,
    enAttente: p.etat !== "active",
    aRenvoyer: p.etat === "a_renvoyer",
    gererHref: feuilleDe(p.id),
    ...(venue
      ? {
          derniereConnexion:
            dayKeyInParis(venue) === dayKeyInParis(maintenant)
              ? "aujourd’hui"
              : plage(venue, venue),
        }
      : {}),
  };
}

/** Un geste sur UNE personne. L'identifiant seul : la route relit la session et le service, la fiche. */
function GestePersonne({ vers, id, libelle }: { vers: string; id: string; libelle: string }) {
  return (
    <form method="post" action={vers}>
      <input type="hidden" name="membreId" value={id} />
      <BoutonAction allure="contour" large>
        {libelle}
      </BoutonAction>
    </form>
  );
}

function feuilleInviter(erreur: ErreurInvitation | undefined): FeuilleCompte {
  return {
    genre: "inviter",
    formulaire: (
      <form method="post" action={CHEMIN_INVITER}>
        <ChampsInvitation {...(erreur ? { erreur } : {})} />
        <div className="fin">
          <BoutonAction large>Envoyer l’invitation</BoutonAction>
        </div>
      </form>
    ),
  };
}

/** Partir n'est proposé que si un autre Responsable est déjà entré ; le service, lui, redécide sous verrou. */
function feuillePartir(vous: PersonneEspace, lues: readonly PersonneLue[]): FeuilleCompte {
  const autres = lues.filter((p) => !p.vous && p.role === "responsable");
  if (!autres.some((p) => p.etat === "active")) {
    return { genre: "dernier_responsable", autreAttendu: autres.length > 0 };
  }
  return {
    genre: "retirer",
    personne: vous,
    actionRetirer: (
      <GestePersonne vers={CHEMIN_RETIRER} id={vous.cle} libelle="Quitter cet espace" />
    ),
  };
}

/** La feuille demandée par l'adresse. Une personne absente de la liste : la page normale, sans message. */
function feuilleDemandee(
  { feuille, personne, retirer, etat }: DemandeCompte,
  lues: readonly PersonneLue[],
  montrees: readonly PersonneEspace[],
): FeuilleCompte | undefined {
  if (feuille === "inviter") {
    const code = parmi(CODES_DE_CHAMP, etat);
    return feuilleInviter(code && ERREUR_DE_CHAMP[code]);
  }
  const visee = montrees.find((p) => p.cle === personne);
  if (!visee) return undefined;
  if (visee.vous) return feuillePartir(visee, lues);
  if (visee.enAttente) {
    return {
      genre: "attente",
      personne: visee,
      actionRenvoyer: (
        <GestePersonne vers={CHEMIN_RENVOYER} id={visee.cle} libelle="Renvoyer l’invitation" />
      ),
      actionAnnuler: (
        <GestePersonne vers={CHEMIN_RETIRER} id={visee.cle} libelle="Annuler l’invitation" />
      ),
    };
  }
  if (retirer !== "1") {
    return { genre: "personne", personne: visee, retirerHref: `${feuilleDe(visee.cle)}&retirer=1` };
  }
  return {
    genre: "retirer",
    personne: visee,
    actionRetirer: <GestePersonne vers={CHEMIN_RETIRER} id={visee.cle} libelle="Retirer" />,
  };
}

/** « Invitation envoyée » se vérifie dans la liste avant de se dire : l'adresse de la page ne prouve rien. */
function confirmationDe(
  { etat, qui, domaine }: DemandeCompte,
  personnes: readonly PersonneEspace[],
): CompteProps["confirmation"] {
  if (etat === ACCES_RETIRE) return { genre: "retrait" };
  if (etat !== INVITATION_ENVOYEE) return undefined;
  const invitee = personnes.find((p) => p.cle === qui && p.enAttente && !p.aRenvoyer);
  return (
    invitee && {
      genre: "invitation",
      nom: invitee.nom,
      ...(domaine === AUTRE_DOMAINE ? { autreDomaine: true } : {}),
    }
  );
}

/** Ce que le Responsable voit en plus. */
function gestionDesAcces(
  { personnes: lues, tronque, vue, aRevoir }: MesPersonnes,
  demande: DemandeCompte,
  maintenant: Date,
): Partial<CompteProps> {
  const personnes = lues.map((p) => versPersonne(p, maintenant));
  const feuille = feuilleDemandee(demande, lues, personnes);
  const code = parmi(CODES_DE_PAGE, demande["etat"]);
  const confirmation = confirmationDe(demande, personnes);
  return {
    personnes,
    personnesTronquees: tronque,
    inviterHref: CHEMIN_FEUILLE_INVITER,
    ...(feuille ? { feuille } : {}),
    ...(code ? { avis: AVIS[code] } : {}),
    ...(confirmation ? { confirmation } : {}),
    ...(aRevoir && !tronque
      ? {
          actionRevue: (
            <form method="post" action={CHEMIN_CONFIRMER}>
              <input type="hidden" name="vue" value={vue} />
              <BoutonAction allure="contour">La liste est à jour</BoutonAction>
            </form>
          ),
        }
      : {}),
  };
}

export function CompteEspace2027({
  membre,
  compte,
  mesPersonnes,
  demande = {},
  maintenant = new Date(),
}: {
  membre: MembreConnecte;
  compte: MonCompte;
  /** `null` : ce rôle ne voit pas les personnes. */
  mesPersonnes: MesPersonnes | null;
  demande?: DemandeCompte;
  maintenant?: Date;
}) {
  return (
    <Compte
      cadre={{ ...cadreDe(membre), entreprise: compte.entreprise, role: compte.role }}
      adresseEntreprise={compte.adresse}
      profil={{ nom: compte.personne || NOM_NON_RENSEIGNE, email: compte.email }}
      demanderLienHref={CHEMIN_DEMANDER}
      actionDeconnexion={
        <form method="post" action={CHEMIN_QUITTER}>
          <BoutonAction allure="contour" large>
            Me déconnecter
          </BoutonAction>
        </form>
      }
      actionDeconnexionPartout={
        <form method="post" action={CHEMIN_QUITTER_PARTOUT}>
          <BoutonAction allure="texte">
            Me déconnecter de tous mes appareils, pour cette entreprise
          </BoutonAction>
        </form>
      }
      {...(mesPersonnes ? gestionDesAcces(mesPersonnes, demande, maintenant) : {})}
    />
  );
}
