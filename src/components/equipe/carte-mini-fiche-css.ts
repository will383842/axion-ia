/**
 * Feuille de la petite fiche de la carte (equipe.mini_fiche_carte), rendue en ligne par le serveur
 * seulement quand l'interrupteur est allumé : un import CSS dans `CarteFrance.tsx` ferait entrer du JavaScript
 * client dans le chunk de /fr/equipe (mesuré : +4,6 kB gz). Zéro JavaScript côté navigateur.
 * Souris et clavier : survol et focus ; écran tactile : un bouton radio caché, le premier appui ouvre la fiche.
 * Le point n'utilise ni transform ni overflow : la feuille du bas (sous 600 px) reste fixe par rapport à l'écran.
 */
export const CSS_MINI_FICHE = `.carte-mini-fiche__calque {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.carte-mini-fiche__point {
  position: absolute;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  pointer-events: auto;
}

.carte-mini-fiche__cible {
  position: relative;
  display: flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.carte-mini-fiche__cible:focus-visible {
  outline: 2.5px solid var(--color-mocha);
  outline-offset: -2px;
}

.carte-mini-fiche__radio:focus-visible + .carte-mini-fiche__tactile {
  outline: 2.5px solid var(--color-mocha);
  outline-offset: -2px;
}

.carte-mini-fiche__bulle {
  position: absolute;
  z-index: 20;
  display: none;
  width: 15rem;
  padding: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 0.5rem;
  background: var(--color-paper);
  color: var(--color-fg);
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.12);
  text-align: left;
  font-size: 0.875rem;
  line-height: 1.35;
  /* Ouverte vers l'intérieur de la carte : à droite et en bas par défaut. */
  left: 100%;
  top: 0;
}

.carte-mini-fiche__vers-gauche .carte-mini-fiche__bulle {
  left: auto;
  right: 100%;
}

.carte-mini-fiche__vers-haut .carte-mini-fiche__bulle {
  top: auto;
  bottom: 0;
}

.carte-mini-fiche__entete {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.carte-mini-fiche__photo {
  width: 64px;
  height: 64px;
  flex: none;
  object-fit: cover;
}

.carte-mini-fiche__prenom {
  display: block;
  font-weight: 600;
}

.carte-mini-fiche__role,
.carte-mini-fiche__ligne {
  display: block;
  color: var(--color-fg-soft);
}

.carte-mini-fiche__ligne {
  margin-top: 0.5rem;
  color: var(--color-fg);
}

.carte-mini-fiche__voir {
  display: inline-block;
  margin-top: 0.5rem;
  color: var(--color-fg);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

@media (hover: hover) {
  .carte-mini-fiche__tactile,
  .carte-mini-fiche__radio {
    display: none;
  }

  .carte-mini-fiche__point:hover .carte-mini-fiche__bulle,
  .carte-mini-fiche__point:focus-within .carte-mini-fiche__bulle {
    display: block;
  }
}

@media (hover: none) {
  .carte-mini-fiche__souris {
    display: none;
  }

  .carte-mini-fiche__radio {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
    padding: 0;
  }

  .carte-mini-fiche__radio:checked ~ .carte-mini-fiche__bulle {
    display: block;
  }
}

/* Sous 600 px : feuille ancrée en bas de l'écran, lisible à toute largeur. */
@media (max-width: 599px) {
  .carte-mini-fiche__bulle {
    position: fixed;
    left: 1rem;
    right: 1rem;
    top: auto;
    bottom: 1rem;
    width: auto;
  }

  .carte-mini-fiche__vers-gauche .carte-mini-fiche__bulle,
  .carte-mini-fiche__vers-haut .carte-mini-fiche__bulle {
    left: 1rem;
    right: 1rem;
    top: auto;
    bottom: 1rem;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .carte-mini-fiche__bulle {
    animation: carte-mini-fiche-apparition 120ms ease-out;
  }
}

@keyframes carte-mini-fiche-apparition {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
`;
