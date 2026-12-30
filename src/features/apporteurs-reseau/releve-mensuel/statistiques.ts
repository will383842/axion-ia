/**
 * Relevé mensuel des apporteurs : statistiques et lecture des écrans de la console (lot 3e, 4b').
 *
 * LECTURE SEULE : aucune écriture, aucun e-mail. Sans `server-only` (testé en pur). Les montants
 * sont des centimes entiers. Les fonctions pures (série de 12 mois, hauteurs, anomalies) sont
 * séparées des lectures Prisma pour se tester sans base.
 */
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { bornesPeriode, debutAnnee, moisPrecedent, periodePrecedente } from "./periode";
import type { Prisma, StatutReleveMensuel } from "../../../../prisma/generated/client";

export type StatutReleveEcran = StatutReleveMensuel;
export type SourceChiffres = "releves" | "direct" | "aucune";

export interface TotauxPeriode {
  nbReleves: number;
  nbLignes: number;
  facturesHtCents: number;
  avoirsHtCents: number;
  viresTtcCents: number;
  enAttenteHtCents: number;
  cumulAnneeHtCents: number;
}

export interface PointMois {
  periode: string;
  source: SourceChiffres;
  facturesHtCents: number;
  avoirsHtCents: number;
  /** `null` : mois non préparé, le TTC viré n'est lu que sur les relevés. */
  viresTtcCents: number | null;
}

export interface CartesStatistiques {
  periode: string;
  apporteursSignes: number;
  /** `null` : période non préparée. */
  avecMouvement: number | null;
  facturesHtCents: number;
  viresTtcCents: number | null;
  enAttenteHtCents: number | null;
  cumulAnneeHtCents: number | null;
  source: SourceChiffres;
}

export interface LignePeriode {
  periode: string;
  prepares: number;
  envoyes: number;
  echecs: number;
  ecartes: number;
}

export interface VueStatistiques {
  cartes: CartesStatistiques;
  serie: PointMois[];
  periodes: LignePeriode[];
}

export interface ReleveEcran {
  id: string;
  numero: string;
  apporteurId: string;
  apporteurNom: string;
  rang: number;
  /** `pris_at` vide : la ligne n'a jamais été prise pour envoi (seule à pouvoir s'écarter / se rétablir). */
  jamaisPris?: boolean;
  statut: StatutReleveEcran;
  nbLignes: number;
  facturesHtCents: number;
  avoirsHtCents: number;
  /** TVA et TTC NETS du mois, LUS dans `contenu.totaux` (jamais recalculés) ; `null` si illisibles. */
  tvaCents: number | null;
  ttcCents: number | null;
  viresTtcCents: number;
  enAttenteHtCents: number;
  cumulAnneeHtCents: number;
  empreinteCourte: string;
  pdfDisponible: boolean;
  emailPresent: boolean;
  erreur: string | null;
  motifEcart: string | null;
  envoyeAt: Date | null;
  /** Statut de l'`EmailLog` du `jobId` (remise réelle) ; `null` : pas de journal (pas encore, ou jamais envoyé). */
  statutEmail?: string | null;
}

/** Remise échouée lue dans le journal d'e-mails : un relevé « envoyé » que l'apporteur n'a pas reçu. */
export const STATUTS_EMAIL_ECHOUES: readonly string[] = ["failed", "bounced", "cancelled"];
export const remiseEchouee = (r: { statut: string; statutEmail?: string | null }): boolean =>
  r.statut === "envoye" && !!r.statutEmail && STATUTS_EMAIL_ECHOUES.includes(r.statutEmail);

export interface AnomalieEcran {
  code: "completude" | "email_absent" | "pdf_absent" | "donnees_modifiees" | "echec_envoi";
  detail: string;
}

/** Titre du bandeau : un relevé pas encore préparé est un reste à faire, pas une anomalie. */
export function titreAnomalies(anomalies: readonly AnomalieEcran[]): string {
  const aPreparer = anomalies.filter((a) => a.code === "completude").length;
  const aCorriger = anomalies.length - aPreparer;
  const morceaux = [
    ...(aPreparer ? [`${aPreparer} à préparer`] : []),
    ...(aCorriger ? [`${aCorriger} anomalie(s) à corriger`] : []),
  ];
  return `${morceaux.join(" et ")} avant tout envoi`;
}

/** Apporteur attendu dans la période (cibles de la préparation : signés avant la coupure + Q4 b). */
export interface CibleReleve {
  apporteurId: string;
  nom: string;
}

/** Plafond de lecture d'une période : au-delà, on REFUSE (erreur nommée) au lieu de tronquer en silence (IMP-20b). */
export const PLAFOND_LECTURE_PERIODE = 20000;
const LOT_RELEVES = 500;

function exigerSousPlafond(lues: number, quoi: string): void {
  if (lues > PLAFOND_LECTURE_PERIODE) {
    throw new RangeError(
      `Plafond de lecture dépassé (${quoi}, plus de ${PLAFOND_LECTURE_PERIODE} lignes) : la période ne peut pas être lue entière.`,
    );
  }
}

export interface VuePeriode {
  cibles: CibleReleve[];
  releves: ReleveEcran[];
}

export interface ReleveDeFiche {
  id: string;
  numero: string;
  periode: string;
  rang: number;
  statut: StatutReleveEcran;
  envoyeAt: Date | null;
  empreinteCourte: string;
  pdfDisponible: boolean;
  /** Statut de l'`EmailLog` du `jobId` du relevé ; `null` : pas (encore) de ligne de journal. */
  statutEmail: string | null;
  erreur: string | null;
}

export const PREFIXE_ERREUR_DONNEES_MODIFIEES = "données du mois modifiées";

// ── Fonctions pures ──────────────────────────────────────────────────────────────────────────

/** TVA et TTC lus tels quels dans le contenu figé ; entiers, sinon `null` (jamais 0). Aucun calcul. */
export function totauxTvaDeContenu(contenu: unknown): {
  tvaCents: number | null;
  ttcCents: number | null;
} {
  const t = (contenu as { totaux?: { tvaCents?: unknown; ttcCents?: unknown } } | null)?.totaux;
  const lire = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);
  return { tvaCents: lire(t?.tvaCents), ttcCents: lire(t?.ttcCents) };
}

/** Les 12 mois finissant à `derniere` (comprise), le plus ancien d'abord. */
export function periodesDouzeMois(derniere: string): string[] {
  const liste: string[] = [derniere];
  for (let i = 1; i < 12; i++) liste.unshift(periodePrecedente(liste[0]!));
  return liste;
}

/** Mois préparé : colonnes dénormalisées ; sinon calcul direct ; sinon « aucune ». */
export function construireSerie(
  periodes: readonly string[],
  deReleves: ReadonlyMap<string, TotauxPeriode>,
  direct: ReadonlyMap<string, { facturesHtCents: number; avoirsHtCents: number }>,
): PointMois[] {
  return periodes.map((periode) => {
    const r = deReleves.get(periode);
    if (r) {
      return {
        periode,
        source: "releves",
        facturesHtCents: r.facturesHtCents,
        avoirsHtCents: r.avoirsHtCents,
        viresTtcCents: r.viresTtcCents,
      };
    }
    const dd = direct.get(periode);
    if (dd) {
      return {
        periode,
        source: "direct",
        facturesHtCents: dd.facturesHtCents,
        avoirsHtCents: dd.avoirsHtCents,
        viresTtcCents: null,
      };
    }
    return { periode, source: "aucune", facturesHtCents: 0, avoirsHtCents: 0, viresTtcCents: null };
  });
}

/** Hauteur de barre en % de la plus grande valeur (0 si tout est nul). */
export function hauteursEnPourcent(valeurs: readonly number[]): number[] {
  const max = Math.max(0, ...valeurs);
  return valeurs.map((v) => (max === 0 ? 0 : Math.round((v / max) * 100)));
}

/** Anomalies BLOQUANTES de la vérification avant envoi (complétude, e-mail, PDF, données, échec). */
export function anomaliesDePeriode(e: {
  cibles: readonly CibleReleve[];
  releves: readonly ReleveEcran[];
}): AnomalieEcran[] {
  const anomalies: AnomalieEcran[] = [];
  // Complétude par ENSEMBLES d'apporteurId (jamais par comptage : un résilié préparé ne doit pas
  // masquer un signé manquant) : une anomalie par apporteur cible sans relevé d'origine (rang 0).
  const avecReleve = new Set(e.releves.filter((r) => r.rang === 0).map((r) => r.apporteurId));
  for (const c of e.cibles) {
    if (!avecReleve.has(c.apporteurId)) {
      anomalies.push({
        code: "completude",
        detail: `${c.nom} : aucun relevé préparé pour la période.`,
      });
    }
  }
  for (const r of e.releves) {
    if (r.statut === "ecarte") continue;
    if (!r.emailPresent) {
      anomalies.push({ code: "email_absent", detail: `${r.numero} : aucune adresse e-mail.` });
    }
    if (!r.pdfDisponible) {
      anomalies.push({ code: "pdf_absent", detail: `${r.numero} : PDF non stocké.` });
    }
    if (remiseEchouee(r)) {
      anomalies.push({
        code: "echec_envoi",
        detail: `${r.numero} : e-mail non remis (${r.statutEmail}).`,
      });
    }
    if (r.erreur?.startsWith(PREFIXE_ERREUR_DONNEES_MODIFIEES)) {
      anomalies.push({ code: "donnees_modifiees", detail: `${r.numero} : ${r.erreur}.` });
    } else if (r.statut === "echec") {
      anomalies.push({
        code: "echec_envoi",
        detail: `${r.numero} : échec de l'envoi${r.erreur ? ` (${r.erreur})` : ""}.`,
      });
    }
  }
  return anomalies;
}

// ── Lectures Prisma (lecture seule) ──────────────────────────────────────────────────────────

const ZERO = { nbReleves: 0, nbLignes: 0 } as const;

export async function lireVueStatistiques(maintenant: Date = new Date()): Promise<VueStatistiques> {
  const derniere = moisPrecedent(maintenant);
  const periodes = periodesDouzeMois(derniere);

  const [sommes, parStatut, signes] = await Promise.all([
    prisma.releveMensuelApporteur.groupBy({
      by: ["periode"],
      where: { periode: { in: periodes }, rang: 0, statut: { not: "ecarte" } },
      _count: { _all: true },
      _sum: {
        nbLignes: true,
        facturesHtCents: true,
        avoirsHtCents: true,
        viresTtcCents: true,
        enAttenteHtCents: true,
        cumulAnneeHtCents: true,
      },
    }),
    prisma.releveMensuelApporteur.groupBy({
      by: ["periode", "statut"],
      where: { rang: 0 },
      _count: { _all: true },
      orderBy: { periode: "desc" },
    }),
    prisma.apporteurReseau.count({ where: { statut: "signe" } }),
  ]);

  const deReleves = new Map<string, TotauxPeriode>();
  for (const s of sommes) {
    deReleves.set(s.periode, {
      ...ZERO,
      nbReleves: s._count._all,
      nbLignes: s._sum.nbLignes ?? 0,
      facturesHtCents: s._sum.facturesHtCents ?? 0,
      avoirsHtCents: s._sum.avoirsHtCents ?? 0,
      viresTtcCents: s._sum.viresTtcCents ?? 0,
      enAttenteHtCents: s._sum.enAttenteHtCents ?? 0,
      cumulAnneeHtCents: s._sum.cumulAnneeHtCents ?? 0,
    });
  }

  // Mois non préparés : calcul direct, INDICATIF (date d'émission de l'autofacture, HT).
  const direct = new Map<string, { facturesHtCents: number; avoirsHtCents: number }>();
  await Promise.all(
    periodes
      .filter((p) => !deReleves.has(p))
      .map(async (p) => {
        const { debut, coupure } = bornesPeriode(p);
        const [facturesHtCents, avoirsHtCents] = await Promise.all([
          sommeFacturesHtCents({ gte: debut, lt: coupure }),
          sommeAvoirsHtCents({ gte: debut, lt: coupure }),
        ]);
        if (facturesHtCents > 0 || avoirsHtCents > 0) {
          direct.set(p, { facturesHtCents, avoirsHtCents });
        }
      }),
  );

  const serie = construireSerie(periodes, deReleves, direct);
  // Cumul de l'année : lu en base, jamais sur les seuls relevés du dernier mois (un apporteur sans
  // relevé ce mois-là, résilié par exemple, garde ses factures de l'année).
  const cumulAnneeHtCents = deReleves.has(derniere) ? await lireCumulAnneeHtCents(derniere) : null;
  const point = serie[serie.length - 1]!;
  const totaux = deReleves.get(derniere);
  const avecMouvement = totaux
    ? await prisma.releveMensuelApporteur.count({
        where: { periode: derniere, rang: 0, statut: { not: "ecarte" }, nbLignes: { gt: 0 } },
      })
    : null;

  const parPeriode = new Map<string, LignePeriode>();
  for (const l of parStatut) {
    const ligne = parPeriode.get(l.periode) ?? {
      periode: l.periode,
      prepares: 0,
      envoyes: 0,
      echecs: 0,
      ecartes: 0,
    };
    const n = l._count._all;
    if (l.statut === "envoye") ligne.envoyes += n;
    else if (l.statut === "echec") ligne.echecs += n;
    else if (l.statut === "ecarte") ligne.ecartes += n;
    else ligne.prepares += n;
    parPeriode.set(l.periode, ligne);
  }

  return {
    cartes: {
      periode: derniere,
      apporteursSignes: signes,
      avecMouvement,
      facturesHtCents: point.facturesHtCents,
      viresTtcCents: point.viresTtcCents,
      enAttenteHtCents: totaux ? totaux.enAttenteHtCents : null,
      cumulAnneeHtCents,
      source: point.source,
    },
    serie,
    periodes: [...parPeriode.values()].sort((a, b) => b.periode.localeCompare(a.periode)),
  };
}

/**
 * HT (valeur positive) des avoirs émis dans les bornes. Une pièce sans total figé (rattrapage) vaut
 * la somme des valeurs absolues de ses commissions, comme `totauxPiece` de `calcul.ts`.
 */
async function sommeAvoirsHtCents(bornes: { gte: Date; lt: Date }): Promise<number> {
  const pieces = await prisma.pieceAutofactureApporteur.findMany({
    where: { genre: "avoir", emiseAt: bornes },
    select: { numero: true, totalHtCents: true },
    take: PLAFOND_LECTURE_PERIODE + 1,
  });
  exigerSousPlafond(pieces.length, "avoirs");
  const sansTotal = pieces.filter((p) => p.totalHtCents === null).map((p) => p.numero);
  const lignes = sansTotal.length
    ? await prisma.commissionApporteur.findMany({
        where: { avoirNumero: { in: sansTotal }, statut: { not: "annulee" } },
        select: { montantCents: true },
        take: PLAFOND_LECTURE_PERIODE + 1,
      })
    : [];
  exigerSousPlafond(lignes.length, "lignes des avoirs sans total");
  return (
    pieces.reduce((s, p) => s + Math.abs(p.totalHtCents ?? 0), 0) +
    lignes.reduce((s, l) => s + Math.abs(l.montantCents ?? 0), 0)
  );
}

/** HT des factures émises dans les bornes, tous apporteurs. */
async function sommeFacturesHtCents(bornes: { gte: Date; lt: Date }): Promise<number> {
  const f = await prisma.commissionApporteur.aggregate({
    _sum: { montantCents: true },
    where: {
      autofactureNumero: { not: null },
      avoirNumero: null,
      statut: { not: "annulee" },
      // `majAt` : les plus anciennes autofactures n'ont pas de date d'émission.
      OR: [{ autofactureEmiseAt: bornes }, { autofactureEmiseAt: null, majAt: bornes }],
    },
  });
  return f._sum.montantCents ?? 0;
}

/** Factures moins avoirs, HT, tous apporteurs, du 1er janvier de l'année à la coupure du mois. */
async function lireCumulAnneeHtCents(periode: string): Promise<number> {
  const { coupure } = bornesPeriode(periode);
  const bornes = { gte: debutAnnee(periode), lt: coupure };
  const [facturesHtCents, avoirsHtCents] = await Promise.all([
    sommeFacturesHtCents(bornes),
    sommeAvoirsHtCents(bornes),
  ]);
  return facturesHtCents - avoirsHtCents;
}

/**
 * Règle Q4 b À LA COUPURE, UNE SEULE définition (mêmes bornes que `report()` de `calcul.ts`),
 * réutilisable par la préparation : filtre `where` sur les commissions d'un apporteur non signé
 * qui a eu un mouvement dans `[debut, coupure[` ou de l'argent en jeu à la coupure.
 *  - autofacture émise AVANT la coupure et non versée avant la coupure ;
 *  - attente posée AVANT la coupure, sans autofacture émise avant la coupure ;
 *  - mouvements du mois : autofacture émise ou versée dans `[debut, coupure[`.
 * Les avoirs du mois (date lue sur la pièce) s'ajoutent côté apporteur (`id in`).
 */
export function conditionsCommissionQ4b(
  debut: Date,
  coupure: Date,
): Prisma.CommissionApporteurWhereInput {
  return {
    statut: { not: "annulee" },
    OR: [
      {
        autofactureNumero: { not: null },
        avoirNumero: null,
        // Date d'émission = `autofactureEmiseAt ?? majAt` (comme `emission()` de calcul.ts :
        // les plus anciennes n'ont pas de date d'émission).
        AND: [
          {
            OR: [
              { autofactureEmiseAt: { lt: coupure } },
              { autofactureEmiseAt: null, majAt: { lt: coupure } },
            ],
          },
          { OR: [{ verseeAt: null }, { verseeAt: { gte: coupure } }] },
        ],
      },
      {
        autofactureAttenteDepuis: { lt: coupure },
        OR: [{ autofactureEmiseAt: null }, { autofactureEmiseAt: { gte: coupure } }],
      },
      {
        autofactureNumero: { not: null },
        avoirNumero: null,
        autofactureEmiseAt: { gte: debut, lt: coupure },
      },
      {
        autofactureNumero: { not: null },
        avoirNumero: null,
        verseeAt: { gte: debut, lt: coupure },
      },
    ],
  };
}

/** Cible Q4 b (résilié ou retiré) : filtre apporteur, avoirs du mois compris. */
export function whereApporteurQ4b(
  debut: Date,
  coupure: Date,
  apporteursAvecAvoir: string[],
): Prisma.ApporteurReseauWhereInput {
  return {
    statut: { not: "signe" },
    OR: [
      { commissions: { some: conditionsCommissionQ4b(debut, coupure) } },
      ...(apporteursAvecAvoir.length ? [{ id: { in: apporteursAvecAvoir } }] : []),
    ],
  };
}

/**
 * Cibles de la période (même définition que la préparation) : les apporteurs `signe` dont le
 * contrat est contresigné AVANT la coupure (un signé après n'est pas attendu), plus, Q4 b, les
 * résiliés ou retirés avec mouvement dans le mois ou argent en jeu À LA COUPURE
 * (`whereApporteurQ4b`).
 */
export async function lireCiblesPeriode(
  periode: string,
  voitIdentite: boolean,
): Promise<CibleReleve[]> {
  const { debut, coupure } = bornesPeriode(periode);
  const select = { id: true, prenom: true, nom: true, denomination: true } as const;
  const pieces = await prisma.pieceAutofactureApporteur.findMany({
    where: { genre: "avoir", emiseAt: { gte: debut, lt: coupure } },
    select: { numero: true, apporteurId: true },
    take: PLAFOND_LECTURE_PERIODE + 1,
  });
  exigerSousPlafond(pieces.length, "avoirs de la période");
  // Comme `avoirs()` de calcul.ts : seule une pièce portée par une commission non annulée compte.
  const reprises = pieces.length
    ? await prisma.commissionApporteur.findMany({
        where: { avoirNumero: { in: pieces.map((p) => p.numero) }, statut: { not: "annulee" } },
        select: { avoirNumero: true },
        take: PLAFOND_LECTURE_PERIODE + 1,
      })
    : [];
  exigerSousPlafond(reprises.length, "commissions reprises de la période");
  const numerosRepris = new Set(reprises.map((c) => c.avoirNumero));
  const avoirs = pieces.filter((p) => numerosRepris.has(p.numero));
  const [signes, avecArgent] = await Promise.all([
    prisma.apporteurReseau.findMany({
      where: {
        statut: "signe",
        OR: [{ signeParSocieteAt: null }, { signeParSocieteAt: { lt: coupure } }],
      },
      select,
      take: PLAFOND_LECTURE_PERIODE + 1,
    }),
    prisma.apporteurReseau.findMany({
      where: whereApporteurQ4b(debut, coupure, [...new Set(avoirs.map((p) => p.apporteurId))]),
      select,
      take: PLAFOND_LECTURE_PERIODE + 1,
    }),
  ]);
  exigerSousPlafond(signes.length, "apporteurs signés");
  exigerSousPlafond(avecArgent.length, "apporteurs avec argent en jeu");
  const vus = new Map<string, CibleReleve>();
  for (const a of [...signes, ...avecArgent]) {
    if (vus.has(a.id)) continue;
    vus.set(a.id, {
      apporteurId: a.id,
      nom: voitIdentite
        ? a.denomination ||
          `${decryptPii(a.prenom) ?? ""} ${decryptPii(a.nom) ?? ""}`.trim() ||
          "Apporteur"
        : "Apporteur (identité masquée)",
    });
  }
  return [...vus.values()];
}

export async function lireVuePeriode(periode: string, voitIdentite: boolean): Promise<VuePeriode> {
  const [lignes, cibles] = await Promise.all([
    (async () => {
      // Par lots (curseur sur l'id) : plus de plafond de 1 000 muet. Au-delà du plafond, on refuse.
      const tous = [];
      let curseur: string | undefined;
      for (;;) {
        const lot = await prisma.releveMensuelApporteur.findMany({
          where: { periode },
          orderBy: [{ numero: "asc" }, { id: "asc" }],
          take: LOT_RELEVES,
          ...(curseur ? { cursor: { id: curseur }, skip: 1 } : {}),
          select: {
            id: true,
            numero: true,
            apporteurId: true,
            rang: true,
            statut: true,
            nbLignes: true,
            facturesHtCents: true,
            avoirsHtCents: true,
            contenu: true,
            viresTtcCents: true,
            enAttenteHtCents: true,
            cumulAnneeHtCents: true,
            empreinteSha256: true,
            pdfR2Key: true,
            erreur: true,
            motifEcart: true,
            envoyeAt: true,
            emailJobId: true,
            prisAt: true,
            apporteur: { select: { prenom: true, nom: true, denomination: true, email: true } },
          },
        });
        tous.push(...lot);
        exigerSousPlafond(tous.length, "relevés de la période");
        const dernier = lot[lot.length - 1];
        if (lot.length < LOT_RELEVES || !dernier) return tous;
        curseur = dernier.id;
      }
    })(),
    lireCiblesPeriode(periode, voitIdentite),
  ]);
  // Remise réelle : `EmailLog` par `jobId` (la plus récente fait foi, tri croissant).
  const jobIds = lignes.map((l) => l.emailJobId).filter((j): j is string => !!j);
  const journal = jobIds.length
    ? await prisma.emailLog.findMany({
        where: { jobId: { in: jobIds } },
        orderBy: { createdAt: "asc" },
        select: { jobId: true, status: true },
      })
    : [];
  const statutParJob = new Map<string, string>();
  for (const j of journal) if (j.jobId) statutParJob.set(j.jobId, j.status);
  return {
    cibles,
    releves: lignes.map((l) => ({
      id: l.id,
      numero: l.numero,
      apporteurId: l.apporteurId,
      apporteurNom: voitIdentite
        ? l.apporteur.denomination ||
          `${decryptPii(l.apporteur.prenom) ?? ""} ${decryptPii(l.apporteur.nom) ?? ""}`.trim() ||
          "Apporteur"
        : "Apporteur (identité masquée)",
      rang: l.rang,
      statut: l.statut,
      nbLignes: l.nbLignes,
      facturesHtCents: l.facturesHtCents,
      avoirsHtCents: l.avoirsHtCents,
      ...totauxTvaDeContenu(l.contenu),
      viresTtcCents: l.viresTtcCents,
      enAttenteHtCents: l.enAttenteHtCents,
      cumulAnneeHtCents: l.cumulAnneeHtCents,
      empreinteCourte: l.empreinteSha256.slice(0, 8),
      pdfDisponible: l.pdfR2Key !== null,
      emailPresent: !!l.apporteur.email,
      erreur: l.erreur,
      motifEcart: l.motifEcart,
      jamaisPris: l.prisAt === null,
      envoyeAt: l.envoyeAt,
      statutEmail: l.emailJobId ? (statutParJob.get(l.emailJobId) ?? null) : null,
    })),
  };
}

/** Relevés d'un apporteur pour sa fiche ; l'état de remise se lit dans `EmailLog` par `jobId`. */
export async function lireRelevesDeLApporteur(apporteurId: string): Promise<ReleveDeFiche[]> {
  const lignes = await prisma.releveMensuelApporteur.findMany({
    where: { apporteurId },
    orderBy: [{ periode: "desc" }, { rang: "desc" }],
    take: 36,
    select: {
      id: true,
      numero: true,
      periode: true,
      rang: true,
      statut: true,
      envoyeAt: true,
      empreinteSha256: true,
      pdfR2Key: true,
      emailJobId: true,
      erreur: true,
    },
  });
  const jobIds = lignes.map((l) => l.emailJobId).filter((j): j is string => !!j);
  const journal = jobIds.length
    ? await prisma.emailLog.findMany({
        where: { jobId: { in: jobIds } },
        orderBy: { createdAt: "asc" },
        select: { jobId: true, status: true },
      })
    : [];
  // Plusieurs lignes possibles par jobId : la plus récente fait foi (tri croissant, la dernière gagne).
  const statutParJob = new Map<string, string>();
  for (const j of journal) if (j.jobId) statutParJob.set(j.jobId, j.status);
  return lignes.map((l) => ({
    id: l.id,
    numero: l.numero,
    periode: l.periode,
    rang: l.rang,
    statut: l.statut,
    envoyeAt: l.envoyeAt,
    empreinteCourte: l.empreinteSha256.slice(0, 8),
    pdfDisponible: l.pdfR2Key !== null,
    statutEmail: l.emailJobId ? (statutParJob.get(l.emailJobId) ?? null) : null,
    erreur: l.erreur,
  }));
}
