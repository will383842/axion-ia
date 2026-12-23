/**
 * Attend que la carte arrive à l'écran, ou la première interaction, puis charge l'îlot de zoom.
 * Module chargé à la demande par `ChargeurZoom` : un seul fichier partagé par toutes les pages à carte, au lieu
 * d'une copie dans le code de chaque page (cliquet de poids public).
 */
import type { ComponentType } from "react";

import type { PropsIlotZoom } from "./ChargeurZoom";

/**
 * Appelé au montage (sans geste : pose l'observateur) puis à chaque geste (charge l'îlot tout de suite).
 * Un échec de chargement est absorbé : écoutes et observateur restent en place, le geste suivant réessaie.
 * @param ecoute annulé quand l'îlot est chargé (ici) ou au démontage (`ChargeurZoom`) : toutes les écoutes et
 *   l'observateur s'arrêtent d'un coup.
 */
export function attendreCarte(
  cadre: Element,
  poser: (ilot: () => ComponentType<PropsIlotZoom>) => void,
  ecoute: AbortController,
  geste?: Event,
): void {
  const { signal } = ecoute;
  if (signal.aborted) return;
  const charger = () =>
    void import("./ZoomCarte")
      .then((m) => {
        if (signal.aborted) return;
        ecoute.abort();
        poser(() => m.default);
      })
      .catch(() => {});
  if (geste) return charger();
  if (typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && charger(), {
      rootMargin: "200px",
    });
    io.observe(cadre);
    signal.addEventListener("abort", () => io.disconnect());
  }
}
