## Restes de la refonte équipe

- Pied global : lien « Plan du site » → `/sitemap-index.xml` (au lieu d'un 301) ; la question « collaboratrice ou collaborateur d'Axion-IA.com » y était déjà.
- Fiche collaborateur : un seul pied (le pied V4) ; le pied global est masqué par l'attribut `data-chrome="pied-public"` ; « Nous écrire » ajouté au pied V4.
- `/devenir-commercial-ia` : « En bref » lit `en-bref-apporteurs.ts` ; Axion-IA.com en entier sur les landings ; test ajouté.
- E-mail « Votre page web est en ligne » : contient déjà le lien direct (bouton + adresse), couvert par `apporteur-page-en-ligne.spec.tsx`.
- `/a-propos`, `/memo-isere` : « réseau d'indépendants », « apporteur d'affaires » et « Axion-IA » seul corrigés.

Tests concernés verts (208 fichiers), prettier et eslint passés.
