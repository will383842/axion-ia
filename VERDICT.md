BON AVEC RÉSERVES

# Relecture #4029 — « Lot C : un seul vocabulaire « offre de priorité » »

Tête relue : `56dbf101f2d0266438cab6677a53c703f08968fd` (base `701d84751`). Relecteur : Sonnet. Aucune PR modifiée.

## Contrôles automatiques

| Contrôle                                                            | Résultat                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tsc --noEmit` complet                                              | **OK**, sortie 0                                                                                                                                                                                                                                         |
| `eslint` sur les 17 fichiers `.ts/.tsx` touchés                     | 0 erreur, 3 avertissements (`no-restricted-imports` : le nouveau test `tests/unit/offre-priorite/…` importe des modules sous `src/app/…`)                                                                                                                |
| `vitest related` sur les fichiers touchés                           | 567 fichiers verts avant l'arrêt à 900 s (le filtre « related » est très large, run incomplet, exit 124) ; **1 seul fichier rouge** : `fiche-v10-aiguillage.spec.tsx` (17 tests) — **rouge aussi sur `origin/main`** (mesuré), donc sans lien avec la PR |
| vitest ciblé (`libelles-un-seul-vocabulaire`, `demandes/`, `_v10/`) | **47 fichiers, 1004 tests verts**                                                                                                                                                                                                                        |

## Mutations (puis remise : `git status` propre après chacune)

| #   | Mutation                                                                    | Résultat                                                    |
| --- | --------------------------------------------------------------------------- | ----------------------------------------------------------- |
| P1  | `VueDemandes` : toujours `enteteFenetre` (le nouveau test `d.garde` retiré) | **survit — 47 fichiers verts**                              |
| P2  | en-têtes inversés (offre ↔ fenêtre)                                         | tué (2 tests de `demandes-rappel.spec.tsx`)                 |
| P3  | « 4 heures ouvrées » remis dans `enteteFenetre`                             | tué (B1 + `demandes-rappel`)                                |
| P4  | onglet remis à « Demandes de rappel »                                       | tué (B8 + `entreprises-v10.spec.tsx`)                       |
| P5  | « (article 3.5) » remis dans « Offre terminée »                             | tué (`carte-garde.spec.tsx` + test « aucun mot juridique ») |

## « Textes seulement » : vrai, à une exception

Seule ligne qui n'est pas un texte : `VueDemandes.tsx` passe de `{T.enteteFenetre}` à `{demandes.some((d) => d.garde) ? T.enteteOffre : T.enteteFenetre}`. C'est un branchement d'affichage, sans effet sur la donnée ni sur une action, mais c'est de la logique, et **aucun test ne le couvre** (P1).

## Affichage V10 : non cassé

`VueDemandesV10.tsx` : seul le commentaire d'en-tête change. Son rendu a déjà son propre branchement (`demandes?.some(d => d.garde)` → `ListeAFaire`, sinon les trois paragraphes `enteteRecue / enteteFenetre / entetePasObligation`) ; les specs `_v10` passent. L'onglet et le titre lisent désormais la même chaîne que la rubrique (`TEXTES_ENTREPRISES.ongletDemandes === TEXTES_DEMANDES.titre`, test B8). Plus aucune occurrence de « Demandes de rappel » dans `src` et `tests`.

## Un apporteur novice comprend-il chaque phrase ?

| Phrase                                                                                                                                          | Lecture d'un novice                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Quand une entreprise écrit depuis votre page, sa demande arrive ici et vous recevez un e-mail. » (inchangée)                                  | Claire.                                                                                                                                                                                                           |
| `enteteFenetre` : « L'heure indiquée sur chaque demande est l'heure limite. Après, Axion-IA.com s'en occupe. »                                  | **Pas claire** : l'heure limite _de quoi_ ? Ce texte a perdu l'information essentielle (« vous pouvez rappeler le client vous-même »). Un novice peut y lire une échéance qu'on lui impose.                       |
| `entetePasObligation` (inchangée) : « C'est une possibilité, pas une obligation : rien ne vous est demandé. »                                   | **Orpheline** après la phrase précédente : « C'est » n'a plus d'antécédent (la possibilité de rappeler a disparu du texte). Pire, « l'heure limite » + « rien ne vous est demandé » se contredisent en apparence. |
| `enteteOffre` : « … est l'heure limite. « Je prends cette demande » la réserve pour vous. Si le délai est passé, Axion-IA.com s'en occupe. »    | Compréhensible mais flou : « heure limite » puis « délai » désignent la même chose avec deux mots ; « la réserve pour vous » ne dit pas ce que l'on gagne.                                                        |
| « Offre terminée » : « Axion-IA.com s'est occupé de cette demande. Ce n'est pas une pénalité, et vos autres entreprises ne sont pas touchées. » | Claire.                                                                                                                                                                                                           |

Propositions : `enteteFenetre` → « Vous pouvez rappeler le client vous-même jusqu'à l'heure indiquée sur la demande. Ensuite, Axion-IA.com s'en occupe. » ; `enteteOffre` → « Vous avez jusqu'à l'heure indiquée sur chaque demande pour la prendre : cliquez sur « Je prends cette demande » et elle est pour vous. Après cette heure, Axion-IA.com s'en occupe. »

## Constats classés

1. **Réserve — texte : `enteteFenetre` appauvri et suivi d'une phrase sans antécédent** (voir tableau). Touche l'ancien régime, visible dans l'espace classique et dans le V10 hors offre.
2. **Réserve — test manquant : le seul branchement ajouté n'est pas testé** (P1 survit). Un test de rendu de `VueDemandes` avec et sans `garde` suffit.
3. **Réserve — information retirée à l'apporteur** : « l'entreprise n'est pas déclarable pendant cette prise en charge (article 3.5 de votre contrat) » disparaît de « Offre terminée » (et le renvoi à l'article 3.5 disparaît du catalogue d'e-mails et du libellé de l'interrupteur). La conséquence pratique (impossible de déclarer cette entreprise pendant la prise en charge) n'est plus dite nulle part dans l'écran. Choix éditorial plausible (« aucun mot juridique »), mais il demande une décision de Will, pas seulement un lot de vocabulaire.
4. **Note — vocabulaire pas encore unique** : « 4 heures ouvrées » demeure dans `alerte-telegram.ts`, `affectation-demande-regles.ts` et `formulaire-ecrire-a.spec.ts` (texte « dispose de 4 heures ouvrées pour vous répondre »). Interne ou hors périmètre selon le cas ; à confirmer. L'écran V10 mêle encore « heure limite » (en-têtes) et « À rappeler avant … » (cartes).
5. **Note — avertissements eslint** (3) sur le nouveau test, non bloquants.
6. **Note — rouge préexistant** : `fiche-v10-aiguillage.spec.tsx` (17 tests) rouge sur `main` ; à traiter à part.

Aucun défaut bloquant : aucune logique de calcul, aucun routage, aucune donnée touchés.
