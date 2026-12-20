# Verdict : relecture de la PR #4231 (pages des collaborateurs sans contact direct)

Tête relue : `6188a3176189513a3b2a1268d23888cd826ae212`

## Verdict : À CORRIGER

Le travail de la PR est bon sur les boutons et les liens : sur la page d'un collaborateur actif, il ne reste aucun lien vers `/appel` ni `/contact`, et un seul bouton « Écrire à {prénom} » mène à `/equipe/<slug>/contact`. Mais trois textes visibles sur la même page invitent encore à réserver une visio ou un appel avec Axion-IA.com, et l'e-mail d'invitation de l'apporteur promet encore deux boutons dont l'un réserve un appel. Ces textes contredisent la décision du 20/12.

Les trois textes ont été vus à l'affichage : j'ai rendu la fiche de test « Camille » (page de contact allumée et éteinte) dans un test jetable, non commité.

## Constats

### 1. [À corriger] Le héros dit encore « Vous pouvez aussi réserver une visio »

- `src/components/equipe/HeroCollaborateur.tsx:203-204` : phrase écrite en dur après `phraseAccroche(...)`. La PR a retiré cette phrase de `ProfilCollaborateur.tsx` (`note`), mais pas du héros.
- Scénario : visiteur sur la page de Camille. Sous le bouton, il lit « Votre message arrive chez Axion-IA.com, qui vous répond. Vous pouvez aussi réserver une visio. » Aucun bouton ne permet de le faire. Page incohérente et invitation à un contact direct.
- Correctif : retirer « Vous pouvez aussi réserver une visio. » (garder `{phraseAccroche(...)}`).

### 2. [À corriger] L'étape 1 « Vous écrivez à {prénom} » propose aussi une visio

- `src/lib/equipe/promesse-reponse.ts:44` (`etapesMiseEnRelation`), affichée par `MiseEnRelation.tsx` sur la page active et sur la page « Écrire à » : « Depuis cette page, en quelques lignes. Vous pouvez aussi réserver une visio. »
- Correctif : « Depuis cette page, en quelques lignes. » Mettre à jour les tests qui reprennent cette phrase.

### 3. [À corriger] La FAQ « Comment joindre {prénom} ? » renvoie vers Axion-IA.com

- `src/lib/equipe/depuis-membre.ts:398-402` : « Écrivez à Axion-IA.com depuis cette page ou réservez un appel avec Axion-IA.com. »
- La réponse est aussi reprise par le `FAQPage` JSON-LD et le `speakable`, donc visible des moteurs et des assistants IA.
- Correctif : « Écrivez à {prénom} depuis cette page : votre message arrive aussi chez Axion-IA.com, qui vous répond. » (à valider avec Will pour la formulation).

### 4. [À corriger] L'e-mail d'invitation de l'apporteur décrit l'ancien comportement

- `src/lib/email/templates/apporteur-page-invitation.tsx:35` : « deux boutons pour que les dirigeants écrivent à Axion-IA.com ou réservent un appel ». C'est faux depuis cette PR : un seul bouton, qui écrit à la personne. Le texte vise aussi à promettre des demandes et des commissions, à relire avec Will.
- Correctif : « un bouton pour que les dirigeants vous écrivent ». Ne pas ajouter de promesse de gain. (Le gabarit est un fichier d'e-mails sensible : texte à faire valider.)

### 5. [Réserve] Pages d'apporteurs hors gabarit v2 non couvertes

- `src/lib/equipe/modeles-categorie.ts:342-376` : le modèle « apporteur » garde `actions: /appel` (« Réserver un Diagnostic IA avec Axion-IA.com »), un lien « Contacter Axion-IA.com » (l. 285) et la FAQ « Puis-je contacter Axion-IA.com sans passer par {prénom} ? » (l. 376) : « réservez un Diagnostic IA ou écrivez-nous directement ».
- La PR ne traite que `contenu.v2`. Une page apporteur non v2 (`questionnaireVersion` autre que `v2`) garde donc ces chemins directs. À trancher : migrer ces pages, ou assumer que seul le gabarit v2 est concerné.

### 6. [Réserve] Texte du bandeau final lié à `/appel`

- `src/lib/equipe/depuis-membre.ts:640-642` : si les actions du modèle contiennent `/appel`, le bandeau final dit « Réservez un appel pour voir ensemble… ». Non visible dans le rendu de la fiche test (v2), mais le code reste piégeux pour un modèle qui garde `/appel`. Dire « Décrivez votre besoin » pour tout collaborateur.

### 7. [Info, non vérifié] En-tête et pied du site

- L'en-tête et le pied généraux du site (hors `src/components/equipe`) peuvent contenir « Contact » ou « Réserver un appel » ; je n'ai pas pu les contrôler au rendu. Le pied de la fiche (`PiedFiche`) est bien corrigé. À confirmer avec Will : le « zéro chemin direct » inclut-il le menu du site ?
- Les liens vers `/journee-ia`, `/implantations/...` (`ServicesEtDirection.tsx`) mènent à des pages du site qui ont leurs propres boutons d'appel : c'est un choix de produit, pas une faute de code.

## Ce qui est bon

- `ActionsFiche.tsx` : un seul bouton « Écrire à {prénom} » dans tous les emplacements (héros, bandeau, barre collante), y compris page de contact éteinte ; les 4 `data-cta` finissent par `-contact`.
- `PiedFiche.tsx` : plus de « Nous écrire » vers `/contact` sur la fiche ; lien de retrait mené vers la page de la personne.
- `BlocsTransformation.tsx` (`PorteEntree`) : le bouton « Journée IA » mène au formulaire de la personne, plus à `/appel`.
- Rassurance « 45 minutes / En visio ou par téléphone » retirée pour les collaborateurs.
- Page provisoire : `BlocAxionProvisoire.tsx` est un composant serveur, sans lien ni JavaScript client, textes en « Axion-IA.com » entier, aucun « Grenoble » (test dédié). Le rendu de « Grenoble » : aucun sur la fiche de test.
- Performance : aucun composant client ajouté, pas de média dans le bloc provisoire (CLS 0).
- Demande dans la console : le formulaire de `/equipe/<slug>/contact` n'est pas modifié ; il passe par `enregistrerDemandePage` (`src/server/equipe/demandes/enregistrer.ts`), qui alimente la console. Je n'ai pas relancé de scénario de bout en bout.
- Textes de la page « Ma page web » : la phrase ajoutée est correcte (« l'entreprise ne peut écrire qu'à vous »).

## Gabarits de textes

Un seul gabarit a été rendu (Camille, femme, un secteur et une ville). Les gabarits homme, 1 à 5 secteurs et sans ville n'ont pas été rendus un par un ; les tests existants (`gabarit-collaborateur-v3.spec.tsx`, `hero-v2.spec.tsx`) les couvrent et passent. Aucune faute vue dans les textes ajoutés par la PR.

## Tests lancés

- `vitest run src/components/equipe` : 53 fichiers, 565 tests, tous verts.
- `vitest run src/lib/equipe src/lib/email/templates` : 196 fichiers, 7 166 tests, tous verts.
- Test jetable de rendu (supprimé, non commité) : a montré les constats 1, 2 et 3 ; les liens restants de la fiche sont `/equipe/camille-lyon/contact` et le LinkedIn de l'entreprise.
- Non lancés : tsc, eslint, `tests/unit/ci`, e2e (relecture seulement).
- Le test de la PR (`aucun-contact-direct-collaborateur.spec.tsx`) ne regarde que les liens et « Réserver un appel » : il laisse passer les constats 1 à 3. Ajouter `visio` et `réservez un appel` à ses refus.
