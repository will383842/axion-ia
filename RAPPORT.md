# Rapport FIX-4230-E2E-B

Tête poussée de la branche de travail : `fe9bb2f31dd0b1e871bdccc9e5298f99115407fa`

## 1. CLS = 0.00093 sur « arrivée par #formulaire »
Cause (mesurée avec un observateur `layout-shift`, page lancée en local, mobile) : la police des pages v2027
(`@font-face` « Manrope 2027 » de `socle-2027.css`) n'était découverte qu'avec la feuille de style et arrivait
après le premier affichage. Au changement de police, le texte du formulaire (étoiles, libellé « Votre message »,
note, « (facultatif) ») glissait de quelques pixels en largeur.
Correctif : `preload` du fichier de police dans `contact/_v2027/Corps.tsx` (même fichier que le site, aucun octet de plus).
Le seuil du test n'est pas touché. Après correctif : CLS = 0 à 390 px et à 1440 px, plusieurs passages (avant : 0,00023 et 0,00020).
Garde : test unitaire dans `contact-2027.spec.tsx` ; il rougit quand le préchargement est retiré (vérifié).

## 2. Hub : « noindex » attendu, « index, follow » reçu
Cause : le code du hub est juste (sous le seuil de 2, `robots` = noindex, follow ; garde unitaire déjà présente dans
`hubs-par-type.spec.tsx`). C'est la sonde du test qui ne suivait plus la décision de la PR : sans fiche, le hub répond
maintenant 307 vers /contact. `request.get` suivait le renvoi, lisait la page contact (200, « index, follow ») et le
sondage « attendre 200 » passait trop tôt.
Correctif : la sonde `robots()` ne suit plus les renvois (`maxRedirects: 0`) ; elle attend donc le vrai 200 du hub.
Comportement conservé : un hub retiré ou sans fiche renvoie en 307, jamais de 404.

## Tests (résultats réels)
- vitest : contact, equipe (app et lib), tests/unit/refonte : 120 fichiers, 1485 tests verts.
- tests/unit/ci en entier : 254 fichiers verts, 1 ignoré.
- tsc : propre. Prettier et ESLint des fichiers touchés : propres.
- Mesure CLS locale (serveur de développement, Chromium) : 0 sur la page contact. 
- e2e : `equipe-repli-contact.spec.ts` : l'équivalent a été mesuré à la main (voir ci-dessus), le spec lui-même non joué (pas de base semée). `equipe-hubs-type.spec.ts` : NON JOUÉ (base et console admin absentes de ce bac à sable) ; correction relue seulement.
