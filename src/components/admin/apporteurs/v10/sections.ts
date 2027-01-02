/**
 * Console V10 — les sections de la barre (liste fermée, maquette console v4.4, écran C-01).
 * Avec `dessin` (réglage `APPORTEUR_CONSOLE_DESSIN_ENABLED`, lot 6-H1), la liste suit la maquette
 * console 2 jugée ; les onglets des pages pas encore livrées restent cachés (`pages-livrees/`).
 *
 * Les adresses sont les adresses ACTUELLES du code : rien n'est déplacé, rien n'est inventé.
 * `chemin` est relatif à `/fr/<adminPrefix>`. Un test relit l'arborescence et refuse toute
 * adresse sans `page.tsx` ni `route.ts`.
 *
 * Un layout ne se re-rend pas à la navigation : l'onglet actif se déduit du chemin courant lu par
 * l'île client `NavigationSectionV10` (usePathname), jamais d'un en-tête figé. Le chemin ne porte pas la requête : les
 * onglets qui ne diffèrent que par `?onglet=` (liste des apporteurs) n'ont donc pas d'état actif
 * ici ; la page porte déjà ses propres onglets.
 */

import type { PagesDuDessin } from "./pages-livrees";

export interface PageBarre {
  cle: string;
  libelle: string;
  /** Chemin relatif à `/fr/<adminPrefix>`. */
  chemin: string;
  /** Requête fixe (sans « ? »). Une page à requête n'est jamais marquée active. */
  requete?: string;
  /** Autres préfixes de chemin qui relèvent de la même page. */
  aussi?: ReadonlyArray<string>;
  /** Route qui renvoie un fichier : lien simple, jamais marquée active. */
  telechargement?: boolean;
}

export interface SectionBarre {
  cle: string;
  libelle: string;
  pages: ReadonlyArray<PageBarre>;
  /** « Autres pages » : en bout de rangée. */
  autres: ReadonlyArray<PageBarre>;
  /** Nouveau dessin : écran seul de sa section, sans barre d'onglets ni maillon répété. */
  seule?: boolean;
}

export interface Resolution {
  section: SectionBarre;
  /** Absente quand le chemin est une sous-page sans onglet propre (fiche) ou à requête. */
  page?: PageBarre;
}

/** Les écrans des niveaux, chacun selon le droit que sa page exige. */
function pagesDesNiveaux(o: {
  rubriqueOuverte?: boolean;
  peutFacturer: boolean;
  peutValiderPrime?: boolean;
}): PageBarre[] {
  if (o.rubriqueOuverte === false) return [];
  return [
    ...(o.peutFacturer
      ? [{ cle: "calendrier", libelle: "Calendrier", chemin: "/apporteurs/challenges/calendrier" }]
      : []),
    ...(o.peutValiderPrime
      ? [{ cle: "origine", libelle: "Origine des ventes", chemin: "/apporteurs/ventes-origine" }]
      : []),
    ...(o.peutFacturer
      ? [{ cle: "budget", libelle: "Budget des primes", chemin: "/apporteurs/challenges/budget" }]
      : []),
    { cle: "etat", libelle: "État du programme", chemin: "/apporteurs/challenges/etat" },
    {
      cle: "reglages-challenges",
      libelle: "Réglages des challenges",
      chemin: "/apporteurs/challenges/reglages",
    },
  ];
}

export function sectionsConsoleV10(o: {
  challengesActifs: boolean;
  /** `APPORTEUR_PILOTAGE_CONSOLE_ENABLED` : sans lui, la page est introuvable. */
  pilotageActif?: boolean;
  annee: number;
  /** Droit « facturer » : sans lui, ni le DAS2 ni les photos ne sont proposés (pages refusées). */
  peutFacturer: boolean;
  /** `false` : documents et modèles réservés aux administrateurs, liens non montrés. Absent = montrés. */
  peutContresigner?: boolean;
  /** `false` : la trame d'échange répond « introuvable » à ce rôle. Absent = montrée. */
  peutVoirAppels?: boolean;
  /** `false` : les cartes QR sont refusées à ce rôle. Absent = montrées. */
  peutVoirCartesQr?: boolean;
  /** `false` : rôle à qui la rubrique est fermée (lot 6-D), seules « Pilotage » et « Challenges et primes » restent. */
  rubriqueOuverte?: boolean;
  /** Niveaux allumés : « État » et « Réglages » du programme (à qui la rubrique est ouverte). */
  paliersActifs?: boolean;
  /** Niveaux allumés : droit « valider_prime », pour « Origine des ventes ». */
  peutValiderPrime?: boolean;
  /** Récompenses en nature ouvertes (`challengesNatureActifs()`) : sans elles, la page est introuvable. */
  natureActive?: boolean;
  /**
   * Nouveau dessin : présent seulement quand le réglage est allumé. Absent = barre inchangée.
   * Porte les pages neuves déjà livrées.
   */
  dessin?: PagesDuDessin;
  /** Nouveau dessin : « Pages web » (fiches à valider), à qui lit les échanges. */
  peutVoirPagesWeb?: boolean;
}): ReadonlyArray<SectionBarre> {
  const pagesArgent: PageBarre[] = [
    { cle: "commissions", libelle: "Commissions", chemin: "/apporteurs/commissions" },
    {
      cle: "journal",
      libelle: "Journal des autofactures",
      chemin: "/apporteurs/commissions/journal",
    },
    { cle: "releves", libelle: "Relevés", chemin: "/apporteurs/releves" },
    {
      cle: "comptes",
      libelle: "Comptes bancaires",
      chemin: "/apporteurs/changements-de-compte",
      aussi: ["/apporteurs/reprise-empreintes-iban"],
    },
    { cle: "mon-mois", libelle: "Mon mois", chemin: "/apporteurs/mon-mois" },
  ];
  if (o.peutFacturer) {
    pagesArgent.push({
      cle: "das2",
      libelle: "Paiements sortants (DAS2)",
      chemin: "/paiements-sortants/das2/export",
      requete: `annee=${o.annee}`,
      telechargement: true,
    });
  }
  const sections: SectionBarre[] = [
    {
      cle: "candidats",
      libelle: "Candidats",
      pages: [
        { cle: "candidats", libelle: "Candidats", chemin: "/contacts/commercial" },
        { cle: "provenance", libelle: "Provenance des annonces", chemin: "/annonces" },
        { cle: "liens", libelle: "Liens de campagne", chemin: "/annonces/liens" },
        ...(o.peutVoirAppels === false
          ? []
          : [{ cle: "trame", libelle: "Trame d'échange", chemin: "/imprimes/trame-apporteur" }]),
      ],
      autres: [
        { cle: "tunnel", libelle: "Tunnel vidéo", chemin: "/tunnels/apporteurs" },
        ...(o.peutVoirCartesQr === false
          ? []
          : [{ cle: "cartes-qr", libelle: "Cartes QR", chemin: "/qr-codes/cartes-apporteurs" }]),
      ],
    },
    {
      cle: "apporteurs",
      libelle: "Apporteurs",
      pages: [
        { cle: "actifs", libelle: "Sous contrat", chemin: "/apporteurs", requete: "onglet=actifs" },
        {
          cle: "a_verifier",
          libelle: "À vérifier",
          chemin: "/apporteurs",
          requete: "onglet=a_verifier",
        },
        {
          cle: "en_cours",
          libelle: "Dossier en cours",
          chemin: "/apporteurs",
          requete: "onglet=en_cours",
        },
        { cle: "retires", libelle: "Retirés", chemin: "/apporteurs", requete: "onglet=retires" },
        {
          cle: "fermes",
          libelle: "Refusés ou terminés",
          chemin: "/apporteurs",
          requete: "onglet=fermes",
        },
      ],
      autres: [
        ...(o.peutContresigner === false
          ? []
          : [
              {
                cle: "documents",
                libelle: "Documents du contrat",
                chemin: "/apporteurs/documents",
              },
              {
                cle: "modeles",
                libelle: "Modèles d'e-mails",
                chemin: "/apporteurs/modeles-emails",
              },
            ]),
        {
          cle: "reglages",
          libelle: "Réglages",
          chemin: "/apporteurs/interrupteurs",
          aussi: ["/apporteurs/reglages"],
        },
        // Écrans réservés aux administrateurs : les mêmes rôles que « facturer » (test des photos).
        ...(o.peutFacturer
          ? [{ cle: "photos", libelle: "Photos", chemin: "/apporteurs/photos" }]
          : []),
      ],
    },
    {
      cle: "entreprises",
      libelle: "Entreprises présentées",
      pages: [
        { cle: "presentations", libelle: "Présentations", chemin: "/apporteurs/entreprises" },
        {
          cle: "file-attente",
          libelle: "File d'attente",
          chemin: "/apporteurs/entreprises/file-attente",
        },
        {
          cle: "annulations",
          libelle: "Annulations",
          chemin: "/apporteurs/entreprises/annulations",
        },
        { cle: "registre", libelle: "Registre", chemin: "/apporteurs/registre" },
      ],
      autres: [],
    },
    {
      cle: "argent",
      libelle: "Argent",
      pages: pagesArgent,
      autres: [],
    },
  ];
  if (o.pilotageActif) {
    sections.unshift({
      cle: "pilotage",
      libelle: "Pilotage",
      pages: [{ cle: "pilotage", libelle: "Pilotage", chemin: "/apporteurs/pilotage" }],
      autres: [],
    });
  }
  if (o.challengesActifs) {
    sections.push({
      cle: "challenges",
      libelle: "Challenges et primes",
      pages: [
        { cle: "challenges", libelle: "Challenges", chemin: "/apporteurs/challenges" },
        ...(o.paliersActifs ? pagesDesNiveaux(o) : []),
        ...(o.natureActive && o.rubriqueOuverte !== false
          ? [
              {
                cle: "gagnants",
                libelle: "Gagnants et récompenses",
                chemin: "/apporteurs/challenges/gagnants",
              },
            ]
          : []),
      ],
      autres: [],
    });
  }
  const finales = o.dessin
    ? [A_TRAITER_DU_DESSIN, ...sections].map((s) =>
        sectionDuDessin(s, o.dessin!, {
          pagesWeb: o.peutVoirPagesWeb === true,
          // Les primes existent sans les niveaux : seul le droit de valider compte.
          primes: o.peutValiderPrime === true && o.rubriqueOuverte !== false,
        }),
      )
    : sections;
  return o.rubriqueOuverte === false
    ? finales.filter((s) => s.cle === "challenges" || s.cle === "pilotage")
    : finales;
}

/** « À traiter » n'appartient à aucune section : sans cette entrée, il s'affiche sous « Apporteurs ». */
const A_TRAITER_DU_DESSIN: SectionBarre = {
  cle: "a-traiter",
  libelle: "À traiter",
  pages: [{ cle: "a-traiter", libelle: "À traiter", chemin: "/apporteurs/a-traiter" }],
  autres: [],
};

/** Les trois sections que la maquette console 2 range autrement. Les droits restent ceux d'avant. */
function sectionDuDessin(
  s: SectionBarre,
  livrees: PagesDuDessin,
  droits: { pagesWeb: boolean; primes: boolean },
): SectionBarre {
  if (s.cle === "a-traiter" || s.cle === "pilotage") return { ...s, seule: true };
  const toutes = [...s.pages, ...s.autres];
  const prendre = (...cles: string[]) => cles.flatMap((cle) => toutes.filter((p) => p.cle === cle));
  if (s.cle === "apporteurs") {
    // Un seul onglet « Apporteurs » : la page de liste porte déjà ses onglets d'état.
    return {
      ...s,
      pages: [
        { cle: "liste", libelle: "Apporteurs", chemin: "/apporteurs" },
        ...(livrees.messages
          ? [{ cle: "messages", libelle: "Messages", chemin: "/apporteurs/messages" }]
          : []),
        ...(livrees.avenants
          ? [{ cle: "avenants", libelle: "Avenants", chemin: "/apporteurs/avenants" }]
          : []),
        ...(droits.pagesWeb
          ? [{ cle: "pages-web", libelle: "Pages web", chemin: "/collaborateurs/a-valider" }]
          : []),
        ...prendre("photos"),
      ],
      autres: prendre("documents", "modeles", "reglages"),
    };
  }
  if (s.cle === "argent") {
    return {
      ...s,
      pages: [
        ...(livrees.versement
          ? [{ cle: "versement", libelle: "Versement du mois", chemin: "/apporteurs/versement" }]
          : []),
        ...prendre("commissions", "releves", "comptes", "mon-mois"),
      ],
      autres: prendre("journal", "das2"),
    };
  }
  if (s.cle === "challenges") {
    const primes =
      livrees.primes && droits.primes
        ? [{ cle: "primes", libelle: "Primes à valider", chemin: "/apporteurs/challenges/primes" }]
        : [];
    return {
      ...s,
      pages: [...prendre("challenges"), ...primes, ...prendre("calendrier", "budget")],
      autres: prendre("origine", "etat", "reglages-challenges", "gagnants"),
    };
  }
  return s;
}

export function hrefDe(base: string, p: PageBarre): string {
  return `${base}${p.chemin}${p.requete ? `?${p.requete}` : ""}`;
}

function longueurCorrespondance(rel: string, p: PageBarre): number {
  let meilleure = -1;
  for (const c of [p.chemin, ...(p.aussi ?? [])]) {
    if ((rel === c || rel.startsWith(`${c}/`)) && c.length > meilleure) meilleure = c.length;
  }
  return meilleure;
}

/** Section et page actives d'après le chemin relatif (sans `/fr/<adminPrefix>`, sans requête). */
export function resoudre(sections: ReadonlyArray<SectionBarre>, rel: string): Resolution {
  let gagnant: { section: SectionBarre; page: PageBarre; longueur: number } | undefined;
  for (const section of sections) {
    for (const page of [...section.pages, ...section.autres]) {
      const longueur = longueurCorrespondance(rel, page);
      if (longueur > (gagnant?.longueur ?? -1)) gagnant = { section, page, longueur };
    }
  }
  // « Origine des ventes » absente du menu d'un rôle refusé : elle reste une page des challenges.
  const horsMenu = rel === "/apporteurs/ventes-origine" && gagnant?.page.chemin !== rel;
  const challenges = horsMenu ? sections.find((s) => s.cle === "challenges") : undefined;
  if (challenges) return { section: challenges };
  if (!gagnant) {
    return { section: (sections.find((s) => s.cle === "apporteurs") ?? sections[0])! };
  }
  const sansEtat = gagnant.page.requete !== undefined || gagnant.page.telechargement === true;
  return sansEtat ? { section: gagnant.section } : { section: gagnant.section, page: gagnant.page };
}

/** Chemin relatif d'après l'en-tête `x-pathname` (`/fr/<adminPrefix>/…`). */
export function cheminRelatif(pathname: string, adminPrefix: string): string {
  const sansRequete = pathname.split("?")[0] ?? "";
  const prefixe = `/fr/${adminPrefix}`;
  const rel = sansRequete.startsWith(prefixe) ? sansRequete.slice(prefixe.length) : sansRequete;
  return rel.length > 1 ? rel.replace(/\/+$/, "") : rel;
}
