/**
 * Battement de cœur par tâche SEO (V2-2). ÉTEINT PAR DÉFAUT : sans `SEO_BATTEMENT_ENABLED="true"`
 * EXACT (lu dans le worker, à l'exécution), aucun passage n'est écrit et la tâche `battement` saute
 * avant toute lecture. Aucune migration : un hash Redis `seo:passages` (tâche → ISO du dernier passage).
 *
 * Alerte Telegram (salon technique, `MONITORING_ALERT`), une par tâche et par jour (clé de dédup).
 * Des noms de tâche et des durées seulement : aucune URL, aucune donnée.
 */
import {
  cadencesAllumees,
  CHAMP_DEPUIS,
  champPremiereVue,
  CLE_PASSAGES,
  messageBattement,
  tachesEnRetard,
} from "./cadences";

export * from "./cadences";

export function battementActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_BATTEMENT_ENABLED"] === "true";
}

export interface RedisBattement {
  hset: (key: string, field: string, value: string) => Promise<unknown>;
  hsetnx: (key: string, field: string, value: string) => Promise<unknown>;
  hgetall: (key: string) => Promise<Record<string, string> | null>;
}

/** Écrit le passage d'une tâche. Jamais bloquant : une panne Redis ne fait pas échouer le job. */
export async function enregistrerPassage(
  redis: Pick<RedisBattement, "hset">,
  tache: string,
  maintenant: Date = new Date(),
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<void> {
  if (!battementActif(env)) return;
  try {
    await redis.hset(CLE_PASSAGES, tache, maintenant.toISOString());
  } catch {
    /* le battement ne doit jamais faire échouer une tâche */
  }
}

export type IssueBattement =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly enRetard: number; readonly envoyees: number };

export interface DepsBattement {
  readonly redis: RedisBattement;
  /** Envoie l'alerte ; rend true si un canal a confirmé. */
  readonly alerter: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export async function tacheBattement(deps: DepsBattement): Promise<IssueBattement> {
  if (!battementActif(deps.env)) return { issue: "saute", motif: "battement_eteint" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const { redis } = deps;
  // Début de l'observation : posé une seule fois (une tâche n'est jugée qu'après 2 cadences de suivi).
  await redis.hsetnx(CLE_PASSAGES, CHAMP_DEPUIS, maintenant.toISOString());
  const tout = (await redis.hgetall(CLE_PASSAGES)) ?? {};
  const depuis = tout[CHAMP_DEPUIS] ?? null;
  const passages: Record<string, string> = {};
  for (const [k, v] of Object.entries(tout)) if (!k.startsWith(CHAMP_DEPUIS)) passages[k] = v;

  const cadences = cadencesAllumees(deps.env);
  const premieresVues: Record<string, string> = {};
  for (const tache of Object.keys(cadences)) {
    if (passages[tache]) continue;
    const champ = champPremiereVue(tache);
    if (!tout[champ]) await redis.hsetnx(CLE_PASSAGES, champ, maintenant.toISOString());
    premieresVues[tache] = tout[champ] ?? maintenant.toISOString();
  }

  const retard = tachesEnRetard(maintenant, passages, depuis, cadences, premieresVues);
  const jour = maintenant.toISOString().slice(0, 10);
  let envoyees = 0;
  for (const r of retard) {
    const m = messageBattement(r);
    if (await deps.alerter({ ...m, cle: `seo-battement:${r.tache}:${jour}` })) envoyees += 1;
  }
  return { issue: "fait", enRetard: retard.length, envoyees };
}
