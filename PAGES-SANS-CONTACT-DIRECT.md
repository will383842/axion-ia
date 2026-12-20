# Pages des collaborateurs (apporteurs) : le client ne contacte QUE le collaborateur (décision de Will, 20/12)

But de Will : que l'apporteur ne pense pas qu'Axion-IA.com veut l'évincer. Sur la page publique d'un collaborateur, l'entreprise ne peut écrire qu'à lui ; aucun moyen de réserver une visio ni d'écrire directement à Axion-IA.com. En coulisses RIEN ne change (Axion-IA.com reçoit tout en double, reprise automatique, console).

Branche neuve `claude/pages-sans-contact-direct` partie de `origin/claude/page-provisoire-enrichie` (PR #4219, en fusion auto ; si elle est déjà fusionnée, pars de `origin/main`). PR en brouillon vers main.

À faire :
1. `src/components/equipe/ActionsFiche.tsx` : sur les fiches de collaborateurs, un seul bouton « Écrire à {prénom} » (vers son formulaire de demande, qui alimente déjà la demande en double). Retirer « Réserver un appel avec Axion-IA.com », le CTA `/appel` et le repli « Écrire à Axion-IA.com » vers `/contact?depuis=`. Si un collaborateur n'a pas de formulaire, garder le formulaire de demande de sa page (jamais un lien vers Axion-IA.com).
2. `BlocsTransformation.tsx` (bouton Journée IA vers `/appel`), `ProfilCollaborateur.tsx` (`hrefContact /contact?depuis=`), `hub-type/PageHubType.tsx` (`/fr/appel`) SI ces composants s'affichent sur une page de collaborateur : remplacer par l'action « Écrire à {prénom} » ou retirer le lien. Les offres restent présentées, sans bouton qui contourne le collaborateur.
3. `BlocAxionProvisoire.tsx` (page provisoire) : retirer les liens des cartes d'offres et « Découvrir la Journée IA » ; texte seul.
4. Espace apporteur, rubrique « Ma page » (`src/app/apporteur/...`) : une phrase « Sur votre page, l'entreprise ne peut écrire qu'à vous. »
5. Vérifie (lecture) et écris dans la PR : chaque demande depuis une page arrive aussi dans la console `(admin)/[adminPrefix]/collaborateurs/demandes` ; la reprise automatique est inchangée.

NE TOUCHE PAS : `FicheWilliams.tsx`, `HeroCollaborateur.tsx`, la page de Williams, « 2026 », « start-up », `src/components/**/v2027`, `src/lib/refonte`, `informer.ts`, `garde.ts`, `demande-garde.tsx`, blog/guides/actus, e-mails `_layout.tsx`, workflows, Dockerfile. Aucun délai de rapport (« sous N jours ouvrés »). « Axion-IA.com » toujours en entier.
Tests : adapte les tests unitaires et e2e existants qui cherchaient ces liens ; ajoute un test qui garantit l'absence de lien `/appel` et `/contact` sur une page de collaborateur (hors Williams). tsc, eslint, tests ciblés. Verdict sur `verdict/pages-sans-contact-direct` : `FAIT — PR #N, tête X` + joué.
