// Refonte admin mai 2026 — SSOT navigation admin (PR 1).
//
// Pourquoi ce fichier :
//   Avant la refonte, `buildNav()` était inline dans
//   `src/app/[locale]/(admin)/[adminPrefix]/layout.tsx` (36 items, 6 groupes).
//   `AdminCommandPalette.tsx` réimplémentait une liste équivalente → drift
//   risk garanti à chaque ajout/renommage de section (Audit A1 finding #4).
//
//   Cette extraction met en place la SOURCE UNIQUE de vérité que :
//   - le layout admin consomme pour rendre la sidebar (`<AdminSidebarNav items={…}>`),
//   - `AdminCommandPalette` consommera après refonte PR 5 pour ses items,
//   - `<AdminBreadcrumbs>` (PR 4) utilisera pour résoudre pathname → label.
//
//   La signature `buildNav(adminPrefix)` est conservée à l'identique pour
//   minimiser la friction de migration côté layout (PR 1 = pas de bascule
//   visuelle, simple extraction).
//
// Icons (refonte visuelle console 2026-08 — chantier icônes) :
//   Le champ `icon` porte le NOM D'EXPORT lucide-react exact (ex. "Gauge"),
//   résolu en composant par `navIcon()` (src/lib/admin-nav-icons.ts). Il RESTE
//   un `string` — pas un composant — parce que le layout admin (Server
//   Component) passe `items` en prop au client `<AdminSidebarNav>` : une
//   référence de composant ne franchit pas la frontière de sérialisation RSC.
//   Le test structurel admin-nav-icons.test.ts garantit que chaque nom résout
//   dans le registre NAV_ICONS (aucun repli silencieux).

// Les sous-onglets QR dérivent de leur SSOT plutôt que d'être recopiés ici
// (cf. le commentaire au point d'insertion, groupe « ops »).
import { QR_CATEGORIES } from "@/features/admin-qr-codes/categories";
import { IMPRIMES } from "@/content/imprimes";

/**
 * Identifiant, dans `IMPRIMES`, de la trame de l'échange avec un candidat
 * apporteur (PR #1193). Son entrée de menu est rangée dans « Apporteurs
 * d'affaires » plutôt que parmi les imprimés.
 */
export const ID_TRAME_ECHANGE_APPORTEUR = "trame-echange-apporteur";

// Refonte « Boîte de réception » 2026-07-29 : le groupe `rendez-vous` est
// SUPPRIMÉ. Ses 3 items lisaient la même table `calendly_events` et le clic sur
// une ligne du premier renvoyait déjà au détail du troisième — ce n'était donc
// pas un pôle mais un écran unique éclaté. Il est fusionné dans l'unique entrée
// « Appels réservés » du groupe `contacts`, désormais organisé par CANAL
// D'ENTRÉE (appel / message / candidature / podcast) plutôt que par table.
export type AdminNavGroup =
  | "visibilite"
  | "clients"
  | "main"
  | "contacts"
  | "apporteurs"
  | "recrutement"
  | "formateurs-freelance"
  | "imprimes"
  | "tunnels"
  | "content"
  | "content_gen"
  | "qualiopi"
  | "finances"
  | "documents-interventions"
  | "societe"
  | "equipe"
  | "coaching-1to1"
  | "image-bank"
  | "presse"
  | "chatbot"
  | "emails"
  | "ops";

/**
 * Pôle (sous-groupe niveau 1) du groupe `content_gen` — refonte UX 2026-06-16
 * (cf. `_AUDIT/CONTENT-GEN-UX-2026/DECISION-IA.md` §1-§2).
 *
 * Taxonomie orientée tâche, ordonnée par fréquence (du plus chaud au plus froid) :
 * Lancer > Suivre > Publier (quotidien) > Villes (occasionnel) >
 * Qualité & Coûts (occasionnel) > Réglages (rare / setup).
 */
export type ContentGenPole = "lancer" | "suivre" | "publier" | "villes" | "qualite" | "reglages";

/**
 * Pôle (sous-groupe niveau 1) du groupe `qualiopi` — refonte console PHASE 1,
 * 2026-08-01 (remplace la taxonomie 2026-07-08).
 *
 * 🔴 Pourquoi la refonte. Verdict de Will sur l'ancienne organisation :
 * « tout est très mal organisé, on s'y perd… le bazar complet ». Le diagnostic
 * partagé : les 5 pôles précédents rangeaient encore par NATURE de donnée
 * (Formations & séances / Commercial / Registres…), c'est-à-dire par table.
 * Un dossier client vivait dans 6 onglets sans lien, et rien ne disait par
 * quoi commencer.
 *
 * La taxonomie 2026-08-01 range par TRAVAIL, dans l'ordre de la journée :
 *   1. a_traiter      — « qu'est-ce que je dois faire maintenant ? » (page
 *                       dédiée + pastilles, cf. qualiopi-nav-counts.ts)
 *   2. dossiers       — les affaires en cours (clients, devis, sessions,
 *                       stagiaires, coaching, audits)
 *   3. catalogue      — ce qu'on vend (offres, formations, engine, barèmes)
 *   4. intervenants   — les humains qui animent (formateurs, sous-traitants)
 *   5. conformite     — TOUTES les preuves Qualiopi au même endroit
 *                       (indicateurs, registres, veille, revue, auditeur)
 *   6. reglages_suivi — setup, RGPD, alertes, corbeille e-mails
 *
 * NB : clés volontairement DISTINCTES des `ContentGenPole` (pas de collision
 * « reglages » → `reglages_suivi`) pour que l'état plié/déplié d'un pôle ne
 * fuite pas d'un groupe à l'autre (Set<string> partagé côté sidebar).
 */
export type QualiopiPole =
  "a_traiter" | "dossiers" | "catalogue" | "intervenants" | "conformite" | "reglages_suivi";

/**
 * Pôle (sous-groupe niveau 1) du groupe `documents-interventions` — refonte UX
 * 2026-07-08. Découpage léger : les buckets documentaires « par activité » vs
 * les utilitaires (annuaire, import). Clés distinctes des autres pôles.
 */
export type DocumentsPole = "activite" | "outils";

/**
 * Pôle du groupe `main` (« Activité quotidienne ») — refonte UX 2026-07-08.
 * Découpe les 10 onglets quotidiens en 3 blocs métier. Clés distinctes.
 */
export type MainPole = "agenda";

/**
 * Pôle du groupe `image-bank` — refonte UX 2026-07-08. 3 blocs. Clés distinctes.
 */
export type ImageBankPole = "bibliotheque" | "organisation" | "admin";

export interface AdminNavItem {
  href: string;
  label: string;
  /**
   * Nom d'export `lucide-react` exact (ex. "Gauge"), résolu en composant par
   * `navIcon()` (src/lib/admin-nav-icons.ts). Format string (et pas
   * `LucideIcon`) : le layout serveur passe `items` en prop à un composant
   * client — un composant en prop casserait la sérialisation RSC.
   */
  icon: string;
  group: AdminNavGroup;
  /**
   * Pôle (sous-groupe N1) — renseigné pour `group: "content_gen"` (6 pôles) et
   * `group: "qualiopi"` (5 pôles, refonte UX 2026-07-08). Permet à
   * `<AdminSidebarNav>` de regrouper les items en accordéon par pôle.
   * (cf. DECISION-IA.md §1 — refonte UX content-gen 2026-06-16.)
   */
  subGroup?: ContentGenPole | QualiopiPole | DocumentsPole | MainPole | ImageBankPole;
  /**
   * Niveau d'exposition. Défaut implicite `"simple"`.
   * En mode Simple, la sidebar masque les items `tier: "advanced"` et les
   * pôles entièrement avancés (Qualité & Coûts, Réglages). Le toggle
   * « Avancé » les révèle. La command palette voit TOUS les items quel que
   * soit le tier (aucune route « cmdk-only » ne disparaît).
   */
  tier?: "simple" | "advanced";
  /**
   * Href du parent (page N2) pour les éléments de niveau 3 atteignables par
   * breadcrumbs mais **non rendus dans la sidebar**. Renseigner `parent`
   * suffit à exclure l'item du rendu sidebar tout en gardant la résolution
   * pathname → libellé pour `<AdminBreadcrumbs>`. (Non utilisé en PR Étape B,
   * réservé aux N3 à venir.)
   */
  parent?: string;
  /**
   * Indentation forcée dans la sidebar, quand la profondeur d'URL ne reflète
   * pas la hiérarchie voulue. Par défaut `<AdminSidebarNav>` déduit le niveau
   * du nombre de segments (`itemLevel`) : `/contacts/messages` → 1,
   * `/contacts/messages/x` → 2. Les catégories de Messages vivent sur des
   * routes SŒURS (`/contacts/presse`, `/podcast`…) qui donneraient donc 1,
   * c'est-à-dire le même cran que « Messages » — visuellement des voisines,
   * pas des filles. Ce champ les repousse d'un cran sans déplacer les URLs
   * (⌘K, favoris et liens externes restent valides).
   */
  navLevel?: number;
  /**
   * Lien vers un OUTIL EXTERNE, ouvert dans un nouvel onglet.
   *
   * `href` est alors une URL absolue, pas une route de cette application. La
   * sidebar rend un `<a target="_blank" rel="noopener noreferrer">` au lieu du
   * `<Link>` habituel, et force le niveau d'indentation à 0 — sinon
   * `itemLevel()` compterait les segments de l'URL (`https:`, le domaine…) et
   * décalerait l'entrée de deux crans.
   *
   * Précédent : le lien vers Axion CRM Pro, jusqu'ici codé en dur hors de la
   * liste. Ce drapeau permet de placer un outil externe DANS le pôle auquel il
   * appartient métier, plutôt qu'en tuile isolée.
   */
  external?: true;
  /**
   * Entrée ÉPINGLÉE en tête de barre latérale (bloc « Aujourd'hui »), et donc
   * absente de la liste de son groupe — sinon elle apparaîtrait deux fois.
   *
   * Elle reste dans `buildAdminNav` : la palette ⌘K, le fil d'Ariane et le
   * surlignage du groupe actif continuent de la connaître. Son `href` DOIT
   * figurer dans `ADMIN_LIENS_EPINGLES` (verrouillé par admin-nav.test.ts) :
   * c'est là que la barre latérale lit ce qu'elle épingle.
   */
  epingle?: true;
}

// 🔑 2026-09-28 — MENU RANGÉ PAR FRÉQUENCE D'USAGE (demande Will : « la
//    console est mal organisée »). Mesure de départ : 17 groupes, ~150 entrées
//    visibles, sept écrans de planification en tête et les e-mails en 15e
//    position. Aucune page supprimée, aucune URL changée : seuls les groupes,
//    leur ordre et les libellés du MENU bougent (les titres de page restent).
export const ADMIN_NAV_GROUP_LABELS: Record<AdminNavGroup, string> = {
  // Créé en C1 (centralisation « Visibilité ») : l'écran unique qui dit comment le site se comporte
  // dans Google, Bing et les IA. Premier niveau, visible en mode Simple ; il remplace « Pilotage SEO & IA »
  // (Génération > Réglages, avancé, donc caché en mode Simple) et « Statistiques & SEO » (Technique).
  visibilite: "Visibilité",
  // Créé le 2026-10-25 (demande de Will) : la fiche client est le point d'entrée
  // de tout le reste (rendez-vous, e-mails, questionnaire, prestations). Elle
  // vivait dans « Formations & prestations », comme si un client n'existait que
  // pour la formation. Seul le rangement dans le menu change : l'adresse
  // `/qualiopi/clients` reste la même (58 fichiers, liens Telegram et e-mails).
  clients: "Clients",
  // Ex-« Activité quotidienne » : ses sept écrans (pilotage, planning,
  // occupation, charge, affaires, prévisionnel) servent à planifier, pas au
  // quotidien. Le groupe descend sous le contenu.
  main: "Planification",
  // Ex-« Boîte de réception » : ce qui arrive du dehors par écrit ou par
  // réservation. Les deux pipelines qui y vivaient (apporteurs, candidatures
  // emploi) ont chacun leur groupe.
  contacts: "Contacts & demandes",
  // Le pipeline apporteurs (candidature, kit, invitation, échange, contrat),
  // avec les deux écrans qui disent d'où ils viennent — sortis de « Ops ».
  apporteurs: "Apporteurs d'affaires",
  // Les candidatures aux offres d'emploi publiées. Distinct des apporteurs :
  // « Candidatures » seul se lisait des deux façons.
  recrutement: "Recrutement salariés",
  // Lot L0h (chantier formateurs freelance) : la candidature d'un formateur
  // indépendant suit son propre parcours (échange, dossier, contrat). Groupe
  // HORS de `ADMIN_NAV_GROUP_ORDER` : il n'apparaît qu'avec l'interrupteur
  // `formateurs.menu_freelance` (voir `ordreDesGroupesNav`).
  "formateurs-freelance": "Formateurs freelance",
  // Imprimés et QR étaient rangés dans « Ops & monitoring », entre les alertes
  // et la synchro CRM : du matériel commercial, pas de l'exploitation.
  imprimes: "Imprimés & QR",
  tunnels: "Tunnels",
  content: "Contenu du site",
  content_gen: "Génération de contenu",
  // Renommé le 2026-08-01 (question Will : « pourquoi l'activité audit IA est
  // dans Qualiopi ? ») : l'onglet contient TOUTE l'activité (formations,
  // coachings, audits, clients, devis) — « Qualiopi » n'est que la partie
  // conformité. Le nom de la certification prêtait un périmètre certifié à des
  // prestations de conseil qui n'en relèvent pas.
  qualiopi: "Formations & prestations",
  finances: "Finances",
  "documents-interventions": "Documents",
  // Le dossier qu'on envoie à un donneur d'ordre : pièces légales à échéance,
  // pièces OF, commerciales, méthode d'audit, RGPD et sécurité. Distinct de
  // « Documents », qui porte les kits de prestation et des fichiers SANS date
  // de péremption — or l'essentiel de ce dossier-ci périme.
  societe: "Société & conformité",
  // 🔴 Groupe créé le 2026-09-13, sur demande de Will. Les contrats de travail
  // vivaient sous « Formations & prestations », parce que le premier salarié
  // d'Axion-IA était un formateur. Ce n'est plus vrai : secrétaire, marketing,
  // développeur web. Un contrat engage l'ENTREPRISE, pas la certification, et
  // chercher le contrat d'un développeur dans la section formation n'a pas de
  // sens.
  //
  // ⚠️ Distinct de « Société & conformité », qui est le dossier qu'on ENVOIE à
  // un donneur d'ordre — pièces légales, RGPD, méthode. Un contrat de travail
  // n'y a pas sa place : il ne sort pas de l'entreprise.
  equipe: "Équipe",
  "coaching-1to1": "Coaching 1-to-1",
  // Pole cree le 2026-08-28. Les 44 gabarits vivaient au meme endroit dans le
  // code depuis toujours ; ce qui manquait n etait pas la centralisation mais
  // la VISIBILITE — savoir lesquels existent, a quoi ils ressemblent, et quand
  // ils partent. « E-mails envoyes » etait rangee dans « ops », entre Web
  // Vitals et les statistiques : introuvable parmi 162 entrees.
  emails: "E-mails",
  "image-bank": "Banque d'images",
  presse: "Salle de presse",
  chatbot: "Chatbot",
  // « Ops & monitoring » + « Système », réunis le 2026-09-28 : les deux
  // servent au même rare usage (vérifier que le site tourne, gérer les accès).
  ops: "Technique",
};

/**
 * Libellés FR clairs des 6 pôles du groupe `content_gen`.
 * (cf. DECISION-IA.md §1 — refonte UX content-gen 2026-06-16.)
 */
export const CONTENT_GEN_POLE_LABELS: Record<ContentGenPole, string> = {
  lancer: "Lancer",
  suivre: "Suivre",
  publier: "Publier",
  villes: "Villes",
  qualite: "Qualité & Coûts",
  reglages: "Réglages",
};

/**
 * Ordre d'affichage des pôles `content_gen` dans la sidebar :
 * du plus chaud (quotidien) au plus froid (rare / setup).
 * (cf. DECISION-IA.md §0 — ordre par fréquence.)
 */
export const CONTENT_GEN_POLE_ORDER: ReadonlyArray<ContentGenPole> = [
  "lancer",
  "suivre",
  "publier",
  "villes",
  "qualite",
  "reglages",
];

/**
 * Libellés FR des pôles `qualiopi` (refonte console phase 1, 2026-08-01).
 *
 * Un module de `lib` ne porte pas de pictogramme (même raison qu'il y a pour
 * `activity-labels.ts`) : ce fichier est la SSOT TEXTE des pôles, et l'icône du
 * pôle est décidée dans le composant, par `POLE_ICON_MAP`
 * (`AdminSidebarNav.tsx`). Ce n'est pas une règle sur les emojis — Will a levé
 * la doctrine anti-emoji du dépôt le 2026-08-25 — mais une règle de couche :
 * un libellé qui s'affiche sur TOUTES les pages de la console se change à un
 * seul endroit, et sa représentation visuelle se décide là où elle se rend.
 */
export const QUALIOPI_POLE_LABELS: Record<QualiopiPole, string> = {
  a_traiter: "À traiter",
  dossiers: "Dossiers & clients",
  catalogue: "Catalogue & vente",
  intervenants: "Intervenants",
  conformite: "Conformité Qualiopi",
  reglages_suivi: "Réglages & suivi",
};

/**
 * Ordre d'affichage des pôles `qualiopi` : l'ordre de la JOURNÉE — ce que je
 * dois faire, puis mes affaires, puis le référentiel, puis le reste.
 */
export const QUALIOPI_POLE_ORDER: ReadonlyArray<QualiopiPole> = [
  "a_traiter",
  "dossiers",
  "catalogue",
  "intervenants",
  "conformite",
  "reglages_suivi",
];

/**
 * Libellés + ordre des 2 pôles du groupe `documents-interventions`
 * (refonte UX 2026-07-08). Découpage léger : buckets documentaires vs outils.
 */
export const DOCUMENTS_POLE_LABELS: Record<DocumentsPole, string> = {
  activite: "Par activité",
  outils: "Outils",
};

export const DOCUMENTS_POLE_ORDER: ReadonlyArray<DocumentsPole> = ["activite", "outils"];

/** Pôles du groupe `main` (« Activité quotidienne ») — refonte UX 2026-07-08. */
export const MAIN_POLE_LABELS: Record<MainPole, string> = {
  // Pôle « facturation » supprimé le 2026-08-01 (phase 2) : ses 4 items booking
  // morts ont été retirés de la nav (routes → redirect 308 vers Qualiopi).
  agenda: "Vue d'ensemble",
};

export const MAIN_POLE_ORDER: ReadonlyArray<MainPole> = ["agenda"];

/** Pôles du groupe `image-bank` — refonte UX 2026-07-08. */
export const IMAGE_BANK_POLE_LABELS: Record<ImageBankPole, string> = {
  bibliotheque: "Bibliothèque",
  organisation: "Organisation & qualité",
  admin: "Administration",
};

export const IMAGE_BANK_POLE_ORDER: ReadonlyArray<ImageBankPole> = [
  "bibliotheque",
  "organisation",
  "admin",
];

/**
 * Maps génériques « groupe → pôles » consommées par `<AdminSidebarNav>` pour
 * rendre N'IMPORTE quel groupe sous-divisé en accordéon de pôles, sans coder en
 * dur `content_gen`. Un groupe absent de ces maps est rendu en liste plate.
 * Les valeurs sont des `string` (les clés de pôles), volontairement disjointes
 * entre groupes pour un état plié/déplié `Set<string>` sans collision.
 */
// `main` (« Planification ») n'est plus rendu en pôles depuis le 2026-09-28 :
// son unique pôle « Vue d'ensemble » ajoutait un en-tête — et un clic — devant
// sept entrées, sous un nom que portaient déjà quatre autres écrans.
export const GROUP_POLE_ORDER: Partial<Record<AdminNavGroup, ReadonlyArray<string>>> = {
  content_gen: CONTENT_GEN_POLE_ORDER,
  qualiopi: QUALIOPI_POLE_ORDER,
  "documents-interventions": DOCUMENTS_POLE_ORDER,
  "image-bank": IMAGE_BANK_POLE_ORDER,
};

export const GROUP_POLE_LABELS: Partial<Record<AdminNavGroup, Readonly<Record<string, string>>>> = {
  content_gen: CONTENT_GEN_POLE_LABELS,
  qualiopi: QUALIOPI_POLE_LABELS,
  "documents-interventions": DOCUMENTS_POLE_LABELS,
  "image-bank": IMAGE_BANK_POLE_LABELS,
};

// Ordre du 2026-09-28 : du plus fréquent au plus rare. Ce qui arrive (contacts,
// apporteurs, candidatures), puis ce qu'on envoie (e-mails), puis l'activité
// (formations, coaching, finances, imprimés), puis le site (contenu,
// génération, tunnels), puis ce qu'on consulte rarement, et la technique en
// dernier.
export const ADMIN_NAV_GROUP_ORDER: ReadonlyArray<AdminNavGroup> = [
  "visibilite",
  "clients",
  "contacts",
  "apporteurs",
  "recrutement",
  "emails",
  "qualiopi",
  "coaching-1to1",
  "finances",
  "imprimes",
  "content",
  "content_gen",
  "tunnels",
  "main",
  "presse",
  "chatbot",
  "image-bank",
  "documents-interventions",
  "societe",
  "equipe",
  "ops",
];

/**
 * Les destinations ÉPINGLÉES en pied de barre latérale.
 *
 * ⚠️ Ce sont des entrées de navigation à part entière, mais elles ne passent
 * PAS par `buildAdminNav()` : elles sont rendues avant la boucle des groupes,
 * au-dessus de tout, parce que ce sont des postes de travail quotidiens et non
 * des rubriques qu'on visite (console éditoriale ; agenda, épinglé à la demande
 * de Will le 2026-08-26).
 *
 * 🔴 2026-09-05 — POURQUOI CETTE CONSTANTE EXISTE. Ces deux `href` étaient
 * écrits en dur dans `AdminSidebarNav.tsx`. Conséquence : la navigation admin
 * avait DEUX sources, et la garde `admin-nav:routes-check` n'en lisait qu'une.
 * Vues depuis la garde, `/console-editoriale` — plus ses dix écrans — et
 * `/agenda` étaient des routes SANS aucune entrée de menu. Un audit les a
 * comptées comme orphelines et a failli les proposer à la suppression : douze
 * écrans vivants, épinglés sur demande explicite, qu'aucune mesure ne
 * rattachait à leur lien. Les déclarer ici rend la source unique — et la passe
 * réciproque de la garde les reconnaît sans exception à écrire.
 */
export const ADMIN_LIENS_EPINGLES = {
  agenda: "/agenda",
  // Épinglé sous l'agenda à la demande de Will (2026-09-27) : les prochains
  // appels et leur bouton de visio, à portée de pouce sur téléphone.
  rendezVous: "/rendez-vous",
  // « À traiter » des contacts, épinglé le 2026-09-28 (bloc « Aujourd'hui ») :
  // c'est la question du matin. Contrairement aux trois autres, cette route a
  // AUSSI une entrée dans `buildAdminNav` (drapeau `epingle`), pour rester
  // dans la palette ⌘K et le fil d'Ariane.
  aTraiter: "/contacts/a-traiter",
  // « Commandes » (2026-12-14) : la liste des commandes de Claude Code, rangée avec les
  // outils de travail du bloc « Studio ». Page INTERNE (pas d'`external`), donc rendue
  // par un `Link` de la barre, juste après « Calendrier éditorial ».
  commandes: "/commandes",
} as const;

/**
 * Liens ABSOLUS vers le Studio (AX-1, 2026-12). Constante distincte de
 * `ADMIN_LIENS_EPINGLES` : celle-ci alimente la garde de routes (chemins
 * relatifs) et une URL absolue la casserait. Aucun identifiant ici : ce dépôt
 * est PUBLIC, la session est celle du navigateur.
 */
export const ADMIN_LIENS_STUDIO = {
  studio: "https://studio.axion-ia.com",
  usine: "https://studio.axion-ia.com/usine",
  calendrier: "https://studio.axion-ia.com/calendrier",
} as const;

/** Les chemins épinglés, sous la forme que consomme la garde réciproque. */
export const ADMIN_ROUTES_EPINGLEES: ReadonlyArray<string> = Object.values(ADMIN_LIENS_EPINGLES);

/**
 * Construit la liste des items de navigation admin pour un adminPrefix donné.
 *
 * @param adminPrefix - segment URL admin résolu par adminSegment() (cf. src/lib/admin-path.ts).
 * @returns liste typée des items pour la sidebar / cmdk / breadcrumbs.
 */
export function buildAdminNav(
  adminPrefix: string,
  options: {
    readonly formateursFreelance?: boolean;
    readonly dossiersEtContrats?: boolean;
    /**
     * Lot F — les entrées en plus du groupe, chacune derrière son propre bloc allumé :
     * « À faire maintenant » (groupe), « Missions » (`missions_console`), « Honoraires ».
     */
    readonly entreesFormateurs?: {
      readonly aFaire?: boolean;
      readonly missions?: boolean;
      readonly honoraires?: boolean;
    };
    /** Lot D (M9) — « Virements à faire », derrière `formateurs.virements_a_faire`. */
    readonly virementsAFaire?: boolean;
    /**
     * Lot DS-20 — groupe « Apporteurs d'affaires » en sept entrées. Absent = la barre d'avant,
     * caractère pour caractère. Posé par le layout seulement quand `APPORTEUR_CONSOLE_V10_ENABLED`
     * est allumé (cf. `entreesApporteursV10`) ; la palette ⌘K reçoit la même valeur (IMP-17) et
     * trouve toujours toutes les anciennes pages : celles sorties du rail gardent leur ligne.
     */
    readonly apporteursV10?: EntreesApporteursNav | undefined;
  } = {},
): ReadonlyArray<AdminNavItem> {
  const socle = buildAdminNavSocle(adminPrefix);
  const items = options.apporteursV10
    ? apporteursEnSeptEntrees(socle, adminPrefix, options.apporteursV10)
    : socle;
  if (!options.formateursFreelance) return items;
  const plus = options.entreesFormateurs ?? {};
  const entree = (chemin: string, label: string, icon: string): AdminNavItem => ({
    href: `/fr/${adminPrefix}/${chemin}`,
    label,
    icon,
    group: "formateurs-freelance",
    navLevel: 0,
  });
  // Lot L8 — « Dossiers et contrats », éteint par `formateurs.dossiers_contrats`.
  const dossiers: ReadonlyArray<AdminNavItem> = options.dossiersEtContrats
    ? [entree("qualiopi/formateurs/dossiers", "Dossiers et contrats", "ClipboardCheck")]
    : [];
  return [
    ...items,
    ...(plus.aFaire
      ? [entree("qualiopi/formateurs/a-faire", "À faire maintenant", "ClipboardList")]
      : []),
    // Lot L0h — la vue filtrée de la liste existante (pas de page nouvelle).
    entree("contacts/candidatures?view=formateurs-freelance", "Candidatures", "UserPlus"),
    ...dossiers,
    ...(plus.missions ? [entree("qualiopi/formateurs/missions", "Missions", "CalendarCheck")] : []),
    // La page existante de rémunération ; le paramètre ne sert qu'à lui donner une adresse à
    // elle dans le menu (une adresse partagée allumerait deux entrées à la fois).
    ...(plus.honoraires
      ? [entree("qualiopi/remuneration?vue=formateurs-freelance", "Honoraires", "Banknote")]
      : []),
    // Lot D (M9) — la vue commune des virements, éteinte par `formateurs.virements_a_faire`.
    ...(options.virementsAFaire
      ? [entree("qualiopi/remuneration/virements", "Virements à faire", "Banknote")]
      : []),
  ];
}

/** Les trois entrées du groupe qui suivent chacune leur interrupteur (lot DS-20). */
export interface EntreesApporteursNav {
  readonly pilotage: boolean;
  readonly retours: boolean;
  readonly challenges: boolean;
}

/**
 * Lot DS-20 — le groupe « Apporteurs d'affaires » en sept entrées, dans l'ordre : À traiter (IMP-17), Pilotage (éteint, sa page n'existe pas),
 * Candidats, Apporteurs, Entreprises présentées, Argent, Retours, Challenges et primes.
 *
 * Aucune adresse ne change. Les écrans qui ne sont plus une entrée du rail (Relevés mensuels,
 * Provenance des annonces, Liens de campagne, Trame d'échange) gardent leur ligne, rattachée par
 * `parent` : absente du rail, présente dans ⌘K et le fil d'Ariane (comme les autres écrans masqués).
 * « Challenges et primes » n'a AUCUNE ligne tant que son interrupteur est éteint.
 */
function apporteursEnSeptEntrees(
  socle: ReadonlyArray<AdminNavItem>,
  adminPrefix: string,
  o: EntreesApporteursNav,
): ReadonlyArray<AdminNavItem> {
  const base = `/fr/${adminPrefix}`;
  const H = {
    aTraiter: `${base}/apporteurs/a-traiter`,
    pilotage: `${base}/apporteurs/pilotage`,
    candidats: `${base}/contacts/commercial`,
    apporteurs: `${base}/apporteurs`,
    entreprises: `${base}/apporteurs/entreprises`,
    argent: `${base}/apporteurs/commissions`,
    releves: `${base}/apporteurs/releves`,
    retours: `${base}/apporteurs/retours`,
    challenges: `${base}/apporteurs/challenges`,
  } as const;
  const ancien = (href: string) => socle.find((i) => i.group === "apporteurs" && i.href === href);
  const entree = (href: string, label: string, icon: string): AdminNavItem => ({
    href,
    label,
    icon,
    group: "apporteurs",
    navLevel: 0,
  });
  // Lot IMP-17 : « À traiter » ouvre le rail (page `apporteurs/a-traiter`, pastille = total des files).
  const nouveau: AdminNavItem[] = [entree(H.aTraiter, "À traiter", "ClipboardList")];
  if (o.pilotage) nouveau.push(entree(H.pilotage, "Pilotage", "Gauge"));
  nouveau.push(
    { ...(ancien(H.candidats) ?? entree(H.candidats, "", "UserSearch")), label: "Candidats" },
    ancien(H.apporteurs) ?? entree(H.apporteurs, "Apporteurs", "Handshake"),
    ancien(H.entreprises) ?? entree(H.entreprises, "Entreprises présentées", "Building2"),
    { ...(ancien(H.argent) ?? entree(H.argent, "", "Coins")), label: "Argent" },
  );
  if (o.retours) nouveau.push(entree(H.retours, "Retours", "Inbox"));
  if (o.challenges) nouveau.push(entree(H.challenges, "Challenges et primes", "Trophy"));
  const dansLeRail = new Set(nouveau.map((i) => i.href));
  // Ce qui sort du rail : rattaché à l'entrée qui le contient (Relevés → Argent, le reste → Candidats).
  const rattaches = socle
    .filter((i) => i.group === "apporteurs" && !dansLeRail.has(i.href) && i.href !== H.challenges)
    .map((i) => ({ ...i, parent: i.href === H.releves ? H.argent : H.candidats }));
  const premier = socle.findIndex((i) => i.group === "apporteurs");
  const sans = socle.filter((i) => i.group !== "apporteurs");
  return [...sans.slice(0, premier), ...nouveau, ...rattaches, ...sans.slice(premier)];
}

/**
 * L'ordre des groupes à rendre : `ADMIN_NAV_GROUP_ORDER`, plus « Formateurs
 * freelance » juste après « Recrutement salariés » quand le menu le porte.
 */
export function ordreDesGroupesNav(
  items: ReadonlyArray<Pick<AdminNavItem, "group">>,
): ReadonlyArray<AdminNavGroup> {
  if (!items.some((it) => it.group === "formateurs-freelance")) return ADMIN_NAV_GROUP_ORDER;
  const i = ADMIN_NAV_GROUP_ORDER.indexOf("recrutement");
  return [
    ...ADMIN_NAV_GROUP_ORDER.slice(0, i + 1),
    "formateurs-freelance",
    ...ADMIN_NAV_GROUP_ORDER.slice(i + 1),
  ];
}

function buildAdminNavSocle(adminPrefix: string): ReadonlyArray<AdminNavItem> {
  const base = `/fr/${adminPrefix}`;
  return [
    // ── Visibilité (C1) — entrée de 1er niveau, SANS `tier` : visible en mode Simple. La route reste
    //    `content-gen/pilotage` ; les anciens écrans `analytics`, `keyword-tracking` et
    //    `keyword-strategy` y redirigent (308, lot C3).
    {
      href: `${base}/content-gen/pilotage`,
      label: "Visibilité",
      icon: "Radar",
      group: "visibilite",
    },
    {
      href: `${base}/backlinks`,
      label: "Backlinks",
      icon: "Link2",
      group: "visibilite",
    },
    // ── main (« Activité quotidienne ») — 3 pôles (refonte UX 2026-07-08) ───
    // ▸ VUE D'ENSEMBLE (ex-« Agenda & réservations »)
    //   Les pôles « agenda » (Calendrier/Réservations/Options 48h) et
    //   « facturation » (Devis/Factures/Paiements/Échéanciers) pilotaient
    //   l'ancien flux de réservation payante, DOUBLEMENT éteint (audit 2026-07-09) :
    //     1. Le créneau public a été remplacé par Calendly (`/appel`, iframe qui
    //        écrit dans `CalendlyEvent`, consommé par « Contacts › Calendly ») ;
    //        `createBookingAction`/`postOption48hAction` n'existent plus → plus
    //        aucun Booking/BookingOption/Quote/Invoice/Payment ne se crée.
    //     2. Stripe est neutralisé (`isStripeConfigured()` = false tant que
    //        `STRIPE_ENABLED` ≠ "true").
    //   La facturation VIVANTE est sous Qualiopi (« Qualiopi › Devis » = modèle
    //   `Devis`, « Qualiopi › Financements » = `FactureFormation`). Les 7 items
    //   ci-dessous sont donc morts (+ Devis/Factures redondants avec Qualiopi).
    //   On les MASQUE via `parent` (filtre `it.parent == null` dans
    //   AdminSidebarNav) : routes conservées (URL directe + command palette +
    //   breadcrumb) mais retirées de la sidebar. Le pôle « facturation » se
    //   vide → header masqué auto (poleItems.length === 0). Le pôle « agenda »
    //   ne garde que le Tableau de bord → relabellisé « Vue d'ensemble ».
    //   Réversible : retirer `parent`. (Suppression dure code/schéma = séparé.)
    {
      href: `${base}`,
      label: "Tableau de bord",
      icon: "LayoutDashboard",
      group: "main",
      subGroup: "agenda",
    },
    // Planning unifié des prestations (formations collectives + coaching 1-to-1).
    // (Le « Calendrier » de l'ancienne réservation payante a été retiré le
    // 2026-08-01 ; sa route redirige ici.)
    // Le hub d'abord : c'est la page qui dit ce qui ne va pas. Les autres vues
    // du cockpit répondent à une question qu'on est venu poser ; celle-ci répond
    // à une question qu'on n'a pas encore pensé à se poser.
    {
      href: `${base}/planning/hub`,
      label: "Pilotage",
      icon: "Radar",
      group: "main",
      subGroup: "agenda",
    },
    {
      href: `${base}/planning`,
      label: "Planning",
      icon: "CalendarDays",
      group: "main",
      subGroup: "agenda",
    },
    {
      href: `${base}/planning/timeline`,
      label: "Occupation",
      icon: "ChartGantt",
      group: "main",
      subGroup: "agenda",
    },
    {
      href: `${base}/planning/charge`,
      label: "Charge formateurs",
      icon: "ChartColumnBig",
      group: "main",
      subGroup: "agenda",
    },
    {
      href: `${base}/planning/pipeline`,
      label: "Affaires en cours",
      icon: "Funnel",
      group: "main",
      subGroup: "agenda",
    },
    {
      href: `${base}/planning/previsionnel`,
      label: "Prévisionnel",
      icon: "TrendingUp",
      group: "main",
      subGroup: "agenda",
    },
    // Les 7 items Booking (Calendrier/Réservations/Options 48h + Devis/
    // Factures/Paiements/Échéanciers) ont été RETIRÉS le 2026-08-01 (audit UX,
    // phase 2) : même masqués par `parent`, ils restaient dans la palette ⌘K
    // sous les mêmes noms que les vrais modules Qualiopi/Finances. Les routes
    // redirigent désormais en 308 vers les équivalents réels (planning,
    // pipeline, devis Qualiopi, hub facturation, plans récurrents).
    // ── Boîte de réception — TOUT ce qui entre du monde extérieur ──────────
    //
    //    Refonte 2026-07-29. Avant : 11 entrées de sidebar (8 « Contacts » +
    //    3 « Rendez-vous ») pour 4 objets réels, parce que la nav épousait le
    //    schéma de base plutôt que le travail. Cinq de ces entrées étaient la
    //    MÊME table `Submission` avec un filtre figé ; trois autres étaient la
    //    MÊME table `calendly_events` affichée de trois façons.
    //
    //    Après : une entrée racine par CANAL D'ENTRÉE réel.
    //      Tout            → vue unifiée des sources (rien ne se perd)
    //      Appels réservés → calendly_events (liste + calendrier en onglet)
    //      Messages        → Submission, trié par ses catégories indentées
    //                        dessous (dont Podcast, 2026-08-14, et Apporteurs)
    //      Candidatures    → JobApplication (CV, suivi RH : vrai objet distinct)
    //
    //    Les vues filtrées de Submission ne disparaissent pas : elles gardent
    //    leur route et restent joignables par la command palette (⌘K) et les
    //    favoris — elles portent `parent`, ce qui les retire de la sidebar sans
    //    rien casser. Réversible : retirer `parent`.
    // 🔑 « À TRAITER » EN TÊTE, PARCE QUE C'EST LA QUESTION DU MATIN.
    //    La boîte se lisait par PROVENANCE — presse, partenariats,
    //    investisseurs… — et rien ne disait ce qui attendait une réponse. Une
    //    boîte de réception se lit par ce qui reste à faire, pas par l'origine
    //    de ce qui est arrivé. La vue force trois critères : sans réponse, ni
    //    traité ni archivé, le plus ANCIEN en tête (celui qui a le plus attendu).
    {
      href: `${base}/contacts/a-traiter`,
      label: "À traiter — messages",
      icon: "ListOrdered",
      group: "contacts",
      // Épinglée « Aujourd'hui » en tête de barre (demande Will, 2026-09-28) :
      // rendue avec Rendez-vous et Agenda, donc retirée de la liste du groupe
      // pour ne pas apparaître deux fois. Reste dans ⌘K et le fil d'Ariane.
      epingle: true,
    },
    // « Messages » = TOUTES les soumissions. Ses 8 catégories sont rendues
    // juste en dessous, indentées d'un cran (`navLevel: 2`) — demande Will
    // 2026-08-14 : « les sous-onglets dans la sidebar, pas dans la page ».
    // Elles remplacent la rangée d'onglets qui vivait dans l'écran.
    {
      href: `${base}/contacts/messages`,
      label: "Tous les messages",
      icon: "Mail",
      group: "contacts",
      navLevel: 0,
    },
    // 🔴 2026-09-23 — SEPT ONGLETS QUI N'APPRENAIENT RIEN À PERSONNE.
    //    Mesuré en production le même jour, sur la totalité de la table
    //    (27 lignes depuis le 6 juillet) :
    //      Demandes clients 0 · Presse 0 · Partenariats 0 · Investisseurs 0
    //      Conférences 0 · Podcast 0 (sa table est vide)
    //      Autres 9 — c'est-à-dire EXACTEMENT ce que montre « Messages ».
    //    Sept lignes de menu permanentes : six vides, une qui répète son parent.
    //    Will : « je suis complètement perdu entre toutes ces pages ».
    //
    // 🔑 On les MASQUE, on ne les supprime pas. `parent` les retire de la barre
    //    latérale en les laissant dans `buildAdminNav` — donc dans la palette
    //    ⌘K, dans les favoris et joignables par URL. Le sélecteur « Catégorie »
    //    de l'écran Messages couvre le même besoin, là où on le cherche.
    //    Réversible en retirant une ligne, catégorie par catégorie, le jour où
    //    l'une d'elles reçoit son premier message.
    // ▸ Catégories de « Messages » (niveau 3 visuel). Ces routes existaient
    //   déjà, masquées de la sidebar depuis le 2026-07-29 ; elles y reviennent
    //   sous leur parent au lieu d'être un filtre interne à la page. Libellés
    //   sans le préfixe « Messages · » : l'indentation le dit déjà.
    {
      href: `${base}/contacts/clients`,
      // « Demandes clients » (2026-09-19) : « Clients » laissait croire à la
      // liste des clients du CRM Qualiopi, alors que ce sont des DEMANDES.
      label: "Demandes clients",
      icon: "Briefcase",
      group: "contacts",
      navLevel: 1,
      // 🔑 2026-09-28 — REVIENT dans la barre latérale (demande Will, refonte
      //    du menu par fréquence d'usage) : une demande de client est ce que
      //    la boîte de réception existe pour ne pas rater. Les six autres
      //    catégories restent masquées (`parent`), pour la raison écrite plus
      //    haut.
    },
    {
      href: `${base}/contacts/presse`,
      label: "Demandes presse",
      icon: "Newspaper",
      group: "contacts",
      navLevel: 1,
      parent: `${base}/contacts/messages`,
    },
    {
      href: `${base}/contacts/partenariats`,
      label: "Partenariats",
      icon: "Handshake",
      group: "contacts",
      navLevel: 1,
      parent: `${base}/contacts/messages`,
    },
    {
      href: `${base}/contacts/investisseurs`,
      label: "Investisseurs",
      icon: "TrendingUp",
      group: "contacts",
      navLevel: 1,
      parent: `${base}/contacts/messages`,
    },
    {
      href: `${base}/contacts/conferences`,
      label: "Conférences",
      icon: "Presentation",
      group: "contacts",
      navLevel: 1,
      parent: `${base}/contacts/messages`,
    },
    // Demandes de tournage podcast (2026-07-21) — lead entrant de la page
    // publique /podcast + du QR du flyer papier. Route hors `/contacts/*` (le
    // layout Contacts impose son propre AdminPageShell), d'où le `navLevel`
    // explicite : l'URL ne dit pas qu'elle est une catégorie de Messages.
    {
      href: `${base}/podcast`,
      label: "Podcast",
      icon: "Mic",
      group: "contacts",
      navLevel: 1,
      parent: `${base}/contacts/messages`,
    },
    {
      href: `${base}/contacts/autres`,
      label: "Autres messages",
      icon: "MessagesSquare",
      group: "contacts",
      navLevel: 1,
      parent: `${base}/contacts/messages`,
    },
    // 2026-09-28 — « Tout ce qui arrive » et « Toutes les réservations »
    //    passent APRÈS les messages (refonte du menu par fréquence d'usage).
    //    Les prochains appels ont désormais leur poste épinglé (« Rendez-vous »,
    //    en tête de barre) : la liste complète des réservations Calendly est une
    //    archive qu'on consulte, pas l'écran du matin.
    {
      href: `${base}/contacts`,
      label: "Tout ce qui arrive",
      icon: "Inbox",
      group: "contacts",
    },
    {
      href: `${base}/contacts/appels`,
      label: "Toutes les réservations (Calendly)",
      icon: "PhoneCall",
      group: "contacts",
      navLevel: 0,
    },
    {
      href: `${base}/contacts/appels/interdits`,
      label: "Adresses interdites",
      icon: "Ban",
      group: "contacts",
      navLevel: 1,
      parent: `${base}/contacts/appels`,
    },
    // 🔴 2026-09-23 — « APPORTEURS » N'EST PAS UNE CATÉGORIE DE COURRIER.
    //    Elle était indentée sous « Messages », entre « Conférences » et
    //    « Podcast », comme si recevoir la candidature d'un apporteur était de
    //    même nature que recevoir un communiqué. C'est un PIPELINE — candidature,
    //    kit, invitation, échange, contrat — avec ses étapes et ses relances. Sa
    //    place est à côté de « Candidatures », l'autre pipeline.
    //
    //    Mesure qui a déclenché le déplacement (production, 2026-09-23) : 12 des
    //    18 lignes actives de « Messages » étaient des apporteurs. Les deux tiers
    //    d'une boîte de réception occupés par une file qui se pilote ailleurs.
    // « Apporteurs » (2026-09-19, ex-« Recrutement ») : la liste ne contient
    // plus que les apporteurs d'affaires — les messages /contact « je cherche
    // un poste » vont dans « Autres ». Le libellé dit enfin ce qu'on y trouve ;
    // l'URL ne bouge pas.
    //
    // La saisie manuelle d'un apporteur n'est plus une entrée de menu : c'est
    // le bouton « Ajouter » de cette liste. Un geste n'est pas une catégorie de
    // Messages, et la garde réciproque range sa route parmi les sous-écrans.
    {
      href: `${base}/contacts/commercial`,
      label: "Candidats apporteurs",
      icon: "UserSearch",
      group: "apporteurs",
      navLevel: 0,
    },
    // Réseau d'apporteurs, démarrage manuel (2026-10-05) : les apporteurs retenus (dossier,
    // contrat signé puis contresigné), les entreprises qu'ils présentent et leurs
    // commissions, en attendant Axion Partners.
    {
      href: `${base}/apporteurs`,
      label: "Apporteurs",
      icon: "Handshake",
      group: "apporteurs",
      navLevel: 0,
    },
    {
      href: `${base}/apporteurs/entreprises`,
      label: "Entreprises présentées",
      icon: "Building2",
      group: "apporteurs",
      navLevel: 0,
    },
    {
      href: `${base}/apporteurs/commissions`,
      label: "Commissions apporteurs",
      icon: "Coins",
      group: "apporteurs",
      navLevel: 0,
    },
    {
      href: `${base}/apporteurs/releves`,
      label: "Relevés mensuels",
      icon: "FileText",
      group: "apporteurs",
      navLevel: 0,
    },
    // Challenges (invitation libre : jamais un objectif imposé). Écran éteint par interrupteur.
    {
      href: `${base}/apporteurs/challenges`,
      label: "Challenges apporteurs",
      icon: "Trophy",
      group: "apporteurs",
      navLevel: 0,
    },
    // Candidatures aux offres publiées (JobApplication : CV/photo, workflow RH).
    {
      href: `${base}/contacts/candidatures`,
      label: "Candidatures emploi",
      icon: "UserPlus",
      group: "recrutement",
      navLevel: 0,
    },
    // 🔴 2026-09-04 — CET ÉCRAN EXISTAIT ET PERSONNE NE POUVAIT LE TROUVER.
    //
    // Le pilotage du recrutement (dossiers jamais répondus, sans activité, délai
    // médian de 1re réponse) est livré depuis la PR #968. Il n'était atteignable
    // que par un bouton À L'INTÉRIEUR de l'écran Candidatures — donc invisible
    // pour qui ne l'ouvrait pas d'abord. Will l'a cherché dans le menu et ne l'a
    // pas trouvé : c'est le signal, pas une préférence.
    //
    // 🔑 Un écran qui n'est pas dans la navigation n'existe pas. La garde
    // `admin-nav:routes-check` ne pouvait pas l'attraper : elle vérifie que
    // chaque entrée de menu pointe vers une route existante — jamais l'inverse.
    // La classe « une page sans entrée de menu » n'est gardée par rien.
    //
    // `navLevel: 2` : c'est une vue DE la liste des candidatures, pas une
    // catégorie sœur — l'indentation le dit sans qu'on ait à l'écrire.
    //
    // « Suivi des candidatures emploi » (2026-09-19, ex-« Pilotage du
    // recrutement ») : « recrutement » désignait aussi les apporteurs, qui n'y
    // figurent pas. Le libellé nomme ce que l'écran mesure.
    // « Monteurs & vidéastes » (2026-09-26, demande Will) : les deux offres
    // vidéo freelance, avec les TARIFS et le matériel de chaque candidat en
    // colonnes. Ce n'est pas l'onglet « Monteur vidéo » retiré le 2026-09-23
    // (une liste de noms, comme les autres) : c'est la seule vue qui compare des
    // prix sans ouvrir chaque fiche.
    {
      href: `${base}/contacts/candidatures/video`,
      label: "Monteurs & vidéastes",
      icon: "Clapperboard",
      group: "recrutement",
      navLevel: 1,
    },
    {
      href: `${base}/contacts/candidatures/pilotage`,
      label: "Suivi des candidatures",
      icon: "Gauge",
      group: "recrutement",
      navLevel: 1,
    },
    // Les offres qu'on PUBLIE sont l'autre moitié des candidatures qu'on
    // REÇOIT (2026-09-19) : elles vivaient dans « Contenu », entre le blog et
    // la FAQ, loin de l'écran où l'on voit ce qu'elles rapportent. L'URL ne
    // bouge pas. Pas `Briefcase` : « Demandes clients » le porte dans ce groupe.
    {
      href: `${base}/offres-emploi`,
      label: "Offres d'emploi",
      icon: "FileUser",
      group: "recrutement",
      navLevel: 1,
    },
    // ── Tunnels d'acquisition (2026-08-12) ────────────────────────────
    // Groupe distinct de « Boîte de réception » à dessein : celle-ci montre
    // les gens qui ONT écrit, celui-ci montre ceux qu'on a PERDUS en route.
    // C'est la seule lecture qui dise quoi corriger sur les pages.
    {
      href: `${base}/tunnels`,
      label: "Tunnels — vue d'ensemble",
      icon: "Funnel",
      group: "tunnels",
    },
    {
      href: `${base}/tunnels/prospects`,
      // Nommé par ce qu'il suit (2026-09-19) : le parcours diagnostic &
      // simulateur de gain. « Prospects » se confondait avec les apporteurs.
      label: "Tunnel diagnostic & simulateur",
      icon: "UserSearch",
      group: "tunnels",
    },
    {
      href: `${base}/tunnels/vente`,
      label: "Tunnel de vente",
      icon: "Coins",
      group: "tunnels",
    },
    {
      // De la publicité Facebook à l'apporteur qui présente une entreprise,
      // coût compris (dépenses saisies à la main).
      href: `${base}/tunnels/apporteurs`,
      label: "Tunnel apporteurs",
      icon: "Handshake",
      group: "tunnels",
    },
    // Fiches publiques de l'équipe (réservé aux administrateurs).
    {
      href: `${base}/collaborateurs`,
      label: "Collaborateurs",
      icon: "Users",
      group: "content",
    },
    // Demandes laissées sur les pages des collaborateurs : file de rappel (réservé aux administrateurs).
    {
      href: `${base}/collaborateurs/demandes`,
      label: "Demandes reçues",
      icon: "PhoneCall",
      group: "content",
    },
    // ── contenu ──────────────────────────────────────────────────────────
    {
      href: `${base}/connaissances`,
      label: "Connaissances",
      icon: "BookOpenText",
      group: "content",
    },
    // ── Génération de contenu (refonte UX 2026-06-16 — DECISION-IA.md §1-§3) ──
    //   Taxonomie « tâche » en 6 pôles (subGroup) ordonnés par fréquence,
    //   toggle Simple/Avancé (tier). Libellés FR clairs (§3 renommage).
    //   Zéro capacité perdue : routes mortes/fusionnées retirées de la nav
    //   mais conservées via redirections (Étape E) ; items avancés restent
    //   accessibles via toggle + command palette.
    //
    // ▸ LANCER (quotidien) — point d'entrée unique = wizard /campaigns/new
    {
      href: `${base}/content-gen/campaigns/new`,
      label: "Nouvelle campagne",
      icon: "CirclePlus",
      group: "content_gen",
      subGroup: "lancer",
      tier: "simple",
    },
    {
      href: `${base}/content-gen/coverage/presets`,
      label: "Campagnes pré-réglées",
      icon: "WandSparkles",
      group: "content_gen",
      subGroup: "lancer",
      tier: "simple",
    },
    {
      href: `${base}/content-gen/orchestrator/adhoc`,
      label: "Générer une seule page",
      icon: "Zap",
      group: "content_gen",
      subGroup: "lancer",
      tier: "advanced",
    },
    {
      // Séparation Actualités (2026-07-01) — centre de contrôle des news RSS
      // (volume/jour + fraîcheur) dans le pôle Lancer. Les news sont publiées
      // séparément du blog, sur /actualites.
      href: `${base}/content-gen/news`,
      label: "Actualités (news RSS)",
      icon: "Rss",
      group: "content_gen",
      subGroup: "lancer",
      tier: "simple",
    },
    {
      // Masqué de la sidebar (page de setup one-shot) mais conservée : accessible
      // par URL directe + command palette, et le breadcrumb résout toujours le
      // libellé. `parent` défini ⇒ exclu du rendu sidebar (cf. AdminSidebarNav
      // filtre `it.parent == null`).
      href: `${base}/content-gen/onboarding`,
      label: "Premiers pas",
      icon: "Rocket",
      group: "content_gen",
      subGroup: "lancer",
      tier: "simple",
      parent: `${base}/content-gen`,
    },
    // ▾ SUIVRE (quotidien)
    {
      href: `${base}/content-gen`,
      label: "Génération — tableau de bord",
      icon: "LayoutDashboard",
      group: "content_gen",
      subGroup: "suivre",
      tier: "simple",
    },
    {
      href: `${base}/content-gen/coverage`,
      label: "Campagnes",
      icon: "FolderKanban",
      group: "content_gen",
      subGroup: "suivre",
      tier: "simple",
    },
    {
      href: `${base}/content-gen/jobs`,
      label: "Générations en cours",
      icon: "Workflow",
      group: "content_gen",
      subGroup: "suivre",
      tier: "simple",
    },
    {
      href: `${base}/content-gen/observatoire`,
      label: "Observatoire IA 2026",
      icon: "Telescope",
      group: "content_gen",
      subGroup: "suivre",
      tier: "advanced",
    },
    // Questionnaire du Baromètre 2027 : état de la collecte et export réservé à l'administrateur.
    {
      href: `${base}/barometre-questionnaire`,
      label: "Questionnaire Baromètre 2027",
      icon: "ClipboardCheck",
      group: "content_gen",
      subGroup: "suivre",
      tier: "advanced",
    },
    // NB — « Pilotage » (/orchestrator) et « File d'attente » (/queue) NE sont
    // PAS des entrées de nav : ce sont des doublons fusionnés (DECISION-IA §2).
    //   • /orchestrator → 308 → /content-gen : ses KPIs vivent déjà dans le
    //     Tableau de bord (getOrchestratorStats) ; un 2e item « Pilotage »
    //     mènerait à la même page → on l'a retiré pour ne pas recréer de doublon.
    //   • /queue → 308 → /jobs?view=queue : la file temps réel est affichée sur
    //     le Tableau de bord (carte « Queue temps réel ») et le détail dans /jobs.
    // Les redirections (Étape E) préservent les bookmarks → zéro capacité perdue.
    // ▸ PUBLIER (quotidien)
    {
      href: `${base}/content-gen/review-queue`,
      label: "À valider",
      icon: "CircleCheck",
      group: "content_gen",
      subGroup: "publier",
      tier: "simple",
    },
    {
      href: `${base}/content-gen/publications`,
      label: "Contenus publiés",
      icon: "Send",
      group: "content_gen",
      subGroup: "publier",
      tier: "simple",
    },
    {
      href: `${base}/content-gen/publications-status`,
      label: "Suivi des publications (kanban)",
      icon: "SquareKanban",
      group: "content_gen",
      subGroup: "publier",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/hero-images`,
      label: "Photos hero Unsplash",
      icon: "Image",
      group: "content_gen",
      subGroup: "publier",
      tier: "simple",
    },
    {
      href: `${base}/content-gen/citations-backfill`,
      label: "Backfill citations (Sources)",
      icon: "Quote",
      group: "content_gen",
      subGroup: "publier",
      tier: "advanced",
    },
    // ▸ VILLES (occasionnel)
    // Refonte phase 2 (2026-08-01, audit UX) : 7 entrées → 3 visibles. Quatre
    // pages répondaient à « où en est la production par ville ? » sur le même
    // groupBy de ContentGenJob (axes différents) ; elles restent accessibles
    // via le bandeau d'onglets de « Couverture des villes » (VillesTabsNav)
    // et par ⌘K (masquées par `parent`, motif boîte de réception).
    {
      href: `${base}/content-gen/coverage-map`,
      label: "Couverture géographique · villes",
      icon: "Map",
      group: "content_gen",
      subGroup: "villes",
      tier: "simple",
    },
    {
      href: `${base}/content-gen/cities-order`,
      label: "File de génération (prochaine vague)",
      icon: "ListOrdered",
      group: "content_gen",
      subGroup: "villes",
      tier: "simple",
    },
    {
      // Quasi-homonyme de cities-coverage (pluriel) : mesure l'ENTRÉE (la
      // matière première vérifiable des 39 villes pilote), pas la production.
      href: `${base}/content-gen/city-coverage`,
      label: "Matière première villes (39 pilotes)",
      icon: "Ruler",
      group: "content_gen",
      subGroup: "villes",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/cities-coverage`,
      label: "Couverture géographique · par palier de population",
      icon: "Building2",
      group: "content_gen",
      subGroup: "villes",
      tier: "simple",
      parent: `${base}/content-gen/coverage-map`,
    },
    {
      href: `${base}/content-gen/city-equity`,
      label: "Couverture géographique · par type de contenu",
      icon: "Scale",
      group: "content_gen",
      subGroup: "villes",
      tier: "advanced",
      parent: `${base}/content-gen/coverage-map`,
    },
    {
      href: `${base}/content-gen/geo`,
      label: "Couverture géographique · production par région",
      icon: "Globe",
      group: "content_gen",
      subGroup: "villes",
      tier: "advanced",
      parent: `${base}/content-gen/coverage-map`,
    },
    {
      href: `${base}/content-gen/geo/coverage-table`,
      label: "Couverture géographique · croisé ville × secteur",
      icon: "Table",
      group: "content_gen",
      subGroup: "villes",
      tier: "advanced",
      parent: `${base}/content-gen/coverage-map`,
    },
    // ▾ QUALITÉ & COÛTS (occasionnel — pôle entièrement avancé)
    {
      href: `${base}/content-gen/quality`,
      label: "Qualité du contenu",
      icon: "ChartLine",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/chaine-editoriale`,
      label: "Chaîne éditoriale (lecture seule)",
      icon: "Funnel",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/plan-365`,
      label: "Plan 365 (sujets reportés)",
      icon: "CalendarCheck",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/plan-2027`,
      label: "Plan 2027 (pilotage)",
      icon: "CalendarRange",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/porte-qualite`,
      label: "Porte qualité (observation)",
      icon: "ShieldCheck",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/costs`,
      label: "Coûts",
      icon: "Coins",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/similarity-monitor`,
      label: "Détection de doublons",
      icon: "Copy",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
      // Masqué de la sidebar tant que la page est un placeholder (Sprint 4 non
      // livré). `parent` exclut du rendu sidebar mais conserve la route + la
      // résolution breadcrumbs + l'accès via la palette (Ctrl+K). Retirer
      // `parent` quand la page affiche des données réelles.
      parent: `${base}/content-gen`,
    },
    {
      href: `${base}/content-gen/audit-blog`,
      label: "Audit de l'existant du blog",
      icon: "ScanSearch",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/brand-voice-drift`,
      label: "Dérive du ton éditorial",
      icon: "AudioLines",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/embeddings`,
      label: "Suivi des vecteurs de similarité",
      icon: "Network",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/external-links`,
      label: "Liens externes",
      icon: "ExternalLink",
      group: "content_gen",
      subGroup: "qualite",
      tier: "advanced",
    },
    // « Base de connaissances (consultation) » retirée le 2026-08-01 (audit UX,
    // phase 2) : doublon de « Connaissances » (Contenu) — la route redirige en
    // 308 vers /connaissances?status=published.
    // ▾ RÉGLAGES (rare / setup — pôle entièrement avancé)
    {
      href: `${base}/content-gen/settings`,
      label: "Réglages génération",
      icon: "Settings2",
      group: "content_gen",
      subGroup: "reglages",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/rss`,
      label: "Sources RSS (actualités)",
      icon: "Antenna",
      group: "content_gen",
      subGroup: "reglages",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/templates`,
      label: "Instructions IA (prompts)",
      icon: "ClipboardList",
      group: "content_gen",
      subGroup: "reglages",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/landing-variants`,
      label: "Variantes de landing",
      icon: "FlaskConical",
      group: "content_gen",
      subGroup: "reglages",
      tier: "advanced",
    },
    {
      href: `${base}/content-gen/author/manon`,
      label: "Profil de l'auteur (Manon)",
      icon: "UserPen",
      group: "content_gen",
      subGroup: "reglages",
      tier: "advanced",
    },
    // Trois onglets « Studio » (AX-1, 2026-12) : épinglés en tête de la barre
    // (drapeau `epingle`, donc absents des groupes), gardés ici pour ⌘K et le
    // fil d'Ariane. Nouvel onglet du navigateur ; aucun identifiant (dépôt PUBLIC).
    {
      href: ADMIN_LIENS_STUDIO.studio,
      label: "Studio",
      icon: "Clapperboard",
      group: "content",
      external: true,
      epingle: true,
    },
    {
      href: ADMIN_LIENS_STUDIO.usine,
      label: "Usine à contenu",
      icon: "Factory",
      group: "content",
      external: true,
      epingle: true,
    },
    {
      href: ADMIN_LIENS_STUDIO.calendrier,
      label: "Calendrier éditorial",
      icon: "CalendarRange",
      group: "content",
      external: true,
      epingle: true,
    },
    {
      href: `${base}/commandes`,
      label: "Commandes",
      icon: "WandSparkles",
      group: "content",
      epingle: true,
    },
    { href: `${base}/blog`, label: "Blog", icon: "PenLine", group: "content" },
    { href: `${base}/categories`, label: "Catégories", icon: "Tag", group: "content" },
    { href: `${base}/case-studies`, label: "Cas concrets", icon: "Trophy", group: "content" },
    { href: `${base}/avis`, label: "Avis clients", icon: "Star", group: "content" },
    {
      href: `${base}/avis/collaborateurs`,
      label: "Avis collaborateurs",
      icon: "Quote",
      group: "content",
    },
    {
      href: `${base}/avis/demandes/clients`,
      label: "Demandes d'avis clients",
      icon: "MailCheck",
      group: "content",
    },
    {
      href: `${base}/avis/demandes/collaborateurs`,
      label: "Demandes d'avis collaborateurs",
      icon: "Send",
      group: "content",
    },
    {
      href: `${base}/avis/sans-demande`,
      label: "Prestations sans demande d'avis",
      icon: "ClipboardList",
      group: "content",
    },
    {
      href: `${base}/avis/reglages`,
      label: "Réglages des avis",
      icon: "Settings2",
      group: "content",
    },
    {
      href: `${base}/avis/effacement`,
      label: "Effacer les avis d'une personne",
      icon: "ShieldCheck",
      group: "content",
    },
    { href: `${base}/faq`, label: "FAQ", icon: "HelpCircle", group: "content" },
    { href: `${base}/help`, label: "Centre d'aide", icon: "LifeBuoy", group: "content" },
    // ── Formation / Qualiopi (back-office OF) ──────────────────────────────
    //   Réorganisé en 5 pôles (refonte UX 2026-07-08) : les ~24 onglets étaient
    //   en liste plate = écrasant. `subGroup` pilote l'accordéon par pôle
    //   (cf. QUALIOPI_POLE_ORDER + `<AdminSidebarNav>`). L'ordre des items suit
    //   l'ordre d'affichage voulu DANS chaque pôle (rendu = ordre source).
    //
    // ▸ 🔴 À TRAITER — la porte d'entrée de la console (refonte phase 1).
    // Une seule page qui répond à « par quoi je commence ? » : signatures
    // reçues, e-mails à valider, relances dues, alertes du matin. La pastille
    // vient de `compterQualiopiNav()` (SSOT partagé avec la page elle-même).
    {
      href: `${base}/qualiopi/a-traiter`,
      label: "À traiter — formations",
      icon: "CircleAlert",
      group: "qualiopi",
      subGroup: "a_traiter",
    },
    // 🔴 2026-09-30 — RUBRIQUE RAMENÉE DE 31 À 11 ENTRÉES (refonte « session de
    //    bout en bout », lot L4). Constat de l'audit UX en production : on ne
    //    suivait pas une session de bout en bout, parce que cinq portes y
    //    menaient (Sessions, Dossiers, À traiter, Pilotage, Mode auditeur) et
    //    que ce menu seul offrait 31 lignes.
    //
    //    Restent visibles, dans l'ordre de la journée : À traiter, Sessions,
    //    Affaires, Stagiaires, Clients, Devis, Nouvelle vente, Catalogue,
    //    Formateurs, Conformité & auditeur, Réglages formations.
    //
    //    Les vingt autres portent `parent` (et `tier: "advanced"`, qui le
    //    documente) : `parent` les retire du RENDU de la barre latérale
    //    (filtre `it.parent == null` dans `AdminSidebarNav`) mais les garde
    //    dans `buildAdminNav` — palette ⌘K, fil d'Ariane, favoris et URL
    //    restent valides. AUCUNE page n'est supprimée. Leur parent est l'écran
    //    qui les regroupe métier : les registres Qualiopi sous « Conformité &
    //    auditeur », les files du matin (alertes, e-mails) sous « À traiter »
    //    qui les agrège déjà, les outils du catalogue sous « Catalogue », les
    //    écrans formateurs sous « Formateurs ». Réversible : retirer `parent`.
    //
    //    Verrouillé par admin-nav.test.ts (« 11 entrées au plus »).
    //
    // ▸ Sessions EN TÊTE du pôle : c'est l'unique porte vers la fiche session.
    {
      href: `${base}/qualiopi/sessions`,
      label: "Sessions",
      icon: "CalendarRange",
      group: "qualiopi",
      subGroup: "dossiers",
    },
    // ▸ 📁 DOSSIERS & CLIENTS (les affaires en cours)
    // Vue pipeline (refonte phase 2) : une ligne par affaire, statut DÉRIVÉ
    // (cf. src/server/admin/dossiers-pipeline.ts) — répond à « où en est
    // chaque affaire ? » sans ouvrir six onglets.
    {
      href: `${base}/qualiopi/dossiers`,
      label: "Affaires",
      icon: "Folders",
      group: "qualiopi",
      subGroup: "dossiers",
    },
    // « Vue d'ensemble » (/qualiopi) retirée le 2026-08-01 (audit UX, P0 n°3,
    // phase 2) : doublon direct du pipeline — la route redirige en 308.
    //
    // ▸ Wizard « Nouvelle vente » (phase 0, plan 2026-08-05) — parcours guidé
    // client → formation → devis → session → checklist. EN TÊTE du pôle
    // Catalogue & vente (l'ordre source = l'ordre de rendu) : c'est la porte
    // d'entrée commerciale, le reste du pôle est du référentiel.
    {
      href: `${base}/qualiopi/vente/new`,
      label: "Nouvelle vente",
      icon: "ShoppingCart",
      group: "qualiopi",
      subGroup: "catalogue",
    },
    {
      href: `${base}/qualiopi/formations`,
      label: "Catalogue",
      icon: "BookOpen",
      group: "qualiopi",
      subGroup: "catalogue",
    },
    {
      href: `${base}/qualiopi/formation-engine`,
      label: "Générateur de formations",
      icon: "Cpu",
      group: "qualiopi",
      subGroup: "catalogue",
      tier: "advanced",
      parent: `${base}/qualiopi/formations`,
    },
    {
      href: `${base}/qualiopi/formation-engine/validations`,
      label: "Validations IA",
      icon: "BadgeCheck",
      group: "qualiopi",
      subGroup: "catalogue",
      tier: "advanced",
      parent: `${base}/qualiopi/formations`,
    },
    {
      href: `${base}/qualiopi/formateurs`,
      label: "Formateurs",
      icon: "Presentation",
      group: "qualiopi",
      subGroup: "intervenants",
    },
    // 🔴 SALARIÉS — hors du groupe Qualiopi, et c'est le point entier.
    //
    // Un contrat de travail engage l'ENTREPRISE, pas la certification. Celui
    // d'une secrétaire, d'un responsable marketing ou d'un développeur web n'a
    // rien à voir avec le référentiel qualité — et Axion-IA ne fait pas que de
    // la formation. Ranger leur fiche sous « Qualiopi » obligerait à chercher un
    // contrat de développeur dans la section certification.
    //
    // ⚠️ « Formateurs » ci-dessus reste la vue PÉDAGOGIQUE : habilitations,
    // sessions, preuves d'audit. Une même personne figure dans les deux quand
    // elle est formatrice ET salariée — même humain, deux angles.
    {
      href: `${base}/salaries`,
      label: "Salariés",
      icon: "Users",
      group: "equipe",
    },
    // 🔴 Déplacé depuis « Coaching 1-to-1 » le 2026-07-28.
    //
    // Cet écran gère l'accès de TOUS les formateurs, sans distinction : il
    // liste `listFormateurs()` en entier. Il était pourtant rangé sous
    // « Coaching 1-to-1 », héritage de l'époque où l'espace formateur ne
    // servait qu'aux séances individuelles. Conséquence : pour envoyer un lien
    // de connexion à quelqu'un qui n'anime que des formations collectives, il
    // fallait aller le chercher dans le menu du 1-to-1 — personne ne l'y
    // trouvait. Sa place est ici, à côté de la fiche formateur.
    {
      href: `${base}/coaching/formateurs`,
      label: "Accès & connexions formateurs",
      icon: "LogIn",
      group: "qualiopi",
      subGroup: "intervenants",
      tier: "advanced",
      parent: `${base}/qualiopi/formateurs`,
    },
    {
      href: `${base}/qualiopi/remuneration`,
      label: "Rémunération formateurs",
      icon: "Banknote",
      group: "qualiopi",
      subGroup: "intervenants",
      tier: "advanced",
      parent: `${base}/qualiopi/formateurs`,
    },
    // Formateurs freelance › Interrupteurs (lot S0-ter) : seul écran où se
    // changent les clés `formateurs.*` — l'éditeur générique les refuse.
    {
      href: `${base}/qualiopi/formateurs/interrupteurs`,
      label: "Interrupteurs formateurs",
      icon: "Settings2",
      group: "qualiopi",
      subGroup: "intervenants",
      tier: "advanced",
      parent: `${base}/qualiopi/formateurs`,
    },
    // 🔴 2026-09-23 — « Cockpit financier » a QUITTÉ cette position : son bloc
    // vit désormais en fin du groupe Finances, juste après « Alertes
    // financement (sessions) » (chercher plus bas dans ce fichier). Motif :
    // ordre « chaud avant froid » du groupe — voir le commentaire en tête de
    // « Facturation (Hub) ». Ce repère reste ici pour qui cherchait l'ancien
    // emplacement ; `group: "finances"` n'a jamais dépendu de la position
    // dans ce tableau, seul l'ORDRE DE RENDU en dépend.
    {
      href: `${base}/qualiopi/audits`,
      label: "Audits IA",
      icon: "FileSearch",
      group: "qualiopi",
      subGroup: "dossiers",
      tier: "advanced",
      parent: `${base}/qualiopi/dossiers`,
    },
    {
      href: `${base}/qualiopi/stagiaires`,
      label: "Stagiaires",
      icon: "BookUser",
      group: "qualiopi",
      subGroup: "dossiers",
    },
    // (Refonte 2026-08-01 : le rangement par pôle vit dans subGroup — l'ordre
    // du fichier ne préjuge plus du pôle. Repères historiques supprimés.)
    {
      href: `${base}/qualiopi/offres`,
      label: "Offres",
      icon: "BadgePercent",
      group: "qualiopi",
      subGroup: "catalogue",
      tier: "advanced",
      parent: `${base}/qualiopi/formations`,
    },
    // 🔴 « Entrées récentes » RETIRÉE le 2026-08-27 — quatrième porte pour un
    // seul geste. Elle refaisait l'union « appels + messages » que la Boîte de
    // réception (`/contacts`) fait déjà : deux lectures des mêmes tables, sans
    // moyen de savoir laquelle disait vrai quand elles divergeaient.
    //
    // Sa seule valeur propre — l'annotation « déjà client » — est reprise en
    // COLONNE de la Boîte de réception. La route survit en 308 vers elle, comme
    // les 11 routes du module Booking (marque-pages, liens en e-mail).
    //
    // Décision : `_AUDIT/RESERVATION-2026-08-26/UNE-SEULE-PORTE.md`.
    {
      // Rangée dans le groupe « Clients » (2026-10-25). MÊME href : la route
      // `qualiopi/clients` ne bouge pas.
      href: `${base}/qualiopi/clients`,
      label: "Fiches clients",
      icon: "Building2",
      group: "clients",
    },
    {
      href: `${base}/qualiopi/devis`,
      label: "Devis",
      icon: "FileText",
      group: "qualiopi",
      subGroup: "dossiers",
    },
    // 🔴 2026-09-23 — GROUPE FINANCES RÉORDONNÉ : ACTION AVANT LECTURE.
    //
    //    `AdminSidebarNav.tsx` ne pose pas de pôles pour ce groupe (il n'est
    //    pas dans `GROUP_POLE_ORDER`) : il rend les items de `group:
    //    "finances"` dans l'ordre BRUT de ce tableau (filtre puis affichage,
    //    aucun tri). Avant ce correctif l'ordre était Cockpit financier (un
    //    rapport en lecture seule) → Tiime (un lien EXTERNE, aucune action
    //    possible dans l'appli) → Facturation (Hub) (le vrai centre d'action
    //    du groupe). Le fichier applique pourtant ailleurs la règle inverse,
    //    explicitement — « chaud avant froid » (cf. le commentaire de
    //    `CONTENT_GEN_POLE_ORDER` plus haut, et le pôle `a_traiter` placé en
    //    tête de `QUALIOPI_POLE_ORDER`) — mais Finances n'a jamais eu de
    //    pôles, donc n'a jamais hérité de cette doctrine.
    //
    //    Le Hub passe donc en tête ; Cockpit financier et Tiime sont
    //    déplacés en QUEUE de groupe (leur bloc complet suit « Alertes
    //    financement (sessions) », plus bas). Rien n'est retiré : seul
    //    l'ordre change.
    //
    // Hub facturation unifié 5 activités (page gatée par FACTURATION_HUB_ENABLED).
    {
      href: `${base}/qualiopi/facturation`,
      label: "Facturation (Hub)",
      icon: "Receipt",
      group: "finances",
    },
    // 🔴 2026-09-23 — MASQUÉE DE LA BARRE LATÉRALE, PAS SUPPRIMÉE.
    //    « Facture directe » n'est qu'un formulaire de création
    //    (`facturation/new/page.tsx` monte `FactureLibreForm` — un seul
    //    geste, rien à consulter ni à filtrer). Le Hub porte déjà ce même
    //    geste en bouton (« + Facture directe », visible si `peutEcrire`,
    //    `facturation/page.tsx`) : un formulaire n'est pas une catégorie de
    //    navigation, au même titre que « Nouveau contact apporteur » n'en
    //    était pas une pour la liste Apporteurs (2026-09-19).
    //
    //    Traitement différent de ce précédent, volontairement : là-bas la
    //    route avait quitté le SSOT ; ici on pose `parent` — même motif que
    //    les sept onglets de la Boîte de réception ci-dessus (2026-09-23).
    //    `parent` retire l'item du rendu sidebar (filtre `it.parent == null`
    //    dans `AdminSidebarNav`) mais le laisse dans `buildAdminNav` : il
    //    reste joignable par ⌘K, les favoris et le breadcrumb. Réversible en
    //    retirant `parent`.
    {
      href: `${base}/qualiopi/facturation/new`,
      label: "Facture directe",
      icon: "FilePlus",
      group: "finances",
      parent: `${base}/qualiopi/facturation`,
    },
    // 🔴 2026-09-23 — RESTE DANS LE MENU, VOLONTAIREMENT.
    //    Contrairement à « Facture directe » ci-dessus, « Plans récurrents »
    //    est une vraie LISTE (les plans de facturation récurrente) : elle
    //    mérite sa propre place stable dans la navigation, au même titre que
    //    « Rapprochement bancaire » ou « Alertes financement » juste en
    //    dessous — ni l'une ni l'autre n'est masquée.
    //
    //    Le bouton identique qui vivait sur le Hub, lui, EST retiré dans
    //    cette même PR (`facturation/page.tsx`) : le fichier admettait déjà
    //    que « Plans récurrents » et « FEC / Import » y étaient de la
    //    « NAVIGATION déguisée en action ». Une fois cette entrée reconnue
    //    comme une vraie destination de menu, garder un second bouton vers
    //    la même route dans le bandeau d'actions du Hub ne fait que répéter
    //    la porte que la sidebar ouvre déjà. « FEC / Import » n'a pas ce
    //    problème : il n'a pas d'entrée de menu, le bouton du Hub reste donc
    //    sa SEULE porte — il n'est pas touché.
    {
      href: `${base}/qualiopi/facturation/plans`,
      label: "Plans récurrents",
      icon: "Repeat",
      group: "finances",
    },
    // Rapprochement bancaire v1 (import de l'export CSV Finom, suggestions
    // contre les factures ouvertes, sans persistance du relevé). Même gate
    // FACTURATION_HUB_ENABLED que le Hub — c'est la PAGE qui gate.
    {
      href: `${base}/qualiopi/facturation/rapprochement`,
      label: "Rapprochement bancaire",
      icon: "Landmark",
      group: "finances",
    },
    {
      // Renommé (2026-07-14) : la facturation est pilotée par « Facturation (Hub) ».
      // Cet écran conserve sa valeur propre = alertes de financement au niveau
      // session (OPCO sans accord, CPF sans vérif EDOF) + export compta CSV legacy.
      href: `${base}/qualiopi/financements`,
      label: "Alertes financement (sessions)",
      icon: "Siren",
      group: "finances",
    },
    // Garantie Journée IA (CGV 47.10) : suivi des échéances de remboursement (PR 2/3, 2026-11-25).
    {
      href: `${base}/garanties-journee-ia`,
      label: "Garantie Journée IA (remboursements)",
      icon: "ShieldCheck",
      group: "finances",
    },
    // 🔴 2026-09-23 — DÉPLACÉ EN QUEUE DU GROUPE (cf. le commentaire en tête
    // de « Facturation (Hub) », plus haut : ordre « chaud avant froid »). Un
    // rapport en lecture seule se consulte après avoir agi, pas avant.
    // Cockpit financier (Lot 6.3) — marge par session/formation, heures & coût par
    // formateur, consolidation mensuelle (lecture au-dessus des lignes de rémunération).
    {
      href: `${base}/qualiopi/cockpit-financier`,
      label: "Cockpit financier",
      icon: "ChartNoAxesCombined",
      group: "finances",
    },
    // 🔴 2026-09-23 — DÉPLACÉ EN DERNIER DU GROUPE : un lien EXTERNE, sans
    // aucune action possible DANS cette console, est le plus froid des sept
    // items du groupe Finances (cf. le commentaire en tête de « Facturation
    // (Hub) », plus haut).
    // ── Tiime — notre PLATEFORME AGRÉÉE de facturation électronique ────────
    //
    // Pourquoi ce lien vit ICI, dans « Finances », et pas dans un coin :
    // c'est là que passent nos factures électroniques, dans les deux sens.
    // Réforme française : RÉCEPTION obligatoire au 1/9/2026 (toutes
    // entreprises), ÉMISSION au 1/9/2027 pour les TPE/PME.
    //
    // Tiime est immatriculée par la DGFiP depuis le 18/12/2025, et son offre
    // gratuite couvre les deux sens. Nos fournisseurs n'ont RIEN de spécial à
    // recevoir de nous : ils utilisent notre SIREN, et l'annuaire national
    // route la facture vers Tiime.
    //
    // ⚠️ Ce lien ne remplace PAS l'émission depuis cette application. Nos
    // factures portent notre série continue et nos mentions obligatoires ;
    // les ressaisir dans Tiime romprait la série. Le raccordement se fera par
    // `financements/e-invoicing/pa-adapter.ts`, dont l'interface est figée.
    //
    // Aucun identifiant n'est stocké ici, et il ne faut pas en ajouter : ce
    // dépôt est PUBLIC. La session est celle du navigateur.
    {
      href: "https://apps.tiime.fr/companies/635824/home",
      label: "Tiime — facturation électronique",
      icon: "ExternalLink",
      group: "finances",
      external: true,
    },

    // Référentiel OPCO centralisé et versionné (Lot 5) — plafonds de prise en charge.
    {
      href: `${base}/qualiopi/baremes-opco`,
      label: "Barèmes OPCO",
      icon: "Calculator",
      group: "qualiopi",
      subGroup: "catalogue",
      tier: "advanced",
      parent: `${base}/qualiopi/formations`,
    },
    // État des fonds OPCO (lot OPCO A5) — suspensions par branche, dates limites.
    {
      href: `${base}/qualiopi/etat-des-fonds`,
      label: "État des fonds OPCO",
      icon: "Gauge",
      group: "qualiopi",
      subGroup: "catalogue",
      tier: "advanced",
      parent: `${base}/qualiopi/formations`,
    },
    // « Conformité » (/qualiopi/conformite) fusionnée le 2026-08-01 (phase 2)
    // dans « Conformité & mode auditeur » ci-dessous — même matrice de 32
    // indicateurs sous deux entrées. La route redirige en 308.
    {
      href: `${base}/qualiopi/indicateurs`,
      label: "Indicateurs / BPF",
      icon: "BarChart3",
      group: "qualiopi",
      subGroup: "conformite",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    {
      href: `${base}/qualiopi/pilotage`,
      label: "Pilotage Qualiopi",
      icon: "Compass",
      group: "qualiopi",
      subGroup: "conformite",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    {
      href: `${base}/qualiopi/appreciations`,
      label: "Appréciations",
      icon: "Star",
      group: "qualiopi",
      subGroup: "conformite",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    {
      href: `${base}/qualiopi/reclamations`,
      label: "Réclamations",
      icon: "MailWarning",
      group: "qualiopi",
      subGroup: "conformite",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    {
      // Fusion phase 2 (2026-08-01) : porte aussi l'ancienne « Conformité »
      // (vue tableau par défaut) — d'où le label composite.
      href: `${base}/qualiopi/mode-auditeur`,
      label: "Conformité & auditeur",
      icon: "ShieldCheck",
      group: "qualiopi",
      subGroup: "conformite",
    },
    // ▸ REGISTRES & VEILLE (obligations périodiques)
    {
      href: `${base}/qualiopi/veille`,
      label: "Veille",
      icon: "Eye",
      group: "qualiopi",
      subGroup: "conformite",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    // « Réseau de partenaires » (2026-09-19) : « Partenariats » était aussi le
    // nom d'une catégorie de Messages, avec la même poignée de main — deux
    // écrans différents indiscernables. Celui-ci est le registre Qualiopi des
    // partenaires ; son icône n'est portée par aucune autre entrée.
    {
      href: `${base}/qualiopi/partenariats`,
      label: "Réseau de partenaires",
      icon: "Waypoints",
      group: "qualiopi",
      subGroup: "conformite",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    {
      href: `${base}/qualiopi/sous-traitants`,
      label: "Sous-traitants",
      icon: "Factory",
      group: "qualiopi",
      subGroup: "intervenants",
      tier: "advanced",
      parent: `${base}/qualiopi/formateurs`,
    },
    {
      href: `${base}/qualiopi/moyens`,
      label: "Moyens pédagogiques",
      icon: "Projector",
      group: "qualiopi",
      subGroup: "conformite",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    {
      href: `${base}/qualiopi/incidents`,
      label: "Incidents",
      icon: "AlertTriangle",
      group: "qualiopi",
      subGroup: "conformite",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    {
      href: `${base}/qualiopi/revue-direction`,
      label: "Revue de direction",
      icon: "ClipboardCheck",
      group: "qualiopi",
      subGroup: "conformite",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    // ▸ ADMINISTRATION (setup / RGPD — rare)
    {
      href: `${base}/qualiopi/config`,
      label: "Réglages formations",
      icon: "Settings",
      group: "qualiopi",
      subGroup: "reglages_suivi",
    },
    // Chantier QNC : état des interrupteurs `qualiopi.<lot>.actif` (eteint / essai / actif).
    {
      href: `${base}/qualiopi/interrupteurs`,
      label: "Interrupteurs Qualiopi",
      icon: "ToggleRight",
      group: "qualiopi",
      subGroup: "reglages_suivi",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    {
      href: `${base}/qualiopi/rgpd`,
      label: "Demandes RGPD",
      icon: "Lock",
      group: "qualiopi",
      subGroup: "reglages_suivi",
      tier: "advanced",
      parent: `${base}/qualiopi/mode-auditeur`,
    },
    {
      href: `${base}/qualiopi/alertes`,
      label: "Alertes",
      icon: "Bell",
      group: "qualiopi",
      subGroup: "reglages_suivi",
      tier: "advanced",
      parent: `${base}/qualiopi/a-traiter`,
    },
    // F60 — corbeille de validation : les emails commerciaux attendent une
    // relecture avant de partir. Placée près des Alertes : ce sont les deux
    // écrans qu'on ouvre en début de journée.
    {
      href: `${base}/qualiopi/emails`,
      label: "E-mails à valider",
      icon: "MailCheck",
      group: "qualiopi",
      subGroup: "reglages_suivi",
      tier: "advanced",
      parent: `${base}/qualiopi/a-traiter`,
    },
    // ── Documents (hub à 2 niveaux : Activités + Autres) ─────────────────
    //   Activités : Formations / 1-to-1 / Audit (kits pédagogiques Qualiopi,
    //   InterventionDocument) + Implémentations / Sites web (buckets de fichiers
    //   génériques, ConsoleDocument). Autres : documents transverses (plaquette,
    //   pièces admin). « Annuaire équipe » + « Importer un kit » = utilitaires.
    // ▸ PAR ACTIVITÉ (buckets documentaires rattachés à une prestation + Autres)
    {
      href: `${base}/documents-interventions/formations`,
      label: "Formations (documents)",
      icon: "BookOpen",
      group: "documents-interventions",
      subGroup: "activite",
    },
    {
      href: `${base}/documents-interventions/un-a-un`,
      label: "1-to-1",
      icon: "User",
      group: "documents-interventions",
      subGroup: "activite",
    },
    {
      href: `${base}/documents-interventions/audit`,
      label: "Audit",
      icon: "FileSearch",
      group: "documents-interventions",
      subGroup: "activite",
    },
    {
      href: `${base}/documents-interventions/implementations`,
      label: "Implémentations",
      icon: "Hammer",
      group: "documents-interventions",
      subGroup: "activite",
    },
    {
      href: `${base}/documents-interventions/sites-web`,
      label: "Sites web",
      icon: "Globe",
      group: "documents-interventions",
      subGroup: "activite",
    },
    {
      href: `${base}/documents-interventions/autres`,
      label: "Autres documents",
      icon: "Paperclip",
      group: "documents-interventions",
      subGroup: "activite",
    },
    // ▸ OUTILS (utilitaires transverses)
    {
      href: `${base}/documents-interventions/destinataires`,
      label: "Annuaire équipe",
      icon: "Contact",
      group: "documents-interventions",
      subGroup: "outils",
    },
    {
      href: `${base}/documents-interventions/import`,
      label: "Importer un kit",
      icon: "Package",
      group: "documents-interventions",
      subGroup: "outils",
    },
    // ── Société & conformité (dossier de référencement fournisseur) ───────
    // Liste PLATE, sans pôles : six entrées se lisent d'un coup d'œil, et un
    // accordéon supplémentaire coûterait un clic pour ranger ce qui tient déjà
    // dans une colonne.
    {
      href: `${base}/societe`,
      label: "Société — vue d'ensemble",
      icon: "Landmark",
      group: "societe",
    },
    {
      href: `${base}/societe/identite`,
      label: "Identité",
      icon: "IdCard",
      group: "societe",
    },
    {
      href: `${base}/societe/pieces-legales`,
      label: "Pièces légales",
      icon: "Scale",
      group: "societe",
    },
    {
      href: `${base}/societe/organisme-formation`,
      label: "Organisme de formation",
      icon: "BadgeCheck",
      group: "societe",
    },
    {
      href: `${base}/societe/commercial`,
      label: "Commercial",
      icon: "Briefcase",
      group: "societe",
    },
    {
      href: `${base}/societe/audit-methode`,
      label: "Audit & méthode",
      icon: "FileSearch",
      group: "societe",
    },
    {
      href: `${base}/societe/rgpd-securite`,
      label: "RGPD & sécurité",
      icon: "ShieldCheck",
      group: "societe",
    },
    { href: `${base}/conformite-rgpd`, label: "Conformité RGPD", icon: "Shield", group: "societe" },
    // ── Coaching 1-to-1 (séances de conseil remplies par les formateurs) ──
    {
      href: `${base}/coaching`,
      label: "Coaching — tableau de bord",
      icon: "LayoutDashboard",
      group: "coaching-1to1",
    },
    {
      href: `${base}/coaching/seances`,
      label: "Séances 1-to-1",
      icon: "CalendarCheck",
      group: "coaching-1to1",
    },
    // ── banque d'images — 3 pôles (refonte UX 2026-07-08) ─────────────────
    // ▸ BIBLIOTHÈQUE
    {
      href: `${base}/image-bank`,
      label: "Banque d'images — accueil",
      icon: "Images",
      group: "image-bank",
      subGroup: "bibliotheque",
    },
    {
      href: `${base}/image-bank/library`,
      label: "Bibliothèque",
      icon: "FolderOpen",
      group: "image-bank",
      subGroup: "bibliotheque",
    },
    {
      href: `${base}/image-bank/upload`,
      label: "Téléverser",
      icon: "Upload",
      group: "image-bank",
      subGroup: "bibliotheque",
    },
    // ▸ ORGANISATION & QUALITÉ
    // 🔴 2026-09-19 — LES 9 ÉCRANS VIDES SONT RETIRÉS, ENSEMBLE, AVEC LEURS
    //    ROUTES (bulk-import, categories, tags, taxonomy, seo-audit, analytics,
    //    settings, licensing, sitemap-status). Ils ne rendaient que
    //    « cet écran n'existe pas encore » (composant d'attente, supprimé avec
    //    eux). Masqués de la barre par `parent`, ils restaient dans la palette
    //    de commandes, où ils promettaient neuf outils qui n'existent pas. Les
    //    retirer tous d'un coup évite de recréer l'arbitraire corrigé le
    //    2026-09-06 (quatre sans entrée, cinq avec). Le jour où l'un d'eux est
    //    livré, il revient avec sa page — pas avant.
    {
      href: `${base}/image-bank/quality`,
      label: "File de qualité",
      icon: "ScanSearch",
      group: "image-bank",
      subGroup: "organisation",
    },
    // ▸ ADMINISTRATION
    {
      href: `${base}/image-bank/usage-logs`,
      label: "Journaux d'utilisation (RGPD)",
      icon: "Shield",
      group: "image-bank",
      subGroup: "admin",
    },
    // ── salle de presse (communiqués + kit média de marque) ──────────────
    {
      href: `${base}/presse`,
      label: "Presse — vue d'ensemble",
      icon: "Newspaper",
      group: "presse",
    },
    { href: `${base}/presse/communiques`, label: "Communiqués", icon: "FileText", group: "presse" },
    { href: `${base}/presse/kit-media`, label: "Kit média", icon: "Palette", group: "presse" },
    {
      href: `${base}/presse/couverture`,
      label: "Couverture médias",
      icon: "RadioTower",
      group: "presse",
    },
    // ── chatbot (console conversationnelle) ──────────────────────────────
    {
      href: `${base}/chatbot`,
      label: "Chatbot — accueil",
      icon: "LayoutDashboard",
      group: "chatbot",
    },
    {
      href: `${base}/chatbot/escalades`,
      label: "Escalades",
      icon: "OctagonAlert",
      group: "chatbot",
    },
    {
      href: `${base}/chatbot/conversations`,
      label: "Conversations",
      icon: "MessagesSquare",
      group: "chatbot",
    },
    {
      href: `${base}/chatbot/prompt`,
      label: "Prompt versionné",
      icon: "FileCode",
      group: "chatbot",
    },
    { href: `${base}/chatbot/reglages`, label: "Réglages", icon: "Settings", group: "chatbot" },
    // ── Technique (ex-« Ops & monitoring » + « Système », 2026-09-28) ───
    { href: `${base}/web-vitals`, label: "Vitesse du site", icon: "Activity", group: "ops" },
    // ── e-mails ──────────────────────────────────────────────────────────
    // Les 44 gabarits, avec leur rendu reel, leur declencheur et leur
    // destinataire. Derive de CATALOGUE — la page ne porte aucune liste.
    {
      href: `${base}/emails/gabarits`,
      label: "Gabarits",
      icon: "Mail",
      group: "emails",
    },
    // Planche 2027 (lot E0) : tous les gabarits dans le châssis 2027, avec des données fictives.
    {
      href: `${base}/emails/planche-2027`,
      label: "Planche 2027",
      icon: "Images",
      group: "emails",
    },
    // Journal des e-mails reellement partis (2026-08-13). Deplacee de « ops »
    // vers ce pole le 2026-08-28 : le href ne change pas, aucun lien ne casse.
    // A ne pas confondre avec « E-mails a valider » (Qualiopi), qui est une
    // corbeille d approbation et ne montre que 3 gabarits sur 44.
    {
      href: `${base}/emails-envoyes`,
      label: "E-mails envoyés",
      icon: "MailCheck",
      group: "emails",
    },
    // La newsletter rejoint les e-mails (2026-09-19) : elle était seule dans un
    // groupe « Engagement » d'une entrée, un titre de plus pour un seul lien.
    // Pas `Mail` : « Gabarits » le porte déjà dans ce groupe.
    { href: `${base}/newsletter`, label: "Newsletter", icon: "Newspaper", group: "emails" },
    // Lot L3 (2026-09-24) — une demande du guide n'est PAS un abonnement
    // (décision n° 1 de Will) : elle vit dans `guide_requests`, et cet écran
    // est le seul endroit où l'on voit si le guide est parti, ouvert, cliqué,
    // transmis au CRM — avec le « Renvoyer » unitaire. La fiche abonné
    // (`/newsletter/[id]`) n'a pas d'entrée : on l'ouvre depuis une liste.
    {
      href: `${base}/newsletter/demandes-guide`,
      label: "Demandes du guide",
      icon: "BookOpen",
      group: "emails",
    },
    // ⚠️ Le lien vers le tableau de bord ZeptoMail (demande Will, 2026-08-16)
    // n'est VOLONTAIREMENT pas ici. Un lien sortant est possible depuis le
    // 2026-08-24 (`external: true`, cf. Tiime) ; ce n'est pas la raison. Il vit
    // SUR la page « Envoyés », à côté du journal qu'il complète : notre journal
    // dit ce que l'application a TENTÉ, ZeptoMail ce que le relais a réellement
    // REMIS — l'écart entre les deux est l'information, et elle se lit côte à
    // côte.
    { href: `${base}/site-explorer`, label: "Toutes les URLs", icon: "Map", group: "ops" },
    // Recensement OG 2026-08-17 — il n'existait aucun endroit où VOIR ce que le
    // site sert au partage d'un lien. L'entrée vit sous « Toutes les URLs »
    // parce que c'est le même inventaire, relevé par le même inspecteur : une
    // section séparée aurait dupliqué la liste, les filtres et le RBAC.
    {
      href: `${base}/site-explorer/apercus`,
      label: "Aperçus de partage",
      icon: "Share2",
      group: "ops",
    },
    { href: `${base}/infra`, label: "Infra & outils", icon: "Wrench", group: "ops" },
    {
      href: `${base}/infra/backups`,
      label: "Sauvegardes & DR",
      icon: "DatabaseBackup",
      group: "ops",
    },
    { href: `${base}/alerts`, label: "Alertes ops", icon: "AlertTriangle", group: "ops" },
    // Provenance des candidatures commerciales (2026-08-23). Rangée en « ops »
    // et non en « contacts » : c'est un tableau de pilotage d'acquisition, pas
    // un écran de traitement — on y décide où remettre de l'argent, on n'y
    // traite aucune candidature.
    // « Provenance des annonces » (2026-09-19) : l'écran dit d'où viennent les
    // apporteurs, annonce par annonce — ce n'est pas un écran de recrutement.
    // 🔑 2026-09-28 — passe d'« ops » au groupe « Apporteurs d'affaires », avec
    //    « Liens de campagne » : c'est là qu'on les cherche. Le bloc reste ici
    //    dans le fichier, mais le groupe se rend dans l'ordre du tableau, donc
    //    après « Candidats apporteurs », déclaré plus haut.
    {
      href: `${base}/annonces`,
      label: "Provenance des annonces",
      icon: "Megaphone",
      group: "apporteurs",
    },
    // Fabrique de liens de campagne (2026-09-04). Rangée juste après
    // « Annonces » parce que les deux répondent aux deux moitiés de la même
    // question : celle-ci FABRIQUE le lien qu'on diffuse, celle-là dit ce qu'il
    // a rapporté. Séparées, chacune est à moitié inutile.
    //
    // 🔑 L'entrée de navigation N'EST PAS un ornement ici : sans elle, l'écran
    // existe et n'est atteignable par aucun chemin. Un écran qu'on ne peut pas
    // ouvrir ne vaut pas mieux qu'un écran non écrit.
    {
      href: `${base}/annonces/liens`,
      label: "Liens de campagne",
      icon: "Link2",
      group: "apporteurs",
      navLevel: 0,
    },
    // Santé de la synchronisation vers Axion CRM Pro (lot L5, 2026-08-14) :
    // dernier succès, file d'attente, abandons définitifs, écart de
    // réconciliation, lignes en erreur avec rejeu. Rangée en « ops » et non en
    // « contacts » : c'est un tableau d'exploitation, pas un écran métier.
    {
      href: `${base}/synchro-crm`,
      label: "Synchro CRM",
      icon: "RefreshCw",
      group: "ops",
    },
    // ── IMPRIMÉS ─────────────────────────────────────────────────────────
    //
    // Demande Will 2026-08-17 : « un onglet qui rassemble tous les imprimés, et
    // en sous-onglet catalogue, flyer A5, etc. »
    //
    // Avant : un unique onglet « Catalogue imprimé » (2026-08-16) qui ne
    // parlait que des PRIX du livre KDP. Le catalogue A4 48 pages et le flyer
    // n'avaient nulle part où aller. L'ancienne adresse redirige.
    //
    // 🔑 Les sous-onglets sont DÉRIVÉS de `IMPRIMES`, plus recopiés. Une liste
    //   recopiée à la main finit toujours par diverger de sa source — c'est
    //   arrivé aux catégories de QR juste au-dessus, où une catégorie du SSOT
    //   n'avait NI entrée de nav NI page.
    //
    // Icône "Printer" pour le hub : "BookOpenText" désignait le seul livre, et
    // ne dit plus rien maintenant qu'un flyer partage le tiroir.
    {
      href: `${base}/imprimes`,
      label: "Imprimés",
      icon: "Printer",
      group: "imprimes",
    },
    // 🔑 2026-09-28 — la trame de l'échange apporteur (PR #1193, dérivée de
    //    `IMPRIMES` comme les autres) est rangée dans « Apporteurs d'affaires »,
    //    à côté des candidats qu'elle sert à recevoir, sous un libellé court.
    //    Tant que #1193 n'a pas atterri, cet identifiant n'existe pas dans
    //    `IMPRIMES` et la branche ne s'applique à rien : aucun lien mort.
    ...IMPRIMES.map((i) =>
      i.id === ID_TRAME_ECHANGE_APPORTEUR
        ? {
            href: `${base}/imprimes/${i.id}`,
            label: "Trame d'échange",
            icon: i.icon,
            group: "apporteurs" as const,
            navLevel: 0 as const,
          }
        : {
            href: `${base}/imprimes/${i.id}`,
            label: i.nom,
            icon: i.icon,
            group: "imprimes" as const,
            navLevel: 2 as const,
          },
    ),
    { href: `${base}/qr-codes`, label: "QR codes & liens", icon: "QrCode", group: "imprimes" },
    // ▸ Sous-onglets des QR (niveau 2). Demande Will 2026-08-15 : « il faut que
    //   ce soit dans le sidebar et pas dans le header de la page ». Chacun
    //   pointe une VRAIE route enfant plutôt qu'un `?category=` : le surlignage
    //   compare `usePathname()`, qui ne porte jamais la query string — des
    //   entrées en query n'auraient jamais été surlignées.
    //
    //   🔑 DÉRIVÉES de `QR_CATEGORIES`, plus recopiées. Elles l'étaient jusqu'au
    //   2026-08-17, et la copie avait divergé en silence : la catégorie
    //   « general » existait dans le SSOT mais n'avait NI entrée ici NI page.
    //   Les deux QR de la carte de visite n'avaient donc aucun tiroir et ne se
    //   voyaient que dans la liste racine, noyés parmi 45 QR de catalogue.
    //   Une liste recopiée à la main finit toujours par diverger de sa source ;
    //   la seule correction durable est de supprimer la copie.
    ...QR_CATEGORIES.map((cat) => ({
      href: `${base}/qr-codes/${cat.route}`,
      label: cat.label,
      icon: cat.icon,
      group: "imprimes" as const,
      navLevel: 2 as const,
    })),
    // ── système (groupe « Technique » depuis le 2026-09-28) ──────────────
    { href: `${base}/users`, label: "Utilisateurs", icon: "Users", group: "ops" },
    {
      href: `${base}/activity-logs`,
      label: "Journaux d'activité",
      icon: "ScrollText",
      group: "ops",
    },
    { href: `${base}/settings`, label: "Paramètres", icon: "Settings", group: "ops" },
    { href: `${base}/2fa/setup`, label: "2FA — sécurité", icon: "KeyRound", group: "ops" },
  ];
}

/**
 * Résout le href de nav « actif » pour un pathname donné, par matching de
 * PRÉFIXE (le plus spécifique gagne).
 *
 * Pourquoi pas un simple `it.href === pathname` : beaucoup de pages admin sont
 * des sous-routes SANS entrée de nav propre (éditeurs : `/presse/communiques/
 * nouveau`, `/presse/kit-media/upload`, `/presse/couverture/[id]`…). Avec un
 * match exact, ces routes ne résolvaient AUCUN item → la sidebar perdait le
 * groupe actif (« Salle de presse » se refermait / repassait sur « Activité
 * quotidienne »). En rattachant au parent le plus long (`/presse/communiques`),
 * le bon item est surligné et le bon groupe reste ouvert.
 *
 * Le « Tableau de bord » (href = racine admin `${base}`) matcherait TOUT en
 * préfixe ; la règle « le plus long gagne » garantit qu'il ne l'emporte que sur
 * la racine exacte, jamais sur une sous-page.
 *
 * Fonction pure (items + pathname → href|null) → testable sans rendu. SSOT
 * consommée par `<AdminSidebarNav>` (surlignage item + ouverture groupe).
 */
export function findActiveNavHref(
  items: ReadonlyArray<AdminNavItem>,
  pathname: string | null,
): string | null {
  if (!pathname) return null;
  let best: string | null = null;
  for (const it of items) {
    if (pathname === it.href || pathname.startsWith(`${it.href}/`)) {
      if (best === null || it.href.length > best.length) best = it.href;
    }
  }
  return best;
}

// 🔴 2026-09-30 — lot L4, correction de revue. `parent` ne fait que FILTRER le
// rendu de la barre latérale : un écran rattaché n'est atteignable en cliquant
// que si la page parente le liste. La PR avait rattaché huit écrans à
// Catalogue, Formateurs et Affaires sans qu'aucune de ces pages n'y mène
// (restait ⌘K, à condition de connaître le libellé exact). Les pages parentes
// rendent désormais `<EcransRattaches>`, qui lit CETTE fonction : la liste est
// dérivée du menu, jamais recopiée — verrouillé par `ecrans-rattaches-l4.spec`.

/**
 * Écrans qu'une page doit AUSSI lister, alors que leur `parent` est ailleurs.
 * Un seul cas : Sous-traitants (indicateur 27) est un écran de la gestion des
 * formateurs, mais aussi un registre que l'auditeur demande — il doit figurer
 * dans « Registres et suivi » du Mode auditeur.
 */
const RATTACHEMENTS_SECONDAIRES: Readonly<Record<string, ReadonlyArray<string>>> = {
  "qualiopi/mode-auditeur": ["qualiopi/sous-traitants"],
};

/**
 * Les écrans masqués de la barre latérale qu'une page parente doit lister.
 *
 * @param parent chemin de la page parente SANS préfixe (`qualiopi/formations`).
 */
export function ecransRattaches(adminPrefix: string, parent: string): ReadonlyArray<AdminNavItem> {
  const base = `/fr/${adminPrefix}/`;
  const secondaires = new Set((RATTACHEMENTS_SECONDAIRES[parent] ?? []).map((p) => base + p));
  return buildAdminNav(adminPrefix).filter(
    (it) => it.parent === base + parent || secondaires.has(it.href),
  );
}
