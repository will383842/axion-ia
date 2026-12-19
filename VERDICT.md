BON AVEC RÉSERVES

# Verdict Sonnet · PR #4097 « alerte Telegram fiable », tête `46879c243c`

**Tête relue : `46879c243c`**, delta depuis `17c9987de1` : un commit, un fichier (`alerte-telegram.ts`, +2 lignes, commentaire seulement). Les commits de #4089 inclus dans la PR ne sont pas rejugés. Réserves de départ : `origin/verdict/4097` (R1 à R3). PR non modifiée.

## Contrôles

| Contrôle                                                                  | Résultat                                                                                                    |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| vitest `alerte-urgente-fiable`, `alertes-reprise`, `suivi-echecs-alertes` | 48/48 verts                                                                                                 |
| prettier (fichier du delta)                                               | vert                                                                                                        |
| Delta                                                                     | commentaire seul : aucun code exécutable changé, donc les 7 mutations du verdict précédent restent valables |

## Réserves de départ

| Réserve                                                                                                               | État                             | Preuve                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1. Description fausse sur « appelants existants inchangé » (passage des demandes, Sentry, `suivi-echecs-alertes.ts`) | **LEVÉE**                        | La description dit maintenant que le suivi des échecs du passage `demandes-alertes` fait partie de la PR : `suivi-echecs-alertes.ts`, `alertes-reprise.ts`, `apporteur-crons-worker.ts`, erreurs à Sentry, salon « Incidents » au 3e échec, envoi vers le salon des clients inchangé             |
| R2. Commentaire d'`alerterUrgent` sans le doublon                                                                     | **LEVÉE pour l'arrêt du worker** | `alerte-telegram.ts:96-97` : « Un doublon est possible si l'arrêt survient entre l'envoi et la confirmation (la clé « en cours » expire, l'alerte repart) ; jamais une perte ». Exact : correspond au code (`conclureEnvoi` après l'envoi, clé « en cours » de 120 s). Voir R4 pour le cas Redis |
| R3. Redis en panne testé sur un faux client                                                                           | **OUVERTE, non bloquante**       | inchangée, facultative                                                                                                                                                                                                                                                                           |

## Réserves

### R4. Description inexacte : « Aucun import ajouté »

- La PR ajoute des imports dans le chemin du worker : `reserverEnvoi`, `conclureEnvoi`, `libererEnvoi` (déjà depuis `dedup`), `suivi-echecs-alertes` dans `alertes-reprise.ts`, `redis` et `signalerErreurReseau` dans le nouveau fichier. Aucun n'est un module lourd nouveau pour le worker (Redis et `signaler` y sont déjà), mais la phrase est fausse à la lettre.
- Correction : « aucune dépendance nouvelle pour le worker » ou retirer la phrase.

### R5. Commentaire : le doublon par Redis coupé n'est pas nommé (texte seulement)

- `alerte-telegram.ts:96-97` ne cite que l'arrêt du processus. Redis indisponible (garde absente) ou tombé entre l'envoi et la pose de « envoyé » donne aussi un doublon possible, jamais une perte, et la description le dit déjà.
- Correction : ajouter « ou si Redis est indisponible » à la phrase.

## Verdict

**BON AVEC RÉSERVES** : les deux réserves de texte de départ sont levées, le commentaire d'`alerterUrgent` est exact pour l'arrêt du worker. Restent deux retouches de texte (R4, R5) et le test facultatif R3. Aucune fusion, aucun passage en « prête ».
