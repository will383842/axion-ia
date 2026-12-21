# Verdict CARTE-2 : page générique dès la contresignature

Branche de travail : `claude/carte-contresignes` (partie de `origin/main` : `claude/carte-personnes` n'existe plus sur le dépôt et n'avait aucun commit propre). Le dessin de la carte n'est pas touché.

## Fait (points 1 à 8, 10 à 13)
1. **Création sans case à cocher** : `peutCreerProvisoire` n'exige plus d'accord. Bloquants : contrat non contresigné (date + contrat signé enregistré + SIREN, le statut « signé » seul ne suffit pas), dossier effacé, résilié ou en préavis, page retirée ou refusée (`exclusionsCommunesPage`), accord explicitement retiré, fiche existante (même retirée, même d'essai). Un refus ou retrait explicite l'emporte.
2. **Lieu** : choix de l'accord s'il existe, sinon département déduit côté serveur du dernier code postal de l'adresse professionnelle du dossier (`src/lib/equipe/departement-depuis-adresse.ts` : Corse 2A/2B, 971 à 976 ; Monaco et collectivités : aucun). Introuvable : pas de page, motif `sans_departement`, journalisé. Seul le département est écrit ; ni ville, ni code postal, ni adresse. Il n'y a pas de champ « commune professionnelle » distinct dans le dossier : seule l'adresse composée sert.
3. **Aucun accord fabriqué** ; `consentSource = "contrat_contresigne"` (l'ancienne valeur `provisoire_signature` reste pour une page créée avec un accord ; aucun lecteur ne dépend de la valeur).
4. **Filet quotidien** : part des dossiers `signe`, contresignés, avec contrat et SIREN, sans fiche liée (donc aussi les personnes déjà contresignées). 300 tentatives et 50 créations par passage, idempotent ; reprend aussi les revalidations restées à faire (événement `provisoire.revalidation_a_faire`).
5. **Visibilité** : pas d'accord n'est pas un retrait (`etatPublic`, lecture publique, carte, `masquerPagesProvisoiresInvisibles`). Limite de 90 jours supprimée (`DUREE_MAX_PROVISOIRE_JOURS`, `finMaxProvisoire`, `provisoireJusquau` retirés ; le mécanisme d'échéance de `carte-source.ts` reste, inerte, car le champ est absent : intact pour ne pas toucher la carte).
6. **Remplacement** : la page finale reste sur la même fiche (même adresse) ; `publie` n'est pas un statut de la générique ; test de dédoublonnage de la carte (un seul point).
7. **Contenu** : prénom (majuscule si saisie tout en minuscules ou tout en majuscules), avatar à initiales, département, ligne « Collaborateur Axion-IA.com », `noindex`. Page hors ItemList JSON-LD (déjà le cas).
8. **Retrait sans accord** : le geste de l'espace et celui de la console passent par la fiche, pas par l'accord : vérifié par test. Pour que le filet ne recrée rien : fiche retirée conservée ; retrait « personne » sans fiche et effacement définitif posent un refus de page (réversible).
10. Interrupteurs : seuls `equipe.page_provisoire` et `equipe.provisoire_sur_carte` agissent, éteints par défaut ; aucun nouvel interrupteur ; `equipe.accord_provisoire_signature` inchangé.
11. Aucun message : la création n'appelle aucun envoi (aucun import d'envoi ajouté). Aucune migration.
12. Tests : création/filet/lecture/masquage/retrait, exclusions une par une (résilié, effacé, non contresigné, sans SIREN, sans contrat, retiré, fiche existante, sans département), aucun nom de famille/ville/code postal dans les données écrites ni dans le journal.

## Déclencher le rattrapage tout de suite
Interrupteur `equipe.page_provisoire` allumé (CLI `src/server/equipe/cli/interrupteur.ts`), puis mettre en file le job existant `reseau-quotidien` de la file `apporteur-crons` (le passage de 07:00 UTC, qui contient l'étape `pages-provisoires`) depuis le conteneur worker, sans attendre le lendemain.

## Point 9 (textes) : non touché (CARTE-3). Clauses de contrat qui parlent de la page (à ne pas modifier ici)
- `src/features/apporteurs-reseau/page-equipe-regles.ts:70-76` : `CLAUSE_PAGE_EQUIPE` (contrats 2.8/2.9, article 22 ter.1).
- `src/features/apporteurs-reseau/page-equipe-regles.ts:82-93` : `ARTICLE_22_TER_V2`, dont l'alinéa 1 « Si l'Apporteur le souhaite » (l. 86), l'alinéa « La page est facultative » (l. 91) et « L'Apporteur donne son accord par la case » (l. 92) : contraires au nouveau régime pour la page générique.
- `src/features/apporteurs-reseau/contrat-v2-9.ts:21-53` : assemblage de ces articles dans le contrat 2.10.
- `src/features/apporteurs-reseau/avenant-page/texte.ts:24` (« votre page reste en ligne ») et `:48` (« accord de publication de votre page »).
- Autres promesses affichées à revoir par CARTE-3 : `src/app/apporteur/dossier/[id]/[jeton]/ma-page/sur-le-site/textes.ts`, `CasePageProvisoire.tsx`, `src/features/apporteurs-reseau/page-provisoire-textes.ts`.

## Contrôles
Vitest : 870 fichiers (apporteurs-reseau, lib/equipe, server/equipe, components/equipe, pages équipe et implantations) verts. ESLint et Prettier verts. tsc : 0 erreur après fusion de origin/main (une erreur de type trouvée avant la fusion, corrigée dans le commit suivant). La branche a été fusionnée avec origin/main (un conflit de test, réglé en gardant les tests des deux côtés).
