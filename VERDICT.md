# Verdict relecture PR #4035 (Harmonie B : écran des interrupteurs)

Relu sur le SHA 70c197ff, par la seule lecture du diff et du code de main (8511a0ed). Aucun test lancé.

**VERDICT : BON** (3 réserves mineures, non bloquantes)

## Points vérifiés
1. Affichage seul : OUI pour ce que la PR ajoute. Nouveau code = lectures seulement (`lireInterrupteursEquipe`, `lireAutorisesForcage`), aucune écriture, aucune action serveur nouvelle. Les boutons `BasculeInterrupteurEquipe` / `basculerInterrupteurEquipeAction` existaient déjà et sont conservés ; les sous-réglages et la liste de forçage n'ont aucun bouton.
2. État exact : les 5 « Non branché » (`anti_doublon_actif`, `modification_page`, `suivi_demande_page`, `accord_v3`, `affectation_auto_page`) n'ont aucun lecteur dans `src` hors registre et libellés (vérifié par recherche des clés ; `antiDoublonActif` du chef lit en réalité `CLES_EQUIPE.antiDoublon`, autre clé). Allumé/éteint vient de la base ; effet allumé/éteint vient de `LIBELLES_INTERRUPTEURS`. `THEME_EQUIPE` est un `Record` complet : une clé oubliée ne compile pas.
3. Textes : français simple ; aucun « Grenoble », « Aucun gain garanti » ; le test existant garde « Axion-IA.com » en entier.
4. Accessibilité : états dits en toutes lettres (« Allumé » / « Éteint », « Non branché »), jamais par la couleur seule ; listes `ul/li`, titres `h2`. Rien d'alarmant.
5. Poids : aucune dépendance ajoutée. `scripts/ci/plafonds-poids-apporteur.json` ne liste que des routes publiques (`/apporteur/…`, pages d'équipe) ; cette page de console admin n'y est pas requise.
7. Fuite : seul `nbAutorisesForcage` (un nombre) est affiché, jamais les identifiants des comptes ; aucune donnée de personne.

## Réserves mineures
1. (6) `page-interrupteurs.spec.tsx` (nouveau test, fin de fichier) : le simulacre met tout à `actif: false`. Aucun test ne rougit si « Allumé », « depuis le … » ou le badge « Parent éteint » se cassent. Ajouter un cas avec un interrupteur et un sous-réglage allumés.
2. (2) `interrupteurs-registre.ts`, bloc `NON_BRANCHES` : liste écrite à la main (« audit du 18/12/2026 »). Rien ne rougit le jour où un lecteur est branché et que la liste reste. Un test qui cherche la clé dans `src` (hors registre/libellés) la garderait juste.
3. (2/3) `page.tsx`, bloc « Sous-réglages » : un sous-réglage allumé dont le parent est éteint affiche « Allumé » puis « Parent éteint ». Correct mais ambigu ; une phrase « sans effet tant que le parent est éteint » le dirait plus clairement.
