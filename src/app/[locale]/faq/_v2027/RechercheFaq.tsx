"use client";
// use-client: recherche en direct des questions

/**
 * Champ « Rechercher une question » du hub FAQ (maquette 24-faq) : filtre en direct l'index des 87 questions (déjà dans
 * la page, lisible sans JavaScript). Sans JavaScript, le formulaire envoie la recherche à la page de recherche du site.
 * Au téléphone (≤ 767 px), les sujets de l'index démarrent repliés, comme dans la maquette.
 */
import { useEffect, useRef, useState } from "react";

import { Pic } from "./icones";

const sansAccent = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function RechercheFaq() {
  const [message, setMessage] = useState("");
  const ouverts = useRef<boolean[] | null>(null);

  useEffect(() => {
    const groupes = Array.from(document.querySelectorAll<HTMLDetailsElement>(".fq-idx details"));
    ouverts.current = groupes.map((g) => g.open);
    const mq = window.matchMedia("(max-width:767px)");
    const appliquer = () => {
      groupes.forEach((g, i) => {
        g.open = mq.matches ? false : (ouverts.current?.[i] ?? g.open);
      });
    };
    appliquer();
    mq.addEventListener("change", appliquer);
    return () => mq.removeEventListener("change", appliquer);
  }, []);

  function filtrer(valeur: string) {
    const q = sansAccent(valeur.trim());
    const lis = Array.from(document.querySelectorAll<HTMLLIElement>(".fq-idx li"));
    const groupes = Array.from(document.querySelectorAll<HTMLDetailsElement>(".fq-idx details"));
    let k = 0;
    for (const l of lis) {
      const ok = !q || sansAccent(l.textContent ?? "").includes(q);
      l.hidden = !ok;
      if (ok) k++;
    }
    groupes.forEach((g, i) => {
      const v = g.querySelectorAll("li:not([hidden])").length;
      g.hidden = v === 0;
      if (q && v) g.open = true;
      if (!q) g.open = ouverts.current?.[i] ?? g.open;
    });
    setMessage(
      q
        ? k
          ? `${k} question${k > 1 ? "s" : ""} trouvée${k > 1 ? "s" : ""}`
          : "Aucune question trouvée. Une personne de l’équipe vous répond."
        : "",
    );
  }

  return (
    <form
      className="fq-rech"
      role="search"
      action="/fr/recherche"
      method="get"
      onSubmit={(e) => e.preventDefault()}
    >
      <label className="fq-rech-l" htmlFor="f-q">
        Rechercher une question
      </label>
      <Pic nom="search" className="fq-rech-i" />
      <input
        id="f-q"
        name="q"
        type="search"
        placeholder="Rechercher une question"
        autoComplete="off"
        onChange={(e) => filtrer(e.target.value)}
      />
      <output id="f-n" aria-live="polite">
        {message}
      </output>
    </form>
  );
}
