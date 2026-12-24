/**
 * P-bing-6, fin : après une demande d'exploration (`FetchUrl`), constater à J+7, J+14 et J+28 si
 * l'adresse est connue et affichée par Bing, face à un témoin (adresses inconnues le même jour, non
 * demandées, tirage stable). Même interrupteur que le médecin (`BING_MEDECIN_ENABLED`).
 *
 * « Affichée » : relevé hebdomadaire déjà en base (`BingPageSemaine`), aucun appel. « Connue » :
 * aucune adresse n'est relevée une à une en base, il faut donc `GetUrlInfo`, sauf pour une page déjà
 * affichée ; `APPELS_TEMOIN_PAR_JOUR` au plus. Une mesure absente reste absente, jamais 0.
 *
 * Rangé dans `ContentGenConfig` et non dans `SeoModification` : une demande à Bing ne modifie aucune
 * page et ne s'annule pas, alors que les lecteurs de cette table (IndexNow, décisions à annuler)
 * prennent toute ligne « appliquée » pour une modification.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

export const CLE_TEMOIN_BING = "seo:bing-temoin";
export const ECHEANCES = [7, 14, 28] as const;
/** Fin (exclue) de la fenêtre de constat de chaque échéance : passé ce jour, non mesuré. */
const FIN_FENETRE: Record<(typeof ECHEANCES)[number], number> = { 7: 14, 14: 28, 28: 35 };
/** Un témoin n'est pas demandé avant la fin du dernier constat. */
export const RESERVE_TEMOIN_JOURS = 35;
export const APPELS_TEMOIN_PAR_JOUR = 40;
const CONSERVATION_JOURS = 120;
const ECHECS_MAX = 3;
const MS_JOUR = 86_400_000;

export type GroupeBing = "demandee" | "temoin";

interface Releve {
  connue: boolean;
  affichee: boolean | null;
}

interface Suivi {
  url: string;
  groupe: GroupeBing;
  jour: string;
  releves: Record<string, Releve>;
}

export interface DepsTemoin {
  readonly prisma: Pick<PrismaClient, "contentGenConfig" | "bingPageSemaine">;
  readonly infoUrl: (url: string) => Promise<{ readonly explored: boolean } | null>;
}

/** Appels déjà faits ce jour : le plafond tient même si le relevé est rejoué. */
function appelsDuJour(brut: unknown, jour: string): number {
  const a = (brut as { appels?: { jour?: string; nombre?: number } } | null | undefined)?.appels;
  return a?.jour === jour ? (a.nombre ?? 0) : 0;
}

function lireSuivis(brut: unknown): Suivi[] {
  const v = (brut as { suivis?: unknown } | null | undefined)?.suivis;
  return Array.isArray(v) ? (v as Suivi[]) : [];
}

const enDate = (jour: string) => new Date(`${jour}T00:00:00Z`);
const age = (s: Suivi, jour: string) =>
  Math.round((enDate(jour).getTime() - enDate(s.jour).getTime()) / MS_JOUR);

function chemin(url: string): string {
  try {
    return new URL(url).pathname.slice(0, 500);
  } catch {
    return url.slice(0, 500);
  }
}

/** Inscrit les demandes parties ce jour et leurs témoins, puis fait les constats échus. */
export async function suivreDemandesBing(
  deps: DepsTemoin,
  jour: string,
  nouveaux: ReadonlyArray<{ readonly url: string; readonly groupe: GroupeBing }>,
): Promise<void> {
  const ligne = await deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_TEMOIN_BING } });
  const tous = lireSuivis(ligne?.value);
  const suivis = tous.filter((s) => age(s, jour) <= CONSERVATION_JOURS);
  let change = suivis.length !== tous.length || nouveaux.length > 0;
  // Une adresse déjà demandée n'est plus un témoin : elle fausserait la comparaison.
  const demandees = new Set(tous.filter((s) => s.groupe === "demandee").map((s) => s.url));
  for (const n of nouveaux) {
    if (n.groupe === "temoin" && demandees.has(n.url)) continue;
    suivis.push({ url: n.url, groupe: n.groupe, jour, releves: {} });
  }

  let appels = appelsDuJour(ligne?.value, jour);
  const dus = suivis.flatMap((s) => {
    const a = age(s, jour);
    const k = ECHEANCES.find((e) => a >= e && a < FIN_FENETRE[e]);
    // Déjà constaté : on ne revient que pour un affichage encore non mesuré.
    return k === undefined || (s.releves[k] && s.releves[k].affichee !== null) ? [] : [{ s, k }];
  });
  if (dus.length > 0) {
    const depuis = dus.map((d) => d.s.jour).sort()[0]!;
    const semaines = await deps.prisma.bingPageSemaine.findMany({
      where: { semaine: { gte: enDate(depuis), lte: enDate(jour) } },
      select: { page: true, semaine: true, impressions: true },
    });
    let echecs = 0;
    for (const { s, k } of dus) {
      const depuisLa = semaines.filter((l) => l.semaine >= enDate(s.jour));
      const page = chemin(s.url);
      // Sans aucune semaine relevée depuis la demande, on ne sait pas.
      const affichee =
        depuisLa.length === 0 ? null : depuisLa.some((l) => l.page === page && l.impressions > 0);
      const deja = s.releves[k];
      if (deja) {
        if (affichee === null) continue;
        s.releves[k] = { connue: deja.connue || affichee, affichee };
      } else if (affichee) {
        s.releves[k] = { connue: true, affichee };
      } else {
        if (appels >= APPELS_TEMOIN_PAR_JOUR || echecs >= ECHECS_MAX) continue;
        appels++;
        change = true;
        const info = await deps.infoUrl(s.url);
        if (info === null) {
          echecs++;
          continue;
        }
        echecs = 0;
        s.releves[k] = { connue: info.explored, affichee };
      }
      change = true;
    }
  }
  if (!change) return;
  const value = JSON.parse(JSON.stringify({ suivis, appels: { jour, nombre: appels } })) as never;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_TEMOIN_BING },
    update: { value },
    create: {
      key: CLE_TEMOIN_BING,
      value,
      description: "Médecin Bing : demandes d'exploration et témoins, constats J+7/J+14/J+28",
    },
  });
}

export interface Compte {
  readonly oui: number;
  readonly mesurees: number;
}

export interface ResumeSuiviBing {
  readonly demandees: number;
  readonly temoins: number;
  /** `null` = pas encore mesuré. */
  readonly lignes: ReadonlyArray<{
    readonly jour: number;
    readonly groupe: GroupeBing;
    readonly connues: Compte | null;
    readonly affichees: Compte | null;
  }>;
}

function compter(valeurs: ReadonlyArray<boolean | null | undefined>): Compte | null {
  const lues = valeurs.filter((v): v is boolean => typeof v === "boolean");
  return lues.length === 0 ? null : { oui: lues.filter(Boolean).length, mesurees: lues.length };
}

export function resumerSuiviBing(brut: unknown): ResumeSuiviBing {
  const suivis = lireSuivis(brut);
  const de = (g: GroupeBing) => suivis.filter((s) => s.groupe === g);
  return {
    demandees: de("demandee").length,
    temoins: de("temoin").length,
    lignes: ECHEANCES.flatMap((jour) =>
      (["demandee", "temoin"] as const).map((groupe) => ({
        jour,
        groupe,
        connues: compter(de(groupe).map((s) => s.releves[jour]?.connue)),
        affichees: compter(de(groupe).map((s) => s.releves[jour]?.affichee)),
      })),
    ),
  };
}

/** Lecture pour l'écran « IA et Bing ». `null` = base illisible. */
export async function lireSuiviBing(prisma: {
  readonly contentGenConfig: {
    findUnique(a: { where: { key: string } }): PromiseLike<{ value: unknown } | null>;
  };
}): Promise<ResumeSuiviBing | null> {
  try {
    const l = await prisma.contentGenConfig.findUnique({ where: { key: CLE_TEMOIN_BING } });
    return resumerSuiviBing(l?.value);
  } catch {
    return null;
  }
}
