/**
 * Le panneau, en DOM direct : il sert des pages à racines différentes, sans React ni Tailwind.
 * Tout texte passe par `textContent`, jamais par du HTML.
 */
import { lienGmail, lienOutlook, lireMailto } from "./lire-mailto";
import s from "./panneau.module.css";

let fermerCourant: (() => void) | null = null;

function creer<K extends keyof HTMLElementTagNameMap>(
  balise: K,
  classe: string | undefined,
  texte?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(balise);
  if (classe) el.className = classe;
  if (texte) el.textContent = texte;
  return el;
}

/** Ouvre le panneau pour ce lien. Rend de quoi le fermer (sans effet si rien n'est ouvert). */
export function ouvrirPanneau(lien: HTMLAnchorElement): () => void {
  const lu = lireMailto(lien.getAttribute("href") ?? "");
  if (!lu) return () => {};
  fermerCourant?.();

  const boite = creer("div", s.panneau);
  boite.setAttribute("role", "dialog");
  boite.setAttribute("aria-labelledby", "aide-mailto-titre");
  boite.tabIndex = -1;
  // Jamais dans les enregistrements de mesure d'audience.
  boite.setAttribute("data-clarity-mask", "True");

  const titre = creer("p", s.titre, "Votre messagerie ne s’est pas ouverte ? Écrivez à");
  titre.id = "aide-mailto-titre";
  const adresse = creer("p", s.adresse, lu.adresse);
  const etat = creer("p", s.etat);
  etat.setAttribute("aria-live", "polite");

  const copier = creer("button", s.bouton, "Copier l’adresse");
  copier.type = "button";
  copier.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lu.adresse);
      etat.textContent = "Adresse copiée";
    } catch {
      const zone = document.createRange();
      zone.selectNodeContents(adresse);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(zone);
      etat.textContent = "Copie impossible : l’adresse est sélectionnée, copiez-la à la main.";
    }
  });

  const actions = creer("div", s.actions);
  actions.append(copier);
  for (const [nom, href] of [
    ["Ouvrir dans Gmail", lienGmail(lu)],
    ["Ouvrir dans Outlook", lienOutlook(lu)],
  ] as const) {
    // Un bouton, pas un lien : l'adresse, l'objet et le corps ne sont dans aucun `href`, que la
    // mesure d'audience pourrait lire. Le clic ne remonte pas non plus jusqu'à elle.
    const ouvrir = creer("button", s.bouton, nom);
    ouvrir.type = "button";
    ouvrir.addEventListener("click", () => window.open(href, "_blank", "noopener,noreferrer"));
    for (const type of ["click", "auxclick"])
      ouvrir.addEventListener(type, (e) => e.stopPropagation());
    actions.append(ouvrir);
  }

  const bouton = creer("button", s.fermer, "Fermer");
  bouton.type = "button";

  const fermer = () => {
    if (fermerCourant !== fermer) return;
    fermerCourant = null;
    document.removeEventListener("keydown", auClavier);
    const avaitLeFocus = boite.contains(document.activeElement);
    boite.remove();
    if (avaitLeFocus && lien.isConnected) lien.focus({ preventScroll: true });
  };
  const auClavier = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    // Échap vaut « fermer le panneau » : le focus revient au lien, d'où qu'il soit.
    boite.focus({ preventScroll: true });
    fermer();
  };
  bouton.addEventListener("click", fermer);
  document.addEventListener("keydown", auClavier);

  boite.append(titre, adresse, actions, etat, bouton);
  document.body.append(boite);
  fermerCourant = fermer;
  boite.focus({ preventScroll: true });
  return fermer;
}
