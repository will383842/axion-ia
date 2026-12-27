"use client";
// use-client: écoute des envois de formulaires (capture sur window) et message d'état en consultation.

// « Voir en tant que » : CONFORT côté navigateur, jamais la garde réelle (le serveur refuse
// lui-même toute écriture en consultation, `etatEmprunt`).
//   · remplit les champs `retour` du bandeau avec la page courante ;
//   · en consultation sur un apporteur réel, arrête l'envoi des formulaires de l'espace AVANT
//     React (écoute en capture sur `window`) et dit pourquoi, au lieu d'un message d'erreur
//     trompeur. Les formulaires du bandeau (`data-emprunt`) et les recherches en GET passent.
//     Une action lancée sans formulaire (bouton à `onClick`) n'est pas arrêtée ici : le serveur
//     la refuse, et l'écran montre alors son propre message d'erreur.

import { useEffect, useState } from "react";

export function GardeConsultation({
  bloquer,
  message,
}: {
  bloquer: boolean;
  message: string;
}): React.JSX.Element | null {
  const [vu, setVu] = useState(false);

  useEffect(() => {
    for (const el of document.querySelectorAll<HTMLInputElement>("input[data-emprunt-retour]")) {
      el.value = window.location.pathname;
    }
    if (!bloquer) return;
    const arreter = (e: Event): void => {
      const cible = e.target;
      if (!(cible instanceof HTMLFormElement) || cible.hasAttribute("data-emprunt")) return;
      // Recherche et filtres (`<form method="get">` natif, ex. supports) : de la navigation.
      const action = cible.getAttribute("action") ?? "";
      if (cible.method.toLowerCase() === "get" && !action.startsWith("javascript:")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setVu(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("submit", arreter, true);
    return () => window.removeEventListener("submit", arreter, true);
  }, [bloquer]);

  if (!vu) return null;
  return (
    <p
      role="alert"
      className="border-terracotta mx-auto mt-3 max-w-[1280px] rounded-lg border-2 px-3 py-2 text-[18px] font-semibold"
    >
      {message}{" "}
      <a
        href="#emprunt-agir"
        className="inline-flex min-h-[44px] items-center underline underline-offset-2"
      >
        « Agir à sa place »
      </a>
    </p>
  );
}
