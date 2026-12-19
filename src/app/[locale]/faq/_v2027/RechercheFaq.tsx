"use client"; // use-client: filtre local de la liste rendue par le serveur (état de saisie)

/**
 * Champ « Rechercher une question » du hub FAQ (maquette 24-faq) : filtre l'index complet déjà rendu côté serveur
 * (`.fq-idx`), sans réseau. Sans JavaScript, l'index reste entièrement lisible. Seul JavaScript client de la FAQ.
 */
import { useState } from "react";

import { Pic } from "./icones";

const plat = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function RechercheFaq() {
  const [etat, setEtat] = useState("");

  function filtrer(valeur: string) {
    const q = plat(valeur.trim());
    const groupes = Array.from(document.querySelectorAll<HTMLDetailsElement>(".fq-idx details"));
    let trouvees = 0;
    for (const g of groupes) {
      if (!("fqOuvert" in g.dataset)) g.dataset.fqOuvert = g.open ? "1" : "0";
      let visibles = 0;
      for (const li of Array.from(g.querySelectorAll<HTMLLIElement>("li"))) {
        const ok = !q || plat(li.textContent ?? "").includes(q);
        li.hidden = !ok;
        if (ok) visibles += 1;
      }
      g.hidden = visibles === 0;
      trouvees += visibles;
      g.open = q ? visibles > 0 : g.dataset.fqOuvert === "1";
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
    <form className="fq-rech" role="search" onSubmit={(e) => e.preventDefault()}>
      <label className="fq-rech-l" htmlFor="f-q">
        Rechercher une question
      </label>
      <Pic nom="search" className="fq-rech-i" />
      <input
        id="f-q"
        type="search"
        placeholder="Rechercher une question"
        autoComplete="off"
        onChange={(e) => filtrer(e.target.value)}
      />
      <output id="f-n" aria-live="polite">
        {etat}
      </output>
    </form>
  );
}
