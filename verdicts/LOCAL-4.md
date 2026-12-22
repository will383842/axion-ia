# Verdict LOCAL-4 (fiche locale dans la page générique)

Branche de travail : `claude/local-google` (commit 959c45698d, poussé).

## Fait
- Fusion normale (`--no-ff`) de `claude/local-affichage` dans `claude/local-google`. Un seul conflit, dans `interrupteur.ts` : j'ai gardé `refusPrerequisAllumage` de CARTE-5. Dans `interrupteurs.ts`, la constante `PREREQUIS_ALLUMAGE` existait en double après la fusion ; je l'ai unifiée, un prérequis pouvant être une clé ou une liste. `equipe.pages_generiques_indexees` demande donc l'affichage ET `page_provisoire`.
- A. `src/lib/equipe/contenu-generique-local.ts` (pur) : 5 tournures d'introduction et jusqu'à 3 secteurs (au moins 2), choisis et ordonnés selon l'adresse. Chaque secteur a l'usage de `SECTOR_IA_OPPORTUNITIES`. Aucun chiffre ; lien « Les chiffres du département ». Rendu par `SectionGeneriqueLocale`, composant serveur, après le profil dans la branche générique de `[slug]/page.tsx`, seulement si la fiche est lisible. Sinon le HTML ne change pas.
- B. L'ItemList de la page du département liste aussi les pages génériques visibles (`lireGeneriquesDuDepartement`), sans doublon avec les pages finales. Commentaire corrigé.
- C. Une seule règle de visibilité existait déjà (`listFichesProvisoires`, fondée sur `etatPublic`). Je l'ai réutilisée pour le plan du site, la liste Équipe et l'ItemList du département, sans créer de fonction. Un test de cohérence le vérifie. Rien de nouveau pour les métadonnées de CARTE-5.

## Tests réels (Vitest, au premier plan)
- Nouveaux : `contenu-generique-local.spec.tsx` (10 tests : similarité, secteurs, aucun chiffre, ≥ 4 tournures, deux adresses différentes), `generique-locale.spec.tsx` (page : sans fiche, HTML identique ; avec fiche, même HTML plus la seule section), `generiques-departement-coherence.spec.ts`.
- `page-departement.spec.tsx` adapté (l'ancienne règle « hors ItemList » est remplacée par celle de la consigne).
- Passent : tous les fichiers de `src/lib/equipe`, `src/components/equipe`, `src/app/[locale]/equipe`, `src/app/sitemaps`, `src/app/[locale]/implantations` et 20 specs d'interrupteurs. `tsc --noEmit` et eslint sont propres sur les fichiers touchés.

## Incertain / non fait
- `carte-france.spec.tsx` échoue déjà sur `claude/page-generique-gabarit` avant mes changements (« un lien par personne… »). Je n'y ai pas touché.
- Rendu Chromium à 1440 et 390 px non fait (il faut une base et une fiche réelles) ; pas de captures. Section en classes de la charte existantes (sable, terracotta), non vérifiée visuellement.
- First Load JS non mesuré (composant serveur, import paresseux, différence attendue : 0).
- La similarité est testée contre le rendu du composant du département et ses phrases de titre, pas contre la page complète.
- Une introduction commence par le prénom de la personne. Si deux personnes ont le même prénom et la même tournure, la différence vient du choix et de l'ordre des secteurs ; si la fiche n'a que 2 ou 3 secteurs, deux adresses peuvent donner un texte très proche.
- Section 4.7 et section 5 : non traitées, comme demandé.
