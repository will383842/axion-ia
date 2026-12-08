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

export type Compte = number | "moins_de_3";

/** 1 et 2 → « moins de 3 » ; 0 reste 0 (vrai zéro) ; le reste passe tel quel. */
export function proteger(n: number): Compte {
  return n > 0 && n < SEUIL_PETITS_NOMBRES ? "moins_de_3" : n;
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
  const passageLisible = publiques.every((p) => p.versAppel !== null);
  const ancien =
    calculeLe === null ||
    maintenant.getTime() - new Date(calculeLe).getTime() > INSTANTANE_ANCIEN_JOURS * 86_400_000;
  return {
    statut: "ok",
    calculeLe,
    ancien,
    tronque: pages.tronque === true,
    totalVisites: proteger(total),
    canaux: CANAUX.map((c) => ({ libelle: c.libelle, visites: proteger(somme(c.cle)) })),
    top: [...publiques]
      .sort((a, b) => b.total - a.total)
      .slice(0, PAGES_AFFICHEES)
      .map((p) => ({
        page: p.page,
        total: proteger(p.total),
        google: proteger(p.google),
        bing: proteger(p.bing),
        ia: proteger(p.ia),
        direct: proteger(p.direct),
        autres: proteger(p.autres),
        versAppel: p.versAppel === null ? null : proteger(p.versAppel),
      })),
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
    const r = await lireRendezVousParArrivee(db, depuis, PAGES_AFFICHEES);
    return {
      statut: "ok",
      total: proteger(r.total),
      parCanal: r.parCanal.map((c) => ({
        libelle: LIBELLE_CANAL_RDV[c.canal] ?? "Autres sources",
        nombre: proteger(c.nombre),
      })),
      parPage: r.parPage
        .filter((p) => p.page === "non_attribue" || cheminArriveeEstPublic(p.page))
        .map((p) => ({ page: p.page, nombre: proteger(p.nombre) })),
    };
  } catch {
    return { statut: "indisponible" };
  }
}

async function lireContacts(db: LecteurProspects, depuis: Date): Promise<ContactsEcran> {
  try {
    const r = await lireDemandesParType(db, depuis);
    return {
      statut: "ok",
      total: proteger(r.total),
      parType: r.parType.map((t) => ({
        libelle: LIBELLE_TYPE[t.type] ?? "Autre demande",
        nombre: proteger(t.nombre),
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
