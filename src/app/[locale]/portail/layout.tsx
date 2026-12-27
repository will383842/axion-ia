/**
 * Portail stagiaire — présentation et `noindex`.
 *
 * ## ⚠️ Ce fichier ne protège RIEN, et c'est important de le savoir
 *
 * Sa première version affirmait « aucune analytique, aucun chat, ni en-tête ni
 * pied de page ». C'était faux : dans l'App Router, un layout imbriqué s'AJOUTE
 * à son parent, il ne le remplace jamais. Le portail continuait donc d'hériter
 * de `<Plausible />`, `<Clarity />`, `<WebVitals />` et du reste — pendant que
 * ce commentaire assurait le contraire.
 *
 * C'est le genre de faux exactement qui traverse une revue : on lit la promesse,
 * on coche, on passe. Vérifié en production sur une page de structure identique
 * (`/fr/espace-formateur/connexion`) : le HTML servi contenait bien le script
 * Plausible, un en-tête et un pied de page publics.
 *
 * ## Où la protection vit réellement
 *
 * Dans `src/lib/analytics/routes-privees.ts` (`urlPorteUnSecret`), appelée par
 * CHAQUE composant qui transmet l'URL : `Plausible`, `Clarity`,
 * `RefererTracker`, `WebVitals`, `SpeculationRules`, `ChatWidgetMount`. La
 * garde ne peut pas être portée côté serveur : appeler `headers()` dans le
 * layout racine rendrait tout le site dynamique.
 *
 * ⚠️ Tout nouveau script tiers recevant l'URL doit passer par cette garde. Le
 * jeton vit dans le chemin, reste valable jusqu'à la fin de session + 48 h et
 * n'est pas à usage unique : qui le lit peut signer à la place du stagiaire.
 *
 * ## Éléments tiers de la coquille publique
 *
 * Le portail interdit TOUTE sortie réseau (parcours `06-stagiaire-mobile`), pas
 * seulement les fuites d'URL. Un élément tiers rendu par la coquille publique
 * (pied de page) doit porter `data-tiers` : la règle CSS ci-dessous le masque ici,
 * sans JavaScript (le layout racine ne peut pas lire `headers()`). Le masquage
 * n'évite l'appel réseau que si l'élément est paresseux (`loading="lazy"`) : un
 * sous-arbre `display:none` n'entre jamais dans le viewport.
 */

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Portail stagiaire — Axion-IA.com",
  robots: { index: false, follow: false },
  // L'adresse porte souvent un jeton : un lien interne ouvert dans un nouvel onglet ne transmet que
  // l'origine. Hérité par toutes les pages du portail (une page ne doit pas redéfinir `referrer`).
  // Ni `no-referrer` ni `same-origin` : l'origine doit rester transmise.
  referrer: "strict-origin",
};

/**
 * Masque, sur le portail, tout élément marqué comme tiers dans la coquille
 * publique. La règle est volontairement écrite sur l'ATTRIBUT et non sur un
 * sélecteur propre à un tiers : le prochain embarquement tiers marqué
 * `data-tiers` sera couvert sans qu'on ait à y repenser — et s'il ne l'est pas,
 * le parcours 06 rougira.
 *
 * `.portail-layout` est le crochet racine, comme `.admin-layout` côté console.
 */
const portailMasquerTiersCss = `
  body:has(.portail-layout) [data-tiers] { display: none !important; }
`.trim();

export default function PortailLayout({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="portail-layout min-h-screen bg-gray-50">
      <style dangerouslySetInnerHTML={{ __html: portailMasquerTiersCss }} />
      {children}
    </div>
  );
}
