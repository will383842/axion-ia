import type { Parcours } from "@/features/apporteurs-reseau/demarrage/etapes";

import { TEXTES_DEMARRAGE as T } from "../textes-v10/demarrage";
import { Anneau } from "./Anneau";

/**
 * La carte « Bien démarrer » de l'Accueil : anneau de 56 px, « n étapes sur N », la prochaine étape, et un lien
 * vers tout le parcours. Elle ne double JAMAIS le bloc « Pour démarrer » (DS-26) : l'Accueil la montre seulement
 * quand ce bloc n'est plus affiché. Parcours rangé : rien. Serveur.
 */
export function CarteBienDemarrer({ parcours, base }: { parcours: Parcours; base: string }) {
  if (parcours.range) return null;
  const href = `${base}/demarrer`;
  return (
    <section
      aria-labelledby="bien-demarrer"
      data-bien-demarrer=""
      className="bg-paper border-border mt-5 flex flex-wrap items-center gap-4 rounded-2xl border p-5 text-[18px]"
    >
      <Anneau faites={parcours.faites} total={parcours.total} taille={56} />
      <div className="min-w-0 flex-1">
        <h2 id="bien-demarrer" className="font-serif text-[24px] font-medium">
          {T.titre}
        </h2>
        <p className="text-fg-soft text-[18px]">{T.etapesSur(parcours.faites, parcours.total)}</p>
        {parcours.prochaine ? (
          <p className="mt-1 text-[18px]">
            {T.prochaine} <b>{parcours.prochaine.titre}</b>
          </p>
        ) : (
          <p className="mt-1 text-[18px] font-bold">{T.cachetTitre}</p>
        )}
      </div>
      <a
        href={href}
        className="bg-terracotta focus-visible:outline-terracotta flex min-h-[56px] items-center justify-center rounded-xl px-6 text-center text-[18px] font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {parcours.prochaine ? T.continuer : T.ouvrirParcours}
      </a>
    </section>
  );
}
