/**
 * Le carnet, dans un fichier que l'apporteur garde (tableur) : tout ce qu'il a saisi, une ligne par
 * personne, une ligne pour une entreprise sans personne. Ce qui est effacé ou retiré n'y est pas.
 * L'export de droit (ses données, celles d'une personne) reste `lib/rgpd-reseau-apporteur`.
 */

import { csvEscape } from "@/lib/csv";

import type { EntrepriseCarnet } from "./service";

const COLONNES = [
  "Entreprise",
  "Ville",
  "SIREN",
  "SIRET",
  "Prénom",
  "Nom",
  "Fonction",
  "E-mail",
  "Téléphone",
];

/** Séparateur `;`, BOM pour les accents. Les formules de tableur sont neutralisées. */
export function construireCsvCarnet(carnet: readonly EntrepriseCarnet[]): string {
  const lignes = carnet.flatMap((e) =>
    (e.personnes.length > 0 ? e.personnes : [null]).map((p) => [
      e.entreprise,
      e.ville,
      e.siren,
      e.siret,
      p?.prenom,
      p?.nom,
      p?.fonction,
      p?.email,
      p?.telephone,
    ]),
  );
  return `\uFEFF${[COLONNES, ...lignes].map((l) => l.map(csvEscape).join(";")).join("\r\n")}\r\n`;
}
