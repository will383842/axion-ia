/**
 * Vue de la déduction pour l'écran (PR D5) : ce que le bloc de l'éditeur affiche. PURE : la règle
 * (`regle.ts`) et les journées lues (`sources.ts`) entrent, un objet simple sort. L'écran n'y décide
 * de rien : le serveur rejoue la règle à chaque geste (`application.ts`).
 */
import {
  DELAI_DEDUCTION_JOURS,
  SEUIL_DEVIS_DEDUCTION_EUR,
  libelleLigneDeductionJourneeIa,
} from "@/content/journee-ia-commun";
import {
  proposerDeduction,
  TEXTE_RAISON,
  type EntreeDeduction,
  type JourneeCandidate,
  type RaisonRefus,
} from "./regle";

export interface JourneeVue {
  journeeDevisId: string;
  numero: string;
  dateJournee: string | null;
}

interface CommunVue {
  journeeDevisId: string;
  numero: string;
  dateJournee: string | null;
  /** Libellé imprimé sur la ligne (identique à celui que le serveur exige). */
  libelle: string;
  montantCents: number;
  baseMiseEnPlaceCents: number;
}

export type PropositionVue =
  | (CommunVue & {
      applicable: true;
      dateLimite: string;
      conditionnelle: boolean;
      avertissements: string[];
    })
  | {
      applicable: false;
      raison: RaisonRefus;
      texte: string;
      detail: string;
      /** Le motif d'un admin peut forcer cette raison (seuil, délai, date). */
      forcable: boolean;
      /** Rempli seulement si `forcable` : la journée et le montant par défaut du forçage. */
      forcage: CommunVue | null;
    };

export interface VueDeduction {
  actif: boolean;
  journees: JourneeVue[];
  proposition: PropositionVue | null;
}

export const VUE_INACTIVE: VueDeduction = { actif: false, journees: [], proposition: null };

const FORCABLES: ReadonlySet<RaisonRefus> = new Set([
  "sous_le_seuil",
  "delai_depasse",
  "date_inconnue",
]);

const vueJournee = (j: JourneeCandidate): JourneeVue => ({
  journeeDevisId: j.journeeDevisId,
  numero: j.numero,
  dateJournee: j.dateJournee,
});

/**
 * `choix` : la journée que l'admin a désignée parmi plusieurs ; absent = celle que choisit la règle.
 */
export function construireVue(
  entree: Omit<EntreeDeduction, "seuilCents" | "delaiJours">,
  actif: boolean,
  choix?: string,
): VueDeduction {
  if (!actif) return VUE_INACTIVE;
  const complete: EntreeDeduction = {
    ...entree,
    seuilCents: SEUIL_DEVIS_DEDUCTION_EUR * 100,
    delaiJours: DELAI_DEDUCTION_JOURS,
  };
  const journees = complete.journees.map(vueJournee);
  const visees = choix
    ? complete.journees.filter((j) => j.journeeDevisId === choix)
    : complete.journees;
  const p = proposerDeduction({ ...complete, journees: visees });

  if (p.applicable) {
    const avertissements: string[] = [];
    if (p.journee.garantieEnCours) {
      avertissements.push("Une demande de remboursement de cette journée est en cours.");
    }
    if (p.journee.decisionAvoir) {
      avertissements.push("Un avoir a été accordé pour cette journée (garantie) : à vérifier.");
    }
    if (p.activiteNonRenseignee) {
      avertissements.push("Activité non renseignée : la base de mise en place décide seule.");
    }
    return {
      actif,
      journees,
      proposition: {
        applicable: true,
        journeeDevisId: p.journee.journeeDevisId,
        numero: p.journee.numero,
        dateJournee: p.journee.dateJournee,
        libelle: libelleLigneDeductionJourneeIa(p.journee.dateJournee ?? "", p.journee.numero),
        montantCents: p.montantCents,
        baseMiseEnPlaceCents: p.baseMiseEnPlaceCents,
        dateLimite: p.dateLimite,
        conditionnelle: p.conditionnelle,
        avertissements,
      },
    };
  }

  let forcage: CommunVue | null = null;
  if (FORCABLES.has(p.raison)) {
    // Même journée, seule la condition forcée levée : le montant par défaut du forçage.
    const candidates = visees.map((j) => ({
      ...j,
      dateJournee: j.dateJournee ?? complete.aujourdhuiParis,
    }));
    const levee = proposerDeduction({
      ...complete,
      seuilCents: 0,
      delaiJours: 36_500,
      journees: candidates,
    });
    if (levee.applicable) {
      forcage = {
        journeeDevisId: levee.journee.journeeDevisId,
        numero: levee.journee.numero,
        dateJournee: levee.journee.dateJournee,
        libelle: libelleLigneDeductionJourneeIa(
          levee.journee.dateJournee ?? "",
          levee.journee.numero,
        ),
        montantCents: levee.montantCents,
        baseMiseEnPlaceCents: levee.baseMiseEnPlaceCents,
      };
    }
  }
  return {
    actif,
    journees,
    proposition: {
      applicable: false,
      raison: p.raison,
      texte: TEXTE_RAISON[p.raison],
      detail: p.detail,
      forcable: forcage !== null,
      forcage,
    },
  };
}
