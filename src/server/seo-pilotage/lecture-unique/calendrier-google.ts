/**
 * SOURCE UNIQUE du calendrier de l'onglet « Google » (lot G12) : la courbe des clics par jour, les
 * événements qui la croisent (mises à jour de Google, changements publiés sur le site, envois de
 * ré-indexation) et les baisses expliquées.
 *
 * Lecture seule, aucun appel externe. Les clics viennent de `clics-google.ts`, les envois IndexNow de
 * `ia-bing.ts` ; les changements publiés sont lus ici (journal `SeoModification`, dates seulement).
 * Une source illisible rend `null` pour CETTE source (jamais un zéro) : la courbe reste affichée sans
 * les repères manquants et `incomplet` le dit.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CIBLES_HORS_PAGE } from "../actions/registre";
import { DERNIERE_VERIFICATION, MISES_A_JOUR_GOOGLE } from "../donnees/mises-a-jour-google";
import {
  baissePossiblementProvisoire,
  detecterBaisses,
  encadrerBaisse,
  phraseBaisse,
  phraseEncadrement,
  shaCourt,
  type MiseEnLigne,
  type BaisseDetectee,
  type EvenementVisibilite,
  type JourClics,
} from "./baisse-expliquee";
import { lireDeploiementsEntre } from "../adaptateur/axion-server-deploiement-journal";
import { lireClicsGoogleParJour } from "./clics-google";
import { lireIndexNowJours } from "./ia-bing";
import { lireIncidentsStockes, type IncidentGoogle } from "../incidents-google";

export const JOURS_COURBE = 90;
const MS_JOUR = 86_400_000;
const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const debutJour = (d: Date): number => Date.parse(`${iso(d.getTime())}T00:00:00Z`);

export interface CalendrierGoogle {
  /** Les `JOURS_COURBE` derniers jours finis (veille incluse), du plus ancien au plus récent. */
  readonly jours: ReadonlyArray<string>;
  /** Clics par jour, même longueur ; un jour non reçu vaut `NaN` (coupure de la courbe, pas un zéro). */
  readonly clics: ReadonlyArray<number>;
  readonly evenements: ReadonlyArray<EvenementVisibilite>;
  readonly baisses: ReadonlyArray<
    BaisseDetectee & { readonly phrase: string; readonly provisoire?: boolean }
  >;
  /** Jour de la dernière relecture de la liste des mises à jour de Google. */
  readonly listeVerifieeLe: string;
  /** Une source de repères (journal des changements, IndexNow) était illisible. */
  readonly incomplet: boolean;
}

export type LecteurCalendrier = Pick<
  PrismaClient,
  "gscPageJour" | "seoModification" | "generationLog"
> &
  Partial<Pick<PrismaClient, "seoDeploiement" | "contentGenConfig">>;

/** Mises à jour de Google qui touchent la période [debut, fin] (AAAA-MM-JJ). */
export function misesAJourGoogleDans(debut: string, fin: string): EvenementVisibilite[] {
  return MISES_A_JOUR_GOOGLE.filter((m) => m.debut <= fin && m.fin >= debut).map((m) => ({
    genre: "google" as const,
    debut: m.debut,
    fin: m.fin,
    libelle: m.libelle,
  }));
}

/** Un événement « site » par jour où au moins un changement a été publié. Fonction PURE. */
export function evenementsMisesEnLigne(dates: ReadonlyArray<Date>): EvenementVisibilite[] {
  const parJour = new Map<string, number>();
  for (const d of dates) {
    const j = iso(d.getTime());
    parJour.set(j, (parJour.get(j) ?? 0) + 1);
  }
  return [...parJour.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([j, n]) => ({
      genre: "site" as const,
      debut: j,
      fin: j,
      libelle: `Mise en ligne du site (${n} changement${n > 1 ? "s" : ""} publié${n > 1 ? "s" : ""})`,
    }));
}

/**
 * Un repère « Mise en ligne <sha court> (n PR) » PAR mise en ligne du journal (deux SHA le même jour
 * = deux repères). Fonction PURE.
 */
export function evenementsDeploiements(lignes: ReadonlyArray<MiseEnLigne>): EvenementVisibilite[] {
  return [...lignes]
    .sort((a, b) => a.jour.localeCompare(b.jour) || a.sha.localeCompare(b.sha))
    .map((m) => ({
      genre: "site" as const,
      debut: m.jour,
      fin: m.jour,
      libelle: `Mise en ligne ${shaCourt(m.sha)} (${m.prs.length} PR)`,
    }));
}

/** Un repère « incident Google » par incident du fil public qui touche [premier, dernier]. Fonction PURE. */
export function evenementsIncidents(
  incidents: ReadonlyArray<IncidentGoogle>,
  premier: string,
  dernier: string,
): EvenementVisibilite[] {
  return incidents.flatMap((i) => {
    const d = i.debut.slice(0, 10);
    const f = (i.fin ?? `${dernier}T00:00:00Z`).slice(0, 10);
    return d <= dernier && f >= premier
      ? [
          {
            genre: "incident" as const,
            debut: d,
            fin: f < d ? d : f,
            libelle: `Incident Google : ${i.libelle}`,
          },
        ]
      : [];
  });
}

/** Un événement « ré-indexation » par jour où un envoi IndexNow est parti. Fonction PURE. */
export function evenementsReindexation(
  jours: ReadonlyArray<string>,
  envois: ReadonlyArray<number>,
): EvenementVisibilite[] {
  const sortie: EvenementVisibilite[] = [];
  jours.forEach((j, i) => {
    const n = envois[i] ?? 0;
    if (n > 0) {
      sortie.push({
        genre: "indexation",
        debut: j,
        fin: j,
        libelle: `Ré-indexation demandée (${n} envoi${n > 1 ? "s" : ""})`,
      });
    }
  });
  return sortie;
}

/** Série complète sur la fenêtre : un jour sans ligne devient `null`. Fonction PURE. */
export function completerJours(
  jours: ReadonlyArray<string>,
  recus: ReadonlyArray<{ jour: string; clics: number }>,
): JourClics[] {
  const index = new Map(recus.map((r) => [r.jour, r.clics]));
  return jours.map((jour) => ({ jour, clics: index.get(jour) ?? null }));
}

export async function lireCalendrierGoogle(
  db: LecteurCalendrier,
  maintenant: Date,
): Promise<CalendrierGoogle> {
  const fin = debutJour(maintenant) - MS_JOUR; // la veille : un jour fini
  const debut = fin - (JOURS_COURBE - 1) * MS_JOUR;
  const jours = Array.from({ length: JOURS_COURBE }, (_, i) => iso(debut + i * MS_JOUR));

  const recus = await lireClicsGoogleParJour(db, { debut: new Date(debut), fin: new Date(fin) });
  const serie = completerJours(jours, recus);

  let incomplet = false;
  const misesEnLigne = await db.seoModification
    .findMany({
      where: {
        appliqueeLe: { gte: new Date(debut), lt: new Date(fin + MS_JOUR) },
        // Les PR ont déjà leur repère, lu dans le journal des mises en ligne (ci-dessous).
        cibleType: { notIn: [...CIBLES_HORS_PAGE] },
      },
      select: { appliqueeLe: true },
      orderBy: { appliqueeLe: "asc" },
      take: 5000,
    })
    .then((l) => l.flatMap((x) => (x.appliqueeLe ? [x.appliqueeLe] : [])))
    .catch(() => {
      incomplet = true;
      return [] as Date[];
    });
  const deploiements = await lireDeploiementsEntre(db, new Date(debut), new Date(fin + MS_JOUR));
  if (deploiements.illisible) incomplet = true;
  const misesEnLigneJournal: MiseEnLigne[] = deploiements.lignes.map((l) => ({
    sha: l.sha,
    jour: iso(l.creeLe.getTime()),
    prs: l.prs,
  }));
  const indexNow = await lireIndexNowJours(db, maintenant);
  if (indexNow === null) incomplet = true;

  const incidents = await lireIncidentsStockes(db);
  if (incidents === null) incomplet = true;

  const evenements: EvenementVisibilite[] = [
    ...evenementsIncidents(incidents ?? [], jours[0]!, jours[jours.length - 1]!),
    ...misesAJourGoogleDans(jours[0]!, jours[jours.length - 1]!),
    ...evenementsMisesEnLigne(misesEnLigne),
    ...evenementsDeploiements(misesEnLigneJournal),
    ...(indexNow ? evenementsReindexation(indexNow.jours, indexNow.envois) : []),
  ].sort((a, b) => a.debut.localeCompare(b.debut));

  return {
    jours,
    clics: serie.map((s) => (s.clics === null ? Number.NaN : s.clics)),
    evenements,
    baisses: detecterBaisses(serie, evenements).map((b) => {
      const encadrement = encadrerBaisse(misesEnLigneJournal, b.debut);
      const avecEncadrement = encadrement ? { ...b, encadrement } : b;
      return {
        ...avecEncadrement,
        phrase: encadrement
          ? `${phraseBaisse(b)} ${phraseEncadrement(encadrement)}`
          : phraseBaisse(b),
        provisoire: baissePossiblementProvisoire(b.fin, maintenant),
      };
    }),
    listeVerifieeLe: DERNIERE_VERIFICATION,
    incomplet,
  };
}
