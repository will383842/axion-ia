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
import type { LectureKw } from "@/server/content-gen/seo/bing-wmt-client";
import { MOTIF_CLE_ABSENTE } from "../bing/releve";
import { buildStub } from "../interrupteur";
import { ecrireCarte, ecrireSearchVolume, lireCandidats, lireCarte, lireGsc } from "./stockage";
import {
  choisirLot,
  estPlace,
  fusionnerVolume,
  normaliserRequete,
  volumeMensuelBing,
  type CarteVolumes,
  type EntreeVolume,
} from "./volumes";

export const LOT_MAX = 150;
export const PAUSE_MS = 1200;
export const BUDGET_MS = 6 * 60_000;
export const ECRITURE_TOUS_LES = 25;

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
  try {
    for (const c of lot) {
      if (deps.horloge().getTime() - debut.getTime() > BUDGET_MS) {
        arret = "temps";
        break;
      }
      const r = await deps.lireKw(c.terme).catch(() => null);
      if (r === null) {
        arret = "echec";
        break;
      }
      if ("quota" in r) {
        arret = "quota";
        break;
      }
      const bing = volumeMensuelBing(r.lignes);
      const avant = carte[c.cle];
      carte[c.cle] = {
        v: null,
        bing,
        gsc: avant?.gsc ?? 0,
        place: avant?.place ?? false,
        pos: avant?.pos ?? null,
        le: aujourdhui,
        ex: avant?.ex ?? c.terme,
      };
      recalculer(c.cle);
      if (bing !== null) mesures++;
      traites++;
      if (traites % ECRITURE_TOUS_LES === 0) await ecrireCarte(deps.prisma, carte);
      await deps.pause(PAUSE_MS);
    }
    await ecrireCarte(deps.prisma, carte);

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
    return { issue: "saute", motif: "stockage_indisponible" };
  }

  const restants = choisirLot(lus.candidats, carte, debut, Number.MAX_SAFE_INTEGER).length;
  return { issue: "fait", mesures, restants, arret };
}
