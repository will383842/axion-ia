"use client"; // use-client: filtre local de la liste rendue par le serveur (état de saisie)

/**
 * Champ « Chercher une question » du hub du centre d'aide (maquette 38-legal-aide) : filtre la liste « Toutes les
 * questions » déjà rendue côté serveur (`#a-liste`), sans réseau. Sans JavaScript, la liste reste entière.
 */
import { useState } from "react";

import { PicAide } from "./icones-aide";

const plat = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function RechercheAide() {
  const [etat, setEtat] = useState("");

  function filtrer(valeur: string) {
    const q = plat(valeur.trim());
    let trouvees = 0;
    for (const li of Array.from(document.querySelectorAll<HTMLLIElement>("#a-liste > li"))) {
      const ok = !q || plat(li.textContent ?? "").includes(q);
      li.hidden = !ok;
      if (ok) trouvees += 1;
    }
    setEtat(
      !q
        ? ""
        : trouvees > 0
          ? `${trouvees} question${trouvees > 1 ? "s" : ""} trouvée${trouvees > 1 ? "s" : ""}`
          : "Aucune question trouvée. Une personne de l’équipe vous répond.",
    );
  }

  return (
    <form className="ai-rech" role="search" onSubmit={(e) => e.preventDefault()}>
      <label className="ai-sr" htmlFor="a-q">
        Chercher une question
      </label>
      <PicAide nom="loupe" className="ai-rech-i" />
      <input
        id="a-q"
        type="search"
        placeholder="Chercher une question"
        autoComplete="off"
        enterKeyHint="search"
        onChange={(e) => filtrer(e.target.value)}
      />
      <output id="a-n" aria-live="polite">
        {etat}
      </output>
    </form>
  );
}
