/**
 * Jetons : seul moyen d'écrire un chiffre dans un contenu. Montants éteints : la formule devient la phrase sans
 * chiffre, et tout texte qui porte un autre jeton de montant est RETIRÉ (jamais de phrase à trou).
 */
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";

import type { ChiffresPages } from "./chiffres";
import { conditions, formuleCourte, formuleLongue } from "./formules";
import type { PageApporteur } from "./types";

export const JETONS = [
  "commission",
  "taux",
  "prix",
  "formule",
  "formuleCourte",
  "conditions",
  "exempleBase",
  "exempleResultat",
  "siren",
] as const;
export type Jeton = (typeof JETONS)[number];

const MOTIF = /\{\{(\w+)\}\}/g;
/** Jetons qui restent écrivables sans montant : ils ont une version sans chiffre. */
const SANS_MONTANT: ReadonlySet<string> = new Set([
  "formule",
  "formuleCourte",
  "conditions",
  "siren",
]);

function valeur(nom: string, c: ChiffresPages): string {
  switch (nom as Jeton) {
    case "commission":
      return c.commission;
    case "taux":
      return c.taux;
    case "prix":
      return c.prix;
    case "formule":
      return formuleLongue(c);
    case "formuleCourte":
      return formuleCourte(c);
    case "conditions":
      return conditions(c).join(" ");
    case "exempleBase":
      return c.exempleBase;
    case "exempleResultat":
      return c.exempleResultat;
    case "siren":
      // Groupes de 3, comme dans les mentions légales, sans coupure de ligne.
      return IDENTITE_LEGALE.siren.replace(/(\d{3})(?=\d)/g, "$1\u00a0");
    default:
      throw new Error(`Jeton inconnu : {{${nom}}}`);
  }
}

/** `null` : le texte doit disparaître (montant éteint). */
export function remplacer(texte: string, c: ChiffresPages): string | null {
  if (!c.affiches) {
    for (const m of texte.matchAll(MOTIF)) if (!SANS_MONTANT.has(m[1]!)) return null;
  }
  return texte.replace(MOTIF, (_, nom: string) => valeur(nom, c));
}

const RETIRE = Symbol("retiré");

function parcourir(v: unknown, c: ChiffresPages): unknown {
  if (typeof v === "string") return remplacer(v, c) ?? RETIRE;
  if (Array.isArray(v)) return v.map((x) => parcourir(x, c)).filter((x) => x !== RETIRE);
  if (v && typeof v === "object") {
    const sortie: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      // Les sources citent le code mot pour mot : jamais de remplacement.
      if (k === "sources") {
        sortie[k] = x;
        continue;
      }
      const r = parcourir(x, c);
      // Un objet qui perd un de ses textes est retiré en entier.
      if (r === RETIRE) return RETIRE;
      sortie[k] = r;
    }
    return sortie;
  }
  return v;
}

/**
 * La page prête à rendre. Montants éteints : les blocs chiffrés (tableau, simulateur, exemple du contrat) et tout
 * texte chiffré disparaissent.
 */
export function developper(page: PageApporteur, c: ChiffresPages): PageApporteur {
  const sections = c.affiches
    ? page.sections
    : page.sections.filter(
        (s) =>
          !["tableau-commission", "simulateur", "exemple-contrat", "paliers"].includes(s.bloc.type),
      );
  const r = parcourir({ ...page, sections }, c);
  if (r === RETIRE)
    throw new Error(`Page « ${page.slug} » : un champ obligatoire porte un montant`);
  return r as PageApporteur;
}
