// Consigne affichée quand la vérification anti-spam (Cloudflare Turnstile)
// n'aboutit pas, sur les deux formulaires de candidature. Elle doit dire quoi
// FAIRE : un candidat qui lit seulement « Captcha échoué » réessaie à
// l'identique et échoue partout, car Cloudflare juge la connexion, pas le
// navigateur. Recharger vient en dernier : la saisie y est perdue.

export const AIDE_ANTI_SPAM_FR =
  "La vérification anti-spam (Cloudflare) n'a pas abouti. Votre saisie est gardée. Si une case « Vérifiez que vous êtes humain » s'affiche au-dessus du bouton, cochez-la puis renvoyez. Sinon, désactivez votre bloqueur de publicité ou votre VPN pour ce site, puis renvoyez. En dernier recours, rechargez la page (votre saisie sera alors effacée) ou écrivez-nous à contact@axion-ia.com.";
export const NON_PARTIE_FR = "Votre candidature n'est pas encore partie. ";

export const AIDE_ANTI_SPAM_EN =
  "The anti-spam check (Cloudflare) did not complete. Your answers are kept. If a « Verify you are human » box appears above the button, tick it and send again. Otherwise, turn off your ad blocker or VPN for this site, then send again. As a last resort, reload the page (your answers will be cleared) or email us at contact@axion-ia.com.";
export const NON_PARTIE_EN = "Your application has not been sent yet. ";
