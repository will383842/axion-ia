# Relecture PR #3825 — parcours utilisateur et traitements de fond

Branche relue : `feat/affectation-suivi`, tête observée `36e9d7cd6` (descendante de `f89ad03c00`).
Méthode : lecture du diff `origin/main...origin/feat/affectation-suivi`. Aucun test, aucun build. Sécurité hors périmètre.

## Verdict global : À CORRIGER (aucun point ne bloque la FUSION ; 2 points bloquent l'ALLUMAGE)

Tout est derrière les interrupteurs `affectation_auto_page` et `suivi_demande_page`, éteints par défaut : la fusion est sans effet visible.

## 1. Promesse non tenue : « Axion-IA.com vous écrit… » — bloque l'allumage
- Fichiers : `src/app/apporteur/dossier/[id]/[jeton]/demandes/textes-demandes.ts` (`alerteInfo`), `src/features/apporteurs-reseau/suivi-demande-page.ts` (~l. 372).
- Scénario : la personne lit « Axion-IA.com vous écrit si aucune suite n'est notée 5 jours ouvrés après le rappel annoncé ». `alerteSuiviSansSuite` n'est appelée que par la lecture de la console. Aucun job ni e-mail n'écrit à la personne. Elle compte sur un rappel qui ne viendra pas.
- Correctif minimal : reformuler (« L'équipe Axion-IA.com voit cette échéance en console »), ou livrer le job d'envoi (idempotent, marqueur posé après envoi) avant l'allumage.

## 2. Affectation sans SIRET : écriture sans verrou ni relecture — bloque l'allumage
- Fichier : `src/features/apporteurs-reseau/affectation-demande-page.ts`, branche `if (!siret)` (hors transaction).
- Scénario : l'état est lu (`d.affectation`), puis `update` sans condition. Un geste de la personne et une complétion console simultanés : l'un lit `provisoire`, l'autre écrit `perdue` (terminale), puis le premier réécrit `provisoire` ou `gardee`. La règle « `perdue` est terminale » est violée.
- Correctif minimal : `updateMany` conditionnel (`where: { id, affectation: { not: "perdue" } }`) ou relecture sous le même verrou que la branche avec SIRET.

## 3. Double envoi du formulaire = deux gestes — à corriger, n'empêche pas l'allumage
- Fichier : `suivi-demande-page.ts`, `enregistrerGeste` / `enregistrerSiretSeul` (`teamMemberSuivi.create` sans garde).
- Scénario : double-tap sur mobile 390 px ou reprise réseau ; deux lignes identiques dans « Ce que vous avez noté », alertes dédoublées.
- Correctif minimal : ignorer un geste identique (même demande, geste, choix, note) de moins de 60 s.

## 4. Refus neutre = rechargement muet — à corriger
- Fichier : `actions-suivi.ts`, `formulaireSuivi` (`if (r.ok || !r.motif) return;`).
- Scénario : limite de débit, interrupteur éteint entre-temps, lien expiré : la page se recharge sans aucun message et la note tapée est perdue. La personne croit avoir noté.
- Correctif minimal : rediriger avec un code `?suivi=indisponible` et le libellé « Cette action n'est pas disponible. Réessayez plus tard. ».

## 5. Une erreur de saisie efface tout (mobile) — à corriger
- Fichier : `actions-suivi.ts` (redirect avec code seul) et `SuiviDemande.tsx`.
- Scénario : rappel oublié avec « Je rappellerai » : la page se recharge, la note de 280 caractères tapée au pouce est perdue.
- Correctif minimal : ne pas tout effacer (valeur de la note renvoyée par un cookie court), ou, au minimum, valider côté client la date quand le geste est « prévu ».

## 6. Longueur de note : navigateur et serveur ne comptent pas pareil — mineur
- `SuiviDemande.tsx` (`maxLength={280}`) contre `validerSuivi` : un retour à la ligne compte 1 côté navigateur et 2 (CRLF) à l'envoi. Une note de 279 caractères avec sauts de ligne est refusée sans que le champ l'ait signalé. Correctif : normaliser `\r\n` en `\n` avant validation.

## 7. Effacement de données — point à surveiller, pas de défaut
- `eraseSubmissionsForEmail` neutralise les notes par `submissionId` ; `neutraliserNotesSuivi` à la résiliation ; suppression avec le collaborateur. Le texte « effacée à la fin de votre contrat » est tenu. Réserve : `neutraliserNotesSuivi` est appelé après l'écriture de résiliation, sans reprise. Si le processus meurt entre les deux, les notes survivent. Vérifier que le rattrapage quotidien de résiliation le rejoue (non vérifié ici).

## Points relus et bons
- Rejouabilité de la branche avec SIRET : verrou consultatif par SIREN, relecture après verrou, reprise en sérialisation.
- Demande sans SIRET : formulaire réduit, SIRET non confirmé donne `a_trancher`, jamais une réservation directe.
- Fenêtre app/worker : colonnes nullables et table absente tolérée (`P2021`/`P2022`) à l'export.
- Les lectures (`lireSuivis`) ne lèvent jamais d'exception ; la trace d'événement n'est pas bloquante et ne contient pas la note.
