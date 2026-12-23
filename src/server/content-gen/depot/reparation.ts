/**
 * Réparation d'un job DÉJÀ déposé (B07 + B05), sans refaire le dépôt.
 *
 * Avant le correctif, le dépôt retirait les marqueurs `<!--apport:X-->` du corps stocké sans
 * garder les apports : au point final, la porte ne retrouvait aucun apport (B07), et personne
 * n'avait déclaré l'intention au registre (B05). Cette commande relit le markdown d'ORIGINE,
 * recalcule les apports exactement comme le dépôt, ne garde que ceux que le corps STOCKÉ contient
 * encore (texte et liens), les pose dans `outputJsonRaw.apportsMarques` et déclare l'intention.
 *
 * Idempotente. N'écrit rien en essai à blanc. Ne touche ni au corps, ni au statut, ni aux scores,
 * ni à la file de relecture, ni aux critères de la porte. PUR (ports injectés).
 */

import { injectInternalLinks } from "../links/internal-link-catalog";
import {
  apportsAConserver,
  lireApportsConserves,
  type ApportMarque,
} from "../porte-qualite/apports";
import { apportPresentDansLeCorps } from "../porte-qualite/criteres/apport";
import { cleIdempotencePlan365 } from "../plan-365/plan-365";
import type { SujetPlan365 } from "../plan-365/types";
import { trouverSujet } from "./depot";
import { assainirEnGardantApports, lireDepotMarkdown } from "./format";
import type { JobDepose } from "./verification";

export interface PortsReparation {
  readonly chargerJob: (cle: string) => Promise<JobDepose | null>;
  /** Pose `apportsMarques` dans la sortie (lecture-modification-écriture), sans rien d'autre. */
  readonly poserApports: (jobId: string, apports: ReadonlyArray<ApportMarque>) => Promise<void>;
  /** B05 : déclare (ou, si `ecrire` est faux, simule) l'intention du job. Rend une phrase. */
  readonly declarer: (jobId: string, motCle: string, ecrire: boolean) => Promise<string>;
}

export type IssueReparation = "repare" | "essai" | "deja_a_jour" | "refuse";

export interface RapportReparation {
  readonly issue: IssueReparation;
  readonly id: string;
  readonly cle: string;
  readonly motifs: string[];
  /** Types d'apports retrouvés et retenus (B07). */
  readonly apports: string[];
  readonly intention: string | null;
}

const refus = (id: string, cle: string, motif: string): RapportReparation => ({
  issue: "refuse",
  id,
  cle,
  motifs: [motif],
  apports: [],
  intention: null,
});

const memes = (a: ReadonlyArray<ApportMarque>, b: ReadonlyArray<ApportMarque>): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

export async function reparerJobDepose(
  ports: PortsReparation,
  plan: ReadonlyArray<SujetPlan365>,
  entree: { readonly id: string; readonly markdown: string; readonly ecrire: boolean },
): Promise<RapportReparation> {
  const sujet = trouverSujet(plan, entree.id);
  if (!sujet) return refus(entree.id, "", `sujet inconnu du plan 365 : « ${entree.id} »`);
  const cle = cleIdempotencePlan365(sujet.id);
  const job = await ports.chargerJob(cle);
  if (!job) return refus(sujet.id, cle, `aucun job pour la clé ${cle} : rien à réparer`);
  if (job.articleExiste) {
    return refus(sujet.id, cle, "un article existe déjà pour ce job : trop tard pour réparer");
  }
  if (!job.sortie) return refus(sujet.id, cle, "sortie du job illisible");

  const motifs: string[] = [];
  const apports: ApportMarque[] = [];
  let aPoser = false;

  if (entree.markdown.trim() !== "") {
    const lecture = lireDepotMarkdown(entree.markdown);
    if (!lecture.ok) return refus(sujet.id, cle, lecture.erreurs.join(" ; "));
    // Même chaîne que le dépôt : assainissement qui garde les marqueurs, puis liens internes.
    const marque = injectInternalLinks(
      assainirEnGardantApports(lecture.article.corpsHtml),
      sujet.question,
    );
    const corpsStocke = typeof job.sortie["bodyHtml"] === "string" ? job.sortie["bodyHtml"] : "";
    const trouves = apportsAConserver(marque);
    if (trouves.length === 0) {
      return refus(sujet.id, cle, "aucun marqueur <!--apport:X--> dans le markdown fourni");
    }
    for (const a of trouves) {
      if (apportPresentDansLeCorps(a, corpsStocke)) apports.push(a);
      else motifs.push(`apport ${a.type} absent du corps stocké (texte ou lien) : écarté`);
    }
    if (apports.length === 0) {
      return refus(
        sujet.id,
        cle,
        "aucun apport du markdown n'est dans le corps stocké : ce n'est pas le fichier déposé ?",
      );
    }
    const existants = lireApportsConserves(job.sortie["apportsMarques"]);
    aPoser = !memes(existants, apports);
    if (aPoser && entree.ecrire) await ports.poserApports(job.id, apports);
  }

  const motCle =
    typeof job.sortie["primaryKeyword"] === "string" && job.sortie["primaryKeyword"].trim()
      ? job.sortie["primaryKeyword"]
      : sujet.question;
  const intention = await ports
    .declarer(job.id, motCle, entree.ecrire)
    .catch(() => "déclaration impossible : relancer la commande");

  const issue: IssueReparation = !entree.ecrire ? "essai" : aPoser ? "repare" : "deja_a_jour";
  return {
    issue: entree.markdown.trim() === "" && entree.ecrire ? "repare" : issue,
    id: sujet.id,
    cle,
    motifs,
    apports: apports.map((a) => a.type),
    intention,
  };
}

export function formaterRapportReparation(r: RapportReparation): string {
  const titre: Record<IssueReparation, string> = {
    repare: "RÉPARÉ",
    essai: "ESSAI À BLANC (rien d'écrit, ajouter --ecrire)",
    deja_a_jour: "DÉJÀ À JOUR (rien à écrire)",
    refuse: "REFUSÉ (rien d'écrit)",
  };
  const l = [`${titre[r.issue]} : ${r.id} (${r.cle})`];
  if (r.apports.length > 0) l.push(`· B07 apports retenus : ${r.apports.join(", ")}`);
  for (const m of r.motifs) l.push(`· ${m}`);
  if (r.intention) l.push(`· B05 ${r.intention}`);
  return l.join("\n");
}
