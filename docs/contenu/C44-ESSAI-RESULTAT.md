# C44 : résultat de l'essai de la chaîne souple

**L'essai réel n'a produit aucun article : échec TECHNIQUE avant tout appel payant.**

## Cause exacte

Aucune clé du modèle n'était présente dans l'environnement du processus : aucune variable `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_2` ou `ANTHROPIC_API_KEY_3` (noms lus par `src/env.ts`), et aucune autre variable portant « anthropic » dans son nom. Il n'y avait donc aucune valeur à recopier sous un autre nom. Les 5 titres sont ressortis « incident technique », à 0,00 $ et 0 jeton : aucun appel payant n'est parti. L'essai n'a été lancé qu'une fois ; relancer sans clé donnerait le même résultat.

Pour refaire l'essai : fournir la clé dans l'environnement du processus (`ANTHROPIC_API_KEY`), puis relancer la même commande (voir ci-dessous). L'essai à sec, lui, tourne (code 0, 2,24 $ simulés, aucun coût réel).

## Journal de l'essai

- **Identifiants choisis (5 familles différentes)** :
  - `C505` : guide (offre commerciale en période creuse) ;
  - `C721` : comparatif (offres fournisseurs) ;
  - `C557` : analyse / cas chiffré (coût de revient kilométrique) ;
  - `N51` : sujet réglementé (obligations du seuil de 50 salariés) ;
  - `C739` : question courte (questions à poser aux adhérents). Le catalogue ne compte que les types analyse, comparatif, guide et liste ; ce dernier titre est le plus proche d'une question courte.
- **Commande** : `pnpm tsx scripts/contenu/essai-chaine-souple.ts --vrai --ids=C505,C721,C557,N51,C739 --sortie=docs/contenu/C44-ESSAI-RESULTAT.md`
- **Code de sortie** : 1 (résultat : incident technique sur les 5 titres).
- **Dernières lignes de la sortie** :

```
- C505 · abandonne · 0.00 $ (0 jetons entrée, 0 sortie) · 0 réécriture(s) · FOND : 0 · FORME : 0 · incident technique
- C721 · abandonne · 0.00 $ (0 jetons entrée, 0 sortie) · 0 réécriture(s) · FOND : 0 · FORME : 0 · incident technique
- C557 · abandonne · 0.00 $ (0 jetons entrée, 0 sortie) · 0 réécriture(s) · FOND : 0 · FORME : 0 · incident technique
- N51 · abandonne · 0.00 $ (0 jetons entrée, 0 sortie) · 0 réécriture(s) · FOND : 0 · FORME : 0 · incident technique
- C739 · abandonne · 0.00 $ (0 jetons entrée, 0 sortie) · 0 réécriture(s) · FOND : 0 · FORME : 0 · incident technique
TOTAL : 0.00 $ sur un plafond de 3.00 $
```

- **Corps des articles** : aucun article écrit.
- `pnpm install` non relancé (dépendances déjà installées, consigne de l'environnement).
