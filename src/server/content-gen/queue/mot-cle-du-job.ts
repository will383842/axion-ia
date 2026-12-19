/**
 * Mot-clé visé par un job, pour le contrôle du metaTitle à la publication.
 *
 * Une campagne ne pose pas `inputPayload.primaryKeyword` : le mot-clé est choisi pendant la
 * génération et rangé dans `outputJsonRaw.contexteGeneration.resolvedKeyword` (même lecteur que
 * la reprise de brouillon). Module PUR ; aucun seuil ici, l'appelant garde sa sévérité.
 */
import { contexteDuBrouillon } from "./reprise-et-budget";

const texte = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export function motCleDuJob(
  inputPayload: Record<string, unknown> | null | undefined,
  outputJsonRaw: Record<string, unknown> | null | undefined,
): string | null {
  return (
    texte(inputPayload?.primaryKeyword) ?? texte(contexteDuBrouillon(outputJsonRaw).resolvedKeyword)
  );
}
