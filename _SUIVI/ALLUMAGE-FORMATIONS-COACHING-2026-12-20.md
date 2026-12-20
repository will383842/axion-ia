# Allumage formations / formation-fiche / coaching : PRÊT (20/12/2026, 2e passage)

Les trois clés (`formations`, `formation-fiche`, `coaching`) sont à « nouvelle » dans `src/lib/refonte/pages.ts`. Les trois pages sont refaites à l'identique des maquettes de `refonte-2027` (axion-plans-prive, `20-formations/` et `21-coaching/`, corrigées le 19/12, commit `6b0b3c80`), à 390 et à 1440 px. Elles s'allument chacune pour elle-même : une clé repassée à « ancienne » n'entraîne pas les deux autres.

## Ce qui a été refait

- **Hub `/fr/formations`** : H1 de la maquette « Formation IA en entreprise : des équipes plus productives. » (trait souligné sous « productives »), ligne d'appui, illustration `carte-formations.svg` avec les trois tuiles 4 / 9 / 8 qui la chevauchent, bande brique sous le héros, pictogrammes à deux traits de la maquette (sprite de l'accueil + `t-spark`), cartes générales qui défilent au téléphone (CSS seul), FAQ « Vos questions sur les Formations IA » (3 questions puis « Plus de questions » au téléphone, les 7 dans le HTML), fin « Des équipes plus productives ? » avec la scène de nuit (`nuit-d.svg` / `nuit-m.svg`, mêmes fichiers que l'accueil), mise à jour au 19 décembre.
- **Fiche `/fr/formations/<slug>`** : même héros illustré, avant / après illustré, situations avec leur pictogramme, modules, barre du temps, FAQ à trois puis « Plus de questions », « Accessibilité », « D'autres métiers » avec pictogrammes, fin à scène de nuit. La fiche exemple (RH) reprend mot pour mot les textes de la maquette (appui, six situations, quatre modules, titres) ; les 20 autres fiches gardent leurs textes du catalogue.
- **Coaching `/fr/un-a-un`** : H1 de la maquette « Coaching IA : en une journée, vos tâches allégées. », illustration `carte-coaching-ia.svg`, « En bref » ouvert à l'ordinateur et absent du téléphone, titres « Dirigeant ou collaborateur : du temps rendu » et « Quatre temps pour reprendre la main », cartes qui défilent au téléphone, dégradé des cartes vedettes, FAQ « Vos questions sur le Coaching IA », fin à scène de nuit avec la liste de tâches à cocher.

## Décisions prises (à confirmer par Williams si besoin)

- **H1 : la maquette prime sur la FICHE-SEO** (consigne du 20/12). La balise `<title>` ne change pas : « Formation IA en entreprise, sur vos dossiers » (hub) et « Coaching IA : dirigeant ou collaborateur » (coaching), identiques à celles de la maquette.
- **Carte de France du coaching** : le composant existant (`CarteHub`, membres publiés seulement) est gardé à la place de l'image statique `carte-unique-axion.svg` de la maquette, pour ne montrer aucune personne qui ne soit réelle. Sans membre publié, la carte n'apparaît pas et les liens vers les régions restent.
- **Premier contact** : la phrase vient de `PREMIER_CONTACT` (`offre.ts`) : « gratuit, sans engagement » (la maquette écrit « gratuit et sans engagement »). Une seule source, comme avant.
- **« Prix affiché » et non « prix public »** dans la FAQ du coaching : le garde-fou `prix-pages-publiques` (R4) refuse « prix public ».
- **Points de pagination des cartes qui défilent** (maquette, au téléphone) : non repris, ils demandent du JavaScript ; la consigne est 0 Ko de JS ajouté.
- **Rythme vertical** : celui du socle (`--sec-v`, pages modèles du 19/12), pas les 118 px de la maquette à 1440 px ; les pages sont donc un peu moins hautes que la maquette à l'ordinateur.

## Mesures

- 0 composant client ajouté, 0 `use client`, 0 Ko de JavaScript ajouté (seuls des SVG et du CSS statiques : 2 illustrations, la feuille de chaque page).
- Le hub, 11 fiches (4 générales, RH, finance, IT, santé, BTP, banque-assurance, séminaire) et le coaching ont été parcourus : 200, un seul H1, aucun débordement horizontal, aucune image cassée, aucune erreur de page, à 390 et 1440 px.
- Captures comparées maquette | page : `_SUIVI/captures-allumage-formations-coaching/` (6 fichiers).
- Suite vitest complète lancée (6 269 fichiers) : 6 260 verts. Les deux échecs de cette famille (`pages-socle`, `socle-refonte`, assertions « seules 3 pages allumées ») sont corrigés et repassent. Restent 4 fichiers hors périmètre, sans lien avec le diff : `score.spec` et `filtre-sortie.spec` (tests de temps linéaire, machine lente), `url-extractor.spec` (réseau bloqué), `console-editoriale-redirige-vers-studio` (compare à un `origin/main` local périmé).
- Tests : `formations-2027.spec.tsx` (interrupteur à « nouvelle », H1 du hub) et `coaching-2027.spec.tsx` (H1, illustration du héros) adaptés ; `tsc --noEmit`, ESLint et Prettier verts sur les fichiers touchés.

## Reste hors périmètre de ce lot

- Police Manrope 800 : dans l'environnement de contrôle seuls les graisses 400 et 600 se chargeaient, les titres y paraissent donc plus légers que sur la maquette ; réglage global du site, pas de cette famille.
