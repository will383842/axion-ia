/**
 * Onglet « Aujourd'hui » du pilotage : construction PURE de la vue (aucune lecture, aucune écriture).
 * Entrée = ce que les lectures ont rendu ; `null` = source illisible. Une source illisible produit
 * une phrase qui le dit, JAMAIS un zéro ni un « tout va bien ».
 */
import { motifDeSautConnu } from "../exploration/motifs-saut";
import { phraseCause } from "./cause-echec";
import { libelleChampModifie } from "./libelles-champs";
import { typePageDepuisChemin } from "../donnees/types-page";
import type { IndexationEcran } from "./indexation";
import type { EtalonnageIndexation } from "../lecture-unique/etalonnage-indexation";
import type { SourceEtat } from "./sources";
import type { VueHoraire } from "./horaire";

const MS_JOUR = 86_400_000;
export const JOURS_FAITS = 7;
export const JOURS_ARRET = 2;
/** À partir de cette part du plafond mensuel, la dépense est signalée. */
export const SEUIL_DEPENSE = 0.8;
/** Types de pages dont l'absence de Google compte. */
export const TYPES_IMPORTANTS: ReadonlyArray<string> = [
  "article",
  "guide",
  "ville",
  "offre",
  "conversion",
  "institutionnel",
  "faq",
];

export interface TacheCatalogue {
  readonly cle: string;
  readonly libelle: string;
  readonly cadence: string;
  /** Repasse chaque jour : un arrêt de plus de 2 jours est alors anormal. */
  readonly quotidienne: boolean;
  /** Intervalle attendu en jours, quand il n'est ni 1 (`quotidienne`) ni 7 (défaut hebdomadaire). */
  readonly cadenceJours?: number;
}

/** Une ligne par tâche de la file `seo-pilotage` (un test vérifie qu'aucune ne manque). */
export const CATALOGUE_TACHES: ReadonlyArray<TacheCatalogue> = [
  {
    cle: "ingestion-gsc",
    libelle: "Récupération des chiffres de Google",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "rattrapage-gsc",
    libelle: "Rattrapage de l'historique Google",
    cadence: "toutes les 20 minutes",
    quotidienne: true,
  },
  {
    cle: "inspection",
    libelle: "Contrôle des pages une par une chez Google",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "purge",
    libelle: "Nettoyage des vieux chiffres",
    cadence: "chaque dimanche",
    quotidienne: false,
  },
  {
    cle: "robots-ia",
    libelle: "Visites des robots d'IA",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "recalcul",
    libelle: "Mise à jour des pages suivies",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "panel-geo",
    libelle: "Questions posées aux IA",
    cadence: "du lundi au vendredi",
    quotidienne: false,
  },
  { cle: "bing-releve", libelle: "Relevé Bing", cadence: "chaque lundi", quotidienne: false },
  {
    cle: "opportunites",
    libelle: "Recherche de pistes d'amélioration",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "propositions",
    libelle: "Propositions de titres et de descriptions",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "mesure-effets",
    libelle: "Suivi de l'effet des changements",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "citabilite",
    libelle: "Note « citable par une IA »",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "meta-statiques",
    libelle: "Titres des pages fixes",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "exploration",
    libelle: "Passage de Google sur le site",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "exploration-dossiers",
    libelle: "Passage de Google par rubrique",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "sondes",
    libelle: "Contrôles techniques du site",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "liens",
    libelle: "Liens entre les pages",
    cadence: "chaque mois",
    quotidienne: false,
    cadenceJours: 30,
  },
  {
    cle: "ingestion-gsc-types",
    libelle: "Chiffres images, vidéos et Discover",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "apparences-gsc",
    libelle: "Aspects des résultats dans Google",
    cadence: "chaque mardi",
    quotidienne: false,
  },
  {
    cle: "hote",
    libelle: "Contrôle du serveur et du certificat",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "tendances-indexation",
    libelle: "Évolution des pages non indexées et des sitemaps",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "sondeur-robots",
    libelle: "Visites des robots, vitesse de réponse et robots.txt",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "stats-exploration-gsc",
    libelle: "Statistiques d'exploration de Google (export)",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "controle-images",
    libelle: "Contrôle des images",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "sources-site",
    libelle: "Statistiques de visite et erreurs",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "propositions-maj",
    libelle: "Propositions de mise à jour d'articles",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "alertes",
    libelle: "Alertes par e-mail des problèmes sérieux",
    cadence: "toutes les 6 heures",
    quotidienne: true,
  },
  {
    cle: "coherence-plan",
    libelle: "Contrôle du plan du site et des pages",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "battement",
    libelle: "Battement de cœur : tâches sans passage",
    cadence: "toutes les heures",
    quotidienne: true,
  },
  {
    cle: "inventaire-urls",
    libelle: "Inventaire des adresses connues de Google",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "inspection-hors-liste",
    libelle: "Inspection des adresses hors de nos pages suivies",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "jsonld-validateur",
    libelle: "Validation des données structurées servies",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "bing-releve-jour",
    libelle: "Relevé Bing quotidien",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "etalonnage-marque",
    libelle: "Part marque selon le classement officiel de Google",
    cadence: "chaque mercredi",
    quotidienne: false,
  },
  {
    cle: "motifs-jour",
    libelle: "Raisons pour lesquelles des pages ne sont pas dans Google",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "propositions-motifs",
    libelle: "Corrections proposées pour les pages absentes de Google",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "gsc-horaire",
    libelle: "Chiffres de Google heure par heure",
    cadence: "toutes les 3 heures",
    quotidienne: true,
  },
  {
    cle: "gsc-ia-generative",
    libelle: "Présence dans les réponses d'IA de Google",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "echantillon-familles",
    libelle: "Échantillon « Explorée, non indexée » par famille d'URL",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "analytique-horaire",
    libelle: "Relevé heure par heure de Cloudflare (erreurs et cache)",
    cadence: "toutes les heures",
    quotidienne: true,
  },
  {
    cle: "enrichis-serie",
    libelle: "Courbe des résultats enrichis (estimation)",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "pages-temoins",
    libelle: "Pages témoins comparées à chaque mise en ligne",
    cadence: "toutes les 20 minutes",
    quotidienne: true,
  },
  {
    cle: "plans-du-site",
    libelle: "Remplissage des plans du site (alerte à 60 % et 80 % des limites)",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "entite",
    libelle: "Mêmes faits sur l'entreprise partout (registre, JSON-LD, llms, Wikidata)",
    cadence: "le 1er de chaque mois",
    quotidienne: false,
  },
  {
    cle: "sources-trafic",
    libelle: "Visites venues des autres moteurs et des IA",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "clarity",
    libelle: "Gêne des visiteurs par page (Microsoft Clarity)",
    cadence: "chaque lundi",
    quotidienne: false,
  },
  {
    cle: "offres-google",
    libelle: "Retraits des offres expirées auprès de Google",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "veille-google",
    libelle: "Incidents signalés par la recherche Google",
    cadence: "chaque jour",
    quotidienne: true,
  },
  {
    cle: "veille-docs-google",
    libelle: "Nouveautés de la documentation Google à relire",
    cadence: "chaque mois",
    quotidienne: false,
  },
  {
    cle: "emails-gsc",
    libelle: "Messages de Google sur les actions manuelles et la sécurité",
    cadence: "toutes les heures",
    quotidienne: true,
  },
  {
    cle: "rapport-mensuel",
    libelle: "Rapport d'une page envoyé par e-mail chaque mois",
    cadence: "à partir du 1er lundi du mois",
    quotidienne: false,
  },
];

/** Dernier passage connu d'une tâche (tel que lu dans la file ou en base). */
export interface PassageLu {
  readonly quand: string;
  readonly issue: "fait" | "saute" | "echec";
  /** Motif du saut (« interrupteur_eteint », « non_branche »…) ou code de cause d'un échec (`cause-echec.ts`). */
  readonly motif: string | null;
  /** Passage « fait » coupé (arrêt du worker, erreurs de Google) : pages contrôlées avant la coupure. */
  readonly interrompuApres?: number;
}
export interface TacheLue {
  readonly cle: string;
  /** `null` = aucune trace retrouvée (historique conservé court). */
  readonly dernier: PassageLu | null;
  /** Passage en train de se faire : il prime sur le précédent. `pages` : contrôlées depuis le début. */
  readonly enCours?: { readonly depuis: string; readonly pages?: number };
}
export interface ChangementLu {
  readonly id: string;
  /** Titre de l'article ; `null` ou absent quand la cible n'en est pas un. */
  readonly titre?: string | null;
  readonly page: string;
  readonly champ: string;
  readonly etat: string;
  readonly appliqueeLe: string;
}
export interface DepenseLue {
  readonly fournisseur: string;
  readonly plafondUsd: number;
  readonly depenseUsd: number;
}

export interface EntreeAujourdhui {
  /** ISO complet. */
  readonly maintenant: string;
  readonly source: SourceEtat | null;
  readonly changements: ReadonlyArray<ChangementLu> | null;
  /** Textes proposés à valider. */
  readonly propositions: number | null;
  /** Mises à jour d'articles à valider ; `null` = illisible, `"eteint"` = fonction non activée. */
  readonly majArticles: number | "eteint" | null;
  readonly taches: ReadonlyArray<TacheLue> | null;
  readonly indexation: IndexationEcran | null;
  readonly depenses: ReadonlyArray<DepenseLue> | null;
  /** Écart import « Pages » / échantillon au-delà du seuil ; absent ou `null` : rien à signaler. */
  readonly etalonnage?: EtalonnageIndexation | null;
  /** K5 : changements de motifs du dernier relevé quotidien ; `null`/absent = pas de relevé. */
  readonly motifs?: { readonly nouveaux: number; readonly entrees: number } | null;
  /**
   * P-mesure-4 : alertes de valeur du dernier passage. `undefined` = fonction éteinte (aucun feu) ;
   * `null` = illisible (le feu « Valeurs » dit « indisponible »).
   */
  readonly valeurs?: ReadonlyArray<{
    readonly cle: string;
    readonly titre: string;
    readonly quoi: string;
  }> | null;
  /** Tâche → jour (`AAAA-MM-JJ`) de ses dernières données ; ne dit rien de l'issue du passage. */
  readonly donnees?: Readonly<Record<string, string>>;
  /** P-mesure-2 : archive des apparences allumée, le relevé devient quotidien. */
  readonly apparencesQuotidiennes?: boolean;
}

/** Libellés de `nonVerifie` lus par les feux de l'onglet Santé : constantes PARTAGÉES (un test les relie). */
export const NON_VERIFIE_DEPENSES = "la dépense des IA ce mois-ci";
export const NON_VERIFIE_PAGES_ABSENTES = "les pages absentes de Google";
/** Préfixe d'identifiant des problèmes de dépense (`depense-<fournisseur>`). */
export const PREFIXE_PROBLEME_DEPENSE = "depense-";
/** Préfixe d'identifiant des problèmes de valeur (`valeur-<clé>`, P-mesure-4) et libellé « non lu » du feu. */
export const PREFIXE_PROBLEME_VALEUR = "valeur-";
export const NON_VERIFIE_VALEURS = "les valeurs du site (motifs, 404, gabarits)";

export interface Probleme {
  readonly id: string;
  /** Gravité portée par la vue (jamais déduite d'un mot du titre). Absente : « attention ». */
  readonly gravite?: "attention" | "alerte";
  readonly titre: string;
  readonly quoiFaire: string;
  readonly lien: { readonly onglet: string; readonly texte: string } | null;
}
export interface FaitAujourdhui {
  readonly id: string;
  readonly titre?: string;
  readonly page: string;
  readonly champ: string;
  readonly le: string;
  /** Présent seulement si l'annulation existe et reste possible. */
  readonly annulation: { readonly onglet: string; readonly texte: string } | null;
}
export interface AValider {
  readonly id: string;
  readonly phrase: string;
  readonly lien: { readonly onglet: string; readonly texte: string };
}
export type EtatTache =
  "en_cours" | "fait" | "interrompu" | "echec" | "eteinte" | "non_branchee" | "saute" | "inconnu";
export interface LigneTache {
  readonly cle: string;
  readonly libelle: string;
  readonly cadence: string;
  readonly etat: EtatTache;
  readonly quand: string | null;
  readonly phrase: string;
  /** Issue inconnue seulement : jour (`AAAA-MM-JJ`) des dernières données écrites par la tâche. */
  readonly donneesLe?: string;
  /** En cours seulement : comment le passage précédent s'était terminé, et quand. */
  readonly precedent?: { readonly etat: EtatTache; readonly quand: string | null };
  /** Échec seulement : la cause, en une phrase simple. */
  readonly cause?: string;
}
export type Section<T> =
  | { readonly etat: "ok"; readonly lignes: ReadonlyArray<T> }
  | { readonly etat: "indisponible"; readonly phrase: string };

export interface VueAujourdhui {
  /** « probleme » dès qu'un problème est listé ; « verification_incomplete » si rien n'est listé mais une source manque. */
  readonly bilan: "probleme" | "verification_incomplete" | "calme";
  readonly phraseBilan: string;
  readonly faits: Section<FaitAujourdhui>;
  readonly aValider: Section<AValider>;
  readonly problemes: ReadonlyArray<Probleme>;
  /** Ce qui n'a pas pu être vérifié (jamais présenté comme « rien à signaler »). */
  readonly nonVerifie: ReadonlyArray<string>;
  readonly taches: Section<LigneTache>;
  /** P-mesure-4 : vrai quand les alertes de valeur ont été lues (le feu « Valeurs » peut alors être vert). */
  readonly valeursLues?: boolean;
  /** P-gsc-4 : absent tant qu'aucun relevé horaire récent n'existe (tâche éteinte par défaut). */
  readonly horaire?: VueHoraire;
}

const FOURNISSEURS: Readonly<Record<string, string>> = {
  openai: "OpenAI",
  anthropic: "Claude (Anthropic)",
  perplexity: "Perplexity",
  unsplash: "Unsplash",
  gpt_image: "Images OpenAI",
};

const ms = (iso: string): number => Date.parse(iso);
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const pluriel = (n: number, un: string, plusieurs: string): string => (n > 1 ? plusieurs : un);

/** « 07:00 », ou « le 25/12 à 07:00 » si ce n'est pas aujourd'hui. Heure de Paris. */
function depuisQuand(iso: string, maintenant: string): string {
  const enParis = (d: string) =>
    new Date(d).toLocaleString("sv-SE", { timeZone: "Europe/Paris" }).slice(0, 16);
  const debut = enParis(iso);
  const heure = debut.slice(11);
  return debut.slice(0, 10) === enParis(maintenant).slice(0, 10)
    ? heure
    : `le ${jourFr(debut)} à ${heure}`;
}

/** Ce que l'on dit d'un passage en cours ; un passage précédent raté est rappelé comme tel, au passé. */
function phraseEnCours(
  c: NonNullable<TacheLue["enCours"]>,
  dernier: PassageLu | null,
  maintenant: string,
): string {
  const pages =
    c.pages === undefined
      ? ""
      : `, ${c.pages} ${pluriel(c.pages, "page contrôlée", "pages contrôlées")} pour l'instant`;
  // Le début d'un même passage coupé puis repris n'est pas « le passage précédent ».
  const precedent = dernier !== null && ms(dernier.quand) < ms(c.depuis) ? dernier : null;
  const rappel =
    precedent?.issue === "echec"
      ? ` Le passage précédent, le ${jourFr(precedent.quand)}, avait échoué.`
      : "";
  return `En cours depuis ${depuisQuand(c.depuis, maintenant)}${pages}.${rappel}`;
}

function etatDeTache(dernier: PassageLu | null): EtatTache {
  if (dernier === null) return "inconnu";
  if (dernier.issue === "echec") return "echec";
  if (dernier.issue === "fait") {
    return dernier.interrompuApres === undefined ? "fait" : "interrompu";
  }
  const motif = dernier.motif ?? "";
  if (motif.includes("eteint")) return "eteinte";
  if (motif.includes("non_branche")) return "non_branchee";
  return "saute";
}

function phraseTache(
  etat: EtatTache,
  quand: string | null,
  cause?: string,
  pagesControlees = 0,
  donneesLe?: string,
  motifSaut?: string | null,
): string {
  const le = quand === null ? "" : ` le ${jourFr(quand)}`;
  switch (etat) {
    case "en_cours":
      return "En cours.";
    case "fait":
      return `Dernier passage${le}.`;
    case "interrompu":
      return `Passage${quand === null ? "" : ` du ${jourFr(quand)}`} incomplet : interrompu après ${pagesControlees} ${pluriel(pagesControlees, "page contrôlée", "pages contrôlées")}.`;
    case "echec":
      return `A échoué${le}${cause ? ` : ${cause}` : ""}.`;
    case "eteinte":
      return "Éteinte : elle ne tourne pas.";
    case "non_branchee":
      return "Pas encore branchée : elle ne tourne pas.";
    case "saute":
      return motifSaut
        ? `Passée${le} sans rien faire : ${motifSaut}`
        : `Passée${le} sans rien faire (conditions non réunies).`;
    case "inconnu":
      return donneesLe === undefined
        ? "Aucun passage retrouvé dans l'historique conservé : on ne sait pas."
        : `Aucun passage retrouvé dans l'historique conservé : on ne sait pas s'il a réussi (dernières données du ${jourFr(donneesLe)}).`;
  }
}

export function construireAujourdhui(e: EntreeAujourdhui): VueAujourdhui {
  const maintenant = ms(e.maintenant);
  const nonVerifie: string[] = [];
  const problemes: Probleme[] = [];

  // 1) Ce qui a été fait.
  let faits: Section<FaitAujourdhui>;
  if (e.changements === null) {
    faits = {
      etat: "indisponible",
      phrase: "La liste des changements des 7 derniers jours est indisponible pour l'instant.",
    };
    nonVerifie.push("les changements des 7 derniers jours");
  } else {
    const debut = maintenant - JOURS_FAITS * MS_JOUR;
    const lignes = e.changements
      .filter((c) => ms(c.appliqueeLe) >= debut)
      .sort((a, b) => ms(b.appliqueeLe) - ms(a.appliqueeLe))
      .map<FaitAujourdhui>((c) => ({
        id: c.id,
        ...(c.titre ? { titre: c.titre } : {}),
        page: c.page,
        champ: libelleChampModifie(c.champ),
        le: c.appliqueeLe,
        // Le retour arrière existe (bouton « Annuler » de l'onglet des changements publiés) : on
        // n'y renvoie que pour un changement encore appliqué ou en suivi.
        annulation:
          c.etat === "appliquee" || c.etat === "mesuree"
            ? { onglet: "en_mesure", texte: "Annuler ce changement" }
            : null,
      }));
    faits = { etat: "ok", lignes };
  }

  // 2) Ce qui attend une validation.
  const aValiderLignes: AValider[] = [];
  let aValiderIndispo = false;
  if (e.propositions === null) {
    aValiderIndispo = true;
    nonVerifie.push("les textes proposés à valider");
  } else if (e.propositions > 0) {
    aValiderLignes.push({
      id: "propositions",
      phrase: `${e.propositions} ${pluriel(e.propositions, "texte proposé attend", "textes proposés attendent")} votre accord (titres et descriptions dans Google).`,
      lien: { onglet: "propositions", texte: "Voir et décider" },
    });
  }
  if (e.majArticles === null) {
    nonVerifie.push("les mises à jour d'articles proposées");
  } else if (e.majArticles !== "eteint" && e.majArticles > 0) {
    aValiderLignes.push({
      id: "maj-articles",
      phrase: `${e.majArticles} ${pluriel(e.majArticles, "mise à jour d'article attend", "mises à jour d'articles attendent")} votre accord.`,
      lien: { onglet: "propositions", texte: "Voir et décider" },
    });
  }
  const aValider: Section<AValider> =
    aValiderIndispo && aValiderLignes.length === 0
      ? {
          etat: "indisponible",
          phrase: "La liste des propositions à valider est indisponible pour l'instant.",
        }
      : { etat: "ok", lignes: aValiderLignes };

  // 3) Problèmes.
  if (e.source === null) {
    nonVerifie.push("l'arrivée des chiffres de Google");
  } else if (e.source.etat === "en_retard") {
    problemes.push({
      id: "donnees-en-retard",
      titre: `Les chiffres de Google sont en retard : ${e.source.explication}`,
      quoiFaire:
        "Ouvrez « Fiabilité des chiffres » pour voir les derniers imports. Si le retard continue demain, prévenez votre développeur.",
      lien: { onglet: "sante", texte: "Voir les imports" },
    });
  } else if (e.source.etat === "indisponible") {
    problemes.push({
      id: "donnees-absentes",
      titre: `Aucun chiffre de Google reçu : ${e.source.explication}`,
      quoiFaire:
        "Ouvrez « Fiabilité des chiffres » pour voir l'erreur. Prévenez votre développeur si elle revient.",
      lien: { onglet: "sante", texte: "Voir les imports" },
    });
  }

  let lignesTaches: Section<LigneTache>;
  if (e.taches === null) {
    lignesTaches = {
      etat: "indisponible",
      phrase:
        "L'état des tâches est indisponible pour l'instant (la file de travail n'a pas répondu).",
    };
    nonVerifie.push("l'état des tâches automatiques");
  } else {
    const parCle = new Map(e.taches.map((t) => [t.cle, t]));
    const catalogue = e.apparencesQuotidiennes
      ? CATALOGUE_TACHES.map((t) =>
          t.cle === "apparences-gsc" ? { ...t, cadence: "chaque jour", quotidienne: true } : t,
        )
      : CATALOGUE_TACHES;
    const lignes = catalogue.map<LigneTache>((t) => {
      const lue = parCle.get(t.cle);
      const dernier = lue?.dernier ?? null;
      const enCours = lue?.enCours;
      const etat = enCours ? "en_cours" : etatDeTache(dernier);
      const donneesLe = etat === "inconnu" ? e.donnees?.[t.cle] : undefined;
      const cause = etat === "echec" ? phraseCause(dernier?.motif ?? null) : undefined;
      return {
        cle: t.cle,
        libelle: t.libelle,
        cadence: t.cadence,
        etat,
        quand: enCours?.depuis ?? dernier?.quand ?? null,
        phrase: enCours
          ? phraseEnCours(enCours, dernier, e.maintenant)
          : phraseTache(
              etat,
              dernier?.quand ?? null,
              cause,
              dernier?.interrompuApres,
              donneesLe,
              etat === "saute" && t.cle === "exploration-dossiers"
                ? motifDeSautConnu(dernier?.motif)
                : null,
            ),
        ...(enCours
          ? { precedent: { etat: etatDeTache(dernier), quand: dernier?.quand ?? null } }
          : {}),
        ...(donneesLe ? { donneesLe } : {}),
        ...(cause ? { cause } : {}),
      };
    });
    lignesTaches = { etat: "ok", lignes };
    for (const t of catalogue) {
      const l = lignes.find((x) => x.cle === t.cle)!;
      if (
        l.etat === "echec" &&
        l.quand !== null &&
        maintenant - ms(l.quand) <= JOURS_FAITS * MS_JOUR
      ) {
        problemes.push({
          id: `echec-${t.cle}`,
          titre: `La tâche « ${t.libelle} » a échoué le ${jourFr(l.quand)}${l.cause ? ` : ${l.cause}` : ""}.`,
          quoiFaire:
            "Elle repart d'elle-même à son prochain passage. Si elle échoue encore, prévenez votre développeur en citant son nom.",
          lien: null,
        });
      } else if (
        t.quotidienne &&
        (l.etat === "fait" || l.etat === "interrompu") &&
        l.quand !== null &&
        maintenant - ms(l.quand) > JOURS_ARRET * MS_JOUR
      ) {
        problemes.push({
          id: `arret-${t.cle}`,
          titre: `La tâche « ${t.libelle} » ne s'est pas exécutée depuis plus de ${JOURS_ARRET} jours (dernier passage le ${jourFr(l.quand)}).`,
          quoiFaire: "Prévenez votre développeur : elle devrait tourner chaque jour.",
          lien: null,
        });
      }
    }
  }

  // Pages importantes absentes de Google.
  if (e.indexation === null) {
    nonVerifie.push(NON_VERIFIE_PAGES_ABSENTES);
  } else {
    const importantes = e.indexation.parType.filter(
      (t) => TYPES_IMPORTANTS.includes(t.type) && t.nonIndexees > 0,
    );
    const total = importantes.reduce((s, t) => s + t.nonIndexees, 0);
    if (total > 0) {
      const exemples = e.indexation.parCouverture
        .filter((g) => g.cle === "explore_non_indexe" || g.cle === "detecte_non_indexe")
        .flatMap((g) => g.exemples)
        .filter((c) => TYPES_IMPORTANTS.includes(typePageDepuisChemin(c)))
        .slice(0, 3);
      problemes.push({
        id: "pages-non-indexees",
        titre: `${total} ${pluriel(total, "page importante est", "pages importantes sont")} absente${total > 1 ? "s" : ""} de Google (parmi les pages contrôlées)${exemples.length ? ` — par exemple ${exemples.join(", ")}` : ""}.`,
        quoiFaire:
          "Ouvrez « Pages présentes dans Google » pour voir lesquelles. Si ça dure, demandez à votre développeur de vérifier ces pages.",
        lien: { onglet: "indexation", texte: "Voir les pages concernées" },
      });
    }
  }

  // P-mesure-4 : alertes de valeur (motif d'exclusion, 404, gabarit) du dernier passage.
  if (e.valeurs === null) nonVerifie.push(NON_VERIFIE_VALEURS);
  for (const v of e.valeurs ?? []) {
    problemes.push({
      id: `${PREFIXE_PROBLEME_VALEUR}${v.cle}`,
      gravite: "alerte",
      titre: `${v.titre} : ${v.quoi}`,
      quoiFaire:
        "Comparez avec la dernière mise en ligne (l'intervalle de SHA est indiqué) puis demandez à votre développeur de vérifier le gabarit concerné.",
      lien: { onglet: "indexation", texte: "Voir les pages concernées" },
    });
  }

  // Étalonnage : l'échantillon inspecté s'écarte de l'export « Pages » de plus de 10 points.
  if (e.etalonnage) {
    const { echantillon, importPages, ecartPoints } = e.etalonnage;
    problemes.push({
      id: "etalonnage",
      titre: `Étalonnage : la part de pages indexées mesurée sur l'échantillon (${Math.round(echantillon.part)} %, ${echantillon.taille} pages) s'écarte de l'export « Pages » du ${importPages.jour} (${Math.round(importPages.part)} %) de ${Math.round(ecartPoints)} points.`,
      quoiFaire:
        "Ne vous fiez pas à la mesure d'échantillon seule : retenez l'export « Pages », et demandez à votre développeur d'élargir ou de réorienter l'échantillon inspecté.",
      lien: { onglet: "indexation", texte: "Voir les pages concernées" },
    });
  }

  // Motifs d'exclusion (K5) : un nouveau motif ou une adresse indexable entrée en exclusion.
  if (e.motifs && (e.motifs.nouveaux > 0 || e.motifs.entrees > 0)) {
    const morceaux = [
      e.motifs.nouveaux > 0
        ? `${e.motifs.nouveaux} ${pluriel(e.motifs.nouveaux, "nouvelle raison", "nouvelles raisons")} de non-présence dans Google`
        : null,
      e.motifs.entrees > 0
        ? `${e.motifs.entrees} ${pluriel(e.motifs.entrees, "page est sortie", "pages sont sorties")} de Google`
        : null,
    ].filter((x): x is string => x !== null);
    problemes.push({
      id: "motifs-changement",
      gravite: "alerte",
      titre: `${morceaux.join(" et ")} depuis le dernier relevé.`,
      quoiFaire:
        "Ouvrez « Pages présentes dans Google » : le tableau des raisons montre ce qui a changé.",
      lien: { onglet: "google", texte: "Voir les raisons" },
    });
  }

  // Dépense proche du plafond.
  if (e.depenses === null) {
    nonVerifie.push(NON_VERIFIE_DEPENSES);
  } else {
    for (const d of e.depenses) {
      if (d.plafondUsd <= 0) continue;
      const part = d.depenseUsd / d.plafondUsd;
      if (part >= SEUIL_DEPENSE) {
        const nom = FOURNISSEURS[d.fournisseur] ?? d.fournisseur;
        const pct = Math.round(part * 100);
        problemes.push({
          id: `${PREFIXE_PROBLEME_DEPENSE}${d.fournisseur}`,
          gravite: part >= 1 ? "alerte" : "attention",
          titre:
            part >= 1
              ? `${nom} : le plafond du mois est atteint (${pct} %). La génération s'arrête.`
              : `${nom} : ${pct} % du plafond du mois est déjà dépensé.`,
          quoiFaire:
            "Décidez si vous relevez le plafond dans les réglages des fournisseurs d'IA, ou si vous laissez l'outil s'arrêter jusqu'au mois prochain.",
          lien: null,
        });
      }
    }
  }

  const bilan: VueAujourdhui["bilan"] =
    problemes.length > 0 ? "probleme" : nonVerifie.length > 0 ? "verification_incomplete" : "calme";
  const phraseBilan =
    bilan === "probleme"
      ? `${problemes.length} ${pluriel(problemes.length, "point demande", "points demandent")} votre attention.`
      : bilan === "verification_incomplete"
        ? "Aucun problème repéré, mais certaines vérifications n'ont pas pu être faites (voir plus bas)."
        : "Tout va bien : aucun problème repéré.";

  return {
    bilan,
    phraseBilan,
    faits,
    aValider,
    problemes,
    nonVerifie,
    taches: lignesTaches,
    ...(e.valeurs !== undefined ? { valeursLues: e.valeurs !== null } : {}),
  };
}
