e8aaa40e22e68af3b7eca2f164e3b70adfeab7f9 — BON AVEC RÉSERVES

# Relecture Opus de la PR #4116 « l'équipe note un appel au client (non branché) »

Delta relu : `b9eb373e..e8aaa40e` (tête de la base #4096 → tête de #4116), un commit, 6 fichiers neufs. Relecture seule : aucun fichier de la PR modifié.

Rien n'est atteignable aujourd'hui : l'interrupteur est éteint par défaut et l'action ne le passe pas, donc chaque appel rend « La saisie des appels n'est pas ouverte ». Les réserves sont à lever avant le branchement.

## Points demandés

| Point | État | Où |
| --- | --- | --- |
| Droits côté serveur | **Tenu** : session lue côté serveur (`auth()`), rôle `admin` ou `super_admin` exigé AVANT toute lecture de base, dans les trois gestes (enregistrer, corriger, réessayer l'opposition), puis interrupteur relu (illisible = éteint). Même contrôle que `exigerAdministrateur` | `src/server/actions/equipe/appel-equipe.ts:25-37`, `src/server/equipe/demandes/appel-equipe.ts:245-255`, `:372-373`, `:454-455`, `:475-476` |
| Journal des appels | **Tenu** : une ligne par appel, `auteur = societe`, `saisi_par` posé, textes chiffrés ; aucune suppression ; une correction est une NOUVELLE ligne `remplace_id` (une seule fois, index unique), refusée pendant un examen. L'export de l'apporteur ne lit que `saisi_par` vide : les lignes de l'équipe n'en sortent pas | `appel-equipe.ts:257-273`, `:338-358`, `:469-518` ; `src/lib/rgpd-reseau-apporteur.ts:342-344` |
| Données personnelles absentes des traces | **Tenu** : la trace ne porte que des identifiants et des codes fermés (demande, ligne, nature, moyen, suite, motif) ; ni résumé, ni personne jointe, ni adresse. Les erreurs ne sont ni journalisées ni renvoyées telles quelles | `appel-equipe.ts:275-284`, `:431-438`, `:511-515`, `:360-365` |
| Double envoi | **Tenu côté serveur** : verrou de la ligne de demande (`FOR UPDATE`), clé d'envoi relue avant le contrôle de conflit, index unique `(demande_id, cle_envoi)` en dernier rempart, P2002 traduit en « déjà enregistré ». Joué sur Postgres réel. Réserve côté formulaire : constat 2 | `appel-equipe.ts:313-336`, `:383-392` |
| Une note de l'équipe ne prolonge ni ne réserve | **Tenu** : seules écritures sur la demande : `rappel_axion_*`, `issue = sans_suite` (souhait « rien »), `campagne_exclue_*` (opposition). Aucune colonne `appel_*`, aucune prolongation, aucune commission | `appel-equipe.ts:394-422` |

## Réserves (à lever avant le branchement)

1. `src/server/equipe/demandes/appel-equipe.ts:413-421` et `:297` — l'opposition dépend du motif de mise à l'écart.
   - Scénario : la demande est déjà mise à l'écart de la campagne pour un autre motif (aujourd'hui « effacement » ; demain tout autre motif). L'équipe note « ne plus être contacté » : l'écriture `where campagneExclueAt: null` ne touche rien, puis `poserOpposition` lit un motif différent d'« opposition » et rend faux. L'appel est écrit, l'écran dit « l'opposition n'a pas pu être posée », et « Réessayer » échoue toujours de la même façon : la demande du client de ne plus être contacté n'atteint jamais la liste d'opposition des e-mails.
   - Correctif : ne pas conditionner l'opposition au motif de mise à l'écart (la poser dès que la ligne du journal porte la suite « opposition », ou réécrire le motif en « opposition » quand il en existe déjà un autre) ; un test « déjà écartée pour un autre motif ».
2. `src/components/admin/collaborateurs/FormulaireAppel.tsx:61-78`, `:176-182` — après un succès, les champs restent remplis et le bouton redevient actif.
   - Scénario : la page parente rend une clé d'envoi neuve et la dernière ligne à jour à chaque rendu (c'est ce que permet `nouvelleCleEnvoi`, et le rafraîchissement suit l'enregistrement). Un second clic après le message de succès envoie la même saisie avec une clé neuve et la bonne dernière ligne : le serveur écrit une seconde ligne identique, sans refus.
   - Correctif : vider la saisie (ou désactiver le bouton jusqu'à une modification) quand `etat.ok` est vrai, ou garder la clé côté client jusqu'à une nouvelle saisie ; un test du formulaire « deux clics après succès = une ligne ».
3. `appel-equipe.ts:465-468` — une correction n'écrit que le journal (choix documenté), donc l'état de la demande peut contredire la ligne corrigée.
   - Scénario : un « pas de réponse » corrigé en « j'ai parlé » laisse `rappel_axion_issue = pas_joint` ; les relances au client continuent. Un « rien » corrigé en « rendez-vous » laisse la demande close `sans_suite`.
   - Correctif : soit recalculer ces deux champs lors d'une correction, soit l'écrire à l'écran (« la correction ne change pas l'état de la demande ») ; décision à prendre avant le branchement.

## Remarques (sans blocage)

- `appel-equipe.ts:352-355` : dans une correction, un P2002 dû à la clé d'envoi serait rendu « déjà corrigé ». Sans effet pratique (la clé est relue avant, sous verrou) ; `causeUnicite` de #4124 pourra trancher.
- `appel-equipe.ts:347` : la ligne de l'équipe recopie l'`apporteur_id` de la demande. L'export s'appuie sur `saisi_par` vide pour l'en écarter ; tout futur lecteur « par apporteur » devra filtrer de même (ou sur `auteur`).
- `appel-equipe.ts:360-365` : une erreur inattendue est rendue « réessayez » sans aucune trace technique. Rien ne fuit, mais rien ne permet de diagnostiquer ; un journal des seuls codes d'erreur suffirait.
- Une demande déjà effacée peut recevoir une nouvelle note : refuser la saisie (ou la note) quand le motif est « effacement ».

## Preuves

- `prisma generate`, puis `tsc --noEmit` sur tout le dépôt à la tête relue : **0 erreur**.
- Vitest : tests de la logique et du formulaire, plus `tests/unit/ci` : **247 fichiers, 2 264 tests verts** (1 fichier et 11 tests sautés, préexistants).
- `tests/integration/equipe/appel-equipe-simultane.spec.ts` sur un **Postgres 16 local jetable** : **2 tests verts**.
