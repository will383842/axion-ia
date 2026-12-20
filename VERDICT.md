# Croisement : décisions du 20/12 contre le code et les textes affichés

- **Tête relue** : `origin/main` à `6b6fe0bbc89fc1a5b2da18204c019652b20d2c58` (« restes r1 à r3 de l'avenant 2.11 », #4218).
- Pour information : PR ouvertes #4213, #4216, #4220, #4223 lues par leur différence avec `main` (recherche des mêmes motifs). Aucun écart nouveau trouvé dans leurs ajouts.
- Lecture seule : aucun fichier de code modifié.
- Hors du relevé, comme demandé : les deux chantiers en cours (retrait des liens directs vers Axion-IA.com des pages de collaborateurs ; coordonnées retirées des e-mails et masquées à la reprise).

## Verdict : **À CORRIGER**

Un écart bloque l'allumage du régime « appel » (n° 1). Les autres peuvent attendre, mais plusieurs demandent d'abord un arbitrage, parce qu'ils touchent des textes de contrat ou des conditions générales, qu'aucune session ne modifie seule.

## Constats

### 1. Un e-mail à l'apporteur pose un délai que l'avenant ne prévoit pas : BLOQUE ALLUMAGE

- **Fichier** : `src/lib/email/templates/demande-appel.tsx:125` (A6, « délai fini »).
- **Scénario** : l'option d'un apporteur se termine. Il reçoit A6 : « Vous aviez parlé au client ? Répondez à cet e-mail dans les 7 jours. » L'avenant d'appel, art. 7.2 (`src/features/apporteurs-reseau/avenant-page/texte-option-appel-modele.ts:190`), ne pose aucun délai pour ce cas : « Si vous aviez bien parlé au client à temps, vous pouvez écrire à la Société ». Les sept jours ne concernent que la panne (art. 10.1, l. 214). L'apporteur qui écrit le huitième jour croit avoir perdu un droit que le texte signé lui laisse.
- **Correctif** : aligner A6 sur l'avenant, par exemple « Vous aviez parlé au client à temps ? Répondez à cet e-mail. » Si le délai de sept jours est voulu, il faut l'écrire d'abord dans l'avenant (décision à prendre), puis seulement dans l'e-mail. Mettre à jour `__tests__/demande-appel.spec.tsx`.

### 2. Délai de remise du rapport (« sous 10 jours ouvrés ») encore affiché partout : PLUS TARD (arbitrage)

- **Source unique** : `src/content/journee-ia-commun.ts:29` et `src/lib/garantie-journee-ia/echeances.ts:8` (`DELAI_RAPPORT_JOURS_OUVRES = 10`). Plus d'une centaine de fichiers l'affichent.
- **Lieux liés aux collaborateurs et aux apporteurs** :
  - page d'un collaborateur : `src/components/equipe/ServicesEtDirection.tsx:23` (« Rapport chiffré sous 10 jours ouvrés ») ;
  - supports remis aux apporteurs : `src/features/apporteurs-reseau/supports/affiche-journee-ia.ts:59`, `:133`, `:219` ;
  - pages de recrutement : `src/features/apporteurs-reseau/fiches-rejoindre-textes.ts:121`, `src/components/recrutement/landings/SectionsPub.tsx:317`, `SectionsPrincipale.tsx:266` ;
  - trame imprimée : `src/features/admin-imprimes/TrameEchangeApporteur.tsx:115`, et `:197`, où le « 10 » est écrit en dur.
- **Lieux publics principaux** : `src/app/[locale]/journee-ia/contenu.ts:48`, `:64`, `:77`, `:191`, `src/components/services/audit/AuditHero.tsx:48`, `AuditFaq.tsx:43`, `:72`, les fiches de villes (`src/content/villes/copy/*`) et les textes des devis (`src/server/qualiopi/devis/assistant/textes-rubriques.ts:45`, `:55`).
- **Textes de contrat (non modifiables ici)** : annexe du contrat d'apporteur, `src/features/apporteurs-reseau/contrat-v2.ts:839` (« rapport écrit remis sous 10 jours ouvrés »), et l'art. 47.10 des conditions générales (archives `src/content/cgv-archives/*`).
- **Scénario** : un dirigeant lit « sous 10 jours ouvrés » sur la page d'un collaborateur ou sur une affiche, alors que la décision est de ne plus annoncer aucun délai de rapport.
- **Point d'attention** : la garantie de remboursement compte son délai à partir de la remise du rapport (`echeances.ts`). Retirer le délai sans toucher à l'art. 47.10 laisserait des conditions générales qui promettent ce que le site ne dit plus.
- **Correctif** : décider d'abord du sort de l'art. 47.10 et de l'annexe du contrat (nouvelle version, jamais une retouche). Ensuite, retirer la phrase partout en partant de la constante, au lieu de mettre la constante à zéro. Enfin, ajouter une garde qui refuse « sous N jours ouvrés » à côté de « rapport » dans les textes affichés.

### 3. « Grenoble » sur la page du fondateur : PLUS TARD

- **Fichiers** : `src/components/equipe/HeroCollaborateur.tsx:244` (« Siège · Grenoble »), `src/components/equipe/FicheWilliams.tsx:268` (« Le siège d'Axion-IA.com est à Grenoble. ») et `:274`.
- **Scénario** : la page publique du fondateur affiche la ville, alors que la décision est de ne jamais l'écrire.
- **Correctif** : remplacer par « Partout en France » ou « Siège », sans la ville ; retirer le point sur la carte. Ajouter ces deux composants au contrôle des mots interdits.

### 4. L'exception « Grenoble sur sa propre page » contredit « jamais Grenoble » : PLUS TARD (arbitrage)

- **Fichiers** : `src/server/equipe/examen/gardes.ts:32` (Grenoble est permise sur la fiche dont c'est la ville propre), `src/app/[locale]/implantations/_v2027/CorpsVille.tsx:6` (« sa propre page reste telle quelle »), `src/lib/galerie/sans-grenoble.ts` (la fiche de galerie de cette ville la garde).
- **Scénario** : une page de ville, une fiche de galerie ou une fiche de collaborateur de cette ville l'écrit encore, ce que les gardes acceptent.
- **Correctif** : faire confirmer si l'exception survit à la décision. Si elle ne survit pas : retirer l'exception des gardes, puis traiter les pages concernées (redirection ou texte neutre).
- **Hors écart, à acter** : les mentions légales (adresse du siège dans le contrat, en pied des e-mails par `src/lib/email/legal-footer.ts`, mentions RCS) contiennent forcément la ville. Il faut l'écrire comme exception dans la règle, pour qu'une garde future ne les casse pas.

### 5. « Axion-IA » ou « Axion IA » sans « .com » dans des textes lus par les apporteurs ou dans la console : PLUS TARD

- **Textes vus par l'apporteur** :
  - cases du dossier : `src/features/apporteurs-reseau/regles-dossier.ts:25`, `:44`, `:51` ;
  - documents de l'espace : `src/features/apporteurs-reseau/documents-remis.ts:69`, `:139` ;
  - accords de la page Équipe : `src/lib/equipe/donnees/consentements.ts:83`, `:98` ;
  - questionnaire de la page : `src/lib/equipe/donnees/questionnaires.ts:123`, `:169`, `:222`, `:269`, `:272`.
- **Textes de la console ou des alertes** : `src/features/apporteurs-reseau/annulations-rendez-vous.ts:32`, `:158`, `:287`, `:289`, `:306`, `actions-presentations.ts:486`, `actions-prise-en-charge-societe.ts:76`, `resiliation.ts:173`.
- **Scénario** : l'apporteur coche « Je ne suis ni salarié ni associé d'Axion-IA. » ou lit « signé par vous et par Axion-IA. » dans son espace.
- **Correctif** : écrire « Axion-IA.com » partout. Les cases et les accords sont versionnés et gardés comme preuve : il faut une nouvelle version du texte, sans réécrire les acceptations passées. La raison sociale « AXION IA SAS » des contrats reste telle quelle. Étendre la garde « Axion-IA sans .com » (déjà présente dans `supports/reseaux/textes/vocabulaire.ts:9`) à ces fichiers.

### 6. Accusé de réception d'une demande venue d'une page : bouton vers Axion-IA.com en direct : PLUS TARD

- **Fichier** : `src/lib/email/templates/contact-confirmed.tsx`, régimes autres que « appel » : l. 121 (« Axion-IA.com a bien reçu votre message et vous répond. »), l. 133 et 276 (bouton « Réserver un appel » vers `/fr/appel`), l. 147 (régime garde : « Écrire à Axion-IA.com »).
- **Scénario** : un client écrit depuis la page d'un collaborateur, sous un régime autre que « appel » (page d'un non-signataire de l'avenant, interrupteur éteint). L'accusé l'invite à réserver directement chez Axion-IA.com, alors que la décision est que le client ne contacte que le collaborateur. Sous le régime « appel » (C1, l. 216-236), il n'y a pas de bouton : c'est conforme.
- **Correctif** : si le chantier « liens directs » ne couvre que les pages, l'étendre à cet accusé : retirer le bouton et la phrase « vous répond » des variantes « équipe ». Garder « Vous pouvez répondre à cet e-mail » : Axion-IA.com reçoit la réponse en double, ce qui est conforme.

### 7. Relances de l'entreprise : « Vous avez écrit à Axion-IA.com » : PLUS TARD

- **Fichier** : `src/lib/email/templates/entreprise-demande-page-relance.tsx:38`, `:48` (bouton `/fr/appel`, l. 96).
- **Constat** : les relances ne partent qu'après la reprise (`src/server/equipe/demandes/relances.ts`, fonctions `offreOuverte…` et `repriseTropRecente`). C'est conforme à « Axion-IA.com reprend la main ».
- **Scénario** : le client a écrit au collaborateur. Le texte lui dit qu'il a écrit à Axion-IA.com.
- **Correctif** : « Vous nous avez écrit depuis une page de l'équipe Axion-IA.com » (sans nommer le collaborateur, règle du gabarit).

### 8. Page « Écrire à » : le message est présenté comme envoyé à Axion-IA.com : PLUS TARD (arbitrage de texte)

- **Fichiers** : `src/lib/equipe/promesse-reponse.ts:62` (« Votre message arrive chez Axion-IA.com. … Sinon, l'équipe Axion-IA.com vous rappelle. »), `src/lib/equipe/ecrire-a.ts:38` (« Axion-IA.com peut transmettre votre message et vos coordonnées à … »), `src/components/forms/FormulaireEcrireA.tsx:251` (case « Je souhaite, si possible, être rappelé par … »).
- **Scénario** : le visiteur de la page d'un collaborateur lit qu'il écrit à Axion-IA.com et qu'il peut « si possible » demander le collaborateur. La décision inverse l'ordre : il écrit au collaborateur, et Axion-IA.com reçoit tout en double et reprend la main.
- **Correctif** : réécrire l'accroche et la case dans cet ordre (« Vous écrivez à … ; Axion-IA.com reçoit aussi votre message et prend le relais si besoin »). Garder une mention d'information sur les destinataires, qui est exigée. La case « si possible » devient sans objet sous le régime « appel ».

### 9. Effacements de données de personnes encore programmés : PLUS TARD (arbitrage)

- **Effacement planifié chaque jour** : `src/server/queue/workers/retention-purge-worker.ts:317` (candidatures aux offres d'emploi, au-delà de 24 mois), `:334` (réponses au questionnaire du baromètre, non nominatives). Bloc 8 : allègement de l'historique de connexion des apporteurs (`updateMany`). Ces trois points sont des exceptions déjà décidées, en octobre, novembre et décembre.
- **Derrière un interrupteur éteint** : `src/features/apporteurs-reseau/purge-rgpd.ts` (octets des pièces d'identité et des RIB, IBAN chiffrés ; aucune fiche ni ligne supprimée).
- **Scénario** : la décision du 20/12 dit « aucune purge de données de personnes », sans exception. Or la passe quotidienne efface encore des candidatures.
- **Correctif** : faire confirmer que ces exceptions survivent. Sinon, retirer le bloc 6 (candidatures) et le bloc 7, et adapter `les-candidatures-ne-sont-jamais-purgees.spec.ts`. Aucun changement avant cet arbitrage.

## Points vérifiés et conformes

- **Pas de commission sur sa propre entreprise (même SIREN, 4.5 ter)** :
  - contrôle avant toute création de commission, et de nouveau juste avant l'écriture : `src/features/apporteurs-reseau/passage-quotidien.ts:1975-1993` et `:2165-2180` ;
  - à la réception d'une demande : `src/server/equipe/demandes/enregistrer.ts:95`, `src/server/equipe/demandes/garde.ts:633` ;
  - règle commune, où deux SIREN vides ne sont jamais égaux : `src/features/apporteurs-reseau/option-appel.ts:149`.
- **Aucun contrat sans SIREN** : la contresignature est refusée sans SIREN valide, ou avec celui de la Société (`src/features/apporteurs-reseau/regles-kbis.ts:109-110`). Un seul écrivain de `signeParSocieteAt` : `verification.ts:688`. Aucun versement sans SIREN actif (contrat, art. 5.4).
- **« Aucun gain garanti »** : présent seulement dans des listes de mots interdits et des gardes, jamais dans un texte affiché.
- **Ne jamais dire à l'entreprise qu'on vérifie l'apporteur** : aucun texte adressé à l'entreprise ne le dit. L'avenant d'appel l'interdit en clair (art. 12.2). La vérification des collaborateurs n'apparaît que dans des alertes internes.
- **Axion-IA.com reçoit tout en double** : copie interne de chaque message venu d'une page, quelles que soient les conditions (`src/server/equipe/demandes/copie-interne.ts`).
- **Aucune coordonnée du client dans les e-mails A1 à A9** du régime « appel » (`demande-appel.tsx`, en-tête et charge). Le reste relève du chantier en cours.
- **Avenant 2.11** : 3.3 bis (e) et 4.5 ter sont repris tels quels dans `contrat-v2-11.ts:92` et `:129`, et dans le résumé `avenant/texte-avenant-2-11.ts:76`.

## Tests lancés

Aucun. C'est une relecture en lecture seule : recherches dans le code de `origin/main` et dans les différences des PR ouvertes. Aucune suite n'a été exécutée, et aucun résultat de test n'est donc rapporté.
