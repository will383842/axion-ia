# Page d'un collaborateur actif : les deux boutons et le rattachement de la demande

Conception seule : aucun fichier du code n'est modifié ici. Bases lues :

- `origin/main` au commit `12bb63028e` ;
- `origin/claude/pages-sans-contact-direct` au commit `6188a31761` (PR #4231, brouillon, ouverte) ;
- `origin/claude/repli-axion-sans-apporteur` (PR #4230, ouverte, non fusionnée) et les plans `verdict/repli-axion-sans-apporteur`, `verdict/conception-repli-flux`, `verdict/conception-repli-seo`.

Le site en ligne n'a pas pu être lu : l'accès réseau à axion-ia.com est refusé depuis le bac à sable de cette routine. Tout ce qui suit vient du code. **L'état réel des interrupteurs en production n'a donc pas été vu** (voir § 3, point A).

## 1. Les deux chemins, tels qu'ils sont dans le code

### Chemin 1 : bouton « Réserver » de l'en-tête

| Point | Constat |
| --- | --- |
| D'où vient le bouton | En-tête **global** du site, rendu par le layout racine `src/app/[locale]/layout.tsx` (l. ~427) : `Header.tsx` (ancien, bouton plein `btnBarrePrimaire`) ou `HeaderV2027.tsx` (refonte, aperçu ou allumage). La page d'un collaborateur ne peut pas le retirer par ses props : le layout ne connaît pas l'adresse (et ne doit pas lire `headers()`, sinon tout le site devient dynamique). |
| Où il mène | `ROUTES.appel` = `/fr/appel`, **sans aucun paramètre** (`Header.tsx` l. ~250 et ~268 ; `HeaderV2027.tsx` l. ~207 et ~221). Libellé court « Réserver » sous `lg`, « Réserver un appel » au-dessus. Le menu mobile (☰) contient aussi « Réserver un appel » et « Nous écrire » (`/contact?depuis=entete-ecrire`), et l'en-tête bureau a « Nous écrire ». |
| Formulaire | `/appel` ancien (public aujourd'hui) : calendrier de réservation d'Axion-IA.com. `/appel` refonte (`_v2027/FormulaireRdv2027.tsx`, derrière `pageNouvelle("appel")`) : champ « Entreprise ou organisation » obligatoire **dans le navigateur seulement** (`required`), facultatif côté serveur et **non stocké** (commentaire l. 5-7 et 120-122 : migration en attente). C'est la cause du « nom d'entreprise facultatif » vu sur la capture. |
| Ce qui est enregistré | Une réservation d'Axion-IA.com (rendez-vous, puis enrichissement `src/server/calendly/enrich.ts`). Le paramètre `depuis` n'existe pas : rien ne dit de quelle page vient le client. Le `Referer` n'est lu que derrière le drapeau `suiviOrigineActif()` (éteint par défaut) et ne sert qu'au suivi (`po`), jamais à un rattachement. |
| Rattachement à l'apporteur | **Aucun, dans le cas général.** Seule exception (E8b, `rattachement-demande-page.ts`) : si la **même adresse e-mail** a déjà écrit depuis la page d'un collaborateur dans les 30 jours précédents (ligne `TeamMemberDemande`), la visio est accrochée à cette demande — et seulement si l'interrupteur `equipe.visio_rattachee` est allumé. Un client qui réserve directement, sans avoir écrit avant, n'est **jamais** rattaché. Pas de cookie, pas de référent. |
| Qui reçoit quoi | Axion-IA.com seule (rendez-vous, alertes internes habituelles). L'apporteur ne reçoit rien et ne voit rien. |

### Chemin 2 : bouton « Écrire à X »

| Point | Constat |
| --- | --- |
| D'où vient le bouton | `ActionsFiche.tsx` (barre collante en bas, bandeau final) et, sur #4231, aussi le bouton de la porte d'entrée « Journée IA » (`BlocsTransformation.tsx`, `PorteEntree`). |
| Où il mène | Sur `main` : `/equipe/<slug>/contact` **seulement si** l'interrupteur `equipe.contact_page` est allumé ; sinon les anciens boutons `/contact?depuis=equipe-<slug>` et `/appel?depuis=equipe-<slug>`. Sur #4231 : **toujours** `/equipe/<slug>/contact` (`ProfilCollaborateur.tsx`, `contactPerso` ne dépend plus de l'interrupteur ; seule la mini-photo en dépend). |
| Formulaire | `FormulaireEcrireA.tsx`. Obligatoires : prénom et nom, **entreprise**, e-mail, message, consentement. Facultatifs : SIRET, téléphone, case « Je souhaite, si possible, être rappelé(e) par X ». Pas de ville, pas d'objet (type `autre`). Schéma serveur `schema-equipe.ts` : `companyName` min 2 caractères, « Entreprise requise. ». |
| Ce qui est enregistré | Action `submitContactEquipeAction` liée au slug (`actions-equipe.ts`) : le **serveur** décide du rattachement, `source` est écrasée en `equipe:<slug>`. Puis `traiterContactUnifie(…, { equipe })` : une `Submission`, puis une ligne `TeamMemberDemande` (membre, apporteur, SIRET, souhait de rappel) via `enregistrerDemandePage`. |
| Rattachement à l'apporteur | **Oui, par le slug de l'adresse, côté serveur** (ni cookie, ni champ du navigateur). Contrôles : fiche publiée (ou page provisoire visible), catégorie `apporteur`, `apporteurReseauId` présent, pas d'effacement demandé. |
| Qui reçoit quoi | **Apporteur** : e-mail d'information (`informerCollaborateur`) seulement si les conditions sont réunies (interrupteurs, personne non en pause, contrat sollicitable, règles SIRET / entreprise libre) ; sinon rien. **Axion-IA.com** : TOUJOURS une copie interne complète (`envoyerCopieInterne`, gabarit `alerte-demande-client`, collaborateur identifié), la ligne « Page de … » dans le salon « Clients », et la demande dans l'onglet des demandes de page de la console. **Client** : accusé de réception `contact-confirmed` avec le prénom. |
| Page provisoire | Même formulaire, `provisoire: true` : rien n'est transmis à la personne, Axion-IA.com répond seule. |

### Ce qui a été trouvé en plus

1. **#4231 : bouton vers une page 404 si `equipe.contact_page` est éteint.** La sous-page `/equipe/<slug>/contact` rend `notFound()` quand l'interrupteur est éteint (`contact/page.tsx`, `lireContexte`), et l'action refuse l'envoi (« Ce formulaire n'est pas disponible… »). Or #4231 pointe désormais toujours vers cette sous-page. Si l'interrupteur est éteint en production, **le seul bouton de la page mène à une 404**. À vérifier avant la fusion de #4231 (§ 3, A).
2. **L'en-tête contredit la décision du 20/12.** Sur la page d'un apporteur actif, #4231 retire « Nous écrire » du pied de fiche et les liens `/appel`, mais l'en-tête global garde « Réserver », « Nous écrire » et, dans le menu, « Réserver un appel ». Le pied de site global garde aussi l'adresse e-mail d'Axion-IA.com (`Footer.tsx`, `mailto:`) et, en refonte, deux boutons (`FooterV2027.tsx`, `footer-primary` / `footer-secondary`). Un client qui clique « Réserver » contourne l'apporteur sans que personne le sache : c'est exactement l'impression « on l'évince ».
3. **Champ entreprise incohérent.** « Écrire à X » : obligatoire (serveur). `/appel` ancien : non demandé ou facultatif. `/appel` refonte : obligatoire dans le navigateur seulement. Libellés différents (« Entreprise » contre « Entreprise ou organisation »), alors que Will vise toutes les organisations (PME, ETI, associations, fédérations…).
4. **Pause d'information et préavis** : la page reste, le bouton « Écrire à X » reste, mais rien n'est transmis à la personne ; le client croit écrire à X. Déjà relevé par le verdict de #4230 (« à faire après #453 ») ; hors de ce lot, à garder en tête.

## 2. Solution proposée : un seul choix clair

**Sur la page d'un collaborateur actif, un seul bouton d'action : « Écrire à X ».** Pas de deuxième bouton « Réserver ».

Pourquoi un seul et non deux boutons bien nommés :

- l'apporteur n'a pas d'agenda en ligne : un bouton « Réserver une visio » ne pourrait mener qu'au calendrier d'Axion-IA.com, donc contourner l'apporteur ;
- le formulaire « Écrire à X » couvre déjà le besoin du rendez-vous avec la case « Je souhaite être rappelé(e) par X » ;
- un seul bouton = aucune question « quelle différence ? » pour un dirigeant sur téléphone.

### Étape 1 — retirer les boutons de contact d'Axion-IA.com de l'en-tête et du pied, sur cette page seulement

Méthode déjà utilisée dans le dépôt (`/contact` cache le pied, `contact/page.tsx` l. ~238 ; `portail/layout.tsx` l. 56) : une règle CSS `:has()` posée par la page elle-même, sans JavaScript et sans rendre le layout dynamique.

- Dans `ProfilCollaborateur.tsx`, quand `!fiche.estDirigeantPrincipal` ET la fiche n'est pas provisoire : un marqueur `data-page-apporteur` sur l'enveloppe de la fiche, et un `<style>` rendu côté serveur :
  ```css
  body:has([data-page-apporteur]) :is(
    [data-cta="header-primary"], [data-cta="header-primary-compact"], [data-cta="header-mobile-primary"],
    [data-cta="header-secondary"], [data-cta="header-mobile-secondary"],
    [data-cta="footer-primary"], [data-cta="footer-secondary"], [data-cta="footer-email"]
  ) { display: none !important; }
  ```
- Les `data-cta` existent déjà dans les deux en-têtes et dans `FooterV2027`. **Seul ajout** : `data-cta="footer-email"` sur le lien `mailto:` de `Footer.tsx` (ancien pied, hors `v2027`) ; pour `FooterV2027.tsx` (l. ~154), même attribut → **demande à PC 1** (fichier sous `src/components/**/v2027`).
- Ce qui reste visible : logo, menu de navigation, recherche, liens légaux. Le site reste navigable ; seul le contact direct d'Axion-IA.com disparaît.
- **CLS = 0** : la règle est dans le HTML servi, appliquée dès la première peinture. En-tête : les boutons sont à droite, à hauteur fixe (`h-11`) ; leur absence ne décale pas la ligne (vérifier par capture 390 px et bureau, ancien et nouvel en-tête). **Poids JS : 0 octet** de plus.
- Page **provisoire** et page de **Williams** : inchangées (Axion-IA.com y répond seule, l'en-tête complet est juste). Pages génériques (`/equipe`, hubs, départements) : inchangées.

### Étape 2 — sécuriser le bouton « Écrire à X » (#4231)

- Si `equipe.contact_page` est éteint, ne pas mener à une 404 : garder le libellé « Écrire à X » mais viser `/contact?depuis=equipe-<slug>` (rattachement existant par `equipe-page:<slug>` : copie interne nominative à Axion-IA.com et ligne « Page de … » ; l'apporteur n'est pas informé dans ce mode, ce qui est l'état de `main` aujourd'hui).
- Plus simple encore, si l'interrupteur est allumé en production : rien à faire, mais un test doit verrouiller que le bouton ne vise jamais une adresse qui rend 404 (interrupteur éteint → `/contact?depuis=equipe-<slug>`).
- La sous-page elle-même : suivre `verdict/conception-repli-flux` (§ 6, étape 5) — interrupteur éteint et fiche active → **307** vers `/fr/contact?depuis=equipe-<slug>`, jamais `notFound()`.

### Étape 3 — un seul nom pour le champ entreprise

- `FormulaireEcrireA.tsx` : libellé « Entreprise » → **« Entreprise ou organisation »** (même mot que `/appel` refonte, ouvre aux associations et fédérations). Reste obligatoire : il sert au contrôle « entreprise libre » qui décide de l'information de l'apporteur.
- `schema-equipe.ts` : message « Entreprise requise. » → **« Indiquez votre entreprise ou organisation. »**
- **Demande à PC 1** : quand la migration de `/appel` refonte permettra de stocker `entreprise`, la rendre obligatoire aussi côté serveur (aujourd'hui seul l'attribut `required` du navigateur l'impose). Rien à faire dans `src/server/calendly` ni `appel/reserver` dans ce lot.

### Étape 4 — dire au client, en une ligne, ce qui se passe

Sous le bouton de la barre collante et du bandeau final (pas ailleurs, page visuelle) : **« X vous répond, avec l'appui d'Axion-IA.com. »** (accord « la/le » inutile, aucun délai promis). Une seule ligne, `text-sm`, dans l'espace déjà réservé par la barre : si une capture 390 px montre un débordement ou un recouvrement (voir D5), **ne pas l'afficher**. Elle n'est affichée **que si la promesse d'information est vraie** (même calcul `promesseInformation` que la sous-page) : alors X reçoit la demande et Axion-IA.com en a la copie. Elle ne laisse pas croire qu'Axion-IA.com remplace X. La page étant en ISR, ce calcul se fait au rendu de la page (lecture déjà faite pour `contactPage`), sans JavaScript client.

Quand la promesse d'information est fausse (pause, préavis, interrupteurs éteints : `promesse === false` dans `contact/page.tsx`), garder les textes actuels de la sous-page, qui disent déjà qu'Axion-IA.com répond.

### Étape 5 — apporteur parti, bloqué, retiré, « suspendu »

Ne rien inventer de plus : appliquer `verdict/conception-repli-flux` (plan retenu après la décision du 20/12, il remplace le « 404 avec message » de #4230) :

- fiche → 308 (définitif) ou 307 (réversible : blocage, retrait par la personne, retrait du réseau) vers la page du département, sinon `/fr/equipe` ; jamais 404, jamais de prénom ;
- « Écrire à » → 307 vers `/fr/contact?depuis=equipe`, une ligne discrète « Votre message arrive directement chez Axion-IA.com, qui vous répond. » ;
- message envoyé après le départ → enregistré comme demande d'Axion-IA.com (`source = equipe-repli`), sans rattachement ni commission ;
- « suspendu » n'existe pas dans le schéma : la **pause d'information** garde la page et le bouton (rien n'est transmis, textes « Axion-IA.com répond »).

Sur ces pages redirigées, la règle CSS de l'étape 1 ne s'applique pas (pas de fiche rendue) : l'en-tête complet d'Axion-IA.com revient, ce qui est voulu.

⚠️ #4230 (404 avec message) et ce plan se contredisent : #4230 ne doit pas être fusionnée telle quelle.

## 3. Points à vérifier par la personne qui code

- **A.** État réel de `equipe.contact_page` et `equipe.visio_rattachee` en production (console des interrupteurs). Ne rien allumer.
- **B.** Que l'en-tête servi au public est l'ancien (`Header.tsx`) ou la refonte (`HeaderV2027`) : la règle CSS couvre les deux par les mêmes `data-cta`.
- **C.** Que #4229 (PC 1) ne change pas les `data-cta` des en-têtes ni de `src/components/equipe` dans le même temps (sinon la règle n'attrape plus rien : un test doit le verrouiller).

## 4. Tests à écrire

1. `src/components/equipe/__tests__/entete-sans-contact-axion.spec.tsx` : rendu d'une fiche de collaborateur actif → marqueur `data-page-apporteur` et `<style>` présents, avec chacun des 8 `data-cta`. Fiche de Williams et page provisoire → aucun marqueur.
2. `tests/unit/ci/entete-cta-attrapes-par-la-fiche.spec.ts` (lecture de fichiers) : chaque `data-cta` listé dans la règle existe bien dans `Header.tsx`, `HeaderV2027.tsx`, `Footer.tsx` ou `FooterV2027.tsx` ; tout `data-cta` d'en-tête qui mène à `ROUTES.appel` ou `ROUTES.contact` est dans la règle (un nouveau bouton ajouté plus tard fait rougir le test).
3. `ActionsFiche` / `ProfilCollaborateur` : interrupteur `equipe.contact_page` éteint → le bouton vise `/contact?depuis=equipe-<slug>`, jamais `/equipe/<slug>/contact`.
4. `FormulaireEcrireA` et `schema-equipe` : nouveau libellé et nouveau message, entreprise toujours obligatoire.
5. Garde : retirer une fois la règle CSS (et une fois la branche « interrupteur éteint »), voir les tests rougir, remettre.
6. Capture 390 px et bureau d'une fiche collaborateur et de la fiche de Williams, ancien et nouvel en-tête : aucun bouton « Réserver » ni « Nous écrire » sur la première, tous présents sur la seconde, aucun décalage.

## 5. Demandes à PC 1

1. `FooterV2027.tsx` : ajouter `data-cta="footer-email"` sur le lien `mailto:` (l. ~154).
2. Ne pas renommer les `data-cta` `header-*` et `footer-primary` / `footer-secondary` sans mettre à jour la règle de la fiche (ou garder le test de l'étape 4.2 vert).
3. `/appel` refonte : rendre `entreprise` obligatoire côté serveur quand son stockage sera posé.
4. Aucun changement demandé dans `src/server/calendly` : le rattachement E8b reste tel quel (il n'est plus le chemin principal, puisque la page d'un collaborateur n'offre plus de réservation).

## 6. Résumé

- Aujourd'hui : « Réserver » (en-tête global) = réservation d'Axion-IA.com, **non rattachée** à l'apporteur sauf si la même adresse a écrit avant depuis sa page (et interrupteur allumé). « Écrire à X » = demande **rattachée par le serveur** au collaborateur, copie complète à Axion-IA.com toujours, information de X sous conditions.
- Proposé : un seul bouton « Écrire à X » sur la page d'un collaborateur actif ; boutons de contact d'Axion-IA.com masqués par CSS sur cette page seulement (0 octet de JavaScript, 0 décalage) ; libellé « Entreprise ou organisation » partout ; une ligne « X vous répond, avec l'appui d'Axion-IA.com. » ; bascules vers Axion-IA.com selon `verdict/conception-repli-flux` pour les apporteurs partis.
- Bloquant avant la fusion de #4231 : le bouton ne doit jamais mener à une 404 quand `equipe.contact_page` est éteint.
