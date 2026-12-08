// Formats purs des interdictions de réservation (sans accès base, testables seuls).

export type VueInterdictions = "actives" | "levees";

export interface LigneInterdiction {
  readonly id: string;
  /** Adresse partiellement masquée (j***@d***.fr) — jamais l'adresse entière. */
  readonly adresseMasquee: string;
  readonly motif: string;
  readonly creeLe: string;
  readonly creePar: string | null;
  readonly leveLe: string | null;
  readonly levePar: string | null;
  readonly motifLevee: string | null;
}

export type ResultatInterdiction = { ok: true; id?: string } | { ok: false; error: string };

export type ResultatListe =
  | { ok: true; lignes: LigneInterdiction[]; actives: number; levees: number }
  | { ok: false; error: string };

export type ResultatAdresse = { ok: true; adresse: string | null } | { ok: false; error: string };

/** j***@d***.fr : première lettre du nom et du domaine, extension conservée. */
export function masquerAdresse(adresse: string | null | undefined): string {
  if (!adresse) return "adresse indisponible";
  const arobase = adresse.lastIndexOf("@");
  if (arobase < 1) return "***";
  const local = adresse.slice(0, arobase);
  const domaine = adresse.slice(arobase + 1);
  const point = domaine.lastIndexOf(".");
  const racine = point > 0 ? domaine.slice(0, point) : domaine;
  const extension = point > 0 ? domaine.slice(point) : "";
  return `${local.charAt(0)}***@${racine.charAt(0)}***${extension}`;
}
