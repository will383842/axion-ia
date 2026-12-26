/**
 * Réseau d'apporteurs — l'assemblage PUR des statistiques de l'espace apporteur (lecture seule).
 *
 * Aucune écriture, aucun `prisma`, aucun `server-only` : ce module reçoit des lignes DÉJÀ lues.
 * Les clés de mois sont calculées à l'heure de Paris (« Europe/Paris »), pas dans le fuseau du
 * serveur. Rien ne vient d'un autre apporteur (cloisonnement ci-dessous), et la vue ne produit
 * ni moyenne, ni rang, ni pourcentage d'évolution.
 */

import { PALIER_CONFERENCE, PALIER_JOURNEE_IA, libellePalierFormation } from "./regles";

export type PeriodeMois = 3 | 6 | 12;

/** Période lue depuis un paramètre d'adresse : seul « 3 » et « 12 » sont retenus, sinon 6. */
export const periodeDepuis = (brut: unknown): PeriodeMois =>
  brut === "3" ? 3 : brut === "12" ? 12 : 6;

/** Période de « Mon activité » (V10) lue dans `?periode=` : 3, 6, 12 mois ou « tout » ; sinon 6. */
export type PeriodeActivite = "3" | "6" | "12" | "tout";
export const periodeActiviteDepuis = (brut: unknown): PeriodeActivite =>
  brut === "3" || brut === "12" || brut === "tout" ? brut : "6";

/** Plafond d'une lecture « depuis le début » : 24 mois (la lecture elle-même est bornée à 1 000 lignes). */
export const MOIS_MAX_DEPUIS_LE_DEBUT = 24;

/**
 * Nombre de mois, mois courant compris, depuis le mois d'arrivée (1 à 24). Date inconnue ou illisible :
 * 12. Pure : elle ne lit rien, elle sert à une lecture existante.
 */
export function moisDepuisLeDebut(
  maintenant: Date,
  debut: Date | string | null | undefined,
): number {
  const d = debut instanceof Date ? debut : debut ? new Date(debut) : null;
  if (d === null || Number.isNaN(d.getTime())) return 12;
  const a = decouperCle(moisParis(maintenant));
  const b = decouperCle(moisParis(d));
  const n = (a.annee - b.annee) * 12 + (a.mois - b.mois) + 1;
  return Math.min(MOIS_MAX_DEPUIS_LE_DEBUT, Math.max(1, n));
}

/** Une date au milieu du mois situé `n` mois avant celui de `maintenant` : la fenêtre « d'avant ». */
export function maintenantDecale(maintenant: Date, n: number): Date {
  const { annee, mois } = decouperCle(moisParis(maintenant));
  return new Date(Date.UTC(annee, mois - 1 - n, 15, 12));
}

/** Découpe une clé « AAAA-MM » (les valeurs par défaut couvrent une clé mal formée). */
function decouperCle(cle: string): { annee: number; mois: number } {
  const [annee = 0, mois = 1] = cle.split("-").map(Number);
  return { annee, mois };
}

/** Clé « AAAA-MM » du mois civil à Paris. */
export function moisParis(d: Date): string {
  const parties = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(d);
  const annee = parties.find((p) => p.type === "year")?.value ?? "";
  const mois = parties.find((p) => p.type === "month")?.value ?? "";
  return `${annee}-${mois}`;
}

/** Les `n` clés de mois de la période, du plus ancien au plus récent (dernière = mois courant). */
export function moisDeLaPeriode(maintenant: Date, n: number): string[] {
  const { annee, mois } = decouperCle(moisParis(maintenant));
  const cles: string[] = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(annee, mois - 1 - i, 15));
    cles.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return cles;
}

/** Libellé court d'un mois (« 2026-11 » → « nov. »), au 15 pour ignorer tout fuseau. */
export function libelleMois(cle: string): string {
  const { annee, mois } = decouperCle(cle);
  return new Date(Date.UTC(annee, mois - 1, 15)).toLocaleDateString("fr-FR", {
    month: "short",
  });
}

/**
 * Début de lecture en base : premier jour du plus ancien mois de la période, moins deux jours de
 * marge de fuseau. Le filtre exact se fait ensuite par clé `moisParis`.
 */
export function debutDeRequete(maintenant: Date, n: number): Date {
  const { annee, mois } = decouperCle(moisParis(maintenant));
  const premierJour = Date.UTC(annee, mois - (n - 1) - 1, 1);
  return new Date(premierJour - 2 * 86_400_000);
}

/** Libellé d'affichage d'une commission versée, d'après son type métier. */
export function libelleType(c: {
  parrainage: boolean;
  activite: string;
  palier: string | null;
}): string {
  if (c.parrainage) return "Parrainage";
  if (c.activite === "prime_challenge") return "Prime";
  if (c.palier === PALIER_JOURNEE_IA) return "Journée IA";
  if (c.palier === PALIER_CONFERENCE || c.activite === "conference") return "Conférence";
  if (libellePalierFormation(c.palier)) return "Formation";
  if (c.activite === "formation") return "Formation";
  if (c.activite === "audit") return "Audit";
  if (c.activite === "implementation") return "Mise en service";
  if (c.activite === "un_a_un") return "Accompagnement individuel";
  if (c.activite === "site_web") return "Site web";
  return "Autre";
}

export interface PresentationStat {
  id: string;
  recueAt: Date;
  statut: string;
  confirmeeAt: Date | null;
}

export interface ReservationStat {
  presentationId: string;
  valideeAt: Date | null;
}

export interface CommissionStat {
  presentationId: string | null;
  presentationApporteurId: string | null;
  parrainage: boolean;
  activite: string;
  palier: string | null;
  montantCents: number | null;
  statut: string;
  verseeAt: Date | null;
  /** Posé quand une reprise est imputée sur une autofacture (art. 4.5). */
  releveMois?: string | null;
}

export interface MoisStats {
  cle: string;
  libelle: string;
  /** NET des reprises déduites : peut être négatif. */
  verseCents: number;
  /** Reprises déduites ce mois-là, en positif. */
  reprisesCents?: number;
  declarees: number;
}

export interface StatsEspaceVue {
  periode: number;
  mois: MoisStats[];
  entonnoir: { declarees: number; validees: number; reglees: number; versees: number };
  /** Versements AVANT reprises, par type. */
  parType: { libelle: string; cents: number; nombre: number }[];
  /** NET des reprises déduites (= brut − reprises) : peut être négatif. */
  verseCentsPeriode: number;
  verseBrutCentsPeriode: number;
  /** En positif. */
  reprisesCentsPeriode: number;
  maxVerseCents: number;
  maxDeclarees: number;
  tronque: boolean;
  vide: boolean;
}

/** Un montant négatif se dit en toutes lettres (« moins … »), jamais par un tiret ni à zéro. */
export const montantSigne = (cents: number, dire: (abs: number) => string): string =>
  cents < 0 ? `moins ${dire(-cents)}` : dire(cents);

/** Le détail sous « Versé » : le brut et les reprises. Le mot « reprise » n'est jamais affiché. */
export const detailReprises = (
  brutCents: number,
  reprisesCents: number,
  dire: (abs: number) => string,
): string => `${dire(brutCents)} avant déductions, moins ${dire(reprisesCents)} déduits`;

/**
 * Une reprise est DÉDUITE quand elle est imputée sur une autofacture et soldée par son virement ou
 * sa compensation : même règle que l'export DAS2 (`lignesDas2Apporteurs`). La neutralisation
 * d'une ligne jamais versée n'en est pas une.
 */
function repriseDeduite(x: CommissionStat): boolean {
  return x.statut === "reprise" && x.activite !== "neutralisation" && Boolean(x.releveMois);
}

/**
 * Assemble la vue de statistiques de CET apporteur.
 *
 * L'entonnoir est en COHORTE : il ne porte que sur les présentations déclarées pendant la période.
 * Une commission n'existe que si le client a soldé, d'où « réglées ». Le parrainage et la prime
 * de challenge sont des gains hors entonnoir : ils comptent dans les sommes, jamais dans le
 * parcours d'une présentation.
 */
export function assemblerStats(
  apporteurId: string,
  maintenant: Date,
  periode: number,
  p: PresentationStat[],
  r: ReservationStat[],
  c: CommissionStat[],
  tronque: boolean,
): StatsEspaceVue {
  const ordre = moisDeLaPeriode(maintenant, periode);
  const cles = new Set(ordre);

  // Garde de cloisonnement (défense en profondeur, comme `espace-commissions-assemblage.ts` ; la
  // requête filtre déjà les commissions par apporteur) : une commission rattachée à la présentation
  // d'un AUTRE apporteur est jetée, SAUF la part de parrainage, qui porte par construction la
  // présentation du filleul et appartient au parrain.
  const commissions = c.filter(
    (x) => x.parrainage || x.presentationId === null || x.presentationApporteurId === apporteurId,
  );

  const verseParMois = new Map<string, number>();
  const parTypeBrut = new Map<string, { cents: number; nombre: number }>();
  const reprisesParMois = new Map<string, number>();
  let verseBrutCentsPeriode = 0;
  let reprisesCentsPeriode = 0;

  for (const x of commissions) {
    const montant = x.montantCents;
    const verseeAt = x.verseeAt;
    if (verseeAt === null || montant === null) continue;
    const cle = moisParis(verseeAt);
    if (!cles.has(cle)) continue;

    if (repriseDeduite(x)) {
      const repris = Math.abs(montant);
      reprisesCentsPeriode += repris;
      reprisesParMois.set(cle, (reprisesParMois.get(cle) ?? 0) + repris);
      continue;
    }
    if (x.statut !== "versee" || montant <= 0) continue;

    verseBrutCentsPeriode += montant;
    verseParMois.set(cle, (verseParMois.get(cle) ?? 0) + montant);

    const libelle = libelleType(x);
    const type = parTypeBrut.get(libelle) ?? { cents: 0, nombre: 0 };
    type.cents += montant;
    type.nombre += 1;
    parTypeBrut.set(libelle, type);
  }

  const parType = [...parTypeBrut.entries()]
    .map(([libelle, t]) => ({ libelle, cents: t.cents, nombre: t.nombre }))
    .sort((a, b) => b.cents - a.cents);

  const enPeriode = p.filter((x) => cles.has(moisParis(x.recueAt)));
  const declareesParMois = new Map<string, number>();
  for (const x of enPeriode) {
    const cle = moisParis(x.recueAt);
    declareesParMois.set(cle, (declareesParMois.get(cle) ?? 0) + 1);
  }

  const resa = new Map(r.map((x) => [x.presentationId, x]));

  let validees = 0;
  for (const presentation of enPeriode) {
    const reservation = resa.get(presentation.id);
    if (reservation) {
      if (reservation.valideeAt !== null) validees += 1;
    } else if (
      (presentation.statut === "confirmee" || presentation.statut === "terminee") &&
      presentation.confirmeeAt !== null
    ) {
      validees += 1;
    }
  }

  const regleesIds = new Set<string>();
  const verseesIds = new Set<string>();
  for (const x of commissions) {
    if (x.presentationId === null) continue;
    // Parrainage et prime de challenge sont hors parcours : même rattachés à une présentation,
    // ils ne la rendent ni réglée ni versée.
    if (x.parrainage || x.activite === "prime_challenge") continue;
    if (x.statut === "versee") verseesIds.add(x.presentationId);
    if (x.statut !== "annulee") regleesIds.add(x.presentationId);
  }

  const declarees = enPeriode.length;
  let reglees = enPeriode.filter((x) => regleesIds.has(x.id)).length;
  let versees = enPeriode.filter((x) => verseesIds.has(x.id)).length;

  // Garantie monotone : l'entonnoir ne remonte jamais.
  validees = Math.min(validees, declarees);
  reglees = Math.min(reglees, declarees);
  versees = Math.min(versees, reglees);

  const mois: MoisStats[] = ordre.map((cle) => ({
    cle,
    libelle: libelleMois(cle),
    verseCents: (verseParMois.get(cle) ?? 0) - (reprisesParMois.get(cle) ?? 0),
    reprisesCents: reprisesParMois.get(cle) ?? 0,
    declarees: declareesParMois.get(cle) ?? 0,
  }));

  let maxVerseCents = 0;
  let maxDeclarees = 0;
  for (const m of mois) {
    if (Math.abs(m.verseCents) > maxVerseCents) maxVerseCents = Math.abs(m.verseCents);
    if (m.declarees > maxDeclarees) maxDeclarees = m.declarees;
  }

  return {
    periode,
    mois,
    entonnoir: { declarees, validees, reglees, versees },
    parType,
    verseCentsPeriode: verseBrutCentsPeriode - reprisesCentsPeriode,
    verseBrutCentsPeriode,
    reprisesCentsPeriode,
    maxVerseCents,
    maxDeclarees,
    tronque,
    // « vide » se juge sur toute la période, pas mois par mois.
    vide: declarees === 0 && verseBrutCentsPeriode === 0 && reprisesCentsPeriode === 0,
  };
}
