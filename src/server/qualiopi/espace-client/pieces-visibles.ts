/**
 * Espace client : la liste blanche FERMÉE des pièces, par rôle (ADR 0086, Q3, Q11). PUR.
 *
 * Un type de document absent de `FAMILLE_PAR_TYPE` n'apparaît jamais : ajouter une valeur à
 * l'énumération ne montre rien. La liste et le téléchargement doivent appeler la même fonction,
 * `clausesPiecesPour`.
 */

import type { RoleEspaceClient } from "./acces-membre";
import {
  AUCUNE_LIGNE,
  devisVisiblesPar,
  documentsDeSessionVisiblesPar,
  documentsNominatifsVisiblesPar,
  documentsProjetVisiblesPar,
  facturesVisiblesPar,
  type InformationsSessions,
  type InscriptionLue,
  type PerimetreClient,
  type ProjetADocuments,
  type TypeDocument,
} from "./perimetre-espace-client";

export type FamillePiece =
  "devis_factures" | "conventions" | "certificats" | "documents_projet" | "agregats";

const DROITS: Readonly<Record<RoleEspaceClient, Readonly<Record<FamillePiece, boolean>>>> = {
  responsable: {
    devis_factures: true,
    conventions: true,
    certificats: true,
    documents_projet: true,
    agregats: true,
  },
  facturation: {
    devis_factures: true,
    conventions: true,
    certificats: false,
    documents_projet: false,
    agregats: false,
  },
  formation_rh: {
    devis_factures: false,
    conventions: true,
    certificats: true,
    documents_projet: true,
    agregats: true,
  },
  lecteur: {
    devis_factures: false,
    conventions: false,
    certificats: false,
    documents_projet: false,
    agregats: true,
  },
};

export const peutVoir = (role: RoleEspaceClient, famille: FamillePiece): boolean =>
  DROITS[role][famille];

/**
 * Convocations, émargements, positionnements, évaluations et contrats n'y sont pas, à dessein.
 * `attestation` et `attestation_partielle` non plus : elles impriment la réussite, le score et les
 * réserves du salarié. `facture`, `avoir` et `devis` se lisent par leur propre table.
 */
const FAMILLE_PAR_TYPE = {
  convention: "conventions",
  convention_tripartite: "conventions",
  // Annexe de la convention : non nominative.
  programme: "conventions",
  certificat_realisation: "certificats",
} as const satisfies Partial<Record<TypeDocument, FamillePiece>>;

type TypeVisible = keyof typeof FAMILLE_PAR_TYPE;

export function typesDocumentVisibles(
  role: RoleEspaceClient,
  famille: "conventions" | "certificats",
): TypeVisible[] {
  if (!peutVoir(role, famille)) return [];
  return (Object.keys(FAMILLE_PAR_TYPE) as TypeVisible[]).filter(
    (t) => FAMILLE_PAR_TYPE[t] === famille,
  );
}

/**
 * Les clauses de TOUTES les pièces pour un rôle. Famille interdite = clause qui ne rend rien.
 *
 * Elles disent À QUI est la pièce, pas si elle est encore bonne : `espace-client/lecture/pieces.ts` y
 * ajoute « ni annulée, ni remplacée, ni spécimen ». Lui seul appelle cette fonction (garde).
 */
export function clausesPiecesPour(
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
  inscriptions: readonly InscriptionLue[],
  projets: readonly ProjetADocuments[],
  informations: InformationsSessions,
) {
  const conventions = typesDocumentVisibles(role, "conventions");
  const certificats = typesDocumentVisibles(role, "certificats");
  return {
    devis: peutVoir(role, "devis_factures") ? devisVisiblesPar(perimetre) : AUCUNE_LIGNE,
    factures: peutVoir(role, "devis_factures") ? facturesVisiblesPar(perimetre) : AUCUNE_LIGNE,
    conventions:
      conventions.length > 0
        ? documentsDeSessionVisiblesPar(perimetre, conventions, informations)
        : AUCUNE_LIGNE,
    certificats:
      certificats.length > 0
        ? documentsNominatifsVisiblesPar(perimetre, certificats, inscriptions, informations)
        : AUCUNE_LIGNE,
    documentsProjet: peutVoir(role, "documents_projet")
      ? documentsProjetVisiblesPar(perimetre, projets)
      : AUCUNE_LIGNE,
  };
}
