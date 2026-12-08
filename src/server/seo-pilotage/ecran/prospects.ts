/**
 * Onglet « Prospects » (lot C7c) : lecture SEULE, SOMMES seulement.
 *
 * Aucun calcul propre : les chiffres viennent de `lecture-unique/prospects.ts` (instantané Plausible
 * C7b, rendez-vous reliés C7a, demandes par type). Ici on ne fait que composer et PROTÉGER :
 * toute case de 1 ou 2 s'affiche « moins de 3 » (seuil des petits nombres, décision du 07/12), et
 * aucune clé personnelle n'est lue ni rendue (ni nom, ni e-mail, ni identifiant).
 * `indisponible` n'est jamais un zéro.
 */
import { arriveeActive, cheminArriveeEstPublic } from "@/lib/arrivee";
import {
  lireDemandesParType,
  lireInstantanePagesArrivee,
  lireRendezVousParArrivee,
  type LecteurProspects,
} from "../lecture-unique/prospects";

export const SEUIL_PETITS_NOMBRES = 3;
export const PAGES_AFFICHEES = 10;
export const FENETRE_JOURS = 28;
/** Au-delà, l'instantané des pages d'arrivée est signalé comme ancien. */
export const INSTANTANE_ANCIEN_JOURS = 3;

export type Compte = number | "moins_de_3" | "masque";

/** 1 et 2 → « moins de 3 » ; 0 reste 0 (vrai zéro) ; le reste passe tel quel. */
export function proteger(n: number): Compte {
  return n > 0 && n < SEUIL_PETITS_NOMBRES ? "moins_de_3" : n;
}

/**
 * Protège un TOTAL et ses CASES ensemble (suppression complémentaire).
 * Protéger chaque nombre isolément laisse déduire une case masquée par soustraction : total 13,
 * « Contact : 12 » visible → l'autre case vaut 1. Dès qu'une case est masquée (1 ou 2), on masque
 * aussi la plus petite case restante non nulle : la somme masquée vaut alors au moins 4 et ne
 * s'obtient plus que par une infinité de partages (au moins deux possibles). Sans case restante à
 * masquer, le total l'est aussi : il révélerait le contenu des cases (2 + 2 = 4).
 * Un vrai zéro reste 0.
 */
export function protegerGroupe(
  total: number,
  cases: ReadonlyArray<number>,
): { readonly total: Compte; readonly cases: ReadonlyArray<Compte> } {
  const sortie: Compte[] = cases.map(proteger);
  if (sortie.some((c) => c === "moins_de_3")) {
    let petit = -1;
    cases.forEach((n, i) => {
      if (sortie[i] === n && n > 0 && (petit === -1 || n < (cases[petit] ?? Infinity))) petit = i;
    });
    if (petit >= 0) {
      sortie[petit] = "masque";
      return { total: proteger(total), cases: sortie };
    }
    return { total: "masque", cases: sortie };
  }
  return { total: proteger(total), cases: sortie };
}

const CANAUX = [
  { cle: "google", libelle: "Google" },
  { cle: "bing", libelle: "Bing" },
  { cle: "ia", libelle: "Assistants IA" },
  { cle: "direct", libelle: "Accès direct" },
  { cle: "autres", libelle: "Autres sources" },
] as const;
type CleCanal = (typeof CANAUX)[number]["cle"];

export interface LigneCanal {
  readonly libelle: string;
  readonly visites: Compte;
}
export interface LignePage {
  readonly page: string;
  readonly total: Compte;
  readonly google: Compte;
  readonly bing: Compte;
  readonly ia: Compte;
  readonly direct: Compte;
  readonly autres: Compte;
  /** `null` : requête des passages indisponible (jamais 0). */
  readonly versAppel: Compte | null;
}
export interface LigneSansPassage {
  readonly page: string;
  readonly visites: Compte;
}

export type ArriveesEcran =
  | {
      readonly statut: "ok";
      readonly calculeLe: string | null;
      readonly ancien: boolean;
      readonly tronque: boolean;
      readonly totalVisites: Compte;
      readonly canaux: ReadonlyArray<LigneCanal>;
      readonly top: ReadonlyArray<LignePage>;
      /** `null` : passages vers /appel illisibles, liste non établie. */
      readonly sansPassage: ReadonlyArray<LigneSansPassage> | null;
    }
  | { readonly statut: "indisponible" };

export type RendezVousEcran =
  | { readonly statut: "eteint" }
  | { readonly statut: "indisponible" }
  | {
      readonly statut: "ok";
      readonly total: Compte;
      readonly parCanal: ReadonlyArray<{ readonly libelle: string; readonly nombre: Compte }>;
      readonly parPage: ReadonlyArray<{ readonly page: string; readonly nombre: Compte }>;
    };

export type ContactsEcran =
  | { readonly statut: "indisponible" }
  | {
      readonly statut: "ok";
      readonly total: Compte;
      readonly parType: ReadonlyArray<{ readonly libelle: string; readonly nombre: Compte }>;
    };

export interface ProspectsEcran {
  readonly arrivees: ArriveesEcran;
  readonly rendezVous: RendezVousEcran;
  readonly contacts: ContactsEcran;
}

const LIBELLE_CANAL_RDV: Readonly<Record<string, string>> = {
  google: "Google",
  bing: "Bing",
  ia: "Assistants IA",
  direct: "Accès direct",
  autre: "Autres sources",
  non_attribue: "Non attribué",
};
const LIBELLE_TYPE: Readonly<Record<string, string>> = {
  contact: "Contact",
  audit: "Audit",
  implementation: "Implémentation",
  intervention: "Intervention",
  quote_request: "Demande de devis",
};

async function lireArrivees(db: LecteurProspects, maintenant: Date): Promise<ArriveesEcran> {
  const { pages, calculeLe } = await lireInstantanePagesArrivee(db);
  if (pages.statut !== "ok") return { statut: "indisponible" };
  // Défense en profondeur : une page privée ou porteuse d'un jeton n'est jamais nommée.
  const publiques = pages.pages.filter((p) => cheminArriveeEstPublic(p.page));
  const somme = (cle: CleCanal): number => pages.pages.reduce((s, p) => s + p[cle], 0);
  const total = pages.pages.reduce((s, p) => s + p.total, 0);
  const globaux = protegerGroupe(
    total,
    CANAUX.map((c) => somme(c.cle)),
  );
  const passageLisible = publiques.every((p) => p.versAppel !== null);
  const ancien =
    calculeLe === null ||
    maintenant.getTime() - new Date(calculeLe).getTime() > INSTANTANE_ANCIEN_JOURS * 86_400_000;
  return {
    statut: "ok",
    calculeLe,
    ancien,
    tronque: pages.tronque === true,
    totalVisites: globaux.total,
    canaux: CANAUX.map((c, i) => ({ libelle: c.libelle, visites: globaux.cases[i] ?? "masque" })),
    top: [...publiques]
      .sort((a, b) => b.total - a.total)
      .slice(0, PAGES_AFFICHEES)
      .map((p) => {
        const g = protegerGroupe(p.total, [p.google, p.bing, p.ia, p.direct, p.autres]);
        return {
          page: p.page,
          total: g.total,
          google: g.cases[0] ?? "masque",
          bing: g.cases[1] ?? "masque",
          ia: g.cases[2] ?? "masque",
          direct: g.cases[3] ?? "masque",
          autres: g.cases[4] ?? "masque",
          versAppel: p.versAppel === null ? null : proteger(p.versAppel),
        };
      }),
    sansPassage: passageLisible
      ? publiques
          .filter((p) => p.versAppel === 0 && p.total >= SEUIL_PETITS_NOMBRES)
          .sort((a, b) => b.total - a.total)
          .slice(0, PAGES_AFFICHEES)
          .map((p) => ({ page: p.page, visites: proteger(p.total) }))
      : null,
  };
}

async function lireRendezVous(
  db: LecteurProspects,
  depuis: Date,
  env: Readonly<Record<string, string | undefined>>,
): Promise<RendezVousEcran> {
  // Suivi éteint : rien n'a été écrit, on n'interroge pas la table (état vide clair, pas d'erreur).
  if (!arriveeActive(env)) return { statut: "eteint" };
  try {
    const r = await lireRendezVousParArrivee(db, depuis);
    const g = protegerGroupe(
      r.total,
      r.parCanal.map((c) => c.nombre),
    );
    // `parPage` partitionne le MÊME total (pages + « Non attribué ») : on protège la partition
    // complète AVANT de retirer les pages privées et de couper au top, sinon une ligne visible
    // permet de déduire la case masquée par soustraction.
    const gp = protegerGroupe(
      r.total,
      r.parPage.map((p) => p.nombre),
    );
    return {
      statut: "ok",
      total: g.total,
      parCanal: r.parCanal.map((c, i) => ({
        libelle: LIBELLE_CANAL_RDV[c.canal] ?? "Autres sources",
        nombre: g.cases[i] ?? "masque",
      })),
      parPage: r.parPage
        .map((p, i) => ({ page: p.page, nombre: gp.cases[i] ?? ("masque" as const) }))
        .filter((p) => p.page === "non_attribue" || cheminArriveeEstPublic(p.page))
        .slice(0, PAGES_AFFICHEES),
    };
  } catch {
    return { statut: "indisponible" };
  }
}

async function lireContacts(db: LecteurProspects, depuis: Date): Promise<ContactsEcran> {
  try {
    const r = await lireDemandesParType(db, depuis);
    const g = protegerGroupe(
      r.total,
      r.parType.map((t) => t.nombre),
    );
    return {
      statut: "ok",
      total: g.total,
      parType: r.parType.map((t, i) => ({
        libelle: LIBELLE_TYPE[t.type] ?? "Autre demande",
        nombre: g.cases[i] ?? "masque",
      })),
    };
  } catch {
    return { statut: "indisponible" };
  }
}

export async function lireProspects(deps: {
  readonly prisma: LecteurProspects;
  readonly maintenant?: Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}): Promise<ProspectsEcran> {
  const maintenant = deps.maintenant ?? new Date();
  const depuis = new Date(maintenant.getTime() - FENETRE_JOURS * 86_400_000);
  const env = deps.env ?? process.env;
  const [arrivees, rendezVous, contacts] = await Promise.all([
    lireArrivees(deps.prisma, maintenant).catch((): ArriveesEcran => ({ statut: "indisponible" })),
    lireRendezVous(deps.prisma, depuis, env),
    lireContacts(deps.prisma, depuis),
  ]);
  return { arrivees, rendezVous, contacts };
}
