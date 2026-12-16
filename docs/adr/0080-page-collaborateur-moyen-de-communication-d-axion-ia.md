# ADR 0080 — La page d'un collaborateur est un moyen de communication d'Axion-IA.com

- Statut : proposé (fiche A11)
- Portée : la page publique d'un collaboratrice ou collaborateur sur Axion-IA.com, ses données structurées (JSON-LD) et les écrans « Ma page ».

## Contexte

Axion-IA.com présente sur son site les personnes qui font connaître ses prestations. Chaque page porte un prénom, une photo et des réponses données par la personne. Le risque à écarter est qu'une page, ses écrans ou ses données structurées se lisent comme un objectif, un secteur attribué, une consigne, un compte rendu ou un délai imposé à la personne. Le contrat dit déjà l'inverse (voir « Renvois »). Cette note fixe la ligne côté produit, pour que le code, les textes et les contrôles automatiques la tiennent.

## Décision

La page est un moyen de communication d'Axion-IA.com, facultatif pour le collaborateur. Elle ne crée ni objectif, ni secteur, ni consigne, ni compte rendu, ni délai.

## Pourquoi `affiliation` et pas `worksFor`

Dans les données structurées de la page, la personne (`Person`) est reliée à l'organisation par la propriété `affiliation`, qui pointe vers `#organization`. `worksFor` énonce un emploi : il dirait de la personne ce que ni le contrat ni la page ne disent (voir `contrat-v2.ts:96` et `contrat-v2.ts:773` ci-dessous). `affiliation` énonce seulement un lien d'appartenance ou de proximité, sans subordination. La propriété est posée dans `src/lib/seo/collaborateur-jsonld.ts` et vérifiée par `src/lib/seo/__tests__/collaborateur-jsonld.spec.ts`.

## Pourquoi pas d'`areaServed`

`areaServed` déclare une zone desservie : sur une page de personne, il se lirait comme un territoire attribué. Le contrat écarte toute exclusivité de territoire (`contrat-v2.ts:105`). La page ne déclare donc aucune zone d'intervention au sens de ce champ. Quand la personne a choisi d'afficher sa ville ou son département, ce choix est un élément de présentation, pas un périmètre.

## Ce qui est interdit

- relancer une personne pour qu'elle crée, complète ou renouvelle sa page ;
- fixer un délai pour une action sur la page ;
- calculer ou afficher une statistique de réactivité ;
- classer les collaborateurs entre eux ;
- tout texte visible qui emploie un vocabulaire d'obligation (« vous devez », « obligatoire », « il faut »…) ou de hiérarchie.

## Preuves gardées

- le refus de page est tracé ;
- les motifs de demande de précisions sont des motifs fermés ;
- une garde automatique lit les textes visibles et refuse le vocabulaire d'obligation et de subordination (fiche A10) ;
- l'accord de publication est daté et versionné.

## Renvois (citations mot pour mot, `src/features/apporteurs-reseau/`)

- Article 2.2, `contrat-v2.ts:96` : « Aucun objectif, aucun quota, aucun volume minimum ne lui est assigné. »
- Article 2.3, `contrat-v2.ts:98` : « Aucun compte rendu d'activité ne lui est demandé »
- Article 2.4, `contrat-v2.ts:105-106` : « Aucune exclusivité n'est consentie, ni au profit de l'Apporteur sur un territoire, un secteur ou une clientèle »
- Article 2.7, `contrat-v2.ts:125-127` : « Aucun message, notification, contenu ou fonctionnalité de l'espace en ligne, des documents de présentation, de la documentation ou des courriers électroniques de la Société ne constitue une instruction, une directive, une consigne de méthode ou une demande de compte rendu »
- Article 22 bis.1, `contrat-v2.ts:773` : « L'Apporteur fait connaître les prestations de la Société s'il le souhaite, par les moyens, sur les supports et au rythme de son choix. Il n'y est jamais tenu »
- Article 22 bis.3, `contrat-v2.ts:777` : « Dans ses communications, l'Apporteur se présente comme apporteur d'affaires indépendant, jamais comme salarié ou représentant de la Société. »
- Clause de la page, `page-equipe-regles.ts:39` : « Cette page ne crée aucun lien de subordination ni de représentation entre l'Apporteur et la Société. »
- Article 22 ter, `contrat-v2-9.ts:18-22` : l'article « Ma page dans l'équipe du site », dont la clause ci-dessus est le texte.

Cette note ne commente pas ces articles : elle les cite, et ne leur ajoute rien.

## Conséquences

- Toute nouvelle page, tout nouvel e-mail et tout nouveau texte de « Ma page » s'ajoutent au registre de la garde automatique, dans la PR qui les crée.
- Une propriété de données structurées qui énonce un emploi, une zone desservie ou une exclusivité est refusée en relecture.
- Si le contrat change sur l'un des articles cités, cette note est relue dans la même PR.
