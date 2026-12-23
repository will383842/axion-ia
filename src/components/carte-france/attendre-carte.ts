/**
 * Attend que la carte arrive à l'écran, ou la première interaction, puis charge l'îlot de zoom.
 * Module chargé à la demande par `ChargeurZoom` : un seul fichier partagé par toutes les pages à carte, au lieu
 * d'une copie dans le code de chaque page (cliquet de poids public).
 */
import type { ComponentType } from "react";

import type { PropsIlotZoom } from "./ChargeurZoom";

/**
 * @param ecoute annulé au premier déclencheur (ici) ou au démontage (`ChargeurZoom`) : toutes les écoutes et
 *   l'observateur s'arrêtent d'un coup.
 * @param interaction tenue dès la première interaction, même si elle a eu lieu avant l'arrivée de ce module.
 */
export function attendreCarte(
  cadre: Element,
  poser: (ilot: () => ComponentType<PropsIlotZoom>) => void,
  ecoute: AbortController,
  interaction: Promise<unknown>,
): void {
  const { signal } = ecoute;
  if (signal.aborted) return;
  const charger = () => {
    if (signal.aborted) return;
    ecoute.abort();
    void import("./ZoomCarte").then((m) => poser(() => m.default));
  };
  void interaction.then(charger);
  if (typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && charger(), {
      rootMargin: "200px",
    });
    io.observe(cadre);
    signal.addEventListener("abort", () => io.disconnect());
  }
}
