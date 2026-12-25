/**
 * Pilotage SEO — validation des mises à jour d'articles proposées par la source « opportunités »
 * (lot 22). Deux actions de formulaire : Valider, Refuser. Rôle revérifié AVANT toute lecture.
 * RIEN ne se publie ici : « Valider » enfile seulement un passage ciblé `{ tick, slugs }` dans la
 * file `maj-articles` (`jobDeValidation`), qui passe ensuite par le quota, le plafond de coût, les
 * contrôles de contenu et la porte qualité. Éteint (`MAJ_ARTICLES_ACTIVE` + `MAJ_ARTICLES_OPPORTUNITES`) :
 * aucune lecture, aucune écriture.
 */
"use server";

import { redirect } from "next/navigation";
import {
  jobDeValidation,
  sourceOpportunitesActive,
} from "@/server/content-gen/quality/source-opportunites";
import {
  decider,
  estSemaineValide,
  remettreAValider,
} from "@/server/seo-pilotage/maj-propositions/stockage";
import { requireAdminWriteRateLimited } from "./_auth";

const SLUG_VALIDE = /^[a-z0-9][a-z0-9-]{0,199}$/;

function retour(resultat: string): never {
  const base = `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
  return redirect(`${base}?onglet=propositions&resultat=${encodeURIComponent(resultat)}`);
}

function lire(formData: FormData): { semaine: string; slug: string } | null {
  const semaine = formData.get("semaine");
  const slug = formData.get("slug");
  if (!estSemaineValide(semaine) || typeof slug !== "string" || !SLUG_VALIDE.test(slug))
    return null;
  return { semaine, slug };
}

/** Une panne se dit à l'écran, elle ne remplace pas la page par une erreur. */
function panne(e: unknown): "indisponible" {
  console.error("[seo-pilotage] mise à jour d'article : stockage en erreur", e);
  return "indisponible";
}

/** Réservé aux administrateurs : ce geste programme une réécriture PAYANTE, comme l'onglet Dépenses. */
export async function validerMajArticle(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-decider");
  if (session.role !== "super_admin" && session.role !== "admin") return retour("maj_interdit");
  const v = lire(formData);
  if (!v) return retour("maj_introuvable");
  if (!sourceOpportunitesActive()) return retour("maj_eteint");
  const { majArticlesQueue } = await import("@/server/queue/queues");
  if (!majArticlesQueue) return retour("maj_file_indisponible");
  const { redis } = await import("@/lib/redis");
  const issue = await decider(redis, v.semaine, v.slug, "validee").catch(panne);
  if (issue === "indisponible") return retour("decision_indisponible");
  if (issue !== "ok")
    return retour(issue === "deja_traitee" ? "maj_deja_traitee" : "maj_introuvable");
  // Passage ciblé : forme `{ tick, slugs }` inchangée, lisible par l'ancien worker. jobId stable :
  // un double clic n'enfile pas deux fois.
  try {
    await majArticlesQueue.add(
      "maj-articles-validation",
      jobDeValidation([v.slug], new Date().toISOString()),
      { jobId: `maj-validation-${v.semaine}-${v.slug}` },
    );
  } catch (e) {
    // Sans tâche posée, « validée » ferait disparaître l'article de la liste sans jamais le réécrire.
    panne(e);
    const rendue = await remettreAValider(redis, v.semaine, v.slug).then(() => true, panne);
    return retour(rendue === true ? "maj_file_indisponible" : "decision_indisponible");
  }
  return retour("maj_validee");
}

export async function refuserMajArticle(formData: FormData): Promise<void> {
  await requireAdminWriteRateLimited("seo-decider");
  const v = lire(formData);
  if (!v) return retour("maj_introuvable");
  if (!sourceOpportunitesActive()) return retour("maj_eteint");
  const { redis } = await import("@/lib/redis");
  const issue = await decider(redis, v.semaine, v.slug, "rejetee").catch(panne);
  if (issue === "indisponible") return retour("decision_indisponible");
  return retour(
    issue === "ok"
      ? "maj_refusee"
      : issue === "deja_traitee"
        ? "maj_deja_traitee"
        : "maj_introuvable",
  );
}
