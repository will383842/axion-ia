/**
 * Recalcul des pages qui listent des collaborateurs, DÈS le démarrage du serveur.
 *
 * ## Le défaut que ce module ferme
 *
 * Le build tourne sur la base factice (`stub.invalid`, ADR 0026) : `/fr/equipe` et les autres pages qui
 * listent des collaborateurs sortent pré-rendues VIDES. Le recalcul de la mise en ligne (job `warm` de
 * `deploy-coolify.yml`) ne part que plusieurs minutes après le démarrage du conteneur.
 *
 * ## Pourquoi un appel HTTP vers soi-même
 *
 * `revalidatePath` exige un contexte de requête : il ne peut pas être appelé depuis `instrumentation.ts`.
 * On appelle donc, sur la boucle locale, la route existante `POST /api/internal/revalider-equipe` (exclue
 * du proxy par son `matcher`), puis on lit `/fr/equipe` pour que la page complète soit déjà prête avant le
 * premier visiteur. Le second passage du job `warm` reste sans danger : la route ne fait qu'invalider et
 * purger, elle n'écrit rien.
 *
 * Pendant `register()` le serveur n'écoute pas encore : la tâche part en arrière-plan, avec des essais
 * bornés (`DUREE_MAX_MS` au plus) et des minuteries `unref()`. 100 % fail-soft, et le secret ne figure
 * jamais dans un journal.
 *
 * Inerte hors production, au build (`stub.invalid`), sans `REVALIDATE_SECRET`, et avec le coupe-circuit
 * `EQUIPE_RECALCUL_DEMARRAGE=false` (allumé par défaut). Le conteneur worker n'est pas concerné : il
 * n'exécute pas `instrumentation.ts`.
 */

export const PREMIER_ESSAI_MS = 1_000;
export const DUREE_MAX_MS = 2 * 60 * 1000;
export const DELAI_REQUETE_MS = 30_000;
/** Attente avant le second (et dernier) essai de lecture de la page. */
export const ATTENTE_SECOND_GET_MS = 2_000;
/** Attente entre deux essais ; le dernier palier se répète jusqu'à `DUREE_MAX_MS`. */
const ATTENTES_MS = [1_000, 2_000, 3_000, 5_000] as const;

export const CHEMIN_ROUTE_RECALCUL = "/api/internal/revalider-equipe";
export const CHEMIN_PAGE_A_PREPARER = "/fr/equipe";

const PREFIXE = "[equipe:recalcul-demarrage]";
const DEJA_LANCE = Symbol.for("axion.equipe.recalculAuDemarrage");

type Issue =
  | { sorte: "ok" }
  /** Inutile d'insister : la même requête redonnerait la même réponse. */
  | { sorte: "definitif"; motif: string }
  | { sorte: "a-reessayer"; motif: string };

function attendre(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms).unref?.();
  });
}

/**
 * Requête locale sans suivre les redirections, corps lu en entier, délai borné. Rend le statut HTTP.
 */
async function appeler(url: string, init: RequestInit, delaiMs: number): Promise<number> {
  const controle = new AbortController();
  const minuterie = setTimeout(() => controle.abort(), delaiMs);
  minuterie.unref?.();
  try {
    const reponse = await fetch(url, {
      ...init,
      redirect: "manual",
      cache: "no-store",
      signal: controle.signal,
    });
    await reponse.arrayBuffer().catch(() => undefined);
    return reponse.status;
  } finally {
    clearTimeout(minuterie);
  }
}

/**
 * Motif d'échec réseau SANS le message de l'erreur : `fetch` recopie la valeur d'un en-tête invalide
 * dans son message, ce qui écrirait le secret dans le journal.
 */
function motifReseau(err: unknown): string {
  if (!(err instanceof Error)) return "erreur inconnue";
  const code = (err.cause as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? `${err.name} ${code}` : err.name;
}

const estRedirection = (statut: number): boolean => statut >= 300 && statut < 400;

async function essayer(base: string, secret: string, delaiMs: number): Promise<Issue> {
  try {
    const statut = await appeler(
      `${base}${CHEMIN_ROUTE_RECALCUL}`,
      { method: "POST", headers: { "X-Revalidate-Secret": secret } },
      delaiMs,
    );
    if (statut === 200) return { sorte: "ok" };
    if (estRedirection(statut) || statut === 401) {
      return { sorte: "definitif", motif: `HTTP ${statut}` };
    }
    return { sorte: "a-reessayer", motif: `HTTP ${statut}` };
  } catch (err) {
    return { sorte: "a-reessayer", motif: motifReseau(err) };
  }
}

/** Lit la page pour la préparer. Un second essai, un seul, sur 5xx ou erreur réseau. */
async function preparerLaPage(base: string): Promise<void> {
  for (let essai = 1; ; essai++) {
    let motif: string;
    let passager = true;
    try {
      const statut = await appeler(`${base}${CHEMIN_PAGE_A_PREPARER}`, {}, DELAI_REQUETE_MS);
      if (statut === 200) {
        console.warn(`${PREFIXE} ${CHEMIN_PAGE_A_PREPARER} prête.`);
        return;
      }
      motif = `HTTP ${statut}`;
      passager = statut >= 500;
    } catch (err) {
      motif = motifReseau(err);
    }
    if (!passager || essai === 2) {
      console.warn(`${PREFIXE} ${CHEMIN_PAGE_A_PREPARER} non préparée : ${motif}.`);
      return;
    }
    await attendre(ATTENTE_SECOND_GET_MS);
  }
}

async function recalculer(base: string, secret: string): Promise<void> {
  const debut = Date.now();
  let motif = "aucun essai";
  await attendre(PREMIER_ESSAI_MS);
  for (let essai = 0; ; essai++) {
    const restant = DUREE_MAX_MS - (Date.now() - debut);
    if (restant <= 0) break;
    const issue = await essayer(base, secret, Math.min(DELAI_REQUETE_MS, restant));
    if (issue.sorte === "ok") {
      console.warn(`${PREFIXE} pages d'équipe invalidées (essai ${essai + 1}).`);
      await preparerLaPage(base);
      return;
    }
    motif = issue.motif;
    if (issue.sorte === "definitif") break;
    const attente = ATTENTES_MS[Math.min(essai, ATTENTES_MS.length - 1)] as number;
    if (Date.now() - debut + attente >= DUREE_MAX_MS) break;
    await attendre(attente);
  }
  console.error(
    `${PREFIXE} recalcul non fait (${motif}). Le site fonctionne ; le passage de la mise en ligne ou la régénération horaire rattrapera.`,
  );
}

/** Lance le recalcul en arrière-plan. Ne lève jamais et ne fait rien attendre à l'appelant. */
export function demarrerRecalculEquipeAuDemarrage(): void {
  if (process.env["NODE_ENV"] !== "production") return;
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return; // build (ADR 0026)
  if (process.env["EQUIPE_RECALCUL_DEMARRAGE"] === "false") return; // coupe-circuit
  const secret = process.env["REVALIDATE_SECRET"];
  if (!secret) {
    console.warn(`${PREFIXE} REVALIDATE_SECRET absent : pas de recalcul au démarrage.`);
    return;
  }
  const global = globalThis as { [DEJA_LANCE]?: boolean };
  if (global[DEJA_LANCE]) return;
  global[DEJA_LANCE] = true;

  const base = `http://127.0.0.1:${process.env["PORT"] || 3000}`;
  void recalculer(base, secret).catch((err: unknown) => {
    console.error(`${PREFIXE} échec (sans effet sur le site) : ${motifReseau(err)}.`);
  });
}
