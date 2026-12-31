/**
 * Les scripts tiers (Clarity, pixel Meta, LinkedIn) suivent eux-mêmes les navigations internes et
 * ne se déchargent pas. Une fois l'un d'eux chargé, entrer sur une page privée se fait donc par un
 * chargement complet du document : l'adresse privée n'existe jamais là où ils tournent.
 */

import {
  pagePrivee,
  requetePorteUnSecret,
  urlEstConsoleAdmin,
  urlPorteUnSecret,
} from "@/lib/analytics/routes-privees";

interface Traceurs {
  clarity?: (commande: string) => void;
  fbq?: unknown;
  _linkedin_partner_id?: unknown;
}

export function traceursTiersCharges(): boolean {
  const w = window as unknown as Traceurs;
  return Boolean(w.clarity || w.fbq || w._linkedin_partner_id);
}

const privee = ({ pathname, search }: URL | Location) =>
  urlPorteUnSecret(pathname) || urlEstConsoleAdmin(pathname) || requetePorteUnSecret(search);

function arreterEnregistrement(): void {
  try {
    (window as unknown as Traceurs).clarity?.("stop");
  } catch {
    // Le chargement complet qui suit suffit.
  }
}

export interface EffetsNavigation {
  aller(url: string): void;
  remplacer(url: string): void;
  recharger(): void;
}

export const NAVIGATEUR: EffetsNavigation = {
  aller: (url) => window.location.assign(url),
  remplacer: (url) => window.location.replace(url),
  recharger: () => window.location.reload(),
};

export function installerGardeNavigation(effets: EffetsNavigation = NAVIGATEUR): () => void {
  let active = true;

  const garder = (methode: "pushState" | "replaceState", partir: (url: string) => void) => {
    const origine = window.history[methode];
    const enveloppe: History["pushState"] = function (this: History, etat, titre, url) {
      if (active && url != null && traceursTiersCharges()) {
        const cible = new URL(url, window.location.href);
        if (
          cible.origin === window.location.origin &&
          (cible.pathname !== window.location.pathname ||
            cible.search !== window.location.search) &&
          privee(cible)
        ) {
          arreterEnregistrement();
          partir(cible.href);
          return;
        }
      }
      origine.call(this, etat, titre, url);
    };
    window.history[methode] = enveloppe;
    return () => {
      // Une enveloppe posée après la nôtre nous appelle encore : on reste, inactifs.
      if (window.history[methode] === enveloppe) window.history[methode] = origine;
    };
  };

  const retirerPush = garder("pushState", (url) => effets.aller(url));
  const retirerReplace = garder("replaceState", (url) => effets.remplacer(url));

  // En capture sur `window` : passe avant les écouteurs des scripts tiers.
  const retour = (e: PopStateEvent) => {
    if (!traceursTiersCharges() || !privee(window.location)) return;
    e.stopImmediatePropagation();
    arreterEnregistrement();
    effets.recharger();
  };
  window.addEventListener("popstate", retour, true);

  return () => {
    active = false;
    window.removeEventListener("popstate", retour, true);
    retirerReplace();
    retirerPush();
  };
}

/**
 * Filet pour la console dont le préfixe n'annonce rien : sa coquille n'est connue qu'affichée.
 * `avant` : l'adresse au passage précédent. Inchangée, rien à faire : chargement direct (pas de
 * boucle), ou départ déjà lancé par la garde, qu'un rechargement annulerait.
 */
export function rechargerSiPrivee(avant: string | null): void {
  const chemin = window.location.pathname;
  if (avant === null || avant === chemin) return;
  if (traceursTiersCharges() && pagePrivee(chemin)) NAVIGATEUR.recharger();
}

/**
 * `document.referrer` d'une page de notre site peut être une page privée (jeton, console, dont le
 * préfixe ne se devine pas) : il est réduit à l'origine avant que quiconque le lise.
 */
export function masquerProvenanceInterne(): void {
  try {
    if (!document.referrer) return;
    const origine = new URL(document.referrer).origin;
    if (origine !== window.location.origin) return;
    Object.defineProperty(document, "referrer", { configurable: true, get: () => `${origine}/` });
  } catch {
    // Provenance illisible : rien à masquer.
  }
}
