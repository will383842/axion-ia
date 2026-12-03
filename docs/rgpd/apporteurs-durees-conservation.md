# Apporteurs — durées de conservation et purge RGPD (PR N, #2464 point 6)

> Historique, remplacé par la décision du 03/12/2026 (aucun effacement automatique, effacement sur demande) : ✅ **Durées validées le 29/11/2026 par Williams Jullin (« OK durées »)** : au plus tard 5 ans après le plus tardif de la fin du contrat et du dernier virement ; 6 mois après un dossier refusé ; 24 mois pour un dossier jamais contresigné par Axion IA et inactif ; factures 10 ans.
> **Décision de Will du 03/12/2026 : aucune purge automatique des pièces d'apporteurs, ni en essai ni réelle** (`APPORTEURS_PURGE_RGPD` n'existe pas en production et ne sera pas posée). Les pièces (identité, RIB, justificatif d'immatriculation, assurance, vigilance, autres) sont conservées chiffrées pendant la durée nécessaire à la relation et aux obligations légales et comptables ; l'apporteur peut en demander l'effacement à tout moment (contact@axion-ia.com) ; la demande est traitée après décision de Will, dans les limites des obligations légales ; à défaut, les pièces sont mises à l'écart. La notice de confidentialité (`src/content/legal.ts`) dit la même chose. Les durées ci-dessous décrivent la règle écrite dans le code de purge (`purge-rgpd-regles.ts`), **éteinte** : elles ne sont pas promises aux personnes.

## Ce qui est purgé, et ce qui ne l'est jamais

On ne purge **jamais une personne** : la fiche, les présentations, les commissions restent. Si la purge était allumée (elle ne l'est pas, décision du 03/12/2026), elle effacerait seulement les octets des pièces
d'identité et des RIB (la purge à durée), et les IBAN chiffrés (fiche → vide ; historique et demandes → marqueur « purge », avec l'empreinte et les
quatre derniers caractères gardés comme preuve du compte payé).

| Donnée                                                                                                                                             | Durée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Constante                   | Fondement proposé                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ---------------------------------------------- |
| Autofactures, avoirs, relevés, contrat signé, pièces d'autofacture, comptes de virement (empreinte, 4 derniers caractères)                         | 10 ans après la clôture de l'exercice. **Jamais purgés par ce module.**                                                                                                                                                                                                                                                                                                                                                                                                                                     | `DUREE_COMPTABLE_ANS`       | C. com. L.123-22                               |
| Pièce d'identité, RIB (octets), IBAN chiffrés — contrat signé puis terminé                                                                         | Au plus tard 5 ans après T0 = max(prise d'effet de la résiliation, dernier virement, dernière pièce d'autofacture)                                                                                                                                                                                                                                                                                                                                                                                          | `DUREE_CONTRAT_TERMINE_ANS` | C. com. L.110-4, C. civ. 2224                  |
| Mêmes données — dossier refusé                                                                                                                     | 6 mois après le refus                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `DUREE_REFUSE_MOIS`         | délai raisonnable de contestation              |
| Mêmes données — dossier jamais contresigné et inactif                                                                                              | 24 mois sans activité                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `DUREE_INACTIF_MOIS`        | aligné sur la règle « 2 ans » des candidatures |
| Pièces (identité, Kbis, RIB, autres) gardées après vérification, remplacement (l'ancienne version est conservée) et refus : décision du 03/12/2026 | Aucune purge automatique à durée (éteinte par décision du 03/12/2026). Seuls le droit à l'effacement, sur demande (traitée après décision de Will, dans les limites des obligations légales ; à défaut, les pièces sont mises à l'écart), et la suppression d'un dossier non contresigné, à la demande de la personne, les effacent. Toutes les pièces : conservées chiffrées pendant la durée nécessaire à la relation et aux obligations légales et comptables d'Axion IA (aucune durée chiffrée promise) | —                           | décision du 03/12/2026                         |

## Garde-fous

- **Aucune purge** si de l'argent est en jeu (commission ni versée ni annulée), si un litige est ouvert, ou si un changement de compte est en cours.
- Date absente ou doute : on garde.
- La purge d'un apporteur retire aussi sa **page Équipe** (fiche publique), juste après la transaction d'effacement ; ce retrait ne bloque jamais la purge.
- **Éteinte par défaut.** Pour l'ESSAI, poser sur le worker `APPORTEURS_PURGE_RGPD=essai` (rien n'est effacé ; une seule alerte avec des compteurs, aucun nom, e-mail ni chemin). Le vrai effacement exige la valeur explicite `appliquer`. Variable du worker `APPORTEURS_PURGE_RGPD` : absente = rien ne tourne ; `essai` = rien n'est écrit, une alerte
  récapitulative (nombres par règle, aucun nom) ; `appliquer` = efface. Le 1er du mois (jour de Paris), 20 apporteurs au plus par passage.
- Chaque purge est tracée : table `apporteur_purges_rgpd` (identifiant d'apporteur, éléments effacés, règle, dates ; ajout seul).
- La réécriture de l'IBAN n'est permise par la base que dans la transaction de purge (`SET LOCAL axion.reecriture_pii = 'purge'`).

## Essai manuel sur une base locale (`psql`)

Avec les migrations `20261126150000` et `20261128120000` appliquées :

```sql
-- 1. Sans réglage local : refusé par le déclencheur.
UPDATE apporteur_iban_historique SET iban = 'purge', iban_purge_at = now() WHERE id = '<id>';  -- ERREUR attendue

-- 2. Avec le réglage local, dans la même transaction : accepté.
BEGIN;
SET LOCAL axion.reecriture_pii = 'purge';
UPDATE apporteur_iban_historique SET iban = 'purge', iban_purge_at = now() WHERE id = '<id>';  -- OK
ROLLBACK;
```

Le même scénario est rejoué en CI par `tests/sql/apporteurs-purge-rgpd-comportement.sql`.
