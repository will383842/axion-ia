# Croisement des textes visibles : relecture

Tête relue : `origin/main` au commit 59807282 (lecture seule). Les PR #4230, #4231 et #4235 ont été lues pour ne pas les compter en double.
Périmètre : e-mails apporteur et entreprise, espace apporteur, pages des collaborateurs, console, textes d'avenant et de contrat.

Verdict : **BON AVEC RÉSERVES**. Rien ne casse le fonctionnement. Trois points demandent une décision avant l'allumage (1, 2, 3).

## Constats

1. **Délai de rapport écrit en dur (« sous 10 jours ouvrés », « sous 7 jours »)** : BLOQUE ALLUMAGE pour les textes du chantier ; PLUS TARD pour le reste du site.
   - Textes du chantier : `src/components/equipe/ServicesEtDirection.tsx:23` (page de chaque collaborateur), `src/content/equipe/williams.ts:255`, `src/features/apporteurs-reseau/fiches-rejoindre-textes.ts:121`, `src/features/apporteurs-reseau/supports/affiche-journee-ia.ts:59,133,219`, `src/features/apporteurs-reseau/supports/fiches/dirigeants.ts:16,45`, `src/features/admin-imprimes/TrameEchangeApporteur.tsx:115,197`, `src/components/recrutement/landings/SectionsPrincipale.tsx:266`, `SectionsPub.tsx:317`.
   - Texte de contrat : `src/features/apporteurs-reseau/contrat-v2.ts:839` (rapport « remis sous 10 jours ouvrés »). Texte à ne pas modifier sans décision : à trancher avec un avenant.
   - Reste du site : la constante `DELAI_RAPPORT_JOURS_OUVRES` est lue dans 35 fichiers (113 emplois), dont accueil, tarifs, audit, Journée IA, villes, FAQ, données structurées. La garantie de la Journée IA s'appuie sur la même durée (`src/lib/garantie-journee-ia/echeances.ts:7`).
   - Scénario : un client lit sur la page d'un collaborateur « rapport chiffré sous 10 jours ouvrés », puis le rapport arrive plus tard : la promesse est écrite.
   - Correctif : retirer les mentions de délai des textes visibles (« votre rapport chiffré », sans durée). Pour la garantie et le contrat, décider d'abord de la règle, puis modifier la source unique.

2. **Mot « Grenoble » sur la page du fondateur** : BLOQUE ALLUMAGE.
   - `src/components/equipe/FicheWilliams.tsx:268` (« Le siège d'Axion-IA.com est à Grenoble »), `:274` (« Siège · Grenoble »), `src/components/equipe/HeroCollaborateur.tsx:244` (« Siège · Grenoble »).
   - Scénario : la page du fondateur affiche la ville, alors que le nom de la ville ne s'écrit jamais dans la communication.
   - Correctif : retirer la ville de ces trois libellés et de la carte (garder « Partout en France »). Aucun test ne protège la page du fondateur contre ce mot : en ajouter un.

3. **« Axion-IA » sans « .com » dans des textes lus par les apporteurs** : BLOQUE ALLUMAGE pour les e-mails et l'espace ; PLUS TARD pour les noms de fichiers.
   - E-mails : `src/lib/email/templates/apporteur-demarrage.tsx:196,223,405` ; `apporteur-issue-echange.tsx:93,153,237` ; `apporteur-invitation-appel.tsx:162` ; `apporteur-lien-espace.tsx:32`.
   - Espace et dossier : `src/app/apporteur/layout.tsx:37` (titre d'onglet) ; `src/features/apporteurs-reseau/regles-dossier.ts:25,44,51` ; `documents-remis.ts:69,139` ; `grille-reservee.ts:8` ; `regles-kbis.ts:34`.
   - Noms de fichiers joints (PLUS TARD) : `documents-prives.ts:34,36`, `documents-joints.ts:87,113`, `avenant/noms-pieces.ts:8,14`, `guide-demarrage.ts:18`, `_annexes-jointes.ts:30-33`. Ils se retrouvent dans des tests et des liens : changer ensemble.
   - Scénario : l'apporteur coche « Je donne mandat à Axion-IA d'établir mes factures » : le nom de la société est tronqué dans un texte contractuel.
   - Correctif : écrire « Axion-IA.com » partout. Les gardes de vocabulaire existent mais ne couvrent pas ces dossiers (le motif de `supports/reseaux/textes/vocabulaire.ts:9` ne vise que les supports) : étendre un test de garde aux e-mails et à `src/app/apporteur`.

4. **Formule proche de « Aucun gain garanti »** : PLUS TARD.
   - `src/content/recrutement/vsl-apporteur.ts:222-223` : « nous ne garantissons aucun gain » ; `src/content/recrutement/commission-publique.ts:37` : « Rien n'est garanti ». Même sens que la formule interdite, alors que la ligne 50 du même fichier la bannit « nulle part ».
   - Correctif : reformuler en « Cela dépend des entreprises que vous présentez et de celles qui signent. »

5. **Mot « indépendant » dans des e-mails envoyés aux entreprises** : PLUS TARD.
   - `src/lib/email/templates/demande-appel.tsx:166`, `src/lib/email/templates/contact-confirmed.tsx:64` : « collaborateur indépendant d'Axion-IA.com ». Le mot est interdit sur les pages des collaborateurs et le contrôle de rendu le refuse (`src/server/equipe/examen/controle-rendu.ts:47`).
   - Correctif : « collaborateur d'Axion-IA.com ».
   - Les mentions « apporteurs d'affaires indépendants » des e-mails de recrutement (`apporteur-issue-echange.tsx:93,103`, `apporteur-invitation-appel.tsx:136-152`) visent des candidats, pas des clients : à garder si c'est voulu.

6. **Invitation à répondre directement à Axion-IA.com après une demande faite sur la page d'un collaborateur** : PLUS TARD, à trancher.
   - `src/lib/email/templates/contact-confirmed.tsx:68` (« Vous pouvez aussi répondre à cet e-mail ») et `entreprise-demande-page-relance.tsx` (bouton « Réserver un appel », relance j2/j7 envoyées au nom d'Axion-IA.com). Ces e-mails invitent l'entreprise à joindre Axion-IA.com, ce qui recoupe le chantier en cours sur les liens directs : à vérifier une fois #4230 et #4231 fusionnées.

7. **Autres délais écrits dans des textes visibles (pas des délais de rapport)** : PLUS TARD.
   - `src/lib/email/templates/rappel-confirme.tsx:33` et `chatbot-demande-transmise.tsx:30,36` (« sous deux jours ouvrés », rappel par téléphone / réponse) ; `src/app/[locale]/carrieres/page.tsx:523`.
   - Correctif : retirer la durée si la règle « aucun délai promis » s'étend à ces messages.

## Déjà traité par une PR ouverte (non compté)

- `demande-appel.tsx:125` « Répondez à cet e-mail dans les 7 jours » : retiré par #4235.
- `AffecterDeForce.tsx` (case « Je confirme l'attribution malgré cela » pour sa propre entreprise) : retirée par #4235.
- Liens directs vers Axion-IA.com des pages de collaborateurs : #4230 et #4231.

## Vérifié, sans écart sur `origin/main`

- Aucun tutoiement dans les textes lus (seule occurrence : un message interne de paiement, pas visible d'un tiers).
- « Aucun gain garanti » n'apparaît dans aucun texte visible (seulement dans des listes de mots interdits et des tests).
- Les e-mails à l'entreprise ne disent nulle part que l'apporteur est vérifié ; les e-mails d'apporteur ne parlent de vérification que pour son dossier et son RIB.
- Pas de statistique par apporteur dans les textes lus. Aucune purge de données de personnes dans les textes ; le code de purge est traité par #4235.
- SIREN : le contrat exige un SIREN actif avant contresignature et avant tout versement (`regles-kbis.ts`, `contrat-v2.ts:421`) ; l'avenant écarte la propre entreprise (même SIREN) de la commission (`avenant-page/texte-option-appel-modele.ts:57,226`, `avenant/texte-avenant-2-11.ts:76`).

## Tests lancés

Aucun : relecture de texte seule, sans modification de code. Les constats viennent de recherches dans les sources de `origin/main` et de la lecture des fichiers cités.
