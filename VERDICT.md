# Verdict relecture PR #4039 (B1) — tête 8a587141

**Verdict : A CORRIGER** (relecture lecture seule, rien n'a été modifié ni exécuté ; lecture du diff et du code de la branche).

Base de l'action : `src/app/apporteur/dossier/[id]/[jeton]/demandes/actions.ts`.

## Points demandés

1. **IDOR : OK.** `actions.ts:121-139` : limite de débit, `lireDossierParLien` (jeton), refus si restreint ou non « signé », UUID, puis `findFirst` avec `apporteurId: dossier.id` et `informe: "avec_coordonnees"`. Identique à la voisine. Test : `actions-rappel.spec.ts:~166-178`.
2. **Idempotence / double clic : MANQUE.** `actions.ts:136-145` : chaque clic crée un nouvel événement `demande.essai_personne` (aucun garde-fou, aucune clé). Un double clic écrit deux lignes. La voisine est idempotente via `updateMany ... rappelPersonneAt: null`. Aucun test d'idempotence.
3. **Pas d'écriture de `rappelPersonneAt` / attribution : OK.** L'action n'appelle que `teamMemberEvent.create`. Test `h.maj` jamais appelé (`actions-rappel.spec.ts:~155`) + tests reprise/alertes qui continuent (`reprise.spec.ts`, `alertes-reprise.spec.ts`).
4. **Test d'isolation : OK.** `isolation-entre-apporteurs.spec.ts:~1949-1973` ajoute `indiquerEssaiPersonneAction` et `formulaireEssaiPersonne` ; le test de couverture (l. ~2256-2270) compare à l'ensemble des actions exportées. Les deux exports de `actions.ts` nouveaux sont bien couverts.
5. **Textes : un défaut de sens.** Pas de « Grenoble », pas d'« Aucun gain garanti », pas de juridique/technique ajouté, pas de délai chiffré, rien sur la vérification de l'apporteur. Mais voir 1 ci-dessous.
6. **Tests : partiels.** Présents : écriture de l'événement seul, contrôles propriétaire, rendu du libellé. Absents : double clic, bouton absent quand le rappel est déjà noté, régime garde, cookie de message, lien ma-page.

## À corriger (numéroté)

1. `demandes/textes-demandes.ts:30` + `demandes/BoutonRappel.tsx:64` — **« Pas de réponse ? Ne cliquez pas : Axion-IA.com rappellera le client. » contredit le bouton juste au-dessus, « J'ai essayé, pas de réponse ».** Une personne qui n'a pas eu de réponse ne sait pas si elle doit cliquer. Reformuler (ex. dire ce que fait le second bouton : il note l'essai, Axion-IA.com rappelle quand même) ou retirer la phrase.
2. `demandes/actions.ts:136-145` — **pas d'idempotence** : double clic ou rejeu = événements en double. Dédoublonner (chercher un événement `demande.essai_personne` récent pour la même demande avant d'écrire, ou clé unique) et ajouter le test.
3. `demandes/actions.ts:121-139` — l'action **n'applique pas les mêmes garde-fous que la voisine** : pas de refus si `rappelPersonneAt` ou `rappelAxionAt` est déjà posé (le bouton est masqué dans l'interface, mais un POST direct écrit quand même), pas de contrôle de l'interrupteur `fenetreRappel`, aucune prise en compte du régime garde (`REGIME_GARDE`, voisine l. ~84-95). Au minimum, ne rien écrire si la demande est déjà rappelée ; décider et tester le régime garde.
4. `demandes/BoutonRappel.tsx:53-63` — « un seul bouton principal par carte » : le second bouton est de même taille et même graisse (`text-[17px] font-bold`, terracotta) que le premier ; deux boutons de même poids. Le secondaire devrait être visuellement plus discret.
5. **Hors périmètre B1, à sortir de cette PR (ou à justifier)** : 
   - `demandes/actions.ts:177-196` + `demandes/message-rappel.ts` (nouveau) + `demandes/page.tsx` : cookie `axion_rappel_message` pour afficher le refus du bouton « J'ai parlé au client ». Fonction nouvelle, non demandée, sans test dédié (le cookie n'est pas `secure`).
   - `ma-page/page.tsx:273-277` + `ma-page/textes.ts:51` : nouveau lien « Mes demandes de contact et mes données » sans rapport avec B1 ; « données » est du vocabulaire technique/juridique contraire à la consigne de français simple. Aucun test.
6. `demandes/textes-demandes.ts:~27` — « (pas seulement laissé un message) » et « Oui, je lui ai parlé » sont corrects ; mais le texte `sousBouton` (« Ce n'est pas une déclaration ») reste en place (existant) et n'a pas été relu pour le français simple.
7. Tests à ajouter : double clic (point 2), garde-fous du point 3, rendu : bouton « J'ai essayé » absent quand le rappel est noté, et message de refus affiché.

Ce qui est bon : la séparation `rappelPersonneAt` / événement, l'isolation entre apporteurs, les libellés « J'ai parlé au client » / « J'ai essayé, pas de réponse », les tests de reprise et d'alerte qui continuent.
