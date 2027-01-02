/**
 * Les affiches et flyers d'Axion-IA.com : SOURCE UNIQUE de la page `/fr/affiches-ia`, de ses données structurées et du
 * plan des images. Données seules, aucun import serveur. Images : édition web fabriquée, créditée (XMP) et rangée par le
 * dépôt des plans (dossier `67-edition-web`). Aucun montant dans une image (charte § 13.5), un texte alternatif, une
 * légende ou un nom.
 */

/** Interrupteur : `false` = page en 404, absente du plan du site et du plan des images, affiches retirées des pages. */
export const AFFICHES_IA_OUVERTE: boolean = true;

export const CHEMIN_AFFICHES = "/affiches-ia";
export const DOSSIER_AFFICHES = "/images/affiches";

export type FamilleAffiche = "offre" | "situation";

export interface Affiche {
  readonly cle: string;
  readonly famille: FamilleAffiche;
  /** Nom de fichier sans extension ; quatre fichiers : `.jpg`, `.webp`, `-800.jpg`, `-800.webp`. */
  readonly fichier: string;
  readonly largeur: number;
  readonly hauteur: number;
  readonly titre: string;
  readonly alt: string;
  readonly legende: string;
  readonly texte: string;
  /** Page liée (chemin sans langue) ; `nom` sert au `about` des données structurées. */
  readonly lien: { readonly chemin: string; readonly nom: string; readonly libelle: string };
}

export const AFFICHES: ReadonlyArray<Affiche> = [
  {
    cle: "journee-ia",
    famille: "offre",
    fichier: "affiche-journee-ia-audit-formation-entreprise-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Affiche La Journée IA : audit et formation en entreprise",
    alt: "Affiche La Journée IA : une grande loupe montre deux personnes au travail devant les charges, les heures et les achats",
    legende: "La Journée IA : l’audit le matin, la formation l’après-midi, dans vos locaux.",
    texte:
      "L’audit le matin, la formation l’après-midi : La Journée IA se passe dans vos locaux, partout en France. Vos équipes repartent formées, avec une attestation par personne.",
    lien: { chemin: "/journee-ia", nom: "La Journée IA", libelle: "Voir La Journée IA" },
  },
  {
    cle: "formations",
    famille: "offre",
    fichier: "affiche-formations-ia-entreprise-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Affiche Formations IA en entreprise",
    alt: "Affiche Formations IA : une équipe écrit sur un écran géant qui montre un e-mail, un rapport et une note",
    legende: "Formations IA : vos équipes apprennent en faisant, sur leur travail de la semaine.",
    texte:
      "Des formations IA par métier et par secteur, dans vos locaux ou à distance, sur le travail réel de vos équipes. Sur devis, après un échange.",
    lien: { chemin: "/formations", nom: "Formations IA", libelle: "Voir les formations" },
  },
  {
    cle: "automatisations",
    famille: "offre",
    fichier: "affiche-automatisations-ia-taches-repetitives-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Affiche Automatisations IA : les tâches répétitives",
    alt: "Affiche Automatisations : une machine reçoit planning, relance, facture et devis ; une personne appuie sur Valider",
    legende: "Automatisations : l’IA prend les tâches répétitives, vous décidez.",
    texte:
      "Une tâche vous coûte trop cher ? Axion-IA.com l’automatise dans vos outils et la fait tourner. L’IA prépare, une personne valide.",
    lien: {
      chemin: "/implementation/par-fonction",
      nom: "Automatisations",
      libelle: "Voir les automatisations",
    },
  },
  {
    cle: "audit",
    famille: "offre",
    fichier: "affiche-audit-ia-entreprise-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Affiche Audit IA approfondi : un service ou plusieurs",
    alt: "Affiche Audit IA approfondi : un grand meuble à tiroirs, un par service, et une personne qui tient un plan chiffré",
    legende: "Audit IA approfondi : décidez où investir, chiffres en main.",
    texte:
      "L’audit IA approfondi examine un service, ou plusieurs, et vous remet un plan d’action écrit. Sur devis, après un échange.",
    lien: { chemin: "/audit", nom: "Audit IA approfondi", libelle: "Voir l’audit IA" },
  },
  {
    cle: "offres",
    famille: "offre",
    fichier: "flyer-offres-ia-entreprise-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Flyer Toutes nos offres IA",
    alt: "Flyer Toutes nos offres : cinq portes de couleur, une par offre, et deux personnes qui hésitent devant",
    legende: "Toutes nos offres : cinq portes, cinq offres. Chacune se prend seule.",
    texte:
      "La Journée IA, l’audit IA approfondi, la mise en place de l’IA, les automatisations et les formations IA : chaque offre se prend seule.",
    lien: { chemin: "/tarifs", nom: "Tarifs", libelle: "Voir toutes nos offres" },
  },
  {
    cle: "apports-ia",
    famille: "offre",
    fichier: "affiche-ce-que-l-ia-apporte-entreprise-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Affiche Ce que l’IA apporte à une entreprise",
    alt: "Affiche Ce que l’IA apporte : un grand calendrier du mois et une personne à côté d’une haute pile de pièces",
    legende: "Ce que l’IA apporte : et s’il vous restait plus à la fin du mois ?",
    texte:
      "Nous visons avec vous des marges plus hautes, des charges de personnel plus légères, plus de chiffre d’affaires et de productivité. Pour une collectivité : un budget tenu.",
    lien: {
      chemin: "/ce-que-l-ia-fait",
      nom: "Ce que l’IA fait",
      libelle: "Voir ce que l’IA fait",
    },
  },
  {
    cle: "dirigeants",
    famille: "offre",
    fichier: "affiche-coaching-ia-dirigeant-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Affiche Coaching IA pour les dirigeants",
    alt: "Affiche Dirigeants : deux personnes face à face travaillent sur un document, entre deux piles de dossiers",
    legende: "Dirigeants : avancez sur vos dossiers, à votre rythme.",
    texte:
      "Avec le Coaching IA, le dirigeant apprend sur ses propres dossiers, à son rythme, sur place ou en visio. Sur devis, après un échange.",
    lien: { chemin: "/un-a-un", nom: "Coaching IA", libelle: "Voir le Coaching IA" },
  },
  {
    cle: "loi-ia",
    famille: "offre",
    fichier: "affiche-regles-usage-ia-au-travail-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Affiche Règles d’usage de l’IA au travail",
    alt: "Affiche Loi sur l’IA : un livre ouvert montre ce qu’on confie à l’IA et ce qu’on ne lui confie jamais",
    legende: "Des règles claires : l’IA prépare, une personne valide.",
    texte:
      "On confie à l’IA un e-mail à écrire ou une note à clarifier, jamais une décision sur une personne. Nos formations s’inscrivent dans l’article 4 du règlement européen sur l’IA (AI Act).",
    lien: {
      chemin: "/faq/ai-act-2026",
      nom: "Règles d’usage de l’IA",
      libelle: "Lire nos réponses sur la loi sur l’IA",
    },
  },
  {
    cle: "prochaine-etape",
    famille: "offre",
    fichier: "affiche-apres-journee-ia-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Affiche Après votre Journée IA : les suites possibles",
    alt: "Affiche Après votre Journée IA : un poteau à quatre flèches, automatisations, formations, outils, accompagnement",
    legende: "Après votre Journée IA : vous choisissez la suite.",
    texte:
      "Après La Journée IA, vous choisissez la suite : automatisations, formations IA, outils sur mesure ou accompagnement du dirigeant. Chaque offre se prend seule.",
    lien: {
      chemin: "/implementation",
      nom: "Mise en place de l’IA",
      libelle: "Voir la mise en place",
    },
  },
  {
    cle: "depliant-offres",
    famille: "offre",
    fichier: "depliant-offres-ia-entreprise-axion-ia",
    largeur: 1600,
    hauteur: 3365,
    titre: "Dépliant Toutes nos offres IA, couverture",
    alt: "Couverture du dépliant : un tableau de cinq clés de couleur ; une personne tient la clé de La Journée IA",
    legende: "Le dépliant : cinq clés pour gagner plus.",
    texte:
      "Le dépliant part de ce que vous vivez : vous développer, retrouver de la marge, garder vos clients, soulager votre trésorerie.",
    lien: { chemin: "/tarifs", nom: "Tarifs", libelle: "Voir toutes nos offres" },
  },
  {
    cle: "tresorerie",
    famille: "situation",
    fichier: "flyer-tresorerie-carnet-plein-compte-vide-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Flyer Trésorerie : le carnet est plein, le compte est vide",
    alt: "Flyer Trésorerie : des colis livrés et posés s’empilent à côté d’un coffre vide marqué « Votre compte »",
    legende:
      "Trésorerie : les salaires et les fournisseurs n’attendent pas, vos clients paient en retard.",
    texte:
      "Quand le travail est fait mais que l’argent tarde, la trésorerie se tend. Nous regardons avec vous ce qui attend d’être facturé ou relancé.",
    lien: {
      chemin: "/cas-concrets/situations/entreprise-en-difficulte-de-tresorerie",
      nom: "Trésorerie en difficulté",
      libelle: "Voir la situation : trésorerie tendue",
    },
  },
  {
    cle: "recrutement",
    famille: "situation",
    fichier: "flyer-recrutement-personne-ne-vient-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Flyer Recrutement : vous recrutez, personne ne vient",
    alt: "Flyer Recrutement : des commandes affichées au-dessus d’un établi où deux places restent vides",
    legende: "Recrutement : l’équipe est au maximum et vos annonces restent sans réponse.",
    texte:
      "Les commandes sont là et personne ne répond aux annonces. Nous regardons avec vous comment recruter, et ce que l’équipe en place peut mieux absorber.",
    lien: {
      chemin: "/cas-concrets/situations/recruter-et-garder-ses-salaries",
      nom: "Recruter et garder ses salariés",
      libelle: "Voir la situation : recruter",
    },
  },
  {
    cle: "marges",
    famille: "situation",
    fichier: "flyer-marges-vendre-plus-gagner-moins-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Flyer Marges : vous vendez plus, vous gagnez moins",
    alt: "Flyer Marges : une caisse coupée en tranches, achats, sous-traitance, frais, main-d’œuvre, et une marge très fine",
    legende: "Marges : vos coûts montent, vos prix ne suivent pas.",
    texte:
      "Vos coûts montent et vos prix restent au même niveau. Nous cherchons avec vous, produit par produit, ce que chaque vente vous laisse.",
    lien: {
      chemin: "/cas-concrets/situations/prix-et-devis-trop-bas",
      nom: "Prix et devis trop bas",
      libelle: "Voir la situation : prix trop bas",
    },
  },
  {
    cle: "organisation",
    famille: "situation",
    fichier: "flyer-organisation-tout-passe-par-vous-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Flyer Organisation : tout passe par vous, tout attend",
    alt: "Flyer Organisation : à un bureau chargé de dossiers, une personne reçoit les questions de toute l’équipe",
    legende: "Organisation : l’équipe attend votre accord, le client une réponse.",
    texte:
      "Quand chaque décision passe par vous, l’équipe attend et le client aussi. Nous cherchons ce qui peut être prêt avant d’arriver sur votre bureau.",
    lien: {
      chemin: "/cas-concrets/situations/dirigeant-deborde-tout-passe-par-vous",
      nom: "Dirigeant débordé",
      libelle: "Voir la situation : tout passe par vous",
    },
  },
  {
    cle: "clients-perdus",
    famille: "situation",
    fichier: "flyer-clients-perdus-fidelisation-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Flyer Clients perdus : vos bons clients s’en vont",
    alt: "Flyer Clients perdus : un tableau de fiches clients à moitié marquées Parti, et deux personnes vers la sortie",
    legende: "Clients perdus : ils commandent moins, puis plus du tout.",
    texte:
      "Un client fidèle commande moins, puis disparaît sans rien dire. Nous cherchons avec vous les signes qui permettent de le voir à temps.",
    lien: {
      chemin: "/cas-concrets/situations/perdre-des-clients-sans-comprendre",
      nom: "Perdre des clients sans comprendre",
      libelle: "Voir la situation : clients perdus",
    },
  },
  {
    cle: "chiffre-affaires",
    famille: "situation",
    fichier: "flyer-chiffre-affaires-ventes-en-baisse-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Flyer Chiffre d’affaires : vos ventes baissent",
    alt: "Flyer Chiffre d’affaires : un graphique des ventes dont les barres descendent, entre deux personnes inquiètes",
    legende: "Chiffre d’affaires : des demandes sans suite, et toujours les mêmes charges à payer.",
    texte:
      "Des demandes restent sans suite et les commandes se font rares. Nous reprenons avec vous le fil, du premier message à la vente.",
    lien: {
      chemin: "/cas-concrets/situations/manque-de-clients-carnet-de-commandes-vide",
      nom: "Manque de clients",
      libelle: "Voir la situation : ventes en baisse",
    },
  },
  {
    cle: "rentabilite",
    famille: "situation",
    fichier: "flyer-rentabilite-travailler-plus-sans-gagner-plus-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Flyer Rentabilité : vous travaillez plus sans gagner plus",
    alt: "Flyer Rentabilité : deux hautes piles, ce qui rentre et ce qui sort, puis une pile minuscule pour ce qui reste",
    legende: "Rentabilité : des journées plus longues, et rien de plus à la fin de l’année.",
    texte:
      "Plus de clients, des journées plus longues, et rien de plus à la fin de l’année. Nous partons de vos comptes et de vos journées.",
    lien: {
      chemin: "/cas-concrets/situations/beaucoup-de-travail-peu-de-marge",
      nom: "Beaucoup de travail, peu de marge",
      libelle: "Voir la situation : peu de marge",
    },
  },
  {
    cle: "masse-salariale",
    famille: "situation",
    fichier: "flyer-masse-salariale-charges-trop-lourdes-axion-ia",
    largeur: 1600,
    hauteur: 2269,
    titre: "Flyer Masse salariale : salaires et charges pèsent trop lourd",
    alt: "Flyer Masse salariale : une balance penche sous le poids des salaires et des charges, face à ce qui rentre",
    legende: "Masse salariale : la paie augmente plus vite que vos ventes.",
    texte:
      "La paie pèse plus vite que les ventes ne montent. Nous cherchons avec vous ce qui alourdit la ligne, sans toucher aux personnes.",
    lien: {
      chemin: "/cas-concrets/situations/charges-de-personnel-trop-lourdes",
      nom: "Charges de personnel trop lourdes",
      libelle: "Voir la situation : charges lourdes",
    },
  },
];

export const affichesDe = (famille: FamilleAffiche): ReadonlyArray<Affiche> =>
  AFFICHES.filter((a) => a.famille === famille);

/** Adresse officielle (JPEG) : celle de `<img src>`, du plan des images et des données structurées. */
export const srcAffiche = (a: Pick<Affiche, "fichier">): string =>
  `${DOSSIER_AFFICHES}/${a.fichier}.jpg`;

/** Vue d'ensemble (partage et image principale) : cinq affiches d'offres, côte à côte. */
export const VUE_ENSEMBLE = {
  fichier: "affiches-flyers-ia-entreprise-axion-ia",
  largeur: 1200,
  hauteur: 630,
  titre: "Affiches et flyers d’Axion-IA.com",
  alt: "Cinq affiches d’Axion-IA.com côte à côte, chacune avec sa couleur et son dessin",
  /** Clés des affiches montrées. */
  cles: ["formations", "automatisations", "audit", "apports-ia", "dirigeants"],
} as const;
