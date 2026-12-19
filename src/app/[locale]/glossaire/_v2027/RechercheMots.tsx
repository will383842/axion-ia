"use client"; // use-client: filtre local de la liste rendue par le serveur (état de saisie)

import { useState, useSyncExternalStore } from "react";
import { Picto2027 } from "./Pictos";

const normaliser = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/**
 * Recherche d'un mot dans l'index du hub (maquette `maquette-glossaire.html`) : filtre les 105 définitions déjà présentes
 * dans le HTML (elles restent toutes dans la page pour les moteurs), ouvre les familles qui répondent, annonce le nombre
 * de mots trouvés. Sans JavaScript : le formulaire envoie à la recherche du site et le lien « Voir les mots » reste visible.
 */
const jamais = () => () => {};

export function RechercheMots() {
  const [q, setQ] = useState("");
  const [message, setMessage] = useState("");
  // Faux au rendu serveur et à l'hydratation, vrai ensuite : le lien « Voir les mots » ne sert que sans JavaScript.
  const js = useSyncExternalStore(
    jamais,
    () => true,
    () => false,
  );

  function filtrer(valeur: string) {
    setQ(valeur);
    const mots = Array.from(document.querySelectorAll<HTMLElement>(".gr-idx dl > div"));
    const familles = Array.from(document.querySelectorAll<HTMLDetailsElement>(".gr-idx details"));
    const requete = normaliser(valeur.trim());
    let trouves = 0;
    for (const m of mots) {
      const ok = !requete || normaliser(m.textContent ?? "").includes(requete);
      m.hidden = !ok;
      if (ok) trouves += 1;
    }
    for (const f of familles) {
      const visibles = f.querySelectorAll("dl > div:not([hidden])").length;
      f.hidden = visibles === 0;
      if (requete && visibles > 0) f.open = true;
    }
    setMessage(
      !requete
        ? ""
        : trouves > 0
          ? `${trouves} mot${trouves > 1 ? "s" : ""} trouvé${trouves > 1 ? "s" : ""}`
          : "Aucun mot trouvé. Une personne de l’équipe vous répond.",
    );
  }

  return (
    <>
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
          value={q}
          onChange={(e) => filtrer(e.target.value)}
        />
        <output id="gr-n" aria-live="polite">
          {message}
        </output>
      </form>
      {js ? null : (
        <p className="gr-act">
          <a className="p27-btn gr-btn-clair" href="#mots">
            Voir les mots
          </a>
        </p>
      )}
    </>
  );
}
