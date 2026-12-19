/**
 * « Rappels annoncés, sans nouvelles » : les demandes `appel_v4` dont un contact est noté, dont la DERNIÈRE ligne du journal
 * annonce un rappel (`suite = rappel`) et dont la date annoncée + 5 jours ouvrés est dépassée, sans ligne postérieure et
 * sans reprise par l'équipe.
 *
 * Lecture seule : aucune écriture, aucun envoi, aucun total, aucun classement ni regroupement par apporteur.
 * Plus ancienne d'abord, nombre de lignes borné. Jours ouvrés : `jours-ouvres-demandes.ts` (calendrier des demandes), tel quel.
 * Les 24 et 31 décembre comptent en jour entier pour ce délai (ce sont des jours ouvrés du calendrier des demandes).
 * Une demande effacée à la demande de la personne, ou dont la soumission est en corbeille, n'est jamais listée.
 * Comme « À relancer » (`a-relancer.ts`) : issue « en_cours » seulement, aucune exclusion de campagne, aucune ligne
 * « opposition » au journal. Les demandes qui ressemblent à un essai sont repérées après lecture (nom et e-mail sont
 * chiffrés) : écartées avec leur nombre, ou listées avec `testProbable` si `tests` est demandé. Nom et e-mail ne sortent
 * jamais de cette fonction.
 */
import { Prisma } from "../../../../prisma/generated/client";

import { jourOuvreApresDemandes } from "@/lib/equipe/jours-ouvres-demandes";
import { prisma } from "@/lib/prisma";

import type { DbRelance } from "./a-relancer";
import { estSoumissionDeTest } from "./garde-test";

/** Nombre de jours ouvrés laissés après la date de rappel annoncée. */
export const JOURS_OUVRES_RAPPEL = 5;
/** Lignes affichées au plus. */
export const LIMITE_RAPPELS = 30;
/** Lecture large, avant le calcul des jours ouvrés (5 jours ouvrés font toujours au moins 5 jours civils). */
const LECTURE_MAX = 200;
const JOUR_MS = 86_400_000;

export interface RappelSansSuite {
  demandeId: string;
  entreprise: string;
  /** Date de rappel annoncée par l'apporteur ou l'équipe. */
  rappelAnnonceLe: Date;
  /** Ressemble à un essai (étiquette « Test ? ») : jamais caché sans le dire. */
  testProbable: boolean;
}

export interface PageRappelsSansSuite {
  lignes: RappelSansSuite[];
  /** Vrai : d'autres rappels attendent, au-delà de la limite. */
  plus: boolean;
  /** Demandes qui ressemblent à un essai, absentes de la liste (0 quand `tests` est demandé). */
  ecarteesCommeTest: number;
}

interface LigneBrute {
  demande_id: string;
  company_name: string | null;
  contact_name: string | null;
  contact_email: string | null;
  suite_at: Date;
}

const jourParis = (d: Date): string =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(d);

/** Dernier jour accordé : le 5e jour ouvré après le jour (Paris) de la date annoncée. */
export function derniereEcheanceRappel(annonce: Date): string {
  let jour = jourParis(annonce);
  for (let i = 0; i < JOURS_OUVRES_RAPPEL; i += 1) jour = jourOuvreApresDemandes(jour);
  return jour;
}

/** Vrai quand le jour (Paris) de `maintenant` est strictement après le dernier jour accordé. */
export function rappelDepasse(annonce: Date, maintenant: Date): boolean {
  return jourParis(maintenant) > derniereEcheanceRappel(annonce);
}

export async function lireRappelsSansSuite(
  maintenant: Date,
  options: { db?: DbRelance; limite?: number; tests?: boolean } = {},
): Promise<PageRappelsSansSuite> {
  const db = options.db ?? (prisma as unknown as DbRelance);
  const limite = options.limite ?? LIMITE_RAPPELS;
  const plancher = new Date(maintenant.getTime() - JOURS_OUVRES_RAPPEL * JOUR_MS);
  const brutes = await db.$queryRaw<LigneBrute[]>(Prisma.sql`
    WITH dernieres AS (
      SELECT DISTINCT ON (a.demande_id) a.demande_id, a.nature, a.suite, a.suite_at, a.controle
      FROM team_member_demande_appels a
      WHERE a.demande_id IN (
          SELECT id FROM team_member_demandes
          WHERE regime = 'appel_v4' AND appel_contact_id IS NOT NULL AND reprise_at IS NULL
        )
        AND NOT EXISTS (SELECT 1 FROM team_member_demande_appels r WHERE r.remplace_id = a.id)
      ORDER BY a.demande_id, a.declare_at DESC, a.id DESC
    )
    SELECT d.id AS demande_id, s.company_name, s.contact_name, s.contact_email, e.suite_at
    FROM dernieres e
    JOIN team_member_demandes d ON d.id = e.demande_id
    JOIN submissions s ON s.id = d.submission_id
    WHERE d.regime = 'appel_v4'
      AND d.appel_contact_id IS NOT NULL
      AND d.reprise_at IS NULL
      AND e.nature = 'contact'
      AND e.suite = 'rappel'
      AND e.controle <> 'non_retenue'
      AND e.suite_at IS NOT NULL
      AND e.suite_at <= ${plancher}
      AND d.issue = 'en_cours'
      AND d.campagne_exclue_at IS NULL
      AND d.campagne_exclue_motif IS DISTINCT FROM 'effacement'
      AND NOT EXISTS (
        SELECT 1 FROM team_member_demande_appels x
        WHERE x.demande_id = d.id AND x.suite = 'opposition'
      )
      AND s.deleted_at IS NULL
    ORDER BY e.suite_at ASC, d.id ASC
    LIMIT ${LECTURE_MAX}
  `);
  const echues = brutes.filter((l) => rappelDepasse(l.suite_at, maintenant));
  // Nom et e-mail sont chiffrés : le repérage d'un essai se fait ici, jamais en SQL.
  const estTest = (l: LigneBrute): boolean =>
    estSoumissionDeTest({ contactName: l.contact_name, contactEmail: l.contact_email });
  const gardees = options.tests ? echues : echues.filter((l) => !estTest(l));
  return {
    lignes: gardees.slice(0, limite).map((l) => ({
      demandeId: l.demande_id,
      entreprise: l.company_name?.trim() || "Entreprise non indiquée",
      rappelAnnonceLe: l.suite_at,
      testProbable: estTest(l),
    })),
    plus: gardees.length > limite,
    ecarteesCommeTest: echues.length - gardees.length,
  };
}

const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "long",
});

export const libelleRappelAnnonce = (l: RappelSansSuite): string =>
  `Rappel annoncé pour le ${FORMAT_JOUR.format(l.rappelAnnonceLe)}`;
