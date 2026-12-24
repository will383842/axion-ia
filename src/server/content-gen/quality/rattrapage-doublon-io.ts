/**
 * AUD-L6-SUITES-DOUBLON : à la publication sans relecture, quand le contrôle de ressemblance par le
 * sens (B06) n'a pas pu tourner, le contrôle de doublon de SUJET (titres, lectures de base, aucun
 * appel payant) est rejoué une fois. S'il échoue aussi, une alerte part au plus une fois par jour,
 * par le même mécanisme que les alertes de budget et du guide absent.
 */
import { prisma } from "@/lib/prisma";
import { depsParDefaut, type DepsAlerteBudget } from "@/server/content-gen/alertes-budget";
import { chercherDoublonSujet } from "@/server/content-gen/plan-365/controle-doublon-io";
import { jourParis } from "@/server/content-gen/plan-365/jour";
import { motClePourPorte } from "@/server/content-gen/porte-qualite/preparer-sortie";

/** Mêmes règles que le contrôle de publication du worker. Lève si le contrôle ne peut pas répondre. */
export async function rejouerDoublonSujet(entree: {
  readonly jobId: string;
  readonly titre: string;
  readonly sortie: unknown;
}): Promise<{ readonly detail: string } | null> {
  const job = await prisma.contentGenJob.findUnique({
    where: { id: entree.jobId },
    select: { createdAt: true },
  });
  if (!job) throw new Error("job introuvable");
  const sortie =
    typeof entree.sortie === "object" && entree.sortie !== null
      ? (entree.sortie as Record<string, unknown>)
      : {};
  const motCle = motClePourPorte(sortie, null);
  const doublon = await chercherDoublonSujet({
    titre: entree.titre,
    ...(motCle ? { motCle } : {}),
    jobId: entree.jobId,
    jobCreeLe: job.createdAt,
    horsBlog: "signaler",
    surPanne: "lever",
  });
  return doublon ? { detail: doublon.detail } : null;
}

export function texteAlerteDoublonEnPanne(): string {
  return (
    "*Articles retenus : contrôle de doublon en panne*\n" +
    "Ni la comparaison par le sens ni le contrôle des titres n'ont répondu : les articles attendent une relecture, sans publication.\n" +
    "→ Voir le motif « porte_doublon_non_controle » dans la file de relecture."
  );
}

type DepsAlerte = Pick<
  DepsAlerteBudget,
  "maintenant" | "poserMarqueur" | "libererMarqueur" | "envoyer"
>;

/** Au plus une alerte par jour de Paris ; marqueur libéré si l'envoi rate. Ne lève jamais. */
export async function alerterDoublonEnPanne(deps?: DepsAlerte): Promise<void> {
  try {
    const d = deps ?? depsParDefaut();
    const cle = `alerte-doublon-en-panne:${jourParis(d.maintenant())}`;
    if (!(await d.poserMarqueur(cle, 2 * 86_400))) return;
    const parti = await d.envoyer(texteAlerteDoublonEnPanne()).catch(() => false);
    if (!parti) await d.libererMarqueur(cle);
  } catch (err) {
    console.warn(
      "[porte-qualite] alerte « doublon en panne » non envoyée:",
      err instanceof Error ? err.message : err,
    );
  }
}
