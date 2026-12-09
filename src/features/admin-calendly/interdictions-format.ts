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

/** Ce qu'a donné l'annulation des rendez-vous à venir demandée avec l'interdiction. */
export interface ResumeAnnulation {
  /** Rendez-vous actifs à venir trouvés pour l'adresse. */
  readonly trouves: number;
  readonly annules: number;
  /** Raison de l'échec (sans adresse), ou `null` si tout est passé. */
  readonly echec: string | null;
  /** Annulables restants après le plafond par appel. */
  readonly restants?: number;
  /** Rendez-vous à plusieurs, non annulés. */
  readonly partages?: number;
}

export type ResultatInterdiction =
  { ok: true; id?: string; annulation?: ResumeAnnulation } | { ok: false; error: string };

/** La phrase affichée après l'interdiction. */
export function messageAnnulation(a: ResumeAnnulation | undefined): string {
  if (!a) return "";
  if (a.echec) {
    const fait = a.annules > 0 ? `${a.annules} annulé${a.annules > 1 ? "s" : ""}, mais ` : "";
    return `Rendez-vous à venir : ${fait}impossible d'annuler la suite : ${a.echec}`;
  }
  const suite: string[] = [];
  const restants = a.restants ?? 0;
  const partages = a.partages ?? 0;
  if (restants > 0) {
    suite.push(`${restants} rendez-vous restent à annuler`);
  }
  if (partages > 0) {
    suite.push(
      `${partages} rendez-vous à plusieurs non annulé${partages > 1 ? "s" : ""} (une autre personne y est invitée)`,
    );
  }
  const fin = suite.length > 0 ? ` ${suite.join(" ; ")}.` : "";
  if (a.annules === 0) {
    return suite.length > 0
      ? `Aucun rendez-vous annulé.${fin}`
      : "Aucun rendez-vous à venir à annuler.";
  }
  return `${a.annules} rendez-vous annulé${a.annules > 1 ? "s" : ""}.${fin}`;
}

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
