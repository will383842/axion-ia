# Correctifs du croisement « textes » (lot 2)

Source : `git show origin/verdict/croise-textes:VERDICT.md` : lis-la en entier.

Crée une branche neuve `claude/corr-croise-textes`, partie de `origin/main`, et ouvre la PR en brouillon. Avant de coder : `gh pr list --state open`, puis `gh pr diff N --name-only` sur #4229, #4230, #4231 et #4235. Ne touche AUCUN fichier modifié par l'une d'elles.

Décisions déjà prises (ne pas les rediscuter) :

1. **Constat 1, délai de rapport.** Décision de Will du 20/12 : plus aucun délai de rapport dans les pages publiques. Retire la durée des textes visibles DU CHANTIER : `ServicesEtDirection.tsx`, `src/content/equipe/williams.ts`, `fiches-rejoindre-textes.ts`, `supports/affiche-journee-ia.ts`, `supports/fiches/dirigeants.ts`, `TrameEchangeApporteur.tsx`, `SectionsPrincipale.tsx` et `SectionsPub.tsx`. Écris « votre rapport chiffré », sans durée.
   - NE TOUCHE PAS : `contrat-v2.ts`, la constante `DELAI_RAPPORT_JOURS_OUVRES`, `garantie-journee-ia`, ni le reste du site. Cela relève d'une autre session.
   - Ajoute un test de garde qui échoue si « jours ouvrés » ou « sous N jours » réapparaît dans ces fichiers.
2. **Constat 3.** Remplace « Axion-IA » seul par « Axion-IA.com » dans les e-mails cités (`apporteur-demarrage.tsx`, `apporteur-issue-echange.tsx`, `apporteur-invitation-appel.tsx`, `apporteur-lien-espace.tsx`) et dans l'espace et le dossier : `src/app/apporteur/layout.tsx`, `regles-dossier.ts`, `documents-remis.ts`, `grille-reservee.ts` et `regles-kbis.ts`.
   - Laisse les noms de fichiers joints en l'état.
   - Étends un test de garde de vocabulaire à `src/lib/email/templates/apporteur-*` et à `src/app/apporteur` : « Axion-IA » non suivi de « .com » y est refusé.
   - Ne touche pas `_layout.tsx`.
3. **Constat 4.** Dans `vsl-apporteur.ts` et `commission-publique.ts`, écris à la place : « Cela dépend des entreprises que vous présentez et de celles qui signent. »
4. **Constat 5.** Dans `contact-confirmed.tsx`, remplace « collaborateur indépendant d'Axion-IA.com » par « collaborateur d'Axion-IA.com ». Ne touche pas `demande-appel.tsx`, qui est modifié par #4235 : signale la ligne dans la PR. Garde les mentions des e-mails de recrutement.
5. **Constats 2, 6 et 7** : n'y touche pas. Une autre session s'en occupe.

Interdits :
- jamais « Grenoble » ;
- jamais « Aucun gain garanti » ;
- aucun interrupteur, aucune migration, aucun workflow, aucun Dockerfile ;
- rien sous `v2027` ni `refonte`.

Vérifications : tsc, eslint des fichiers touchés, tests ciblés (vitest related) et mise à jour des tests existants qui citent ces textes.

Rends le verdict sur la branche `verdict/corr-croise-textes`, sous la forme `FAIT — PR #N, tête X`.
