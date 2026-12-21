# PR-1 (#4309) : correction n°2 après relectures Sonnet + Opus (Tour, 21/12 02:15 UTC)

Branche feat/titre-unique-21-types (tête 8a24fa2b). UN seul commit de correction, PR reste en brouillon. Lis AGENTS.md. Tests CIBLÉS (vitest des fichiers touchés + `pnpm tsc --noEmit -p .`). Pas de --no-verify.
Le plan qui fait foi : la sortie d'un générateur part TOUJOURS (B11 retient), jamais d'exception pour un défaut de titre ; aucun contenu ne doit devenir impossible à publier.

## Bloquants
1. Chaîne 2027 : la porte ne reçoit pas le metaTitle → B11 « vide » sur tout. Ajouter `metaTitle?` à `EntreePorte` (chaine/contrat-porte.ts:105), le remplir dans chaine/orchestrateur.ts:~781 avec `choisirMetaTitre({ impose: sujet.metaTitre, brief: structure.metaTitre, question: structure.h1, motCle }).metaTitle ?? ""`, le passer dans chaine/branchement/porte-adaptateur.ts:57-66 à `contenuDepuisSortie`. Test : porte chaîne + metaTitre valide → B11 ok ; metaTitre fort/promesse → retenu (doctrine).
2. generators/v7-phase8-shared.ts:404-416 : un défaut de titre ne doit plus faire `continue` avant `bestParsed`. Ajouter les défauts au retour de passe (prevFeedback), garder le calcul de bestParsed, ne refaire un essai que si iteration < MAX. Test : 3 essais tous avec défaut de titre → la dernière sortie est rendue, pas d'exception.
3. metaTitle vide publié : content-publish-worker.ts:2033 et :2050 → `metaTitle: metaTitle || null` ; src/lib/blog/titre-page-ville.ts : `||` au lieu de `??`. Test.
4. Mot-clé de B11 : porte-qualite/observation.ts:89 n'envoie `motCle` que pour les types de `TYPES_MOT_CLE_EN_SORTIE` (ou via motCleDuJob, queue/mot-cle-du-job.ts). Les générateurs jugent avec le MÊME mot-clé (blog-article : effectiveKeyword). Test qa_derived : metaTitle sans « comment/quel » en tête → pas de mot_cle_loin.
5. blog_from_title : un H1 imposé hors 45-70 est refusé dès la mise en file (enqueue.ts et adhoc.ts) avec un message clair (FR). Test.

## Sérieux
6. shared/titre-unique.ts verifierMetaTitre / mot_cle_loin : accepter « IA » pour « intelligence artificielle » (équivalence de keywordPresentInText) ; retirer MOTS_VIDES et élisions (d', l') aussi côté metaTitle avant de compter les 3 premiers mots ; tolérer singulier/pluriel (s final). Passer motCle dans `choisirMetaTitre` (repli question, adaptateurs.ts) pour que le repli et B11 s'accordent.
7. Test de garde titres-2027-meta-titre.garde.test.ts : plus de `if (r === null) return;` silencieux ; exiger une part minimale de non-null (seuil chiffré) + un test positif sur 3 questions connues.
8. Bornes uniques : equipe/edition-seo.ts:35-36 (40/49) et quality/file-maj-articles.ts:81-82 (30/49) importent `LONGUEUR_TITRE` (le refresh garde son exemption).
9. seo-avant-publication.ts:479 : exempter les refresh (comme miseAJour) du contrôle 38-45.
10. guide-pilier.ts : ajouter decrireDefautsTitres + une passe de correction comme qa-derived.
11. META_TITLE_RULE : générer la liste des mots-outils interdits en fin depuis MOTS_OUTILS_FIN (plus de liste écrite à la main).

## À la fin
Commentaire sur #4309 : tableau point → fichier → test, sortie tsc (0 erreur) et nombre de tests verts. Ne passe PAS la PR en prête.
