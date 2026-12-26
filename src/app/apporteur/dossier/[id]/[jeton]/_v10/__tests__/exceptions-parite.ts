// Manques CONNUS du nouvel espace par rapport à l'actuel, hors argent (lot 0-E). Un lot qui en corrige un
// retire sa ligne ; un manque nouveau s'ajoute ici, daté. `ligne` : le repère du plan (V-xx, A-02) ;
// « FORME » : la même chose est offerte autrement (voir `note`), à garder tant que le rendu diffère.

export interface ExceptionParite {
  /** « écran | type | élément » ; « ~ » est la racine de l'espace, « cadre » le menu autour de la page. */
  manque: string;
  ligne: string;
  depuis: string;
  dossiers: readonly string[];
  note?: string;
}

const depuis = "2026-12-26";

export const EXCEPTIONS_PARITE: readonly ExceptionParite[] = [
  {
    manque: "mes-commissions | date | 2026-11-15",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "signe"],
    note: "Sur le nouvel espace, la pièce et le relevé sont sur « Mes factures » (sous-onglet).",
  },
  {
    manque: "mes-commissions | information | numéro d'avoir",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "signe"],
    note: "Sur le nouvel espace, la pièce et le relevé sont sur « Mes factures » (sous-onglet).",
  },
  {
    manque: "mes-commissions | lien | ~",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Retour à l'accueil : Offert par le menu seulement.",
  },
  {
    manque: "mes-commissions | lien | ~/factures/AXI-APP-2026-0003",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "signe"],
    note: "Sur le nouvel espace, la pièce et le relevé sont sur « Mes factures » (sous-onglet).",
  },
  {
    manque: "mes-commissions | lien | ~/releves/REL-2026-11-0001",
    ligne: "FORME",
    depuis,
    dossiers: ["signe"],
    note: "Sur le nouvel espace, la pièce et le relevé sont sur « Mes factures » (sous-onglet).",
  },
  {
    manque:
      "entreprises | bouton | Lien de réservation pour cette entreprise : Boulangerie Inventée",
    ligne: "FORME",
    depuis,
    dossiers: ["signe"],
    note: "Le résumé de la carte annonce le lien, qui est dans le détail.",
  },
  {
    manque:
      "entreprises | bouton | Lien de réservation pour cette entreprise : Menuiserie Imaginaire",
    ligne: "FORME",
    depuis,
    dossiers: ["signe"],
    note: "Le résumé de la carte annonce le lien, qui est dans le détail.",
  },
  {
    manque: "mes-commissions | date | 2026-11-10",
    ligne: "V-04",
    depuis,
    dossiers: ["preavis", "resilie", "signe"],
  },
  {
    manque: "mes-commissions | date | 2026-12-29",
    ligne: "V-04",
    depuis,
    dossiers: ["preavis", "resilie", "signe"],
  },
  {
    manque: "mes-commissions | information | jours restants",
    ligne: "V-04",
    depuis,
    dossiers: ["preavis", "resilie", "signe"],
  },
  {
    manque: "mes-commissions | information | état « réservée »",
    ligne: "V-04",
    depuis,
    dossiers: ["preavis", "resilie", "signe"],
  },
  {
    manque: "entreprises | lien | #declarer",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "signe"],
    note: "Le bouton de la feuille « Déclarer une entreprise » en tient lieu.",
  },
  {
    manque: "accueil | lien | ~/supports#imprimer",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Même endroit, ancre `bien-imprimer` de « Supports ».",
  },
  {
    manque: "supports | bouton | Conseils",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Même guide, sous les ancres « bien-imprimer » et « commander-mes-fiches ».",
  },
  {
    manque: "supports | bouton | Conseils pour commander et imprimer",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Même guide, sous les ancres « bien-imprimer » et « commander-mes-fiches ».",
  },
  {
    manque: "supports | lien | #imprimer",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Même guide, sous les ancres « bien-imprimer » et « commander-mes-fiches ».",
  },
  { manque: "accueil | date | 2026-12-31", ligne: "V-27", depuis, dossiers: ["sansSiren"] },
  {
    manque: "accueil | lien | ~/challenge/reglement/defi-courant",
    ligne: "V-27",
    depuis,
    dossiers: ["sansSiren"],
  },
  {
    manque: "accueil | lien | ~/contrat?dl=1",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Téléchargement du contrat : sur « Mon compte », plus sur l'accueil.",
  },
  {
    manque: "cadre | bouton | Quitter",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Déconnexion sous un autre libellé.",
  },
  {
    manque: "commissions | lien | ~/aide",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Liens de sous-menu : passent par « Mon compte ».",
  },
  {
    manque: "commissions | lien | ~/challenge",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Liens de sous-menu : passent par « Mon compte ».",
  },
  {
    manque: "documents | information | état « versée »",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Description du document raccourcie.",
  },
  {
    manque: "entreprises | bouton | Comment ça se passe",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "signe"],
    note: "« Comment ça se passe » : toujours affiché, plus repliable.",
  },
  {
    manque: "stats | lien | ~/stats?mois=12",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Choix de la période : l'adresse est devenue ?periode=.",
  },
  {
    manque: "stats | lien | ~/stats?mois=3",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Choix de la période : l'adresse est devenue ?periode=.",
  },
  {
    manque: "stats | lien | ~/stats?mois=6",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Choix de la période : l'adresse est devenue ?periode=.",
  },
  {
    manque: "supports | bouton | Collaborateur",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Accord « collaborateur / collaboratrice » : boutons radio au lieu de deux boutons.",
  },
  {
    manque: "supports | bouton | Collaboratrice",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Accord « collaborateur / collaboratrice » : boutons radio au lieu de deux boutons.",
  },
  {
    manque: "supports | lien | #apres-un-echange",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Sommaire de la page : ancres différentes.",
  },
  {
    manque: "supports | lien | #me-presenter",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Sommaire de la page : ancres différentes.",
  },
  {
    manque: "supports | lien | #parler-d-un-sujet",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Sommaire de la page : ancres différentes.",
  },
  {
    manque: "accueil | lien | ~/entreprises",
    ligne: "FORME",
    depuis,
    dossiers: ["sansSiren"],
    note: "Aucune entreprise déclarée : pas de « Voir toutes mes entreprises » dans le corps ; le menu y mène.",
  },
  {
    manque: "accueil | lien | ~/mes-commissions",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "La carte « Voir mes commissions » n'est plus sur le nouvel accueil ; le menu y mène.",
  },
  {
    manque: "commissions | lien | ~",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Retour à l'accueil : Offert par le menu seulement.",
  },
  {
    manque: "commissions | lien | ~/documents",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Lien de sous-menu : Offert par le menu seulement.",
  },
  {
    manque: "commissions | lien | ~/ma-page",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Lien de sous-menu : Offert par le menu seulement.",
  },
  {
    manque: "demandes | lien | ~",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Retour à l'accueil : Offert par le menu seulement.",
  },
  {
    manque: "documents | lien | ~",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Retour à l'accueil : Offert par le menu seulement.",
  },
  {
    manque: "supports | lien | ~",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren", "signe"],
    note: "Retour à l'accueil : Offert par le menu seulement.",
  },
  {
    manque: "mes-commissions | lien | ~/releves/REL-2026-11-0001-R1",
    ligne: "FORME",
    depuis,
    dossiers: ["signe"],
    note: "Sur le nouvel espace, la pièce et le relevé sont sur « Mes factures » (sous-onglet).",
  },
  {
    manque: "stats | lien | ~/entreprises",
    ligne: "FORME",
    depuis,
    dossiers: ["preavis", "sansSiren"],
    note: "État vide : le lien vers les entreprises est porté par le menu.",
  },
];
