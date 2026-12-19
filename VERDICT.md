BON AVEC RÉSERVES

# Verdict #3987 (relecture delta)

Tête relue : bdd9482486c77db0e9a841b435714467cad792cf. Delta relu depuis 7841257a : `contrat-v2-11.ts`, `avenant/texte-avenant-2-11.ts`, `avenant/resume-changements.ts`, deux tests, `docs/rgpd/apporteurs-durees-conservation.md`, `docs/rgpd/revue-manuelle-personnes-presentees.md`.

## Constats

Tests rejoués : notice « trois ans », texte 2.11, registre RGPD (3 fichiers, 32 verts, 1 test marqué « todo » d'origine) et tout le dossier `avenant` (12 fichiers, 176 verts).

- **Textes 2.8 et 2.9 inchangés à l'octet** : `contrat-v2-9.ts`, `texte-avenant-2-8.ts` et `src/content/legal.ts` n'ont aucune différence avec 7841257a, ni avec la base de la PR.
- **Ancres de `REMPLACEMENTS`** : 24 ancres, comptées dans le texte 2.9 d'origine : chacune y figure exactement une fois. Les deux nouvelles (« préavis », « après cette date ») et l'article 21 y sont aussi.
- **Garde `contrat2_11Actif`** : limitée à la rubrique `personnes-presentees-par-un-apporteur` (ancre lue dans `LEGAL_PAGES`, première occurrence), qui doit contenir « trois ans à compter de ». Éprouvé : aujourd'hui `noticePorteTroisAns()` est faux, et `contrat2_11Actif({APPORTEURS_CONTRAT_2_11: "true"})` rend faux, comme `contrat2_11Actif({})`.
- **Interrupteur éteint par défaut** : `APPORTEURS_CONTRAT_2_11` n'est posé dans aucun fichier du dépôt (ni `.env*`, ni CI, ni Docker) ; valeur exacte « true » exigée.
- **« (moins favorable) »** : présent dans le résumé (deux puces) et dans l'avenant (4.5 ter ; 3.7 et 4.5 bis), et la case 1 reprend « y compris ce qui m'est moins favorable ». La nouvelle règle (ne pas provoquer de rendez-vous sans accord de l'entreprise) est conforme à l'article 3.7 du texte 2.11 construit.
- **Documents RGPD cohérents** : trois ans à compter de la réception ou du dernier contact, puis mise à l'écart ; preuve des commissions (article 12) ; au plus cinq ans après la fin du contrat ; revue manuelle annuelle sans suppression ni automatisme, avant activation. Concordent avec l'article 7.2 du texte 2.11 construit. La garde « dans le code » est décrite dans les deux.

## Réserves (documentation, sans blocage)

1. `docs/rgpd/revue-manuelle-personnes-presentees.md`, section « Quoi mettre à l'écart » : la revue demande de « marquer la fiche mise à l'écart » dans la console, mais le document ne dit pas quel écran ou quel champ le permet, et je n'ai pas trouvé de marqueur dédié aux personnes présentées dans le code. À préciser (outil ou champ à utiliser) ou à créer avant l'activation de la 2.11.
2. `docs/rgpd/apporteurs-durees-conservation.md` : le document dit que la durée n'est « pas encore écrite » dans la notice publique et renvoie à un futur lot ; il faut le mettre à jour (retirer ce paragraphe) dans le lot qui publie la notice, sinon il devient faux.
