/**
 * Les affiches d'une page d'offre ou de situation : celles dont le lien mène à cette page (`src/content/affiches.ts`).
 * Même fichier et même adresse que sur `/fr/affiches-ia`. Composant SERVEUR, aucun texte ajouté hors la légende,
 * dimensions écrites (aucun saut de page), image différée. Rien si la page des affiches est éteinte.
 */
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { AFFICHES, AFFICHES_IA_OUVERTE } from "@/content/affiches";

import { ImageAffiche } from "./Affiche";
import { imageObjectAffiche } from "./jsonld";

export function AffichesDeLaPage({ chemin }: { chemin: string }) {
  const affiches = AFFICHES_IA_OUVERTE ? AFFICHES.filter((a) => a.lien.chemin === chemin) : [];
  if (affiches.length === 0) return null;
  return (
    <div
      className="flex flex-wrap justify-center gap-8 bg-[color:var(--color-bg)] px-4 py-10"
      data-affiches-de-la-page
    >
      <JsonLd graphe={affiches.map(imageObjectAffiche)} />
      {affiches.map((a) => (
        <div
          key={a.cle}
          className="w-full max-w-[22.5rem] [&_figcaption]:mt-2 [&_figcaption]:text-center [&_figcaption]:text-[16px] [&_figure]:m-0 [&_img]:block [&_img]:h-auto [&_img]:w-full"
        >
          <ImageAffiche affiche={a} />
        </div>
      ))}
    </div>
  );
}
