/**
 * Porte qualité : CONTEXTE RÉEL (lot L3, conception BRANCHEMENT-CHAINE-2026-12 § 7).
 *
 * `contexteDepuisEnv` ne sait rien des sources externes : il pose `etatLiens` et
 * `pageProprietaire` à « indisponible » et ne fournit ni `voisinsSemantiques` ni `intention`,
 * donc B13, B06 et B05 ne rendaient jamais mieux que « non évalué ». Ce module assemble les
 * VRAIES sources, déjà interrogées par des ports injectés (aucune E/S ici).
 *
 * Règle absolue (§ 3 règle 2) : une source qui ne répond pas, qui lève ou qui rend une valeur
 * inexploitable devient « indisponible », jamais « ok » par défaut. Aucun critère n'est modifié.
 */

import { cheminInterne, liens, nettoyer } from "./html";
import { cleIntention } from "./intentions-registre";
import type {
  ContenuPorte,
  ContextePorte,
  EtatLien,
  IntentionRegistre,
  Source,
  VoisinSemantique,
} from "./types";

/** Ligne du registre des intentions, telle que la lit le port. */
export interface LigneIntentionLue {
  readonly requeteNormalisee: string;
  readonly etat: string;
  readonly pageProprietaire: string | null;
  readonly source: string | null;
}

export interface PortsContexteReel {
  /** Page propriétaire de la requête normalisée (`null` = la carte n'en connaît pas). Lève si la carte est illisible. */
  readonly pageProprietaire: (requete: string) => Promise<string | null>;
  /** Ligne du registre pour la clé normalisée (`null` = absente). Lève si la lecture échoue. */
  readonly lireIntention: (cle: string) => Promise<LigneIntentionLue | null>;
  /** Voisins sémantiques du brouillon (publiés). Lève si l'embedding ou la comparaison est impossible. */
  readonly voisins: (
    contenu: ContenuPorte,
    jobId: string,
  ) => Promise<ReadonlyArray<VoisinSemantique>>;
  /** État réel d'un lien interne. Lève si le test est impossible. */
  readonly testerLien: (chemin: string) => Promise<EtatLien>;
}

/** Marque posée dans `ContentIntention.source` quand une réservation appartient à un job. */
export const prefixeReservation = (jobId: string): string => `porte:${jobId}`;

const MAX_LIENS_TESTES = 30;

const indisponible = (raison: string): { etat: "indisponible"; raison: string } => ({
  etat: "indisponible",
  raison,
});

const raisonErreur = (e: unknown): string =>
  e instanceof Error && e.message ? e.message.slice(0, 160) : "erreur inconnue";

/** Mot-clé principal de la sortie du générateur (`primaryKeyword`), `null` si absent ou vide. */
export function motCleDepuisSortie(sortie: unknown): string | null {
  if (typeof sortie !== "object" || sortie === null || Array.isArray(sortie)) return null;
  const v = (sortie as Record<string, unknown>).primaryKeyword;
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** Chemins internes distincts du contenu : exactement ceux que B13 compte. */
export function cheminsInternesDe(
  contenu: ContenuPorte,
  hotes: ReadonlyArray<string>,
): ReadonlyArray<string> {
  return [
    ...new Set(
      liens(nettoyer(contenu.corpsHtml))
        .map((l) => cheminInterne(l.href, hotes))
        .filter((p): p is string => p !== null),
    ),
  ];
}

async function sourceLiens(
  contenu: ContenuPorte,
  hotes: ReadonlyArray<string>,
  ports: PortsContexteReel,
): Promise<ContextePorte["etatLiens"]> {
  const chemins = cheminsInternesDe(contenu, hotes);
  if (chemins.length > MAX_LIENS_TESTES) {
    return indisponible(
      `trop de liens internes à tester (${chemins.length} > ${MAX_LIENS_TESTES})`,
    );
  }
  const etats: Record<string, EtatLien> = {};
  for (const chemin of chemins) {
    try {
      const etat = await ports.testerLien(chemin);
      // Valeur hors énumération : jamais « sain » par défaut.
      etats[chemin] = etat === "sain" || etat === "non_indexable" ? etat : "mort";
    } catch {
      // Test impossible : le lien n'est PAS sain (B13 le dit, avec la preuve).
      etats[chemin] = "mort";
    }
  }
  return { etat: "ok", valeur: etats };
}

async function sourcePageProprietaire(
  motCle: string | null,
  ports: PortsContexteReel,
): Promise<Source<string | null>> {
  if (!motCle) return indisponible("mot-clé principal absent de la sortie : thème inconnu");
  const cle = cleIntention(motCle);
  if (!cle) return indisponible("mot-clé principal inexploitable : thème inconnu");
  try {
    const url = await ports.pageProprietaire(cle);
    return { etat: "ok", valeur: url };
  } catch (e) {
    return indisponible(`carte des requêtes illisible (${raisonErreur(e)})`);
  }
}

async function sourceIntention(
  motCle: string | null,
  jobId: string,
  ports: PortsContexteReel,
): Promise<Source<IntentionRegistre | null>> {
  if (!motCle) return indisponible("mot-clé principal absent de la sortie : intention inconnue");
  const cle = cleIntention(motCle);
  if (!cle) return indisponible("mot-clé principal inexploitable : intention inconnue");
  try {
    const ligne = await ports.lireIntention(cle);
    if (ligne === null) return { etat: "ok", valeur: null };
    return {
      etat: "ok",
      valeur: {
        requeteNormalisee: ligne.requeteNormalisee,
        etat: ligne.etat,
        pageProprietaire: ligne.pageProprietaire,
        reserveePourCeContenu: ligne.source === prefixeReservation(jobId),
      },
    };
  } catch (e) {
    return indisponible(`registre des intentions illisible (${raisonErreur(e)})`);
  }
}

async function sourceVoisins(
  contenu: ContenuPorte,
  jobId: string,
  ports: PortsContexteReel,
): Promise<Source<ReadonlyArray<VoisinSemantique>>> {
  try {
    return { etat: "ok", valeur: await ports.voisins(contenu, jobId) };
  } catch (e) {
    return indisponible(`comparaison sémantique impossible (${raisonErreur(e)})`);
  }
}

/**
 * Complète le contexte de base avec les quatre sources réelles. Ne lève jamais : chaque
 * source en défaut devient « indisponible » (échec fermé du critère concerné, pas des autres).
 */
export async function completerContexteReel(
  base: ContextePorte,
  entree: { readonly jobId: string; readonly contenu: ContenuPorte; readonly sortie: unknown },
  ports: PortsContexteReel,
): Promise<ContextePorte> {
  const motCle = motCleDepuisSortie(entree.sortie);
  const [etatLiens, pageProprietaire, intention, voisinsSemantiques] = await Promise.all([
    sourceLiens(entree.contenu, base.hotesInternes, ports),
    sourcePageProprietaire(motCle, ports),
    sourceIntention(motCle, entree.jobId, ports),
    sourceVoisins(entree.contenu, entree.jobId, ports),
  ]);
  return { ...base, etatLiens, pageProprietaire, intention, voisinsSemantiques };
}
