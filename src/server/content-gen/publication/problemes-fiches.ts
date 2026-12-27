/**
 * « Publier quand même » : LA fonction serveur qui calcule les problèmes d'une fiche, pour les écrans
 * (détail, « À relire ») comme pour la trace enregistrée par l'action. Aide à la décision : une
 * lecture qui échoue ajoute « Contrôle impossible à lire », elle ne bloque rien et ne lève jamais.
 * Pour une liste, les lectures sont groupées (aucune requête par ligne).
 */
import { prisma } from "@/lib/prisma";
import {
  enPhrases,
  problemesAvantPublication,
} from "@/features/console-contenus/relire/points-en-doute";
import { refusFaitDementi, refusFaitsDementisGroupes } from "../faits-dementis";
import { porteABlancDesJobs, porteABlancPourFiche } from "../porte-qualite-a-blanc-io";
import { adresseFinale } from "./adresse-finale";
import { adresseEstPrise, adressesPrises } from "./adresse-prise";
import { PREFIXE_RETENUE_DOUBLON } from "./motifs-retenue";

export interface FicheAProblemes {
  readonly reviewId: string;
  readonly jobId: string;
  readonly contentType: string;
  readonly inputPayload: unknown;
  readonly outputJsonRaw: unknown;
  readonly qualityScore: number | null | undefined;
  readonly outputBlogPostId?: string | null | undefined;
  readonly errorMessage?: string | null | undefined;
}

/** `seuil` : `null` = réglage illisible. Rend une liste de phrases par `reviewId`. */
export async function listerProblemesDesFiches(
  fiches: ReadonlyArray<FicheAProblemes>,
  { seuil }: { seuil: number | null },
): Promise<Map<string, string[]>> {
  const resultat = new Map<string, string[]>();
  if (fiches.length === 0) return resultat;
  const nonLus: string[] = seuil === null ? ["seuil de la note"] : [];
  const lire = async <T>(quoi: string, f: () => Promise<T>): Promise<T | null> => {
    try {
      return await f();
    } catch (e) {
      nonLus.push(quoi);
      console.warn(`[review] ${quoi} illisible:`, e instanceof Error ? e.message : String(e));
      return null;
    }
  };

  const adresses = new Map<string, string>();
  for (const f of fiches) {
    try {
      const a = adresseFinale({ ...f, id: f.jobId });
      if (a) adresses.set(f.reviewId, a);
    } catch {
      // Sortie illisible : les contrôles du texte le diront.
    }
  }

  const seule = fiches.length === 1 ? fiches[0]! : null;
  const dementis = await lire("faits démentis", async () => {
    if (!seule) return refusFaitsDementisGroupes(prisma, fiches);
    const message = await refusFaitDementi(prisma, seule.reviewId);
    return new Map(message ? [[seule.reviewId, message]] : []);
  });
  const portes = await lire("porte qualité", async () => {
    if (!seule) return porteABlancDesJobs(fiches);
    return new Map([[seule.reviewId, await porteABlancPourFiche(seule.reviewId)]]);
  });
  const prises = await lire("adresse de la page", async () => {
    if (seule) {
      const a = adresses.get(seule.reviewId);
      return new Set(a && (await adresseEstPrise(prisma, a)) ? [a] : []);
    }
    return adressesPrises(prisma, [...new Set(adresses.values())]);
  });

  for (const f of fiches) {
    const porte = portes?.get(f.reviewId);
    const illisibles = [...nonLus];
    if (porte && !porte.retenue && porte.illisible) illisibles.push("porte qualité");
    const adresse = adresses.get(f.reviewId) ?? null;
    let phrases: string[] = [];
    try {
      phrases = enPhrases(
        problemesAvantPublication(f.contentType, f.outputJsonRaw, adresse, {
          note: f.qualityScore ?? null,
          ...(seuil === null ? {} : { seuil }),
          dementi: dementis?.get(f.reviewId) ?? null,
          porte: porte?.retenue ? porte.message : null,
          adresseDejaPrise: adresse && prises?.has(adresse) ? adresse : null,
        }),
      );
    } catch {
      illisibles.push("contrôles du texte");
    }
    if (f.errorMessage?.startsWith(PREFIXE_RETENUE_DOUBLON)) phrases.unshift(f.errorMessage);
    resultat.set(f.reviewId, [
      ...phrases,
      ...illisibles.map((quoi) => `Contrôle impossible à lire : ${quoi}`),
    ]);
  }
  return resultat;
}
