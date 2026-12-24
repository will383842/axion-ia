/**
 * Séries datées (P-mesure-7). Les instantanés du pilotage sont réécrits à chaque passage : ici,
 * chaque passage pose AUSSI une ligne (clé, jour) dans `seo_series_jour`. La clé ancienne reste
 * écrite par la tâche, inchangée.
 *
 * ÉTEINT PAR DÉFAUT : sans `SEO_SERIES_DATEES_ENABLED="true"` exact, rien n'est écrit.
 * On ne garde que des RÉSUMÉS chiffrés : aucun chemin de page, aucune donnée de personne.
 * Jamais bloquant : une table absente (fenêtre worker/app) ou une panne ne fait pas échouer la tâche.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { EtatCoherence } from "../coherence-plan/tache";
import type { InstantaneHote } from "../hote/tache";
import type { InstantaneImages } from "../images/tache";
import type { InstantaneSourcesSite } from "../sources-site/types";

type Env = Readonly<Record<string, string | undefined>>;

export function seriesDateesActives(env: Env = process.env): boolean {
  return env["SEO_SERIES_DATEES_ENABLED"] === "true";
}

/** UNE ligne par (clé, jour UTC) : un second passage le même jour remplace la valeur. */
export async function enregistrerPoint(
  prisma: object,
  cle: "sources-site" | "hote" | "images" | "coherence-plan" | "tendances-indexation",
  valeur: unknown,
  maintenant: Date = new Date(),
  env: Env = process.env,
): Promise<void> {
  if (!seriesDateesActives(env)) return;
  try {
    const table = (prisma as Partial<Pick<PrismaClient, "seoSerieJour">>).seoSerieJour;
    if (!table) return;
    const jour = new Date(`${maintenant.toISOString().slice(0, 10)}T00:00:00Z`);
    const json = JSON.parse(JSON.stringify(valeur)) as object;
    await table.upsert({
      where: { cle_jour: { cle, jour } },
      create: { cle, jour, valeur: json },
      update: { valeur: json },
    });
  } catch {
    console.warn(`[seo-pilotage] série datée « ${cle} » non écrite`);
  }
}

function somme<T>(lignes: readonly T[], de: (l: T) => number): number {
  return lignes.reduce((s, l) => s + de(l), 0);
}

/** Une seule valeur absente rend la somme inconnue : `null`, jamais un 0 ni une somme partielle. */
function sommeOuAbsente<T>(lignes: readonly T[], de: (l: T) => number | null): number | null {
  return lignes.some((l) => de(l) === null) ? null : somme(lignes, (l) => de(l) ?? 0);
}

export function resumerSourcesSite(v: InstantaneSourcesSite) {
  const { plausible: p, pagesArrivee28j: a, sentry: s, objectifs28j: o } = v;
  const parIA: Record<string, number> = {};
  if (p.statut === "ok") {
    for (const page of p.pages) {
      for (const [ia, n] of Object.entries(page.parIA)) parIA[ia] = (parIA[ia] ?? 0) + n;
    }
  }
  return {
    plausible:
      p.statut === "ok"
        ? {
            google: somme(p.pages, (l) => l.google),
            bing: somme(p.pages, (l) => l.bing),
            ia: somme(p.pages, (l) => l.ia),
            parIA,
          }
        : "indisponible",
    pagesArrivee28j:
      a.statut === "ok"
        ? {
            google: somme(a.pages, (l) => l.google),
            bing: somme(a.pages, (l) => l.bing),
            ia: somme(a.pages, (l) => l.ia),
            direct: somme(a.pages, (l) => l.direct),
            autres: somme(a.pages, (l) => l.autres),
            total: somme(a.pages, (l) => l.total),
            versAppel: sommeOuAbsente(a.pages, (l) => l.versAppel),
            tronque: a.tronque ?? null,
          }
        : "indisponible",
    objectifs28j:
      o?.statut === "ok"
        ? o.objectifs.map((objectif) => ({
            objectif,
            conversions: somme(
              o.lignes.filter((l) => l.objectif === objectif),
              (l) => l.conversions,
            ),
          }))
        : "indisponible",
    sentry:
      s.statut === "ok"
        ? {
            serveur: somme(s.pages, (l) => l.serveur),
            client: somme(s.pages, (l) => l.client),
            alertes: s.alertes.length,
          }
        : "indisponible",
  };
}

/** Les états seulement : aucun détail de propriété ni de domaine. */
export function resumerHote(v: InstantaneHote) {
  return {
    etat: v.etat,
    robots: v.robots.etat,
    dns: v.dns.etat,
    connexion: v.connexion.etat,
    httpVersHttps: v.redirections.httpVersHttps.etat,
    wwwVersApex: v.redirections.wwwVersApex.etat,
    propriete: v.propriete.etat,
    domaine: v.domaine?.etat ?? "indisponible",
  };
}

export function resumerImages(v: InstantaneImages) {
  const { parType, parDefaut, typesEnAlerte } = v.agregat;
  return { totalPages: v.totalPages, parType, parDefaut, typesEnAlerte };
}

export function resumerCoherence(v: EtatCoherence) {
  return {
    termine: v.termine,
    total: v.total,
    ok: v.ok,
    parMotif: v.parMotif,
    parSousPlan: v.parSousPlan,
    liens: v.liens,
    illisibles: v.illisibles ?? null,
  };
}
