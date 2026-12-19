112da887d0b09a93dc97c300fc6031b315f954f2 À CORRIGER

# Relecture Opus de la PR #4142 « réception d'une demande sous le régime appel »

Relecture seule : aucun fichier de la PR modifié. Delta propre relu : le commit `112da887d0` (9 fichiers). Le reste de la
branche vient de #4124 (fondations) et de la base `claude/lecteurs-regime-appel`.

Essais faits : Postgres 16 jetable (toutes les migrations passées), `appel-reception-postgres.spec.ts` et
`option-appel-postgres.spec.ts` verts (22/22), tests unitaires des demandes verts, plus trois essais de relecture
(non poussés) qui confirment les constats 1, 2 et 4. L'interrupteur `equipe.appel_reception` est éteint par défaut :
rien de ce qui suit ne touche la production tant qu'il reste éteint. Mais deux points demandés ne tiennent pas, d'où
« À CORRIGER ».

## Points demandés

| Point | État |
| --- | --- |
| (1) Interrupteur éteint = jamais `appel_v4` ; vide et `garde_v3` inchangés ; erreur de lecture = ancien régime | **Tenu** pour l'écriture (`regimeDemande` lit l'interrupteur en premier et rend `null` sur toute erreur). **NON tenu** pour « demande jamais perdue » : constat 1 |
| (2) Serializable relancée, verrou en première requête, SIREN triés puis demande, interblocage relancé, heure relue dedans, tout par `tx`, traces après | **Tenu**, avec deux lectures hors `tx` (remarque 6) |
| (3) `fenetre_rappel_fin_at` vide ; heure limite et heure promise | **Tenu** : calendrier existant (9 h-16 h → 18 h ; avant 9 h → 11 h le jour même ; sinon 11 h le jour ouvré suivant, fériés compris) ; promesse = limite + 1 h, ou midi du jour ouvré suivant si demi-journée fermée |
| (4) Offre, option ou prise en charge d'un autre = rendu à l'équipe, sans prise en charge, sans nommer ; même SIREN que l'apporteur = rien ; deux vides jamais égaux | **Tenu** (essais Postgres de la PR et mutation 2) |
| (5) `informer.ts` n'ouvre jamais de fenêtre et ne reprend pas une ligne `appel_v4` | Fenêtre : **tenu**. Reprise : **NON tenu** sur cette branche seule, corrigé par #4139 (constat 4) |
| (6) `creerPresentation` refuse pendant une offre ou option ouverte, et seulement là | **Tenu** (mutation 3) |
| (7) Avenant lu dans `apporteur_avenants` avec `version_cible='appel'` | **NON cohérent** avec le code existant : constat 2 |
| (8) Conflits avec #4139 et #4132 | Aucun conflit de texte ; un conflit de sens avec #4139 (constat 3) |

## Constats, du plus grave au moins grave

### 1. Une demande `appel_v4` dont l'offre n'a pas pu être posée n'est reprise par personne (grave)

- Où : `src/server/equipe/demandes/garde.ts:569` (et toute sortie « non_ecrit » de `poserAppel`, plus l'erreur avalée par
  `poserGarde`), `src/server/equipe/demandes/garde.ts:968-975` (`passerOrphelines` ne lit que `garde_v3`),
  `garde.ts:900` (`appel_v4` est « régime connu », donc exclu du filet des régimes inconnus).
- Conséquence : la ligne naît avec le régime `appel_v4` AVANT la pose. Si la pose échoue (conflit de sérialisation
  après tous les essais, base indisponible un instant), la ligne reste sans heure limite et sans reprise. L'apporteur
  reçoit le texte « Cette entreprise n'est pas disponible pour vous », et aucun passage ne la rend à l'équipe : la
  demande du client est perdue. Vérifié sur Postgres : une ligne `garde_v3` dans le même état est reprise par
  `passerGardes`, la ligne `appel_v4` reste sans personne, interrupteur des gardes allumé ou éteint. #4139 ne le
  corrige pas : `passerEcheancesAppel` exige `garde_jusqu_at <= maintenant`, donc ignore une ligne sans heure limite.
- Correctif : étendre `passerOrphelines` à `regime IN ('garde_v3','appel_v4')` avec `appel_etat IS NULL`
  (même délai de 10 minutes, même alerte interne), ou ajouter l'équivalent dans le passage d'échéance de #4139. Un test
  Postgres : ligne `appel_v4` sans heure limite, vieille de plus de 10 minutes, reprise au passage suivant.

### 2. `version_cible = 'appel'` dans `apporteur_avenants` casse la règle d'attribution et l'acceptation (grave, latent)

- Où : `src/server/equipe/demandes/garde.ts:166-174`, `src/features/apporteurs-reseau/option-appel.ts:153`.
- Conséquence : dans le code existant, `version_cible` est un **numéro de version du contrat** (« 2.8 », « 2.11 »).
  - `regle-attribution.ts:232` : l'avenant enregistré le plus récent est « en vigueur » et sa version est comparée
    à « 2.8 » / « 2.11 ». « appel » n'est pas un numéro : vérifié, pour un apporteur dont la règle vient d'un avenant
    2.8, `regleDe` passe de « rendez_vous » à `null` (retour à la confirmation par le silence) dès qu'un avenant
    « appel » est enregistré après. Cela touche les commissions.
  - `avenant/acceptation.ts:226` passe `versionCible` comme version du contrat accepté ; la page de l'avenant écrit
    « La version appel de votre contrat » et cherche un texte complet et un résumé pour « appel ».
  - La console ne propose que `VERSION_AVENANT_CIBLE` (« 2.8 ») : aucun écrivain de « appel » n'existe. Le régime ne
    peut donc jamais s'allumer en vrai, et le premier qui écrira une telle ligne déclenchera les effets ci-dessus.
  - Date retenue : `accepte_at`. Le code existant date l'effet d'un avenant à son **enregistrement** (`enregistre_at`,
    date d'effet annoncée à l'apporteur), pas à son acceptation.
- Correctif : ne pas réutiliser `version_cible` comme drapeau. Soit l'option d'appel fait partie d'une vraie version
  du contrat (ex. « 2.12 ») lue avec `versionAtteint` et datée par `enregistre_at` ; soit une marque dédiée
  (colonne ou table). À trancher par Will avant le lot qui proposera cet avenant ; d'ici là, retirer la constante ou
  la documenter comme inutilisable.

### 3. Conflit de sens avec #4139 : une ligne « doublon » `appel_v4` sera traitée comme une offre échue (moyen)

- Où : `src/server/equipe/demandes/garde.ts:530-550` (doublon : `garde_jusqu_at` posé, sans `promesse_client_at`,
  `appel_etat` vide) ; dans #4139, `echeance-appel.ts` (`passerEcheancesAppel`, branche `appel_etat IS NULL`).
- Conséquence (par lecture) : à son heure limite, le doublon est repris avec le motif d'échéance et déclenche une
  tentative de prise en charge par la Société, alors qu'il n'a jamais été une offre. Si l'offre d'origine est
  devenue une option, la prise en charge est refusée et tracée comme refus ; sinon elle double celle de l'offre
  d'origine (refus tracé au second passage). Bruit dans le journal et motif faux.
- Correctif : dans #4139, n'échoir comme offre que les lignes avec `promesse_client_at` non vide ; reprendre un
  doublon sans prise en charge (ou le clore avec l'offre d'origine, comme `MOTIF_DOUBLON_CLOS` pour `garde_v3`).

### 4. Sur cette branche seule, une offre `appel_v4` peut être reprise « sans fenêtre » (moyen, réglé par #4139)

- Où : `src/server/equipe/demandes/informer.ts:81` et `enregistrer.ts:111` appellent `reprendreSansFenetre`, qui ne
  filtre pas le régime (`fenetre.ts:81-84`). Même chose pour `reprise.ts` (« email_non_remis »).
- Conséquence : si l'e-mail à l'apporteur échoue alors que l'interrupteur de fenêtre est allumé, l'offre ouverte est
  reprise avec le motif `sans_fenetre` (vérifié sur Postgres). La demande n'est pas perdue, mais le point (5) n'est
  pas tenu. #4139 ajoute `HORS_REGIME_APPEL` à ces écrivains.
- Correctif : fusionner #4139 avant #4142, ou au minimum ne jamais allumer `equipe.appel_reception` avant #4139.
  Sans #4139, aucune offre `appel_v4` n'expire non plus.

### 5. Motif de reprise trompeur pour « rendu à l'équipe » (faible)

- Où : `src/server/equipe/demandes/garde.ts:245` (`ecrireReprise`, appelé par `poserAppel` quand l'entreprise est
  occupée ou est celle de l'apporteur).
- Conséquence : la ligne porte `offre_caduque` alors qu'aucune offre n'a existé ; la console et les compteurs la
  rangeront avec les offres non prises.
- Correctif : un motif dédié (texte libre, aucune migration), par exemple « occupee_a_la_reception ».

### 6. Deux lectures hors transaction dans `poserAppel` (faible)

- Où : `src/server/equipe/interrupteurs.ts:136` (cache de 30 s : l'interrupteur relu « dans » la transaction peut
  venir du cache) ; `src/features/apporteurs-reseau/occupation.ts:176` (`lireReservations` lit par le client global,
  code antérieur).
- Conséquence : un interrupteur éteint met jusqu'à 30 s à être vu ; une réservation provisoire lue hors de
  l'instantané. Pas de perte de données.
- Correctif : lire l'interrupteur sans cache dans la transaction ; passer `db` à `lireReservations`.

### 7. Petites remarques (faible)

- `ecrireReprise` écrit désormais `promesse_client_at` pour une reprise `garde_v3` aussi : changement de
  comportement hors interrupteur (sans effet tant que `garde_v3` n'est jamais rendu). À signaler dans la PR.
- `offreOuOptionOuverte` lit au plus 100 lignes sans ordre (`option-appel.ts:132`) : sur un SIREN avec beaucoup
  d'établissements, une ligne du même établissement peut être manquée. Filtrer par SIRET en base quand il est connu.
- Un échec isolé de « prise en charge vivante » vu une fois en jouant trois fichiers Postgres de suite sur la
  fusion 4142 + 4139, non reproduit sur deux relances : probable reste d'un essai précédent, à surveiller.

## Mutations (trois, toutes tuées)

| Mutation | Résultat |
| --- | --- |
| 1. `poserAppel` ne relit plus l'interrupteur (`aLEquipe = false`) | Tuée : « interrupteur éteint au moment de la pose » échoue |
| 2. `memeEntrepriseQueLApporteur` : deux valeurs vides égales (`a === b`) | Tuée : « deux SIREN vides ne sont jamais égaux » échoue |
| 3. `creerPresentation` ne refuse plus pendant une offre ou option `appel_v4` | Tuée : « refuse (texte neutre) dès qu'une offre… » échoue |

## Conflits avec #4139 (`claude/appel-echeance`) et #4132 (`claude/appel-gestes`)

- 4142 + 4139 et 4142 + 4132 : fusion sans conflit de texte ; tests unitaires des demandes et tests Postgres verts
  sur chaque fusion. Fichiers touchés des deux côtés, fusionnés sans heurt : `option-appel.ts` (ajouts disjoints),
  `entreprise-libre.ts`, `garde-occupation.ts`, `occupation.ts`, `prise-en-charge-societe.ts`.
- Le seul conflit de texte du trio est entre #4139 et #4132, pas avec #4142 :
  `src/features/apporteurs-reseau/prise-en-charge-societe.ts`. Résolution : garder les deux ajouts, puis rejouer
  `option-appel-postgres.spec.ts` (le fichier diffère aussi entre les deux branches).
- Conflit de sens : constat 3 (doublons et échéance) et constat 4 (ordre de fusion). Ordre conseillé :
  #4139, puis #4142 corrigée (constats 1 et 2), puis #4132 ; l'interrupteur reste éteint jusqu'au bout.
