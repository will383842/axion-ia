/**
 * P-gsc-4 : compteur des appels Search Analytics et des refus 429, par tâche, sur 10 minutes
 * glissantes. ÉTEINT PAR DÉFAUT : sans `SEO_GSC_QUOTA_ENABLED="true"` exact, rien n'est compté.
 * En mémoire du processus (le worker traite une tâche à la fois) : aucun stockage.
 *
 * ⚠️ Google ne publie pas le chiffre du quota de CHARGE : on mesure le nombre de requêtes, rapporté
 * par défaut à 1 200 requêtes par minute (limite par site), réglable par `SEO_GSC_QUOTA_10MIN`.
 */
import { AsyncLocalStorage } from "node:async_hooks";

const FENETRE_MS = 10 * 60_000;
export const PLAFOND_10MIN_DEFAUT = 12_000;
export const SEUIL_ALERTE = 0.8;
export const REFUS_AVANT_REPORT = 3;

const contexte = new AsyncLocalStorage<string>();
let appels: Array<{ t: number; tache: string; refus: boolean }> = [];

const actif = (): boolean => process.env["SEO_GSC_QUOTA_ENABLED"] === "true";

function fenetre(maintenant: number): typeof appels {
  appels = appels.filter((a) => maintenant - a.t < FENETRE_MS);
  return appels;
}

export function reinitialiserQuotaGsc(): void {
  appels = [];
}

export function avecTacheGsc<T>(tache: string, fn: () => Promise<T>): Promise<T> {
  return contexte.run(tache, fn);
}

export function noterAppelGsc(statut: number, maintenant: number = Date.now()): void {
  if (!actif()) return;
  fenetre(maintenant).push({
    t: maintenant,
    tache: contexte.getStore() ?? "autre",
    refus: statut === 429,
  });
}

/** Vrai après 3 refus 429 dans les 10 minutes : les appels suivants sont reportés. */
export function appelsGscReportes(maintenant: number = Date.now()): boolean {
  return actif() && fenetre(maintenant).filter((a) => a.refus).length >= REFUS_AVANT_REPORT;
}

export interface BilanQuotaGsc {
  readonly appels: number;
  readonly refus: number;
  readonly plafond: number;
  readonly alerte: "429" | "80pct" | null;
  readonly parTache: Readonly<Record<string, number>>;
}

export function bilanQuotaGsc(maintenant: number = Date.now()): BilanQuotaGsc {
  const liste = fenetre(maintenant);
  const saisi = Number(process.env["SEO_GSC_QUOTA_10MIN"]);
  const plafond = Number.isFinite(saisi) && saisi > 0 ? saisi : PLAFOND_10MIN_DEFAUT;
  const refus = liste.filter((a) => a.refus).length;
  const parTache: Record<string, number> = {};
  for (const a of liste) parTache[a.tache] = (parTache[a.tache] ?? 0) + 1;
  const alerte =
    refus >= REFUS_AVANT_REPORT ? "429" : liste.length >= SEUIL_ALERTE * plafond ? "80pct" : null;
  return { appels: liste.length, refus, plafond, alerte, parTache };
}

export async function alerterQuotaGsc(deps: {
  readonly alerter: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
  readonly maintenant?: number;
}): Promise<void> {
  if (!actif()) return;
  const maintenant = deps.maintenant ?? Date.now();
  const b = bilanQuotaGsc(maintenant);
  if (b.alerte === null) return;
  const detailTaches = Object.entries(b.parTache)
    .map(([t, n]) => `${t} : ${n}`)
    .join(", ");
  await deps.alerter({
    titre:
      b.alerte === "429"
        ? "Search Console : refus répétés, appels reportés"
        : "Search Console : quota de 10 minutes à 80 %",
    detail: `${b.appels} requête(s) sur ${b.plafond} en 10 minutes, ${b.refus} refus 429. Par tâche : ${detailTaches}.`,
    cle: `seo-gsc-quota:${b.alerte}:${new Date(maintenant).toISOString().slice(0, 10)}`,
  });
}
