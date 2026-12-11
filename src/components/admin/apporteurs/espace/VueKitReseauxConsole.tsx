// « Mon kit réseaux » en LECTURE SEULE, pour la console : les visuels (bannières, photos de profil, publications)
// tels que l'apporteur les reçoit, au nom et avec la photo de sa page, montrés tout de suite, réseau par réseau.
// Les aperçus passent par la route console `…/apporteurs/<id>/kit-apercu/…` (WebP réduit, session exigée) :
// aucun lien de téléchargement, donc aucun jeton. Facebook, Instagram, LinkedIn, TikTok seulement.

import { visuelExigePhoto } from "@/features/apporteurs-reseau/supports/kit-reseaux-photo";
import { KIT_RESEAUX as T } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import { lireKitPourVue } from "@/features/apporteurs-reseau/supports/kit-pour-vue";

import type { ContexteEspace } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/contexte";
import { VisuelsReseaux } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/VisuelsReseaux";

export type EtatVisuelConsole = "pret" | "photo-manquante" | "indisponible";

/** L'état d'un visuel, sans rien rendre. Pur : testé seul. */
export function etatVisuel(gabarit: string, jetonPhoto: string | null): EtatVisuelConsole {
  return visuelExigePhoto(gabarit) && !jetonPhoto ? "photo-manquante" : "pret";
}

export async function VueKitReseauxConsole({
  dossierId,
  prenom,
  contexte,
}: {
  dossierId: string;
  prenom: string;
  contexte: ContexteEspace;
}): Promise<React.JSX.Element> {
  const { kit, kitRaison } = await lireKitPourVue(dossierId, prenom);
  if (!kit) {
    return (
      <p className="mt-6 text-[17px]" data-pas-de-kit={kitRaison}>
        {T.pasDeKit[kitRaison]}
      </p>
    );
  }
  return (
    <div data-kit-console="">
      <p className="mt-3 text-[17px]">{T.intro}</p>
      <VisuelsReseaux ctx={contexte} kit={kit} tous />
    </div>
  );
}
