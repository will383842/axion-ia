À CORRIGER

# Verdict Sonnet · PR #4029, commit `bef781a8`

**Commit relu : `bef781a88f`** (« textes d'en-tête et offre terminée plus clairs »). Angle : textes simples et exacts par rapport au code.

## Contrôles lancés

`vitest` sur `carte-garde.spec.tsx`, `demandes-rappel.spec.tsx` et `libelles-un-seul-vocabulaire.spec.ts` : 3 fichiers, 41 tests verts. Les tests figent les nouveaux textes mot pour mot, ils ne disent donc rien de leur exactitude.

## Texte inexact

### 1. [À CORRIGER] « Tant qu'Axion-IA.com s'en occupe, vous ne pouvez pas déclarer cette entreprise »

Fichier : `src/app/apporteur/dossier/[id]/[jeton]/demandes/textes-garde.ts`, `termineeLigne` (affiché par `CarteGarde.tsx`, état `REPRISE`).
Le code dit le contraire : `declarerEntreprise` (`src/features/apporteurs-reseau/declaration-entreprise.ts`, commentaire « Art. 3.5 ») écrit que « la déclaration est **toujours enregistrée**, aucun indice sur l'occupant » ; une entreprise déjà prise en charge par la Société est écartée à la création (`deja_connue`) et **mise en file d'attente** (deux au plus). Je n'ai trouvé aucun refus de déclaration lié à l'état d'une demande reprise.
Scénario : l'apporteur lit la carte « Offre terminée », en conclut qu'il ne peut pas déclarer l'entreprise, ne le fait pas, alors que sa déclaration aurait été conservée en attente (et c'est son droit d'antériorité qui se joue). La phrase donne aussi un indice sur l'occupant, que l'article 3.5 écarte explicitement.
Correctif : retirer la phrase, ou la remplacer par ce que fait réellement le code (par exemple « Vous pouvez toujours la déclarer ; elle sera examinée à son tour ») après décision de Will sur la formule.

## Textes exacts

| Texte | Vérifié contre le code |
| --- | --- |
| `enteteOffre` « Vous avez jusqu'à l'heure indiquée sur chaque demande pour la prendre : touchez « Je prends cette demande » et elle est pour vous. Après cette heure, Axion-IA.com s'en occupe. » | Bouton `jePrends` = « Je prends cette demande » (même graphie) ; la prise réserve la demande (état `RESERVEE`) ; après la limite l'offre est reprise par l'équipe. Exact. |
| `enteteFenetre` « Vous pouvez rappeler le client vous-même jusqu'à l'heure indiquée sur la demande. Ensuite, Axion-IA.com s'en occupe. » | Ancien régime : `BlocRappel` affiche la fin de fenêtre ; téléphone cliquable ; sans appel avant la fin, « Axion-IA.com rappelle ». Exact. |
| Choix de l'en-tête | `demandes.some((d) => d.garde)` : voir la note 2. |

## Réserves

2. **[NOTE]** L'en-tête « offre » s'affiche dès qu'**une** demande de la liste a une garde ; pour une liste mêlant anciennes demandes (fenêtre) et demandes en offre, l'en-tête dit « pour la prendre » des deux. Comportement antérieur au commit, texte seulement plus affirmé.
3. **[NOTE]** Pour une demande déjà prise (`RESERVEE`), « jusqu'à l'heure indiquée… pour la prendre » ne la concerne plus ; la carte porte son propre état, sans contradiction visible.
4. **[NOTE]** La vue V10 n'utilise pas `enteteOffre` (elle a sa propre `ListeAFaire`) : seul `VueDemandes` l'affiche. À vérifier que c'est bien la page servie.

## Recommandation

Corriger le constat 1 (le reste est exact), puis fusionnable.
