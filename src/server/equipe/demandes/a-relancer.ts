/**
 * Écran « À relancer » : les clients dont le DERNIER appel noté par l'équipe demande une relance plus tard.
 *
 * Lecture seule : aucune écriture, aucun envoi, aucun export, aucune statistique par apporteur.
 *
 * Qui est listé : une demande dont la dernière ligne du journal des appels (auteur `societe`, non remplacée par une
 * correction) est un essai sans réponse, ou un contact qui demande à être rappelé.
 *
 * Toujours exclus (une seule requête SQL, pas de requête par ligne) :
 *  - adresse opposée ou effacement demandé (`email_oppositions`) ; empreinte d'adresse absente = on ne sait pas = exclu ;
 *  - une ligne « opposition » dans le journal, quelle qu'en soit la suite ;
 *  - `campagne_exclue_at` posé ; toute demande dont l'issue n'est pas « en_cours » (devis, commande, sans suite, doublon,
 *    déjà cliente, issue inconnue) ;
 *  - demande reçue avant la notice d'information (date absente = on ne sait pas = tout est exclu) ;
 *  - entreprise cliente (même SIREN ou même SIRET) ou déjà suivie par un apporteur ;
 *  - demande qui ressemble à un test (repérée après lecture, car nom et e-mail sont chiffrés) : elle n'est pas cachée
 *    sans le dire. Le nombre est rendu (`ecarteesCommeTest`) et `?tests=1` les remet dans la liste, étiquette « Test ? ».
 * Deux valeurs vides ne sont jamais égales : une chaîne vide vaut « absent ». Une panne de lecture lève une erreur :
 * la page affiche « la liste n'a pas pu être lue », jamais une liste partielle.
 */
import { Prisma } from "../../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { estSoumissionDeTest } from "./garde-test";

export const TAILLE_PAGE = 20;
/** Plafond de lecture : au-delà, on demande de resserrer les filtres plutôt que de tout charger. */
export const PLAFOND_LECTURE = 2000;

/**
 * Début de l'effet de la notice d'information. Tant qu'aucune date n'est posée, aucune demande n'est jugée postérieure
 * à la notice : la liste reste vide (doute = exclu).
 */
// Notice (#4196) servie en production, vérifiée le 21/12/2026 à 03 h 52 UTC : date retenue au plus tard (doute = exclu).
export const NOTICE_INFORMATION_DEPUIS: Date | null = new Date("2026-12-21T03:52:00Z");

/** Faux tant que la date de la notice n'est pas posée : la liste est alors vide par construction, pas par absence de clients. */
export function noticeEstDatee(): boolean {
  return NOTICE_INFORMATION_DEPUIS !== null;
}

export const RAISONS = ["sans_reponse", "rappel"] as const;
export type Raison = (typeof RAISONS)[number];
export const LIBELLES_RAISON: Readonly<Record<Raison, string>> = {
  sans_reponse: "Pas de réponse à l'appel",
  rappel: "Demande à être rappelé",
};

export const ANCIENNETES = ["moins_1_mois", "1_a_3_mois", "plus_3_mois"] as const;
export type Anciennete = (typeof ANCIENNETES)[number];
export const LIBELLES_ANCIENNETE: Readonly<Record<Anciennete, string>> = {
  moins_1_mois: "Moins d'un mois",
  "1_a_3_mois": "De un à trois mois",
  plus_3_mois: "Plus de trois mois",
};

export interface FiltresRelance {
  raison?: Raison;
  ville?: string;
  metier?: string;
  anciennete?: Anciennete;
  /** Vrai (`?tests=1`) : les demandes qui ressemblent à un test sont remises dans la liste. */
  tests?: boolean;
}

export interface CarteRelance {
  demandeId: string;
  entreprise: string;
  raison: Raison;
  rappelPrevuLe: Date | null;
  dernierEchangeLe: Date;
  /** Ressemble à un test (étiquette « Test ? ») : jamais caché sans le dire. */
  testProbable: boolean;
}

export interface PageRelance {
  cartes: CarteRelance[];
  total: number;
  page: number;
  totalPages: number;
  /** Plus de candidats que le plafond : la liste est incomplète, il faut resserrer les filtres. */
  tronquee: boolean;
  /** Demandes qui ressemblent à un test, absentes de la liste (0 quand `tests` est demandé). */
  ecarteesCommeTest: number;
}

/** Ce que la lecture demande à la base : une seule méthode, pour que les tests utilisent une vraie base. */
export interface DbRelance {
  $queryRaw<T = unknown>(q: Prisma.Sql, ...rest: never[]): Promise<T>;
}

interface LigneBrute {
  demande_id: string;
  company_name: string | null;
  contact_name: string | null;
  contact_email: string | null;
  nature: string;
  suite: string | null;
  suite_at: Date | null;
  fait_at: Date;
}

const JOUR_MS = 86_400_000;

function ou(conditions: Prisma.Sql[]): Prisma.Sql {
  return conditions.length === 0 ? Prisma.sql`TRUE` : Prisma.join(conditions, " AND ");
}

export function lireFiltres(brut: Record<string, string | string[] | undefined>): FiltresRelance {
  const un = (v: string | string[] | undefined): string => (typeof v === "string" ? v.trim() : "");
  const raison = un(brut["raison"]);
  const anciennete = un(brut["anciennete"]);
  const ville = un(brut["ville"]).slice(0, 80);
  const metier = un(brut["metier"]).slice(0, 80);
  return {
    ...((RAISONS as readonly string[]).includes(raison) ? { raison: raison as Raison } : {}),
    ...((ANCIENNETES as readonly string[]).includes(anciennete)
      ? { anciennete: anciennete as Anciennete }
      : {}),
    ...(ville ? { ville } : {}),
    ...(metier ? { metier } : {}),
    ...(un(brut["tests"]) === "1" ? { tests: true } : {}),
  };
}

export function lirePage(brut: string | string[] | undefined): number {
  const n = typeof brut === "string" ? Number.parseInt(brut, 10) : 1;
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}

function conditionsFiltres(f: FiltresRelance, maintenant: Date): Prisma.Sql[] {
  const c: Prisma.Sql[] = [];
  if (f.raison === "sans_reponse") c.push(Prisma.sql`e.nature = 'essai'`);
  if (f.raison === "rappel") c.push(Prisma.sql`e.nature <> 'essai'`);
  if (f.ville) {
    c.push(Prisma.sql`position(lower(${f.ville}) in lower(coalesce(s.details->>'ville', ''))) > 0`);
  }
  if (f.metier) {
    c.push(Prisma.sql`position(lower(${f.metier}) in lower(coalesce(s.sector, ''))) > 0`);
  }
  if (f.anciennete) {
    const il30 = new Date(maintenant.getTime() - 30 * JOUR_MS);
    const il90 = new Date(maintenant.getTime() - 90 * JOUR_MS);
    if (f.anciennete === "moins_1_mois") c.push(Prisma.sql`e.fait_at > ${il30}`);
    if (f.anciennete === "1_a_3_mois") {
      c.push(Prisma.sql`e.fait_at <= ${il30} AND e.fait_at > ${il90}`);
    }
    if (f.anciennete === "plus_3_mois") c.push(Prisma.sql`e.fait_at <= ${il90}`);
  }
  return c;
}

/** Les candidats, déjà débarrassés de toutes les exclusions lisibles en SQL, triés par échéance. */
async function lireCandidats(
  db: DbRelance,
  f: FiltresRelance,
  maintenant: Date,
  noticeDepuis: Date | null,
): Promise<LigneBrute[]> {
  const notice = noticeDepuis ? Prisma.sql`s.submitted_at >= ${noticeDepuis}` : Prisma.sql`FALSE`;
  return db.$queryRaw<LigneBrute[]>(Prisma.sql`
    WITH effectives AS (
      SELECT DISTINCT ON (a.demande_id) a.demande_id, a.nature, a.suite, a.suite_at, a.fait_at, a.declare_at
      FROM team_member_demande_appels a
      WHERE a.auteur = 'societe'
        AND NOT EXISTS (SELECT 1 FROM team_member_demande_appels r WHERE r.remplace_id = a.id)
      ORDER BY a.demande_id, a.declare_at DESC, a.id DESC
    )
    SELECT d.id AS demande_id, s.company_name, s.contact_name, s.contact_email,
           e.nature, e.suite, e.suite_at, e.fait_at
    FROM effectives e
    JOIN team_member_demandes d ON d.id = e.demande_id
    JOIN submissions s ON s.id = d.submission_id
    WHERE (e.nature = 'essai' OR e.suite = 'rappel')
      AND d.campagne_exclue_at IS NULL
      AND d.issue = 'en_cours'
      AND ${notice}
      AND NULLIF(s.contact_email_hash, '') IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM email_oppositions o WHERE o.email_hash = s.contact_email_hash
      )
      AND NOT EXISTS (
        SELECT 1 FROM team_member_demande_appels x
        WHERE x.demande_id = d.id AND x.suite = 'opposition'
      )
      AND NOT EXISTS (
        SELECT 1 FROM clients c
        WHERE COALESCE(NULLIF(d.siren, ''), LEFT(NULLIF(d.siret, ''), 9)) IS NOT NULL
          AND COALESCE(NULLIF(c.siren, ''), LEFT(NULLIF(c.siret, ''), 9))
            = COALESCE(NULLIF(d.siren, ''), LEFT(NULLIF(d.siret, ''), 9))
      )
      AND (d.affectation IS NULL OR d.affectation = 'aucune')
      AND d.declaree_at IS NULL
      AND d.rappel_personne_at IS NULL
      AND d.appel_pris_at IS NULL
      AND (d.appel_etat IS NULL OR d.appel_etat NOT IN ('option', 'essai'))
      AND ${ou(conditionsFiltres(f, maintenant))}
    ORDER BY COALESCE(e.suite_at, e.fait_at) ASC, d.id ASC
    LIMIT ${PLAFOND_LECTURE + 1}
  `);
}

/**
 * Une page de la liste. Lève en cas de panne de lecture : l'appelant affiche un message, jamais une liste partielle.
 */
export async function lireARelancer(
  filtres: FiltresRelance,
  page: number,
  maintenant: Date,
  options: { db?: DbRelance; noticeDepuis?: Date | null } = {},
): Promise<PageRelance> {
  const db = options.db ?? (prisma as unknown as DbRelance);
  const noticeDepuis =
    options.noticeDepuis === undefined ? NOTICE_INFORMATION_DEPUIS : options.noticeDepuis;
  const brutes = await lireCandidats(db, filtres, maintenant, noticeDepuis);
  const tronquee = brutes.length > PLAFOND_LECTURE;
  const lues = tronquee ? brutes.slice(0, PLAFOND_LECTURE) : brutes;
  // Nom et e-mail sont chiffrés : le repérage d'un test se fait ici, jamais en SQL.
  const estTest = (l: LigneBrute): boolean =>
    estSoumissionDeTest({ contactName: l.contact_name, contactEmail: l.contact_email });
  const gardees = filtres.tests ? lues : lues.filter((l) => !estTest(l));
  const ecarteesCommeTest = lues.length - gardees.length;
  const total = gardees.length;
  const totalPages = Math.max(1, Math.ceil(total / TAILLE_PAGE));
  const courante = Math.min(page, totalPages);
  const cartes = gardees
    .slice((courante - 1) * TAILLE_PAGE, courante * TAILLE_PAGE)
    .map<CarteRelance>((l) => ({
      demandeId: l.demande_id,
      entreprise: l.company_name?.trim() || "Entreprise non indiquée",
      raison: l.nature === "essai" ? "sans_reponse" : "rappel",
      rappelPrevuLe: l.suite_at,
      dernierEchangeLe: l.fait_at,
      testProbable: estTest(l),
    }));
  return { cartes, total, page: courante, totalPages, tronquee, ecarteesCommeTest };
}

const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "long",
});

/** « Rappel prévu le 12 janvier », sinon « Dernier échange il y a 3 mois ». */
export function libelleEcheance(c: CarteRelance, maintenant: Date): string {
  if (c.rappelPrevuLe) return `Rappel prévu le ${FORMAT_JOUR.format(c.rappelPrevuLe)}`;
  const jours = Math.max(
    0,
    Math.floor((maintenant.getTime() - c.dernierEchangeLe.getTime()) / JOUR_MS),
  );
  if (jours < 1) return "Dernier échange aujourd'hui";
  if (jours < 14) return `Dernier échange il y a ${jours} jour${jours > 1 ? "s" : ""}`;
  if (jours < 60) return `Dernier échange il y a ${Math.floor(jours / 7)} semaines`;
  if (jours < 730) return `Dernier échange il y a ${Math.floor(jours / 30)} mois`;
  return `Dernier échange il y a ${Math.floor(jours / 365)} ans`;
}
