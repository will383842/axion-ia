34bcdaed01d77d3a30d915e126ac9f7555a67251 — BON AVEC RÉSERVES

# Relecture Opus n° 3 de la PR #4093 (delta 888ac5c6..34bcdaed seul)

Relecture seule : aucun fichier de la PR modifié. Un commit, 8 fichiers (3 de code, 5 de test).

## Points demandés

| Point | État | Où |
| --- | --- | --- |
| Ville masquée avant la prise | **Tenu**, dans l'espace ET dans l'accès/export | `src/app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts:223`, `src/server/equipe/demandes/acces-collaborateur.ts:126` |
| Coordonnées visibles si `appelPrisAt` posé ET `repriseAt` vide ET (`appelContactId` posé OU maintenant < `appelJusquAt`) | **Tenu** exactement : à l'heure pile = masqué, heure absente sans contact = masqué, contact posé = visible même échu, reprise = masqué même avec contact | `src/lib/equipe/masque-coordonnees.ts:32-35` |
| Heure lue par l'appelant, jamais dans le module | **Tenu** : `maintenant` est désormais obligatoire (plus de valeur par défaut `{}` ni d'horloge interne) ; les deux appelants passent leur `maintenant` | `masque-coordonnees.ts:24-29`, `lecture.ts:179-189`, `acces-collaborateur.ts:108-118` |
| E-mail non remis | **Tenu** : l'espace cherche désormais le rebond aussi pour une offre `appel_v4` ouverte (`gardeJusquAt` à venir, pas de reprise), ce qui est exactement le seul cas où `etatRappel` lit `emailNonRemis` en régime appel (étape 6). La file et la pastille lisent le rebond sans filtre : même résultat sur ce cas | `lecture.ts:122-129`, `src/lib/equipe/etat-rappel.ts:155-162`, `src/server/equipe/demandes/file-rappel.ts:288-297` |
| Lignes `garde_v3` et sans régime inchangées | **Tenu** : les deux premières branches du masque sont identiques à l'ancienne version ; la condition des fenêtres ordinaires du filtre e-mail est la même (seul l'ordre des termes change) | `masque-coordonnees.ts:30-31`, `lecture.ts:124-125` |
| `motifAxion` | **Tenu** : « Appel pas fait » si l'appel est pris, « Appel non pris » sinon, « Demande à traiter » pour un régime inconnu ; un test fige le cas « pris mais pas fait » | `file-rappel.ts:82-84`, `regime-appel-lecteurs.spec.ts:188-207` |
| Libellés de console | **Tenu** : minuscule alignée sur les autres états (« pris par …, appel pas encore fait ») et testée | `src/server/equipe/demandes/console.ts:167-171`, `regime-appel-lecteurs.spec.ts:241` |

Les deux réserves textuelles de `verdict/4093-opus-2` sur `file-rappel.ts:83` et `console.ts:171` sont levées.

## Réserve (faible, hors delta)

1. `src/server/equipe/demandes/file-rappel.ts:83` — en `appel_v4`, `motifAxion` rend « Appel non pris » avant tout autre motif.
   - Scénario : l'e-mail de l'offre à la personne a rebondi ; l'offre est donc close pour elle (`etatRappel` passe la ligne à l'équipe) ; la carte de la file dit « Appel non pris », ce qui laisse croire qu'elle a refusé ou ignoré l'offre, alors qu'elle ne l'a jamais reçue.
   - Correctif : pour `appel_v4` sans `appelPrisAt`, tester d'abord `e.emailNonRemis` et rendre le texte existant « E-mail à … non remis » ; un test à côté de `regime-appel-lecteurs.spec.ts:188`.

## Remarques sans effet

- Le filtre e-mail de l'espace ne regarde pas `appelEtat` : une ligne déjà en option est aussi cherchée dans le journal des e-mails. Lecture en trop, résultat ignoré par `etatRappel` (étape 5 avant l'étape 6). Rien à faire.
- `appelContactId` n'a encore aucun écrivain dans le dépôt : la branche « contact posé » du masque n'est éprouvée que par les tests unitaires.

## Preuves

- `prisma generate`, puis `tsc --noEmit` sur tout le dépôt à la tête relue : **0 erreur**.
- Vitest ciblé (masque, dossier de l'espace `src/app/apporteur/dossier`, accès collaborateur, lecteurs du régime appel, file de rappel) : **186 fichiers, 2 510 tests verts**.
