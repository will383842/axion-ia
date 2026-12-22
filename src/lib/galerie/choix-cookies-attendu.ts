/**
 * Fiche d'image, téléphone : le bandeau cookies couvrait le bouton « Télécharger JPG ». Tant que le choix n'est pas
 * fait, `galerie-fiche.css` resserre la fiche pour que le bouton tienne au-dessus du bandeau.
 *
 * Le bandeau est écrit dans le HTML APRÈS la fiche : une règle qui attend de le voir (`:has()`) déplacerait le bouton
 * une fois la page peinte (CLS +0,05 à +0,16 mesuré). Ce script, premier enfant de la fiche, pose donc le verdict sur
 * elle avant son premier affichage : `data-bandeau="attendu"` ou `"fait"`. Il LIT seulement si un choix existe ; il
 * n'écrit rien et ne change rien au consentement. Navigation interne : React ne joue pas ce script, aucun attribut,
 * et la règle `:has()` prend le relais (bandeau et fiche sont alors déjà là, rien ne bouge).
 *
 * Clé recopiée de `CookieConsent.tsx` (module client, illisible depuis un composant serveur) : égalité tenue par un test.
 */
export const CLE_CHOIX_COOKIES = "axion-cookie-consent-v2";

export const SCRIPT_CHOIX_ATTENDU = [
  "(function(){",
  `var K=${JSON.stringify(CLE_CHOIX_COOKIES)},s=document.currentScript,v=null;`,
  "try{v=localStorage.getItem(K)}catch(e){}",
  'try{v=v||document.cookie.indexOf(K+"=")>=0}catch(e){}',
  'if(s&&s.parentElement)s.parentElement.setAttribute("data-bandeau",v?"fait":"attendu")',
  "})();",
].join("");
