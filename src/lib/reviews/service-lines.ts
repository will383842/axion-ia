// SSOT — mapping des 5 anciennes lignes de service (enum Prisma `ServiceSector`) vers
// leur libellé FR et leur route publique. Depuis le chantier Avis (lot L2) les avis se
// lisent par `offre` (src/lib/reviews/offre-avis.ts) ; ce fichier ne sert plus qu'à
// relire d'anciens avis. Plus AUCUN type schema.org ici : l'entité notée d'un avis est
// toujours l'Organisation (`@id` du site), jamais un `Product` ni un `Course`.
//
// Fichier PUR (pas de "use server", pas d'I/O) → importable client ET serveur.

import type { ServiceSector } from "../../../prisma/generated/client";

export interface ServiceLineMeta {
  readonly value: ServiceSector;
  readonly labelFr: string;
  /** Route publique canonique (sans préfixe locale). */
  readonly path: string;
}

/** Les 5 services Axion-IA.com, ordre d'affichage. */
export const SERVICE_LINES: readonly ServiceLineMeta[] = [
  {
    value: "audits",
    labelFr: "Audit IA",
    path: "/audit",
  },
  {
    value: "interventions_formations",
    labelFr: "Formation IA",
    path: "/formations",
  },
  {
    value: "implementations",
    labelFr: "Implémentation IA",
    path: "/implementation",
  },
  {
    value: "un_a_un",
    labelFr: "Accompagnement 1-à-1",
    path: "/un-a-un",
  },
  {
    value: "sites_web_augmentes",
    labelFr: "Site web augmenté par l'IA",
    // Offre retirée du site public (22/12/2026) : la valeur reste pour les avis déjà reçus, la page est la mise en place.
    path: "/implementation",
  },
] as const;

/** Toutes les valeurs d'enum (ordre d'affichage). */
export const SERVICE_LINE_VALUES: readonly ServiceSector[] = SERVICE_LINES.map((s) => s.value);

const BY_VALUE: ReadonlyMap<string, ServiceLineMeta> = new Map(
  SERVICE_LINES.map((s) => [s.value, s]),
);

/** Métadonnées d'un service par valeur d'enum (undefined si inconnu). */
export function getServiceLine(value: string | null | undefined): ServiceLineMeta | undefined {
  if (!value) return undefined;
  return BY_VALUE.get(value);
}

/** True si `value` est une valeur d'enum `ServiceSector` valide. */
export function isServiceLine(value: string): value is ServiceSector {
  return BY_VALUE.has(value);
}

/** Libellé FR d'un service (valeur brute en repli). */
export function serviceLineLabel(value: string): string {
  return BY_VALUE.get(value)?.labelFr ?? value;
}
