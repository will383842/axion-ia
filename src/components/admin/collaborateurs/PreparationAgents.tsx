// « Ma page web » (lot 5) : le bloc de la console pour une page préparée par l'équipe d'agents IA. Composant SERVEUR,
// formulaire natif. Montre l'aperçu complet, l'avis de l'IA de vision sur la photo, et « Demander une correction ».
// Le bouton « Valider et publier » reste celui du formulaire de la fiche : rien ne se publie sans ce clic.
import Link from "next/link";

import { demanderCorrectionAgentsAction } from "@/server/actions/equipe/correction-agents";
import { etiquetteBlocage, type CauseChef } from "@/server/equipe/chef/blocage";
import { phraseDeRaison } from "@/server/equipe/examen/libelles";

export interface AvisPhoto {
  /** Faux : le regard visuel n'a rien rendu (éteint, photo absente, erreur). */
  readonly rendu: boolean;
  /** Codes de l'avis, jamais un texte libre. */
  readonly codes: readonly string[];
}

export const MESSAGES_CORRECTION: Readonly<Record<string, string>> = {
  ok: "La page est repartie chez les agents : elle reviendra ici quand elle sera de nouveau prête.",
  eteint: "La préparation par les agents est éteinte : rien n'a été demandé.",
  accord: "Cette page n'a pas l'accord v3 : les agents ne peuvent pas la préparer.",
  deja_en_cours: "Une préparation est déjà en cours pour cette page.",
  pas_a_valider: "Cette page n'est plus à valider : rechargez l'écran.",
  version: "La page a changé depuis l'affichage : rechargez l'écran.",
  erreur: "La demande n'a pas pu être envoyée aux agents.",
};

/** Pur : les phrases de l'avis de vision, une par code connu. */
export function phrasesAvisPhoto(avis: AvisPhoto | null): string[] {
  if (!avis || !avis.rendu) return ["L'IA de vision n'a pas rendu d'avis sur cette photo."];
  const phrases = avis.codes.flatMap((c) => {
    const p = phraseDeRaison(c);
    return p ? [p] : [];
  });
  return phrases.length > 0 ? phrases : ["L'IA de vision n'a relevé aucun défaut sur la photo."];
}

export function PreparationAgents({
  memberId,
  version,
  adminPrefix,
  locale,
  avisPhoto,
  resultat,
}: {
  memberId: string;
  /** `updatedAt` de la fiche à l'affichage. */
  version: string;
  adminPrefix: string;
  locale: string;
  avisPhoto: AvisPhoto | null;
  /** Valeur de `?agents=` pour cette fiche. */
  resultat?: string | undefined;
}) {
  const message = resultat ? MESSAGES_CORRECTION[resultat] : undefined;
  return (
    <section aria-label="Préparée par l'équipe d'agents IA" className="space-y-2">
      <h3 className="font-semibold">Préparée par l&apos;équipe d&apos;agents IA</h3>
      <p>
        Examen : prête. Voyez la page entière, puis « Valider et publier » : rien n&apos;est publié
        sans ce clic.
      </p>
      {message ? <p role="status">{message}</p> : null}
      <p>
        <Link
          className="underline"
          href={`/${locale}/${adminPrefix}/collaborateurs/${memberId}/apercu`}
          target="_blank"
        >
          Voir l&apos;aperçu complet de la page
        </Link>
      </p>
      <div>
        <h4 className="font-medium">Avis de l&apos;IA de vision sur la photo</h4>
        <ul className="list-disc pl-5">
          {phrasesAvisPhoto(avisPhoto).map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
      <form action={demanderCorrectionAgentsAction}>
        <input type="hidden" name="id" value={memberId} />
        <input type="hidden" name="version" value={version} />
        <input type="hidden" name="adminPrefix" value={adminPrefix} />
        <button type="submit" className="border-terracotta border px-3 py-1 text-sm">
          Demander une correction aux agents
        </button>
      </form>
    </section>
  );
}

/**
 * Lot 6 : l'équipe d'agents IA n'a pas pu rendre cette page « prête ». La fiche reste dans « À valider » ; Will garde
 * « Relancer l'examen » et « Publier quand même » (forçage tracé), inchangés.
 */
export function BlocageAgents({ cause }: { cause: CauseChef }) {
  return (
    <p role="status" className="font-semibold">
      {etiquetteBlocage(cause)}
    </p>
  );
}
