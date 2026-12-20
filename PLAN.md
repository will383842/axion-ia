# Plan : texte et mise en page du haut de la page d'un collaborateur (audit 466)

Lecture du code sur `origin/claude/pages-sans-contact-direct` (PR #4231, tête `6188a317`, brouillon ouvert) et `origin/main` (`12bb6302`). Aucun code modifié ici.

⚠️ **Page en ligne non lue.** La session n'a pas accès au site (`axion-ia.com` refusé par le réseau de la routine). L'audit part du code et du texte relevé sur les captures : le paragraphe des captures est **exactement** celui que produit `reponseCourte()` (voir D1). Le contrôle par `curl` reste à faire par une session qui a accès au site.

Repères :
- **#4231** = branche `claude/pages-sans-contact-direct` ;
- **à faire** = défaut présent sur `main` ET sur #4231 ;
- **#4229** (`refonte/carte-socle`) ne touche que `public/refonte/pages/equipe.css` et un SVG : aucun conflit avec `src/components/equipe/**`.

Exemples de texte : prénoms des fichiers d'essai du dépôt (`Camille` au féminin, `Thomas` au masculin), lieu Nantes / Loire-Atlantique, secteur « Bâtiment et travaux publics ».

---

## D1. Le paragraphe sous la photo : **à faire**

### Cause
- `src/lib/equipe/reponse-courte.ts:133-141` (`phrases()`) assemble cinq phrases :
  - `:133` « X accompagne les dirigeants de TPE et de PME de … : tout commence par la Journée IA, qui analyse l'entreprise et en tire des solutions concrètes : … » ⇒ **deux « : »** dans la même phrase et **« TPE et PME » seulement**.
  - `:134-137` « Elle est une collaboratrice d'Axion-IA.com à Nantes. » ⇒ **redite** du H1 (`titreFiche`, `:60-69`).
  - `:138` « Elle connaît bien bâtiment et travaux publics. » ⇒ **article manquant**. `formeSecteur` (`:102-105`) ne fait que passer l'initiale en minuscule. Un secteur dont le nom porte déjà « : » (« Santé : cabinets médicaux… », « Droit : avocats… ») ajoute un troisième « : ». Le « Elle » qui suit une phrase sur « la Journée IA » est ambigu.
  - `:139` « La Journée IA se prolonge par la formation de l'équipe. »
  - `:140` « Écrivez à Axion-IA.com depuis cette page. » ⇒ contredit le bouton unique « Écrire à X » de #4231.
- Le défaut est **verrouillé par les tests** : `src/lib/equipe/__tests__/reponse-courte.spec.ts:37,44,72` attend « Écrivez à Axion-IA.com depuis cette page. » et « Il connaît bien santé. ».
- Affichage : `src/components/equipe/HeroCollaborateur.tsx:162-179` (`<p class="rep speakable">`, découpé par `segmenterReponse`, `reponse-courte.ts:202-223`, qui cherche le repère « connaît bien »).
- Même texte dans la FAQ (`src/lib/equipe/faq-locale.ts:75`, « de TPE et de PME » ; `:88`, « Pour une TPE ou une PME »).
- La FAQ « Comment joindre X ? » (`src/lib/equipe/depuis-membre.ts:397-403`) dit encore « Écrivez à Axion-IA.com depuis cette page ou réservez un appel avec Axion-IA.com ». **#4231 ne la change pas**, et elle part dans le JSON-LD `FAQPage`.
- Sous les boutons du haut (ordinateur seulement, `.ras` est masqué sous 600 px) : `HeroCollaborateur.tsx:203-204` ajoute « Vous pouvez aussi réserver une visio. ». Or #4231 retire toute réservation de la page d'un collaborateur : **phrase à retirer**.

### Contrainte de référencement : on ne supprime pas, on réécrit
`reponseQui` n'est pas qu'un paragraphe :
- `src/lib/equipe/regles.ts:10-11,359-370` : une page n'est **indexable** que si cette réponse fait **280 à 450 caractères**. La supprimer passerait toutes les pages en `noindex`.
- `src/lib/seo/collaborateur-jsonld.ts:209,263,329` : c'est la `description` du JSON-LD (Person, ProfilePage…).
- C'est la zone `speakable` (`HeroCollaborateur.tsx:161-163`), la phrase que reprennent les résumés des moteurs d'IA.

Décision proposée : **garder le bloc, le réécrire en 3 ou 4 phrases courtes**, sans redite, avec un seul « : », toutes tailles et tous types d'organisations, et sans renvoi vers Axion-IA.com.

### Texte final proposé
Gabarit, dans l'ordre :
1. `{Prénom} aide les dirigeants{ de Ville et du Département} à mettre l'IA au travail : TPE, PME, ETI, associations et fédérations.`
2. `Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme {1 ou 2 exemples}.`
3. `{Prénom} connaît bien {premier secteur, avec son article}.` (phrase omise si aucun secteur de la liste fermée)
4. `Axion-IA.com travaille avec tous les secteurs.`

**Femme** (413 caractères, mesuré) :
> Camille aide les dirigeants de Nantes et de la Loire-Atlantique à mettre l'IA au travail : TPE, PME, ETI, associations et fédérations. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme la synthèse de contrats, rapports et cahiers des charges. Camille connaît bien le bâtiment et les travaux publics. Axion-IA.com travaille avec tous les secteurs.

**Homme** (428 caractères, mesuré) :
> Thomas aide les dirigeants de Nantes et de la Loire-Atlantique à mettre l'IA au travail : TPE, PME, ETI, associations et fédérations. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme la synthèse de contrats, rapports et cahiers des charges et le tri des e-mails. Thomas connaît bien le transport et la logistique. Axion-IA.com travaille avec tous les secteurs.

Pourquoi le prénom plutôt que « Elle / Il » à la phrase 3 : « Elle » qui suit « la Journée IA » se lit « la Journée IA connaît bien ». Avec le prénom, le texte est le même pour une femme et pour un homme : **aucun accord possible à rater**. Le genre reste porté par le H1, l'`alt` et la pastille.

Sans ville ni secteur (cas le plus court, mesuré à 288 caractères, donc au-dessus de 280) :
> Léa aide les dirigeants à mettre l'IA au travail : TPE, PME, ETI, associations et fédérations. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme les devis préparés plus vite. Axion-IA.com travaille avec tous les secteurs.

### Changements
- `src/lib/equipe/reponse-courte.ts`
  - Réécrire `phrases()` (`:112-142`) selon le gabarit ci-dessus. Retirer `identite`, `formation` et `derniere`. Plus de région dans la phrase d'ouverture : `avecRegion` et `MOTS_MAX_AVEC_REGION` deviennent inutiles. La région reste dans le ruban, la FAQ locale, la méta description et le JSON-LD.
  - `composer()` (`:159-188`) :
    - ordre de réduction : exemples 2 → 1, puis secteur retiré, puis département (`serre`), puis ville ;
    - **ajouter un plancher** : si le texte passe sous 280 caractères, remettre l'exemple suivant. Aujourd'hui rien ne garantit le minimum ; une page pourrait tomber en `noindex` sans bruit.
  - Nouvelle fonction pure `secteurDansPhrase(nom: string): string | null` (table ci-dessous). Elle rend `null` pour « Autre » ou un ancien nom libre. On prend alors le premier secteur de la table ; s'il n'y en a aucun, la phrase 3 est omise.
  - `segmenterReponse()` (`:202-223`) cherche désormais `secteurDansPhrase(s.nom)` après le repère « connaît bien », pour garder le marquage `data-origine="personne"`.
- `src/components/equipe/HeroCollaborateur.tsx:203-204` : retirer « Vous pouvez aussi réserver une visio. ». Modification autorisée : défaut D1 et décision du 20/12.
- `src/lib/equipe/faq-locale.ts:75` → `{prénom} aide les dirigeants {à Ville}{, en Région} à mettre l'IA au travail, de la TPE à l'ETI, associations et fédérations comprises. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité. Elle débouche sur des solutions concrètes : {s}. La Journée IA se prolonge par la formation de votre équipe.` La phrase sur la formation **reste ici** : c'est elle qui garde le mot-clé « formation » retiré du haut.
- `src/lib/equipe/faq-locale.ts:88` : « Pour une TPE ou une PME » → « Pour une entreprise ou une organisation ».
- `src/lib/equipe/depuis-membre.ts:397-403` (FAQ « Comment joindre X ? ») → `Avec le bouton « Écrire à {prénom} » de cette page. {phraseAccroche(prénom, accord, promesse)}`. On reprend la source unique `src/lib/equipe/promesse-reponse.ts:60`, qui suivra la décision prise sur D4 (audit 467) ; `faqV2` reçoit `promesse` en paramètre. Plus aucune « réservation d'un appel avec Axion-IA.com » sur la page d'un collaborateur.

### Table `secteurDansPhrase` (liste fermée `SECTEURS_CHOIX_V2`, `questionnaires.ts:372-408`)
| Libellé enregistré | Dans la phrase |
|---|---|
| Bâtiment et travaux publics | le bâtiment et les travaux publics |
| Artisanat du bâtiment (plomberie, électricité, menuiserie) | l'artisanat du bâtiment |
| Immobilier et agences | l'immobilier |
| Architecture et bureaux d'études | l'architecture et les bureaux d'études |
| Industrie et fabrication | l'industrie |
| Agroalimentaire | l'agroalimentaire |
| Agriculture, viticulture et pêche | l'agriculture et la viticulture |
| Commerce de détail | le commerce de détail |
| Commerce de gros et négoce | le commerce de gros |
| E-commerce et vente à distance | le e-commerce |
| Hôtellerie | l'hôtellerie |
| Restauration et métiers de bouche | la restauration |
| Tourisme et loisirs | le tourisme et les loisirs |
| Transport et logistique | le transport et la logistique |
| Automobile et garages | l'automobile |
| Énergie et environnement | l'énergie et l'environnement |
| Santé : cabinets médicaux et paramédicaux | la santé |
| Pharmacie et optique | la pharmacie et l'optique |
| Services à la personne et aide à domicile | les services à la personne |
| Établissements médico-sociaux | le médico-social |
| Droit : avocats, notaires, huissiers | le droit |
| Comptabilité, expertise comptable et finance | la comptabilité et la finance |
| Assurance et banque | l'assurance et la banque |
| Conseil et services aux entreprises | le conseil aux entreprises |
| Ressources humaines et recrutement | les ressources humaines |
| Marketing, communication et publicité | le marketing et la communication |
| Informatique et numérique | l'informatique et le numérique |
| Formation et enseignement | la formation et l'enseignement |
| Associations et économie sociale | les associations et l'économie sociale |
| Collectivités locales et administrations | les collectivités et les administrations |
| Sport et bien-être | le sport et le bien-être |
| Beauté et coiffure | la beauté et la coiffure |
| Culture, médias et édition | la culture et les médias |
| Artisanat d'art et métiers d'art | l'artisanat d'art |
| Nettoyage, sécurité et services généraux | le nettoyage et la sécurité |
| Autre | `null` |

Un test vérifie que **chaque** entrée de `SECTEURS_CHOIX_V2`, sauf « Autre », a sa forme : un secteur ajouté plus tard sans forme fait rougir.

### Effet sur le référencement
- On garde : la longueur indexable (280-450), la `description` JSON-LD, `speakable`, la ville, le département, le premier secteur, la Journée IA et un ou deux exemples.
- On ajoute des mots utiles : « ETI », « associations », « fédérations », « tous les secteurs ».
- Ce qui sort du haut est gardé ailleurs :
  - l'identité « collaboratrice d'Axion-IA.com à Nantes » : H1, `alt`, `<title>` ;
  - la région : ruban, FAQ locale, méta, JSON-LD ;
  - la formation : FAQ locale `:75`, FAQ « exemples » (`exemples-concrets.ts:460`), ruban « Formation » ;
  - les secteurs 2 à 5 : section « secteurs » (`SectionsPersonneA.tsx:187-200`) et FAQ « Quels secteurs X connaît-elle ? » (`depuis-membre.ts:369-386`).

---

## D2. Triple redite sur l'arrivée : **à faire**

### Cause (sur téléphone, de haut en bas)
1. H1 : « Camille, collaboratrice Axion-IA.com à Nantes » (`reponse-courte.ts:60-69`). C'est la « pastille » de la capture : `.sous` du H1, `HeroCollaborateur.tsx:119-121`.
2. Sous-titre `.acc` : « Collaboratrice d'Axion-IA.com depuis décembre 2026 » (`depuis-membre.ts:599-602` → `mentionDepuis`, `depuis-arrivee.ts:62-65`, affiché en `HeroCollaborateur.tsx:140-147`).
3. Tuile « déc. 2026 / Collaboratrice d'Axion-IA.com depuis » (`RepereCollaborateur.tsx:55-61`). Le `<dt>` est **au-dessus** de la valeur dans le code, mais la CSS de la carte (`.nums>div{flex-direction:column-reverse}`, `fiche-v4-css.ts`) affiche la valeur en premier : on lit « … depuis » en fin de phrase, cassée.
4. Plus bas, un `<h3>` de la présentation dit encore « Collaboratrice d'Axion-IA.com depuis décembre 2026 » (`SectionsPersonneA.tsx:169-181`).

### Correctif
- **Sous-titre** (`depuis-membre.ts:599-602`) : `Dans l'équipe depuis {mois année}` ⇒ **« Dans l'équipe depuis décembre 2026 »**, la même phrase pour une femme et un homme. Sans date d'arrivée : sous-titre vide, et `HeroCollaborateur.tsx:140-147` ne rend pas le `<p class="acc">` s'il est vide. Aujourd'hui il retomberait sur `libelleRole`, qui redit le H1.
- **Tuile** (`RepereCollaborateur.tsx:55-61`) : **supprimée**. Les tuiles restantes sont « ans de métier », la tuile secteurs (D3) et « langues parlées ». La règle « moins de deux : rien » (`:65-66`) ne change pas.
- **`<h3>` de la présentation** (`SectionsPersonneA.tsx:180`) : on le garde. C'est l'unique mention complète, loin du haut, utile au référencement (« collaboratrice d'Axion-IA.com » + date).
- Effet sur le référencement : rien ne se perd. La méta description garde « collaboratrice d'Axion-IA.com depuis décembre 2026 » (`depuis-membre.ts:585-590`) et le JSON-LD garde `startDate` (`arrivee.aaaaMm`).

---

## D3. Tuile « 4 secteurs qu'elle connaît » : **à faire**

### Cause
`RepereCollaborateur.tsx:45-54` :
- `valeur: String(n)` donne le nombre de secteurs cochés (2 à 5) ;
- `illustrations: v2.secteurs.slice(0, 3)` ne dessine que 3 icônes. Avec 4 ou 5 secteurs, le chiffre et les icônes ne concordent pas.
- Le chiffre se lit comme une limite (« elle ne fait que 4 secteurs »).

### Correctif (`RepereCollaborateur.tsx`)
- Valeur **« Tous »** avec l'unité **« secteurs »**, sur le modèle de « 12 ans ». Plus aucun chiffre.
- Libellé :
  - femme : **« dont ceux qu'elle connaît bien »** ;
  - homme : **« dont ceux qu'il connaît bien »** ;
  - accord neutre : **« dont ceux illustrés ici »**.
- Icônes : les trois premiers secteurs, inchangé. Ils deviennent des **exemples**, plus un compte.
- Ajouter dans le `<dd>` un texte réservé aux lecteurs d'écran (`<span class="sr">`, classe déjà utilisée dans le héros) qui nomme les secteurs illustrés, par exemple « par exemple : le bâtiment et les travaux publics, la santé, le transport et la logistique ». Les icônes sont `aria-hidden`.
- Le titre de la section secteurs (`sections-page.ts`) n'affiche pas de nombre : rien à changer.
- Effet sur le référencement : aucun. Les noms de secteurs restent dans la section, la FAQ et le ruban.

---

## D5. Le bouton collant « Écrire à X » couvre le texte sur téléphone : **à faire**

### Cause
`src/components/equipe/fiche-v4-ajouts-css.ts` :
- `:25` : sous 600 px, le bloc des boutons **du héros lui-même** (`.hero .actions`) passe en `position:fixed; bottom:0`. Dès le premier écran, il recouvre le bas du paragraphe sous la photo, puis il reste collé sur toute la page.
- `:31` : la seule réserve d'espace est `.fv4{padding-bottom:88px}`, **en fin de page**. Elle ne protège que le pied, jamais le texte en cours de lecture.

#4231 ne touche pas cette CSS.

### Correctif, en CSS seule (zéro JavaScript, CLS 0)
1. Sous 600 px, le bouton du héros **reste à sa place**, sous le paragraphe (supprimer le `position:fixed` de `:25`).
2. Une **barre collante séparée**, sur le modèle déjà en place pour la page du fondateur (`BarreContact.tsx`, `.barre-fiche` + `.barre-espace`, `fiche-v4-ajouts-css.ts:96-102`), montrée seulement sur les pages de collaborateur, avec le même lien vers la page « Écrire à X ».
3. Elle n'apparaît **qu'après le héros**, par une animation liée au défilement :
   - `@supports (animation-timeline: view())` ;
   - `.fv4{timeline-scope:--hero}`, `.hero{view-timeline:--hero}` ;
   - `.barre-fiche{animation:entree linear both; animation-timeline:--hero; animation-range:exit 0% exit 30%}`, de `translateY(100%)` à `0`.
   - Navigateur sans cette fonction : la barre reste visible (comportement actuel), mais le premier écran n'est plus recouvert, puisque le bouton du héros est dans le flux.
4. `.barre-espace` (hauteur = barre + `env(safe-area-inset-bottom)`) en fin de fiche, à la place du `padding-bottom:88px` de `:31`.
5. Garder la règle `:32` (écran bas : pas de barre).
6. La barre ne doit pas recouvrir le bandeau final, qui a son propre bouton « Écrire à X » : `animation-range` d'une seconde timeline sur `.bandeau-appel` (sortie de la barre à l'entrée du bandeau), sous le même `@supports`.

Budget : CSS en ligne, aucun JavaScript, aucun poids ajouté au bundle. Le poids HTML de la page de l'espace apporteur (`plafonds-poids-apporteur.json`) ne change pas, puisque ce n'est pas une page de l'espace.

---

## D6. Ruban « Nantes • Pays de la Loire • la Loire-Atlantique » : **à faire**

### Cause
`ProfilCollaborateur.tsx:186-192` construit les lieux du ruban avec `nomDepartement(fiche.departement)`. Cette fonction rend le nom **avec son article** (`departements.ts:53`, « la Loire-Atlantique »). L'ordre suivi est ville, région, département.

### Correctif
Utiliser `nomDepartementSansArticle` (`departements.ts:145-148`) et l'ordre **ville, département, région** : « Nantes • Loire-Atlantique • Pays de la Loire ». Même rendu pour une femme et un homme. Aucun effet sur le référencement : le ruban est `aria-hidden`.

---

## D7. Pastilles « Dirigée par … » et « Avis clients relus avant publication » : **à faire**

### Cause
`ProfilCollaborateur.tsx:52-61` (`PREUVES_COLLABORATEUR`), rendues par `PreuvesFiche.tsx:87-122` sous le titre « X en chiffres » :
- « Dirigée par [le fondateur] » est accordé avec « start-up » (pastille précédente) mais se lit seul. Sur la page d'une collaboratrice, on comprend qu'**elle** est dirigée ; sur celle d'un collaborateur, l'accord paraît faux.
- « Avis clients relus avant publication » parle d'avis qui ne sont pas encore à l'écran, sur la page d'une personne dont aucun avis ne parle (le bloc d'avis le précise, `ProfilCollaborateur.tsx:214`).

### Correctif
- Fusionner les deux premières en **une** pastille liée à `#qui-dirige-titre` : **« Start-up française dirigée par [le fondateur] »**. Les mots « start-up » ne sont pas touchés.
- Retirer « Avis clients relus avant publication » des pastilles. Ajouter la phrase au `chapeau` du bloc d'avis (`ProfilCollaborateur.tsx:214`) : `Des avis sur les prestations d'Axion-IA.com, relus avant publication. Ils ne portent pas sur {prénom}.`
- Le titre « X en chiffres » (`PreuvesFiche.tsx:86`) ne suit plus le contenu (des pastilles et des tuiles sans chiffre de secteur, cf. D3) : renommer en **« X en bref »**. Le `aria-label` suit.
- Effet sur le référencement : le nom du fondateur reste dans `QuiDirigeFiche` et le JSON-LD ; la mention de relecture reste avec les avis.

---

## D8. Gabarit homme, accord neutre, page provisoire

- Gabarit homme : tous les textes ci-dessus sont donnés pour les deux. D1 et le sous-titre de D2 sont désormais **identiques** pour une femme et un homme. D3 garde « qu'elle / qu'il ». D7 n'a plus d'accord ambigu.
- Accord neutre (`"n"`) : H1 « de l'équipe Axion-IA.com » (inchangé) ; D3 « dont ceux illustrés ici ».
- **Page provisoire**, `src/features/apporteurs-reseau/page-provisoire-regles.ts` :
  - `:230` « Arrivé(e) en décembre 2026. » (écriture avec parenthèses, l'accord n'est pas connu ici) → **« Dans l'équipe Axion-IA.com depuis décembre 2026. »**, valable pour tous.
  - `:250-252` : la méta description dit « Écrivez : l'équipe Axion-IA.com vous répond. ». Elle contredit le bouton « Écrire à {prénom} » de `ProfilProvisoire.tsx:57-60`. Remplacer par **« Écrivez à {prénom} depuis cette page. »**. La page est `noindex` : aucun effet sur le référencement.
- Hors de ma liste, signalé seulement : `src/lib/equipe/donnees/consentements.ts:55` (« Si une entreprise écrit à Axion-IA.com depuis ma page… ») est un texte d'engagement signé par la personne. Il n'est pas touché ici (textes de contrat interdits) ; il est à revoir par Will avec D4.

---

## D10. Le questionnaire des collaborateurs : **changer l'aide, pas la règle**

`src/lib/equipe/donnees/questionnaires.ts:369-411,482-485` demande « de 2 à 5 » secteurs. Avec D3, le nombre n'est plus affiché. **Le minimum et le maximum restent** (`SECTEURS_MIN_V2`, `SECTEURS_MAX_V2`) : aucune réponse déjà donnée ne devient invalide, et personne ne refait rien.

Changements proposés (texte seulement) :
- Titre `:483` : « Les secteurs que vous connaissez le mieux (de 2 à 5) » → **« Les secteurs que vous connaissez le mieux »**.
- Aide `:484` → **« Cochez de 2 à 5 secteurs que vous connaissez bien. Ils sont montrés comme des exemples : votre page dit aussi qu'Axion-IA.com travaille avec tous les secteurs. Le premier coché apparaît en haut de votre page : mettez celui que vous connaissez le mieux. Puis dites en une ou deux phrases ce que vous connaissez des trois premiers. »**
  - ⚠️ Aujourd'hui l'ordre affiché est celui de la **liste**, pas l'ordre coché (`secteursCoches`, `:415-418`). Deux possibilités :
    - (a) garder la phrase actuelle « dans l'ordre de la liste » et ne pas promettre le choix du premier ;
    - (b) garder l'ordre de saisie, ce qui change `secteursCoches`, et donc l'ordre des pages déjà publiées.
  - **Recommandation : (a)**, sans effet sur l'existant. Remplacer alors « Le premier coché apparaît en haut… » par « Le premier de la liste apparaît en haut de votre page. »
- « Autre » (`secteur_autre`) : aucun article possible. On ajoute à l'aide de ce champ « Écrivez un nom de secteur court, sans deux-points. ». Il n'apparaît jamais dans la phrase du haut (`secteurDansPhrase` → `null`), seulement dans la section et la FAQ.

---

## Hors de ce lot (signalé)
- D4 (deux boutons, rattachement de la réservation) et D9 (logo) relèvent des audits 467 et 468. La FAQ « Comment joindre » (D1) s'aligne sur `phraseAccroche` pour suivre leur décision.
- `HeroCollaborateur.tsx:10,244` écrit « Siège · Grenoble », mais seulement sur la branche du fondateur (`estDirigeantPrincipal`). Le haut des pages de collaborateur n'est pas concerné ; non modifié (hors des défauts à corriger).

---

## Fichiers touchés (récapitulatif)
| Fichier | Changement |
|---|---|
| `src/lib/equipe/reponse-courte.ts` | D1 : nouveau gabarit, `secteurDansPhrase`, plancher de 280, segmentation |
| `src/lib/equipe/secteurs-phrase.ts` (nouveau, pur) | D1 / D10 : table des 35 formes avec article |
| `src/lib/equipe/faq-locale.ts` | D1 : toutes tailles d'organisation |
| `src/lib/equipe/depuis-membre.ts` | D1 FAQ « Comment joindre », D2 sous-titre |
| `src/components/equipe/HeroCollaborateur.tsx` | D1 : retrait « réserver une visio » ; D2 : pas de `.acc` vide |
| `src/components/equipe/RepereCollaborateur.tsx` | D2 : tuile d'arrivée retirée ; D3 : « Tous secteurs » |
| `src/components/equipe/ProfilCollaborateur.tsx` | D6 : ruban ; D7 : pastilles et chapeau des avis ; D5 : barre collante |
| `src/components/equipe/PreuvesFiche.tsx` | D7 : « X en bref » |
| `src/components/equipe/fiche-v4-ajouts-css.ts` | D5 |
| `src/features/apporteurs-reseau/page-provisoire-regles.ts` | D8 |
| `src/lib/equipe/donnees/questionnaires.ts` | D10 : titres et aides seulement |

À faire **après la fusion de #4231** (mêmes fichiers : `ProfilCollaborateur.tsx`, `ActionsFiche.tsx`, `ProfilProvisoire.tsx`), par `git merge` de `main`.

## Tests à écrire ou à changer
- `src/lib/equipe/__tests__/reponse-courte.spec.ts` (à réécrire ; `:37,44,72,98` verrouillent aujourd'hui le défaut) :
  - pour une femme, un homme, l'accord neutre, avec ou sans ville, avec un secteur « Autre » seul, et une ville très longue : **280 ≤ longueur ≤ 450** ;
  - **au plus un « : »** ;
  - aucun « Axion-IA.com depuis cette page », aucun « Elle est / Il est », aucun « TPE et de PME » ;
  - contient « ETI », « associations » et « tous les secteurs » ;
  - aucun « Grenoble » ;
  - « connaît bien le bâtiment et les travaux publics » ;
  - témoin : remettre l'ancienne phrase fait rougir.
- `src/lib/equipe/__tests__/secteurs-phrase.spec.ts` (nouveau) :
  - chaque entrée de `SECTEURS_CHOIX_V2` sauf « Autre » a une forme qui commence par `le |la |les |l'` et ne contient pas « : » ;
  - « Autre » → `null`.
- `src/lib/equipe/__tests__/titre-fiche.spec.ts:59` et `exemples-concrets.spec.ts:93` : nouveau début de phrase.
- `src/lib/equipe/__tests__/faq-v2.spec.ts:92` : la FAQ « Comment joindre » contient « Écrire à {prénom} » et ne contient ni « réservez » ni « Écrivez à Axion-IA.com ».
- `src/components/equipe/__tests__/reperes.spec.tsx` :
  - aucune tuile ne contient de chiffre de secteurs ni « depuis » ;
  - la tuile secteurs dit « Tous » et « qu'elle » / « qu'il » selon l'accord ;
  - le texte réservé aux lecteurs d'écran nomme les secteurs.
- `src/components/equipe/__tests__/gabarit-collaborateur-v3.spec.tsx` (ou un nouveau `haut-de-page-sans-redite.spec.tsx`) :
  - dans le `<header>` et la section des repères, la chaîne « Axion-IA.com depuis » apparaît **0 fois** ;
  - le sous-titre est « Dans l'équipe depuis … » ;
  - aucune pastille « Avis clients relus » ;
  - une seule pastille « Start-up française dirigée par … » ;
  - le ruban ne contient aucun lieu qui commence par « la », « le », « les » ou « l' ».
- `src/components/equipe/__tests__/fiche-mobile-allegee.spec.tsx` :
  - la CSS sous 600 px ne met plus `.hero .actions` en `position:fixed` ;
  - la barre collante existe, sous `@supports (animation-timeline: view())`, avec son espace réservé ;
  - aucune balise `<script>` ajoutée.
- `src/features/apporteurs-reseau/__tests__/` (page provisoire) : pas de « (e) », la méta ne dit pas « l'équipe Axion-IA.com vous répond ».
- `tests/e2e` (téléphone 390 px, page d'essai) : au premier écran, le rectangle du paragraphe `.rep` ne croise aucun élément `position:fixed`. Crochet `beforeAll` avec `loginAsAdmin` ⇒ `test.setTimeout(240_000)`.
- Après coup : `tests/unit/ci` en entier, `structure-document.spec.ts`, `pnpm bundle:check` (doit rester inchangé : aucun JavaScript ajouté).
