# Verdict H — relecture de la PR 3802 (`seo/v0-lot2`, tête `4c13facea`)

**Verdict : À CORRIGER** (aucun bloquant de sécurité ; deux points de fond, trois mineurs).

Périmètre lu : `git diff origin/main...origin/seo/v0-lot2` (27 fichiers). Aucune migration Prisma.
Aucun secret ni montant de plafond dans le diff (montants retirés de `plafonds-equipe.ts`, du workflow,
de `CONSIGNE.md`, `GARDE-FOUS.md` et des agents ; les tests utilisent des valeurs inventées).

## À corriger

1. **Le travail du secours payé est perdu.** Le job passe en `contents: read`, l'agent n'a plus
   d'identifiant (« commits locaux seulement, ne pousse pas ») et aucune étape du workflow ne pousse
   ses branches ; `agent-confine.sh nettoyer` efface ensuite sa copie du dépôt. Un passage dépense donc
   des crédits API sans laisser de branche. La consigne dit pourtant encore « Reprends les branches
   seo-equipe/<semaine>-* déjà poussées ». Soit ajouter la poussée contrôlée (P-autonomie-3) avant
   d'allumer `SEO_EQUIPE_SECOURS`, soit écrire noir sur blanc dans le workflow et `CONSIGNE.md` que le
   secours ne livre que le rapport tant que P-autonomie-3 n'est pas fusionné.
2. **Deux sources de plafonds qui peuvent diverger.** Le workflow applique les secrets GitHub ;
   la console calcule jauges, pourcentages et feu (rouge/orange) depuis les variables d'environnement
   du serveur (`SEO_EQUIPE_PLAFOND_*_USD`), tout en affichant « le plafond appliqué est celui du secret
   GitHub ». Si les deux ne sont pas posés à l'identique, le feu ment sans signal. Au minimum : le dire
   dans la carte (« calcul console = variables serveur ») et ajouter la procédure (Coolify) au runbook.

## Mineurs

3. `Depenses.tsx` : le commentaire de `Jauge` dit « le montant du plafond est affiché ici » alors que
   le code ne l'affiche plus (cartes « secret GitHub »). Corriger le commentaire.
4. `CONSIGNE.md` renvoie à `$DOSSIER_FICHIER` et `$RAPPORT_FICHIER`, variables que l'agent ne reçoit pas
   (sudo ne préserve que la clé API ; `DOSSIER_FICHIER` pointe vers `RUNNER_TEMP`, illisible pour lui).
   Le prompt donne les bons chemins absolus : aligner la consigne sur ces chemins.
5. `registres/404-voulues.ts` n'a aucun consommateur dans le dépôt (seul son test l'importe) et un module
   serveur importe `@/app/[locale]/galerie/filtres`. Acceptable si un lot suivant le branche ; sinon,
   code mort.

## Vérifié, rien à redire

- Seed KB (P-technique-3) : garde « URL qui vont disparaître » correcte (prédicat aligné sur
  `publicEntryFilter` par test, `NOT` d'état en filet contre la course, seule la chaîne exacte `true`
  confirme, valeur réduite à `true`/`false` avant le SSH). Note : une fiche publiée repassée en
  brouillon par la doctrine reste appliquée sans confirmation (seulement signalée) — choix assumé.
- Plafonds console : valeur absente, nulle ou invalide ⇒ `null`, ni pourcentage ni alerte ; tests présents.
- Workflow : plafonds lus en secrets étape par étape, fermé par défaut, coût posé au plafond avant
  lancement (échec fermé), clés filtrées par la sortie de `verifier-cles.sh`, stderr de l'agent plus
  jamais journalisé.

## CI au moment de la relecture

Gate A couverture morceau 2/4 rouge : `Error: Worker exited unexpectedly` (tinypool), crash
d'infrastructure, pas une assertion. Les autres morceaux et Gate B tournaient encore. À relancer
(nouveau run, pas un re-run d'un run de brouillon).
