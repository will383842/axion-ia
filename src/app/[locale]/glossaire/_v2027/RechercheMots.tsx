"use client";
// use-client: filtre en direct de l'index des mots

/**
 * Champ « Rechercher un mot » du héros du glossaire (maquette 29) : filtre en direct l'index des mots, déjà dans la page
 * (lisible sans JavaScript). Sans JavaScript, le formulaire envoie la recherche à la page de recherche du site.
 * Ouvre aussi la famille visée par une ancre (`#famille-…`, `#<mot>`).
 */
import { useEffect, useRef, useState } from "react";
import { Picto2027 } from "./Pictos";

const sansAccent = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function RechercheMots() {
  const [message, setMessage] = useState("");
  const ouverts = useRef<boolean[]>([]);

  useEffect(() => {
    const ouvrirCible = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const e = id ? document.getElementById(id) : null;
      if (!e) return;
      const d = e.tagName === "DETAILS" ? (e as HTMLDetailsElement) : e.closest("details");
      if (d) d.open = true;
      e.scrollIntoView();
    };
    ouvrirCible();
    const clic = (ev: MouseEvent) => {
      const a = (ev.target as Element | null)?.closest?.('a[href^="#famille-"]');
      if (!a) return;
      const e = document.getElementById(a.getAttribute("href")?.slice(1) ?? "");
      if (e instanceof HTMLDetailsElement) e.open = true;
    };
    window.addEventListener("hashchange", ouvrirCible);
    document.addEventListener("click", clic);
    return () => {
      window.removeEventListener("hashchange", ouvrirCible);
      document.removeEventListener("click", clic);
    };
  }, []);

  function filtrer(valeur: string) {
    const q = sansAccent(valeur.trim());
    const groupes = Array.from(document.querySelectorAll<HTMLDetailsElement>(".gr-idx details"));
    if (ouverts.current.length === 0 && q) ouverts.current = groupes.map((g) => g.open);
    let k = 0;
    for (const l of document.querySelectorAll<HTMLElement>(".gr-idx dl>div")) {
      const ok = !q || sansAccent(l.textContent ?? "").includes(q);
      l.hidden = !ok;
      if (ok) k++;
    }
    groupes.forEach((g, i) => {
      const v = g.querySelectorAll("dl>div:not([hidden])").length;
      g.hidden = v === 0;
      if (q && v) g.open = true;
      if (!q) g.open = ouverts.current[i] ?? g.open;
    });
    if (!q) ouverts.current = [];
    setMessage(
      q
        ? k
          ? `${k} mot${k > 1 ? "s" : ""} trouvé${k > 1 ? "s" : ""}`
          : "Aucun mot trouvé. Une personne de l’équipe vous répond."
        : "",
    );
  }

  return (
    <form
      className="gr-rech"
      role="search"
      action="/fr/recherche"
      method="get"
      onSubmit={(e) => e.preventDefault()}
    >
      <label className="gr-sr" htmlFor="gr-q">
        Rechercher un mot
      </label>
      <Picto2027 nom="recherche" />
      <input
        id="gr-q"
        name="q"
        type="search"
        placeholder="Rechercher un mot"
        autoComplete="off"
        onChange={(e) => filtrer(e.target.value)}
      />
      <output id="gr-n" aria-live="polite">
        {message}
      </output>
    </form>
  );
}
