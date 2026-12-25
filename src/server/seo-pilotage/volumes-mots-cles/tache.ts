/**
 * F158 — étape « volumes » de la tâche `bing-releve` (lundi 08:37 Paris).
 *
 * ÉTEINTE PAR DÉFAUT : sans `BING_VOLUMES_ENABLED="true"` exact, rien n'est lu ni appelé. Clé Bing
 * absente ou base de build (stub) : saut, motif fixe. La clé n'apparaît jamais ici : la lecture
 * réseau est injectée et ne rend que des nombres. Quota ou échec = ARRÊT du passage ; ce qui est
 * acquis est gardé, la carte est écrite tous les 25 mots (reprise après crash).
 * Écrivain unique de la carte : un lancement manuel simultané = dernier écrivain gagne, sans gravité.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { LectureKw } from "../adaptateur/axion-server-content-gen-seo-bing-wmt-client";
import { MOTIF_CLE_ABSENTE } from "../bing/releve";
import { buildStub } from "../interrupteur";
import { ecrireCarte, ecrireSearchVolume, lireCandidats, lireCarte, lireGsc } from "./stockage";
import {
  choisirLot,
  estPlace,
  fusionnerVolume,
  JOURS_AVANT_REMESURE,
  normaliserRequete,
  volumeMensuelBing,
  type CarteVolumes,
  type EntreeVolume,
} from "./volumes";

export const LOT_MAX = 150;
export const PAUSE_MS = 1200;
export const BUDGET_MS = 6 * 60_000;
export const ECRITURE_TOUS_LES = 25;
/** Trois `null` consécutifs (hors 429) arrêtent le passage ; un seul n'arrête rien. */
export const NULLS_DE_SUITE_MAX = 3;
/** Délai avant de rejouer un terme : réponse vide, ou lecture en échec. */
export const REJOUE_VIDE_JOURS = 14;
export const REJOUE_ECHEC_JOURS = 14;

/** Date `le` telle que le terme redevient candidat après `jours` jours (la remesure se fait à 90). */
function dateRejouable(aujourdhui: string, jours: number): string {
  const t = Date.parse(`${aujourdhui}T00:00:00Z`) - (JOURS_AVANT_REMESURE - jours) * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

export type ArretVolumes = "fin" | "quota" | "echec" | "temps";

export type IssueVolumes =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly mesures: number;
      readonly restants: number;
      readonly arret: ArretVolumes;
    };

export interface DepsVolumes {
  readonly prisma: Pick<
    PrismaClient,
    "contentGenConfig" | "keyword" | "gscPageRequeteSemaine" | "gscRequete" | "$transaction"
  >;
  readonly lireKw: (q: string) => Promise<LectureKw>;
  /** `GetQueryStats` (un appel) : requêtes pour lesquelles une page du site a des impressions Bing. */
  readonly lireRequetesBing: () => Promise<ReadonlyArray<{
    readonly cle: string;
    readonly impressions: number;
  }> | null>;
  readonly pause: (ms: number) => Promise<void>;
  readonly horloge: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export function volumesActifs(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["BING_VOLUMES_ENABLED"] === "true";
}

const jourIso = (d: Date) => d.toISOString().slice(0, 10);

export async function tacheVolumesMotsCles(deps: DepsVolumes): Promise<IssueVolumes> {
  const env = deps.env ?? process.env;
  if (!volumesActifs(env)) return { issue: "saute", motif: "volumes_eteint" };
  if (!env["BING_WMT_API_KEY"]) return { issue: "saute", motif: MOTIF_CLE_ABSENTE };
  if (buildStub(env)) return { issue: "saute", motif: "stub" };

  const debut = deps.horloge();
  let carte: CarteVolumes;
  let lus: Awaited<ReturnType<typeof lireCandidats>>;
  let gsc: Awaited<ReturnType<typeof lireGsc>>;
  try {
    carte = { ...(await lireCarte(deps.prisma, true)) };
    lus = await lireCandidats(deps.prisma);
    gsc = await lireGsc(deps.prisma, debut);
  } catch {
    return { issue: "saute", motif: "stockage_indisponible" };
  }
  const bingLignes = await deps.lireRequetesBing().catch(() => null);
  const placesBing = new Set<string>();
  for (const l of bingLignes ?? []) {
    if (l.impressions >= 1) {
      const c = normaliserRequete(l.cle);
      if (c) placesBing.add(c);
    }
  }

  const terme = new Map(lus.candidats.map((c) => [c.cle, c.terme]));
  /** Recalcule la partie locale (GSC, placé, volume) d'un mot, sans appel réseau. */
  const recalculer = (cle: string): void => {
    const g = gsc.get(cle);
    const ancien = carte[cle];
    const bing = ancien?.bing ?? null;
    const imp = g?.impressions ?? 0;
    const pos = g?.position ?? null;
    const place = estPlace({ gsc: imp, pos, placeBing: placesBing.has(cle) });
    if (!ancien && imp === 0 && !placesBing.has(cle)) return;
    const e: EntreeVolume = {
      v: fusionnerVolume({ bing, gsc: imp }),
      bing,
      gsc: imp,
      place,
      pos: pos === null ? null : Math.round(pos * 10) / 10,
      le: ancien?.le ?? "",
      ex: ancien?.ex ?? terme.get(cle) ?? cle,
    };
    carte[cle] = e;
  };
  for (const c of lus.candidats) recalculer(c.cle);

  const lot = choisirLot(lus.candidats, carte, debut, LOT_MAX);
  const aujourdhui = jourIso(debut);
  let mesures = 0;
  let traites = 0;
  let arret: ArretVolumes = "fin";
  let ecritureEnEchec = false;
  let nullsDeSuite = 0;
  try {
    for (const c of lot) {
      if (deps.horloge().getTime() - debut.getTime() > BUDGET_MS) {
        arret = "temps";
        break;
      }
      const r = await deps.lireKw(c.terme).catch(() => null);
      if (r !== null && "quota" in r) {
        arret = "quota";
        break;
      }
      const avant = carte[c.cle];
      const bing = r === null ? null : volumeMensuelBing(r.lignes);
      // `le` : mesure réussie = 90 jours ; réponse vide ou terme en échec = rejouable plus tôt,
      // et le terme sort du lot courant.
      const le =
        bing !== null
          ? aujourdhui
          : dateRejouable(aujourdhui, r === null ? REJOUE_ECHEC_JOURS : REJOUE_VIDE_JOURS);
      carte[c.cle] = {
        v: null,
        bing: bing ?? avant?.bing ?? null,
        gsc: avant?.gsc ?? 0,
        place: avant?.place ?? false,
        pos: avant?.pos ?? null,
        le: bing !== null || !avant?.le ? le : avant.le > le ? avant.le : le,
        ex: avant?.ex ?? c.terme,
      };
      recalculer(c.cle);
      traites++;
      if (r === null) {
        // Un `null` isolé n'arrête pas le passage ; trois de suite, si.
        nullsDeSuite++;
        if (nullsDeSuite >= NULLS_DE_SUITE_MAX) {
          arret = "echec";
          break;
        }
      } else {
        nullsDeSuite = 0;
        if (bing !== null) mesures++;
      }
      if (traites % ECRITURE_TOUS_LES === 0) await ecrireCarte(deps.prisma, carte);
      await deps.pause(PAUSE_MS);
    }
  } catch {
    ecritureEnEchec = true;
  } finally {
    // Les mesures déjà obtenues sont écrites même si une erreur est survenue en route.
    try {
      await ecrireCarte(deps.prisma, carte);
    } catch {
      ecritureEnEchec = true;
    }
  }
  if (ecritureEnEchec) return { issue: "saute", motif: "ecriture_impossible" };

  try {
    // Un volume repassé à `null` n'efface PAS `keywords.search_volume` (choix voulu : on garde
    // la dernière valeur connue plutôt que de perdre l'ordre).
    const aEcrire: Array<{ id: string; volume: number }> = [];
    for (const [cle, ids] of lus.idsParCle) {
      const v = carte[cle]?.v;
      if (v === null || v === undefined) continue;
      for (const id of ids) {
        if (lus.volumeActuel.get(id) !== v) aEcrire.push({ id, volume: v });
      }
    }
    await ecrireSearchVolume(deps.prisma, aEcrire);
  } catch {
    return { issue: "saute", motif: "ecriture_impossible" };
  }

  const restants = choisirLot(lus.candidats, carte, debut, Number.MAX_SAFE_INTEGER).length;
  return { issue: "fait", mesures, restants, arret };
}
