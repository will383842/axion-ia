#3797 A CORRIGER (à fermer, doublon de #3804) · #3804 A CORRIGER (E2 : plafond de 30) · #3808 BON · #3816 BON

Relecture unique, sans modifier les PR. Révisions lues : #3797 `25dbaec`, #3804 `2eaa0dd`, #3808 `c84e5c7`, #3816 `5e2c0cf`. Dernière CI des commits : verte pour #3797, #3804 et #3808. Les rouges « Gate B / couverture » vus sur les commits viennent des premiers runs, lancés en brouillon (« verdict non rendu »). #3816 est en brouillon : ses deux verdicts rouges sont normaux. Les chiffres de purge ci-dessous sont comptés à la main, aucun test n'a été lancé ici (pas de `node_modules`).

## Question E1 : doublon, ordre, fermeture de #3797

- **Doublon exact.** Les deux PR ajoutent `CHEMIN_PAGE_REJOINDRE = "/fr/devenir-commercial-ia"` dans `chemins-publics.ts` : même nom, même valeur, même endroit, avec en dernier dans `cheminsPublicsFiche`. Elles l'ajoutent aussi dans `revalider.ts` juste après `CHEMIN_PAGE_WILLIAMS`. Ce sont aussi les mêmes lignes dans `revalider.spec.ts` et `revalider-distant.spec.ts`.
- **Conflit : oui, textuel.** Après la fusion de l'une, l'autre conflite sur ces cinq fichiers. Il n'y a pas de conflit de comportement : la valeur est la même, et `new Set` dédoublonne.
- **Ordre / décision.** Fusionner **#3804 seule** (après correction de E2, voir plus bas) et **fermer #3797** : son contenu est entièrement dans #3804. Si E2 est jugé trop long à corriger, l'alternative propre est de fusionner #3797 d'abord, puis de rebaser #3804 en retirant son E1. Ne jamais fusionner les deux telles quelles.
- **À reprendre de #3797 dans #3804 avant de la fermer :** le test `revalider-mise-en-ligne.spec.ts` (la page figure dans les 30 premiers chemins de la mise en ligne). #3804 ne teste que la liste de retrait.

## #3797 : A CORRIGER (fermer)
- Exact : une page en ISR 1 h qui affiche prénom, ville et lien doit être revalidée au retrait et à la mise en ligne. Le chemin est en dernier au retrait, donc il ne repousse rien. À la mise en ligne il est 3e, donc dans les 30 premiers.
- Plafond de 30 : le retrait complet d'un département de Bretagne (5 de base, 1 hub, 10 de zone, 6 photos et image de partage, 7 de plans et `llms`) fait ~29 chemins, donc tout passe. Le commentaire « 23 à 26 » est trop bas pour un retrait avec photo ; la conclusion reste vraie. Avec 3 hubs ou plus, seule la page « Rejoindre » est coupée à l'edge, l'origine reste revalidée.
- Aucune donnée privée. Rien à corriger dans le code : le défaut est le doublon avec #3804.

## #3804 : A CORRIGER
1. **E2 pousse les plans hors du plafond de 30 (régression).** Les voisins sont ajoutés en fin de `cheminsZoneCollaborateur`, mais ce tableau entre dans `extras`, c'est-à-dire **avant** `/sitemap/pages.xml`, `/sitemaps/*`, `/sitemap-index.xml`, `llms*.txt` et la page « Rejoindre » (`cheminsPublicsFiche`). Le commentaire « les plans passent avant le plafond » est faux. Exemples : `77` a 10 voisins, donc un retrait complet en Île-de-France compte au moins 5 + 1 + (2 + villes + 10) + 6 + 7 = 31 + villes. Le plafond coupe alors les plans, `llms` et E1 elle-même. À 35, la liste atteint 29 avec 1 hub et 30 avec 2 : sans marge. Avant E2 le retrait faisait 28. Conséquence : le prénom d'une personne qui retire son accord reste dans les sitemaps et `llms.txt` servis par l'edge, ce que le retrait doit éviter.
2. **Le test ne protège pas ce cas.** « La liste complète reste sous 30 » appelle `cheminsPublicsFiche("alice", zone)` sans hub et sans les six photos que `retrait.ts` ajoute (`avecMedias`). Il passe alors que le retrait réel dépasse 30. Les codes testés (`77` compris) sont donc verts à tort.
3. **Correction attendue.** Soit passer les voisins dans une liste à part placée après les plans dans `cheminsPublicsFiche`, soit limiter les voisins aux départements que `zone-departement.ts` affiche vraiment. Puis tester `cheminsPublicsFiche(slug, [...hubs, ...zone, ...cheminsMediasFiche(slug, photo)])` avec photo et 2 hubs, pour `77`, `35` et `75` : longueur ≤ 30 ET `/sitemap-index.xml`, `/llms.txt` et `/fr/devenir-commercial-ia` présents.
- E1 : correct (voir ci-dessus). Mise en ligne : revalide aussi les voisins pour tous les membres, mais ils sont après les plans et la liste est déjà coupée à 30, donc sans effet de plafond.
- E3 : correct. Booléen, jamais le fragment ; messages sans nom ; `dossier` lu seulement si le texte alternatif n'est pas vide. Limite déjà déclarée : un texte changé par un administrateur n'est pas contrôlé. Un faux positif sur un nom de famille commun (« Martin » dans « Saint-Martin ») refuse un dépôt : cas voulu et testé.
- E4 : correct (accords 1 / plusieurs / mélange / neutre). Repli sur l'ancien libellé quand les accords sont absents ou de longueur différente du compteur.
- Aucune donnée privée dans le diff ni les tests (prénoms et noms factices).

## #3808 : BON
- Marges : le pied et la carte passent à ≥ 5 mm du bord fini, fond perdu inchangé (1,5 mm pour la carte), vérifié par `pdftotext -bbox` pour toutes les fiches du catalogue hors `paiement` (sortie bureau seule). La légende devient blanche (`C.papier`) sur le disque orange.
- Cas limite : `couperLocal` coupe un identifiant d'e-mail de plus de 26 signes au séparateur le plus proche du milieu et ne perd rien (`join` = l'original). Sans séparateur, il reste d'un seul tenant, donc il peut encore déborder : cas rarissime, sans impact sur la correction.
- Remarque : les tests PDF retournent sans échec si `pdftotext` est absent (`skipIf` / `return`), donc ils ne gardent rien sur un runner sans poppler. Hors périmètre de cette PR.
- Aucune donnée privée (noms et e-mails d'essai factices). Pas de budget Web Vitals concerné (PDF côté serveur).

## #3816 : BON
- Seul fichier ajouté : un test. Il vérifie que la page ville garde `ogImage: /api/og/ville/<slug>` en 1200×675 et que chaque dossier de `src/app/api/og` a un appelant hors tests. Aucune modification de code applicatif, aucun budget touché. Brouillon : à passer « prête » une seule fois, à la fin.
- Limite : l'appelant est cherché par sous-chaîne `api/og/<famille>`, donc un commentaire suffit à le satisfaire. Garde-fou utile, sans plus.
