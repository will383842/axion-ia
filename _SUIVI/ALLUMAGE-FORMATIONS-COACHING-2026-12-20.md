# Allumage formations / formation-fiche / coaching : RESTE (20/12/2026)

Les trois clés (`formations`, `formation-fiche`, `coaching`) restent à « ancienne ».

Mesuré sur un build `main` (43ac4efe) avec les trois clés à « nouvelle », comparé aux maquettes de `refonte-2027` (axion-plans-prive, 1dba7776), à 390 et 1440 px. Les trois pages répondent 200, sans débordement horizontal, sans image cassée, sans erreur console, sans terme interdit (le seul « gratuit » est la phrase officielle du premier contact).

Les écarts à la maquette, tous visibles :

- **Hub** : H1 maquette « Formation IA en entreprise : des équipes plus productives » (code : « …sur vos dossiers. », conforme à FICHE-SEO, qui contredit donc la maquette : décision de Will). Illustration du héros (`visuels/dir-a/carte-formations.svg`) absente, bande brique sous le héros absente, scène de fin (`nuit-d.svg`/`nuit-m.svg`) absente, FAQ à 6 questions au lieu de 3 + « Plus de questions », hauteur 390 px : 8 629 contre 6 022.
- **Coaching** : H1 maquette « …en une journée, vos tâches allégées. » (code : « …une journée à deux, sur vos vraies tâches »), illustration `carte-coaching-ia.svg` absente (le code porte un autre dessin), encadré « en bref » différent, section « Dirigeant ou collaborateur » différente.
- **Fiche** : mêmes manques (illustration du héros, scène de fin).
- Les SVG de ces pages ne sont pas encore copiés dans `public/refonte/pages/`.

À faire avant d'allumer : aligner `CorpsHub`, `CorpsFiche`, `Corps` (coaching) et leurs CSS sur les maquettes actuelles, copier les visuels, trancher les deux H1, puis passer les clés à « nouvelle » et adapter `formations-2027.spec.tsx` (assertions « ancienne »).
