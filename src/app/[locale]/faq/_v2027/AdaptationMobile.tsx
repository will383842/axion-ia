"use client";
// use-client: repli des textes secondaires au téléphone

/**
 * Adaptations au téléphone des maquettes (≤ 767 px) : les `<details data-m>` démarrent repliés (ouverts à l'ordinateur),
 * et les rangées qui défilent (`.fq-mcar`) deviennent des régions au clavier, avec leur nom. Sans JavaScript, tout reste
 * lisible (ouvert). Le contenu n'est jamais retiré de la page.
 */
import { useEffect } from "react";

export function AdaptationMobile() {
  useEffect(() => {
    const mq = window.matchMedia("(max-width:767px)");
    const details = Array.from(document.querySelectorAll<HTMLDetailsElement>("details[data-m]"));
    const ouverts = details.map((d) => d.open);
    const rangees = Array.from(document.querySelectorAll<HTMLElement>(".fq-mcar"));
    const appliquer = () => {
      details.forEach((d, i) => {
        d.open = mq.matches ? false : (ouverts[i] ?? d.open);
      });
      for (const r of rangees) {
        if (mq.matches) {
          const titre = r.closest("section")?.querySelector("h2")?.textContent ?? "Contenu";
          r.setAttribute("tabindex", "0");
          r.setAttribute("aria-label", `${titre} : faire défiler`);
        } else {
          r.removeAttribute("tabindex");
          r.removeAttribute("aria-label");
        }
      }
    };
    appliquer();
    mq.addEventListener("change", appliquer);
    return () => mq.removeEventListener("change", appliquer);
  }, []);
  return null;
}
