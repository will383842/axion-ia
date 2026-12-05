/**
 * B05 : DÉCLARATION de l'intention au registre (§ 7.1). Module PUR (ports injectés).
 *
 * Le critère B05 ne fait que LIRE le registre ; or aucune écriture ne le remplissait (ni le
 * dépôt, ni la génération, ni la carte des requêtes) : toute intention était « absente ».
 * Ici le contenu déclare la sienne, avec la MÊME clé que la porte lit (`cleIntention` du mot-clé
 * principal de la sortie du job) :
 *
 *  - absente, ou `libre` : réservée pour CE job (`source = porte:<jobId>`), atomiquement ;
 *  - déjà servie par une page (carte des requêtes) : écrite `couverte` : la porte refusera
 *    (mise à jour ou fusion), exactement comme pour toute intention couverte ;
 *  - déjà réservée par un autre job, `couverte`, `a_fusionner`, ou tout autre état : RIEN n'est
 *    écrit, la porte refuse. Deux contenus qui visent la même intention ne passent jamais tous les deux ;
 *  - carte illisible : rien n'est écrit (on ne sait pas si une page sert déjà l'intention).
 *
 * Aucun critère, seuil ou dérogation de la porte n'est touché.
 */

import { prefixeReservation, type LigneIntentionLue } from "./contexte-reel";
import { cleIntention } from "./intentions-registre";

export interface LigneADeclarer {
  readonly requeteNormalisee: string;
  readonly etat: "reservee" | "couverte";
  readonly pageProprietaire: string | null;
  readonly source: string;
}

export interface PortsDeclaration {
  /** Page propriétaire de la clé (carte des requêtes). Lève si la carte est illisible ou vide. */
  readonly pageProprietaire: (cle: string) => Promise<string | null>;
  readonly lire: (cle: string) => Promise<LigneIntentionLue | null>;
  /** Insertion ; « deja_presente » si la clé unique est prise entre-temps. */
  readonly creer: (l: LigneADeclarer) => Promise<"cree" | "deja_presente">;
  /** `libre` -> `reservee` pour ce job, en UN seul UPDATE conditionnel. `false` = plus libre. */
  readonly reserverSiLibre: (cle: string, source: string) => Promise<boolean>;
}

export type IssueDeclaration =
  | { readonly issue: "declaree"; readonly cle: string }
  | { readonly issue: "deja_a_ce_job"; readonly cle: string }
  | { readonly issue: "couverte"; readonly cle: string; readonly page: string }
  | { readonly issue: "conflit"; readonly cle: string; readonly etat: string }
  | { readonly issue: "non_declarable"; readonly raison: string }
  | { readonly issue: "indisponible"; readonly cle: string; readonly raison: string };

export async function declarerIntention(
  ports: PortsDeclaration,
  entree: { readonly jobId: string; readonly motCle: string },
): Promise<IssueDeclaration> {
  const cle = cleIntention(entree.motCle);
  if (!cle) {
    return { issue: "non_declarable", raison: "mot-clé principal vide ou trop long" };
  }
  const source = prefixeReservation(entree.jobId);

  const statuer = (l: LigneIntentionLue): IssueDeclaration =>
    l.etat === "reservee" && l.source === source
      ? { issue: "deja_a_ce_job", cle }
      : { issue: "conflit", cle, etat: l.etat };

  try {
    let ligne = await ports.lire(cle);
    if (ligne) {
      if (ligne.etat === "libre" && (await ports.reserverSiLibre(cle, source))) {
        return { issue: "declaree", cle };
      }
      return statuer((await ports.lire(cle)) ?? ligne);
    }
    const page = await ports.pageProprietaire(cle);
    const aEcrire: LigneADeclarer = page
      ? {
          requeteNormalisee: cle,
          etat: "couverte",
          pageProprietaire: page,
          source: "carte_requetes",
        }
      : { requeteNormalisee: cle, etat: "reservee", pageProprietaire: null, source };
    if ((await ports.creer(aEcrire)) === "cree") {
      return page ? { issue: "couverte", cle, page } : { issue: "declaree", cle };
    }
    // Course : un autre écrivain a pris la clé entre la lecture et l'insertion.
    ligne = await ports.lire(cle);
    if (!ligne) return { issue: "indisponible", cle, raison: "ligne introuvable après conflit" };
    return statuer(ligne);
  } catch (e) {
    return {
      issue: "indisponible",
      cle,
      raison: e instanceof Error && e.message ? e.message.slice(0, 160) : "erreur inconnue",
    };
  }
}
