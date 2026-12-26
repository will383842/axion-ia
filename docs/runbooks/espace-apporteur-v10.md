# Espace apporteur, nouvel écran (V10)

## Suivi des erreurs : quand éteindre

### Ce que porte une erreur

Deux étiquettes dans Sentry, sur les erreurs serveur de l'espace apporteur
(`src/instrumentation.ts`) :

| Étiquette | Valeurs                                                                      |
| --------- | ---------------------------------------------------------------------------- |
| `ecran`   | le modèle de la route (`/apporteur/dossier/[id]/[jeton]/...`), ou `autre`    |
| `espace`  | `actuel`, `v10`, ou `inconnu` (pilotes désignés et dossier non identifiable) |

`espace` dit ce que l'interrupteur et la liste des pilotes donnent à cet apporteur. Quelques
pages restent servies dans l'ancien écran même alors (espace restreint, contrat pas encore signé).

Les erreurs survenues **dans le navigateur** ne portent pas ces étiquettes : les chercher à part.

### Relevé quotidien

Tenu par la Tour chaque jour pendant 7-C, 8-A et les sept jours après 9-A, et noté au journal
privé. Dans Sentry, sur la production :

1. Erreurs qui ont l'étiquette (`has:ecran`), groupées par `ecran`, sur les dernières 24 h.
2. Le même comptage sur les mêmes 24 h de la semaine d'avant.
3. Erreurs `ecran:autre` : les ouvrir une par une et dire de quel écran elles viennent.
4. Erreurs du navigateur sur l'espace apporteur (recherche par adresse, sans étiquette).
5. Documents, montants ou avenants signalés introuvables (suivi des erreurs et retours reçus).

Modèle, à recopier (ne jamais y coller d'adresse ni d'identifiant) :

```
Relevé des erreurs, espace apporteur — AAAA-MM-JJ, fait à HH:MM
| Écran (modèle) | Espace | 24 h | Même jour, semaine d'avant | Argent / contrat / accès ? |
|----------------|--------|------|----------------------------|----------------------------|
|                |        |      |                            |                            |
Erreurs « autre » examinées :
Erreurs du navigateur :
Document, montant ou avenant introuvable : non / oui (lequel)
Seuil atteint : non / oui -> éteint à HH:MM
```

### Seuil qui fait éteindre, sans discuter

- **une seule** erreur sur un écran d'argent, de contrat ou d'accès ;
- **ou trois** erreurs du même écran en 24 heures ;
- **ou** un document, un montant ou un avenant introuvable.

| Famille | Écrans (après `/apporteur/dossier/[id]/[jeton]`, sauf mention)                                                                |
| ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Argent  | `/commissions`, `/mes-commissions`, `/factures...`, `/releves/...`, `/fiche-commissions`, `/challenge...`                     |
| Contrat | `/contrat`, `/avenant...`, `/charte`, `/documents`                                                                            |
| Accès   | la page d'accueil du dossier, et `/apporteur/dossier/retrouver`, `.../compte/...`, `.../email/...`, `.../demande-contrat/...` |

« Sans incident » veut dire : relevé fait **chaque jour** et seuil jamais atteint. Un jour sans
relevé ne compte pas.

### Vérifier en préproduction

⚠️ **Non fait** (préproduction non accessible au moment d'écrire ce lot).

1. Sur la préproduction, avec `SENTRY_DSN` posé et un dossier d'essai inventé.
2. Provoquer une erreur sur une page de l'espace (par exemple en rendant la base de la
   préproduction indisponible le temps d'un chargement), puis sur un bouton (action).
3. Dans Sentry, chercher `ecran:"/apporteur/dossier/[id]/[jeton]/commissions"` : l'erreur doit
   sortir, avec `espace`.
4. Lire les deux étiquettes : ni jeton, ni identifiant.
