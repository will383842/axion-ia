/**
 * Feux de l'onglet « Santé » (lot C5 du plan I, 2026-12-07) : un feu par domaine.
 *
 * Fonction PURE, construite UNIQUEMENT depuis la vue « Aujourd'hui » (`construireAujourdhui`),
 * la même source que la liste « À faire maintenant » (C4) : aucune lecture, aucune écriture,
 * donc aucun chiffre en double.
 *
 * Règle d'or : une donnée absente n'est JAMAIS un vert. Une tâche sans trace, éteinte ou non
 * branchée donne « indisponible » ; une tâche trop ancienne donne « périmé » ; le pire état du
 * domaine l'emporte.
 */
import type { LigneTache, VueAujourdhui } from "../ecran/aujourdhui";
import type { VueInventaire } from "./inventaire";
import { formaterDollars, type JournalEquipe } from "./depenses";
import { lirePlafondsEquipe } from "./plafonds-equipe";
import type { LigneControle } from "../ci-releve/lecture";
import {
  CATALOGUE_TACHES,
  NON_VERIFIE_DEPENSES,
  NON_VERIFIE_PAGES_ABSENTES,
  NON_VERIFIE_VALEURS,
  PREFIXE_PROBLEME_DEPENSE,
  PREFIXE_PROBLEME_VALEUR,
} from "../ecran/aujourdhui";

export type EtatFeu = "ok" | "attention" | "alerte" | "perime" | "indisponible";

export type CleDomaine =
  | "indexation"
  | "motifs"
  | "exploration"
  | "ia-bing"
  | "prospects"
  | "equipe"
  | "depenses"
  | "inventaire"
  | "ecarts"
  | "depenses-equipe"
  | "valeurs"
  | "accessibilite";

export interface FeuSante {
  readonly cle: CleDomaine;
  readonly titre: string;
  readonly etat: EtatFeu;
  /** Une phrase : ce qui est constaté (jamais vide). */
  readonly constat: string;
  /** Dernier passage réussi d'une tâche du domaine (ISO), `null` si aucun relevé. */
  readonly derniereReussite: string | null;
  /** Pied de carte propre au domaine, quand il n'a pas de tâche à dater. */
  readonly pied?: string;
  /** Onglet où voir le détail. */
  readonly onglet: string;
  /** Section de l'onglet (attribut `id`). Présente même quand le relevé manque. */
  readonly ancre: string;
}

interface DomaineDef {
  readonly cle: CleDomaine;
  readonly titre: string;
  readonly onglet: string;
  readonly ancre: string;
  readonly taches: ReadonlyArray<string>;
}

export const DOMAINES: ReadonlyArray<DomaineDef> = [
  {
    cle: "indexation",
    titre: "Indexation",
    onglet: "google",
    ancre: "sec-trouvees",
    taches: ["ingestion-gsc", "inspection", "tendances-indexation"],
  },
  // K5 : relevé quotidien des raisons de non-présence dans Google ; alerte si l'une est nouvelle ou si une page est sortie.
  {
    cle: "motifs",
    titre: "Motifs",
    onglet: "google",
    ancre: "idx-motifs",
    taches: ["motifs-jour"],
  },
  {
    cle: "exploration",
    titre: "Exploration",
    onglet: "exploration",
    ancre: "expl-releves",
    taches: ["exploration", "exploration-dossiers", "sondes", "hote"],
  },
  {
    cle: "ia-bing",
    titre: "IA et Bing",
    onglet: "ia-bing",
    ancre: "sec-citabilite",
    taches: ["robots-ia", "panel-geo", "bing-releve", "citabilite"],
  },
  // Ce feu ne mesure QUE l'arrivée des visites (relevé Plausible `sources-site`), pas les prospects.
  {
    cle: "prospects",
    titre: "Visites du site",
    onglet: "prospects",
    ancre: "pro-audience",
    taches: ["sources-site"],
  },
  {
    cle: "equipe",
    titre: "Équipe",
    onglet: "equipe",
    ancre: "sec-pistes",
    taches: ["opportunites", "propositions", "propositions-maj", "mesure-effets"],
  },
  { cle: "depenses", titre: "Dépenses", onglet: "depenses", ancre: "sec-dep-journal", taches: [] },
  // K6 : l'inventaire des adresses connues de Google (tâche quotidienne : périmé au-delà de 2 jours) et
  // ses écarts (lus dans `lecture-unique/inventaire.ts`, pas dans la vue « Aujourd'hui »).
  {
    cle: "inventaire",
    titre: "Inventaire",
    onglet: "exploration",
    ancre: "expl-inventaire",
    taches: ["inventaire-urls"],
  },
  { cle: "ecarts", titre: "Écarts", onglet: "exploration", ancre: "expl-familles", taches: [] },
  // P-mesure-4 : valeurs (motifs d'exclusion, 404, gabarits). Affiché seulement quand la fonction est allumée.
  { cle: "valeurs", titre: "Valeurs", onglet: "indexation", ancre: "idx-motifs", taches: [] },
];

const GRAVITE: Readonly<Record<EtatFeu, number>> = {
  ok: 0,
  indisponible: 1,
  attention: 2,
  perime: 3,
  alerte: 4,
};

const MS_JOUR = 86_400_000;

/** Cadence en jours d'une tâche du catalogue (`cadenceJours` si posée, sinon quotidienne → 1, sinon 7). */
export function cadenceEnJours(cle: string): number {
  const t = CATALOGUE_TACHES.find((x) => x.cle === cle);
  if (t === undefined) return 7;
  if (t.cadenceJours !== undefined) return t.cadenceJours;
  return t.quotidienne ? 1 : 7;
}

/** Au-delà de deux fois la cadence, un relevé est périmé. */
export const FACTEUR_PERIME = 2;

const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const pluriel = (n: number, un: string, plusieurs: string): string => (n > 1 ? plusieurs : un);

interface Lecture {
  readonly etat: EtatFeu;
  readonly constat: string;
}

function lireTache(t: LigneTache, maintenant: number): Lecture {
  switch (t.etat) {
    case "echec":
      return {
        etat: "alerte",
        constat: `« ${t.libelle} » a échoué${t.quand ? ` le ${jourFr(t.quand)}` : ""}${t.cause ? ` : ${t.cause}` : ""}.`,
      };
    // Une tâche courte tourne plusieurs fois par heure : le relevé précédent, s'il est bon, vaut encore.
    // Sinon ni vert (on ne sait pas si ce passage ira au bout), ni alerte.
    case "en_cours":
      return t.precedent?.etat === "fait"
        ? lireTache({ ...t, etat: "fait", quand: t.precedent.quand }, maintenant)
        : { etat: "attention", constat: `« ${t.libelle} » : ${t.phrase}` };
    case "interrompu":
      return { etat: "attention", constat: `« ${t.libelle} » : ${t.phrase}` };
    case "saute":
      return { etat: "attention", constat: `« ${t.libelle} » est passée sans rien faire.` };
    case "eteinte":
      return { etat: "indisponible", constat: `« ${t.libelle} » est éteinte : pas de relevé.` };
    case "non_branchee":
      return {
        etat: "indisponible",
        constat: `« ${t.libelle} » n'est pas encore branchée : pas de relevé.`,
      };
    case "inconnu":
      return {
        etat: "indisponible",
        constat:
          t.donneesLe === undefined
            ? `« ${t.libelle} » : pas encore de relevé.`
            : `« ${t.libelle} » : dernières données du ${jourFr(t.donneesLe)}, on ne sait pas si son dernier passage a réussi.`,
      };
    case "fait": {
      const age = t.quand === null ? NaN : maintenant - Date.parse(t.quand);
      if (!Number.isFinite(age)) {
        return { etat: "indisponible", constat: `« ${t.libelle} » : date du relevé inconnue.` };
      }
      if (age > FACTEUR_PERIME * cadenceEnJours(t.cle) * MS_JOUR) {
        return {
          etat: "perime",
          constat: `« ${t.libelle} » : dernier relevé le ${jourFr(t.quand!)}, au-delà de deux fois la cadence prévue.`,
        };
      }
      return { etat: "ok", constat: `« ${t.libelle} » : à jour.` };
    }
  }
}

/** Problèmes de la vue rattachés à un domaine (id du problème → domaine, état imposé). */
function problemesDuDomaine(
  cle: CleDomaine,
  vue: Pick<VueAujourdhui, "problemes">,
): ReadonlyArray<Lecture> {
  const sorties: Lecture[] = [];
  for (const p of vue.problemes) {
    if (cle === "indexation" && p.id === "pages-non-indexees") {
      sorties.push({ etat: "attention", constat: p.titre });
    } else if (cle === "indexation" && p.id === "donnees-en-retard") {
      sorties.push({ etat: "perime", constat: p.titre });
    } else if (cle === "indexation" && p.id === "donnees-absentes") {
      sorties.push({ etat: "alerte", constat: p.titre });
    } else if (cle === "motifs" && p.id === "motifs-changement") {
      sorties.push({ etat: "alerte", constat: p.titre });
    } else if (cle === "valeurs" && p.id.startsWith(PREFIXE_PROBLEME_VALEUR)) {
      sorties.push({ etat: "alerte", constat: p.titre });
    } else if (cle === "depenses" && p.id.startsWith(PREFIXE_PROBLEME_DEPENSE)) {
      sorties.push({ etat: p.gravite === "alerte" ? "alerte" : "attention", constat: p.titre });
    }
  }
  return sorties;
}

/** Feu « Écarts » : Google contredit-il ce qu'on attend d'une adresse à indexer ? Donnée absente ≠ vert. */
function lireEcarts(inventaire: VueInventaire | null | undefined): Lecture {
  if (inventaire === undefined || inventaire === null) {
    return {
      etat: "indisponible",
      constat: "L'inventaire des adresses n'a pas pu être lu : pas de relevé.",
    };
  }
  if (inventaire.ecartsIndexables === null) {
    return {
      etat: "indisponible",
      constat:
        "Aucune adresse de l'inventaire n'a encore été contrôlée chez Google : pas de relevé.",
    };
  }
  if (inventaire.ecartsIndexables > 0) {
    const n = inventaire.ecartsIndexables;
    const a = inventaire.attenteIndexables ?? 0;
    const attente = a > 0 ? ` En attente de Google, sans contradiction : ${a}.` : "";
    return {
      etat: "attention",
      constat: `${n} ${pluriel(n, "adresse à indexer est contredite", "adresses à indexer sont contredites")} par Google.${attente}`,
    };
  }
  return { etat: "ok", constat: "Aucun écart sur les adresses à indexer." };
}

/** Une dépense non soldée depuis plus de 3 h est un signal (le runner a pu être tué). */
export const HEURES_NON_SOLDEE_SIGNAL = 3;
/** Part du plafond du mois à partir de laquelle le feu passe à « attention ». */
export const PART_MOIS_ATTENTION = 0.7;

const dollars = formaterDollars;

/** Pied d'un feu d'argent dont la lecture a réussi, quel que soit son état (il n'a pas de tâche à dater). */
const PIED_MOIS_LU = "Relevé du mois en cours lu.";

/**
 * Feu « Dépenses de l'équipe » (L8). `null` = table absente ou illisible : « indisponible »,
 * jamais vert. Rouge : dépassement ou plafond atteint. Orange : ≥ 70 % du mois ou une ligne non
 * soldée depuis plus de 3 h. Vert : le reste (lecture réussie).
 */
export function construireFeuEquipe(
  journal: JournalEquipe | null,
  plafondMensuelUsd: number | null = lirePlafondsEquipe().mensuel,
): FeuSante {
  const base = {
    cle: "depenses-equipe" as const,
    titre: "Dépenses de l'équipe",
    onglet: "depenses",
    ancre: "sec-dep-equipe",
  };
  if (journal === null) {
    return {
      ...base,
      etat: "indisponible",
      constat: "Les dépenses de l'équipe n'ont pas pu être lues : pas de relevé.",
      derniereReussite: null,
    };
  }
  const lu = { ...base, pied: PIED_MOIS_LU };
  // Plafond non renseigné : aucune conclusion de dépassement ni de pourcentage.
  const plafondMois = plafondMensuelUsd === null ? null : plafondMensuelUsd * 10000;
  if (journal.depassements.length > 0) {
    return {
      ...lu,
      etat: "alerte",
      constat: "Une dépense a dépassé sa réservation : vérifier le détail dans l'onglet Dépenses.",
      derniereReussite: null,
    };
  }
  // Rouge seulement pour le plafond du MOIS. Le plafond par passage égale celui du jour : une
  // réservation normale en cours viderait le reste du jour sans que rien ne soit anormal. Jour ou
  // semaine atteint, une fois le passage soldé : orange (réserve Opus de la relecture du 09/12).
  if (journal.restantMoisUnites === 0) {
    return {
      ...lu,
      etat: "alerte",
      constat: "Le plafond du mois de l'équipe est atteint : plus aucune dépense n'est accordée.",
      derniereReussite: null,
    };
  }
  if (
    journal.nonSoldees.length === 0 &&
    (journal.restantJourUnites === 0 || journal.restantSemaineUnites === 0)
  ) {
    return {
      ...lu,
      etat: "attention",
      constat:
        "Le plafond du jour ou de la semaine de l'équipe est atteint : plus de dépense jusqu'à la prochaine période.",
      derniereReussite: null,
    };
  }
  const vieilles = journal.nonSoldees.filter(
    (n) => n.ageHeures === null || n.ageHeures >= HEURES_NON_SOLDEE_SIGNAL,
  );
  if (vieilles.length > 0) {
    return {
      ...lu,
      etat: "attention",
      constat: `${vieilles.length} dépense${vieilles.length > 1 ? "s" : ""} non soldée${vieilles.length > 1 ? "s" : ""} depuis plus de ${HEURES_NON_SOLDEE_SIGNAL} h, comptée${vieilles.length > 1 ? "s" : ""} au maximum.`,
      derniereReussite: null,
    };
  }
  if (plafondMois !== null && journal.moisUnites >= plafondMois * PART_MOIS_ATTENTION) {
    return {
      ...lu,
      etat: "attention",
      constat: `${dollars(journal.moisUnites)} dépensés ce mois-ci sur ${dollars(plafondMois)} : 70 % du plafond atteint.`,
      derniereReussite: null,
    };
  }
  return {
    ...lu,
    etat: "ok",
    constat: journal.aucunPassagePaye
      ? "Aucun passage payé ce mois-ci."
      : plafondMois === null
        ? `${dollars(journal.moisUnites)} dépensés ce mois-ci (plafond non renseigné).`
        : `${dollars(journal.moisUnites)} dépensés ce mois-ci sur ${dollars(plafondMois)}.`,
    derniereReussite: null,
  };
}

/** L'unique « À faire » de l'équipe : la plus ancienne dépense non soldée depuis plus de 3 h. */
export function texteAFaireEquipe(journal: JournalEquipe | null): string | null {
  if (journal === null) return null;
  const vieilles = journal.nonSoldees
    .filter((n) => n.ageHeures === null || n.ageHeures >= HEURES_NON_SOLDEE_SIGNAL)
    .sort((a, b) => (b.ageHeures ?? Infinity) - (a.ageHeures ?? Infinity));
  const n = vieilles[0];
  if (!n) return null;
  return `Une dépense n'a pas été soldée : vérifier le passage ${n.runId ?? "inconnu"}.`;
}

export function construireFeuxSante(
  vue: Pick<VueAujourdhui, "problemes" | "nonVerifie" | "taches"> & {
    readonly valeursLues?: boolean;
  },
  maintenantIso: string,
  inventaire?: VueInventaire | null,
  /** `undefined` = non chargé (éditeur, ou onglet autre) : aucun feu d'argent. `null` = illisible. */
  equipe?: JournalEquipe | null,
): ReadonlyArray<FeuSante> {
  const feux = construireFeuxDomaines(vue, maintenantIso, inventaire);
  return equipe === undefined ? feux : [...feux, construireFeuEquipe(equipe)];
}

function construireFeuxDomaines(
  vue: Pick<VueAujourdhui, "problemes" | "nonVerifie" | "taches"> & {
    readonly valeursLues?: boolean;
  },
  maintenantIso: string,
  inventaire?: VueInventaire | null,
): ReadonlyArray<FeuSante> {
  const maintenant = Date.parse(maintenantIso);
  // Le feu « Valeurs » n'existe que si la fonction est allumée (lue, ou illisible) : éteinte, il est absent.
  const valeursPresent =
    vue.valeursLues === true ||
    vue.nonVerifie.includes(NON_VERIFIE_VALEURS) ||
    vue.problemes.some((p) => p.id.startsWith(PREFIXE_PROBLEME_VALEUR));
  return DOMAINES.filter((d) => d.cle !== "valeurs" || valeursPresent).map<FeuSante>((d) => {
    // Le tableau des écarts n'est rendu qu'avec un inventaire lu ; sinon, le bloc qui dit pourquoi.
    const ancre = d.cle === "ecarts" && !inventaire ? "expl-inventaire" : d.ancre;
    const lectures: Lecture[] = [...problemesDuDomaine(d.cle, vue)];
    let derniere: string | null = null;
    let donneesLe: string | null = null;

    if (d.taches.length > 0) {
      if (vue.taches.etat === "indisponible") {
        lectures.push({
          etat: "indisponible",
          constat: "L'état des tâches n'a pas pu être lu : pas de relevé.",
        });
      } else {
        for (const cle of d.taches) {
          const ligne = vue.taches.lignes.find((l) => l.cle === cle);
          if (ligne === undefined) {
            lectures.push({ etat: "indisponible", constat: `Tâche « ${cle} » : pas de relevé.` });
            continue;
          }
          lectures.push(lireTache(ligne, maintenant));
          if (ligne.etat === "fait" && ligne.quand !== null) {
            if (derniere === null || ligne.quand > derniere) derniere = ligne.quand;
          }
          if (ligne.donneesLe !== undefined && ligne.donneesLe > (donneesLe ?? "")) {
            donneesLe = ligne.donneesLe;
          }
        }
      }
    }

    if (d.cle === "ecarts") lectures.push(lireEcarts(inventaire));
    if (d.cle === "depenses" && vue.nonVerifie.includes(NON_VERIFIE_DEPENSES)) {
      lectures.push({
        etat: "indisponible",
        constat: "La dépense du mois n'a pas pu être lue : pas encore de relevé.",
      });
    }
    if (d.cle === "valeurs" && vue.nonVerifie.includes(NON_VERIFIE_VALEURS)) {
      lectures.push({
        etat: "indisponible",
        constat: "Les valeurs du site n'ont pas pu être lues : pas de relevé.",
      });
    }
    if (d.cle === "indexation" && vue.nonVerifie.includes(NON_VERIFIE_PAGES_ABSENTES)) {
      lectures.push({
        etat: "indisponible",
        constat: "Les pages absentes de Google n'ont pas pu être lues : pas de relevé.",
      });
    }

    // Aucune lecture du tout (ex. dépenses sans problème) : le plafond a été lu et rien ne
    // dépasse → en règle ; c'est la seule absence de lecture qui vaut vert.
    if (lectures.length === 0) {
      return {
        cle: d.cle,
        titre: d.titre,
        etat: "ok",
        constat:
          d.cle === "valeurs"
            ? "Aucun motif, 404 ni gabarit anormal au dernier passage."
            : "Aucun plafond approché ce mois-ci.",
        derniereReussite: null,
        onglet: d.onglet,
        ancre,
      };
    }

    const jourInventaire =
      d.cle === "ecarts" && inventaire?.ecartsIndexables != null ? inventaire.majLe : null;
    const pied = jourInventaire
      ? { pied: `Inventaire du ${jourFr(jourInventaire)}/${jourInventaire.slice(0, 4)}` }
      : d.cle === "depenses" && !vue.nonVerifie.includes(NON_VERIFIE_DEPENSES)
        ? { pied: PIED_MOIS_LU }
        : derniere === null && donneesLe !== null
          ? { pied: `Dernières données : ${jourFr(donneesLe)}/${donneesLe.slice(0, 4)}` }
          : {};

    const pire = lectures.reduce((a, b) => (GRAVITE[b.etat] > GRAVITE[a.etat] ? b : a));
    if (pire.etat === "ok") {
      return {
        cle: d.cle,
        titre: d.titre,
        etat: "ok",
        constat: `${lectures.length} ${pluriel(lectures.length, "contrôle", "contrôles")} à jour.`,
        derniereReussite: derniere,
        ...pied,
        onglet: d.onglet,
        ancre,
      };
    }
    const autres = lectures.filter((l) => l !== pire && l.etat !== "ok").length;
    return {
      cle: d.cle,
      titre: d.titre,
      etat: pire.etat,
      constat:
        autres > 0 ? `${pire.constat} (et ${autres} autre${autres > 1 ? "s" : ""}).` : pire.constat,
      derniereReussite: derniere,
      ...pied,
      onglet: d.onglet,
      ancre,
    };
  });
}

/** R12 : l'axe-core nocturne est jugé périmé au-delà de 3 jours sans passage lu. */
export const PERIME_ACCESSIBILITE_JOURS = 3;

/**
 * R12 : feu « Accessibilité », lu sur la ligne axe-core des contrôles de la CI. `undefined` = non
 * chargé (feu absent), `null` = illisible. Jamais un vert sans passage réussi daté.
 */
export function construireFeuAccessibilite(
  lignes: ReadonlyArray<LigneControle> | null | undefined,
  maintenant: string,
): FeuSante | null {
  // Non chargé, ou drapeau éteint (aucune ligne) : pas de feu.
  if (lignes === undefined || lignes?.length === 0) return null;
  const base = {
    cle: "accessibilite" as const,
    titre: "Accessibilité",
    onglet: "exploration",
    ancre: "expl-controles",
  };
  const axe = lignes?.find((l) => l.cle === "axe") ?? null;
  if (axe === null || axe.etat === "indisponible" || axe.date === null) {
    return {
      ...base,
      etat: "indisponible",
      constat: axe?.constat ?? "Les contrôles d'accessibilité n'ont pas pu être lus.",
      derniereReussite: null,
    };
  }
  const age = Date.parse(maintenant) - Date.parse(axe.date);
  const perime = Number.isFinite(age) && age > PERIME_ACCESSIBILITE_JOURS * 86_400_000;
  if (axe.etat === "echec") {
    return {
      ...base,
      etat: "alerte",
      constat: `axe-core : ${axe.constat}`,
      derniereReussite: null,
    };
  }
  return {
    ...base,
    etat: perime ? "perime" : "ok",
    constat: perime
      ? `Dernier passage réussi d'axe-core il y a plus de ${String(PERIME_ACCESSIBILITE_JOURS)} jours.`
      : `axe-core : ${axe.constat}`,
    derniereReussite: axe.date,
  };
}
