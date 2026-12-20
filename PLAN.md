# Plan — référencement, moteurs IA et métadonnées de la page d'un collaborateur

Document de conception : aucun fichier de code n'est modifié ici.

- Code lu : branche `claude/pages-sans-contact-direct` (PR #4231, tête `6188a317`) et `main` (`12bb6302`).
- PR #4229 (carte) : ne touche que `public/refonte/pages/equipe.css` et un SVG ; aucun fichier de
  `src/components/equipe` ni de `src/lib/seo`. Pas de conflit avec ce plan.
- ⚠️ **Page en ligne non lue.** Depuis cette session, `axion-ia.com` est refusé par la politique réseau
  (`curl` : 403 du proxy ; récupération web : nom de domaine non résolu). Tout ce qui suit vient du code.
  À vérifier à la main après fusion (§ 6).

Sigles : D1 à D10 = défauts de la page remontés le 20/12 (paragraphe du haut, nombre de secteurs, etc.).

---

## 1. État des lieux, point par point

| Point | Où dans le code | État | Verdict |
| --- | --- | --- | --- |
| Titre `<title>` | `titreBesoinVilleV3` (`src/lib/equipe/titre-meta-v3.ts:316`) | « Prénom, votre contact IA pour les entreprises à Ville · Axion-IA.com », 60 caractères au plus, titre absolu | Bon. À garder tel quel. |
| Description | `metaBesoinVilleV3` (`titre-meta-v3.ts:333`) | 140 à 155 caractères, commence par le lieu, « Prénom vous met en relation avec Axion-IA.com pour former vos équipes à l'IA… », parfois « … Prénom, collaboratrice d'Axion-IA.com depuis décembre 2026. » | Bon dans la forme. Deux fins à revoir (§ 2, S4). |
| URL canonique | `buildProductMetadata` (`src/lib/seo.ts:553`) | `/fr/equipe/<slug>`, sans barre finale | Bon. |
| hreflang | `seulementFr: true` (`seo.ts:519`) | `fr` + `x-default` vers `/fr/…`, jamais `en` | Bon. EN reste désactivé : ne rien changer. |
| Open Graph / Twitter | `page.tsx` (branche `membre`) | `type: profile`, `firstName`, image dédiée `/api/og/equipe/<slug>?v=<version de la photo>`, 1200 × 630, texte alternatif « Portrait de Prénom, collaboratrice Axion-IA.com à Ville » | Bon. |
| Robots | `page.tsx` | fiche publiée : `index, follow` ; provisoire : `noindex, follow` ; retirée, déplacée, inconnue : `noindex, nofollow` | Bon. |
| Données structurées | `buildGrapheCollaborateur` (`src/lib/seo/collaborateur-jsonld.ts`) | un seul `@graph` : `Person` (prénom seul, `jobTitle`, `description`, `image` complète avec licence, `knowsAbout`, `knowsLanguage`, `memberOf` avec `startDate`, `workLocation` ville → département → région, `areaServed`), `ProfilePage` (`speakable`, `dateModified`, `breadcrumb`), `BreadcrumbList`, `FAQPage` (questions de la personne, locales et « client ») | Bon socle. Deux textes faux (§ 2, S1 et S2). |
| `Organization` | référence `#organization`, nœud complet posé par le gabarit racine | Bon. Ne pas le redécrire sur la fiche. |
| `LocalBusiness` / `ProfessionalService` | absent, volontairement (commentaire `collaborateur-jsonld.ts:130`) | **À garder absent.** Le collaborateur n'est pas une entreprise, n'a pas d'adresse publique ; ce balisage serait faux et risquerait une fiche locale fantôme. |
| Titres | `HeroCollaborateur` (H1 unique : « Prénom, collaboratrice Axion-IA.com à Ville »), H2 par section, H3 pour cartes et questions | Bon. Le rang « Prénom en chiffres » est un `<p>` stylé, pas un H2 : correct (pas de H2 vide). |
| Texte pour les moteurs IA | `reponseCourte` (`src/lib/equipe/reponse-courte.ts`) → paragraphe du héros `.rep.speakable[data-answer]`, `Person.description`, `ProfilePage.description` | **Défaut D1** : redites, deux « : », « connaît bien bâtiment », « TPE et PME » seulement, « Écrivez à Axion-IA.com ». Ce même texte est la description lue par les moteurs. |
| Maillage interne | fil d'Ariane Accueil › Équipe (› hub du type si indexable) › Prénom ; pied : « Toute l'équipe », « Axion-IA.com en Région », « La Journée IA » ; liens des secteurs (`lienDuSecteur`) ; carte de France | Bon. Un manque (§ 2, S6). |
| Image | `PortraitCollaborateur`, `priority`, ratio réservé ; texte alternatif « Portrait de … » ; plan des images `images-equipe.xml` | Bon. Le petit logo sur la photo (D9) est décoratif : `alt=""` / `aria-hidden` à garder quand il sera changé. |
| Plan du site, `llms.txt` | `fichesSitemapEquipe` / `membresIndexablesEquipe` (`src/lib/equipe/hub.ts:128`) ; `src/app/_llms/collaborateurs.ts` | fiches `publie` non effacées seulement ; provisoires absentes | Bon pour les provisoires. Un écart avec le plan de repli (§ 2, S5). |
| Page provisoire | `page.tsx` branche `provisoire`, `gabaritProvisoire` | `noindex, follow`, canonique sur elle-même, hors plan du site, `ProfilePage` + `Person` minimaux, fil d'Ariane | Bon. Une phrase à revoir (§ 2, S7). |
| Apporteur parti | `page.tsx` : `retire` → 404 (B3) | Le plan `verdict/conception-repli-seo` remplace le 404 par une redirection 308 (fin certaine) ou 307 (retour possible) vers `/fr/contact?depuis=relais-equipe#formulaire` | Ce plan-ci s'y aligne entièrement (§ 4). |

---

## 2. Défauts de référencement à corriger (du plus important au moins important)

**S1. Le texte lu par les moteurs est le paragraphe D1.** `fiche.reponseQui` sert trois fois : paragraphe du
héros (marqué `speakable` et `data-answer`), `Person.description`, `ProfilePage.description`. Un résumé d'IA
reprendra donc les redites, la faute d'article (« connaît bien bâtiment et travaux publics ») et la limite
« TPE et PME ». Correctif : récrire `phrases()` dans `reponse-courte.ts` (texte proposé au § 3.1).

**S2. La FAQ dit encore « Écrivez à Axion-IA.com ».** `faqV2` (`src/lib/equipe/depuis-membre.ts:397`), question
« Comment joindre Prénom ? » : « Écrivez à Axion-IA.com depuis cette page ou réservez un appel avec
Axion-IA.com. » #4231 ne l'a pas changée. Elle contredit le bouton unique « Écrire à Prénom ». Elle n'est pas
dans le `FAQPage` (origine « commun »), mais elle est visible et lue par les robots d'IA. Texte proposé :
« Avec le bouton « Écrire à Prénom » de cette page. Votre message arrive chez Prénom ; Axion-IA.com en reçoit
une copie pour organiser la suite. » (À accorder avec la réponse de l'audit UX sur le double envoi.)

**S3. « TPE et PME » reste dans la FAQ localisée, qui est balisée.** `faqLocalisee`
(`src/lib/equipe/faq-locale.ts:75` et `:88`) : « accompagne les dirigeants de TPE et de PME à Ville »,
« Pour une TPE ou une PME en Région ». Ces réponses sont dans le `FAQPage`. Décision de Will : toutes tailles et
tous types d'organisations. Remplacer par « les dirigeants d'entreprises et d'organisations de toutes tailles
(TPE, PME, ETI, associations, fédérations) » et « Pour une entreprise ou une organisation en Région ».
Vérifier que la réponse reste sous la borne haute de mots de la FAQ (`FAQ_REPONSE_MAX_MOTS`).

**S4. Description : deux fins à revoir.** Dans `metaBesoinVilleV3`, la fin « Axion-IA.com prend ensuite en
charge la mission. » met l'accent sur Axion-IA.com au moment où la page veut que le client écrive au
collaborateur. Préférer, dans l'ordre, « Écrivez à Prénom depuis sa page. », puis « Écrivez à Prénom via
Axion-IA.com. ». La mention « depuis décembre 2026 » peut rester dans la description (elle n'est pas visible
sur la page, aucune redite pour le lecteur) ; si l'audit UX retire « 2026 » de la page, la garder ici et dans
`memberOf.startDate` suffit pour la fraîcheur.

**S5. Plan du site et repli : même règle des deux côtés.** `membresIndexablesEquipe` et `llms.txt` lisent
« `publie` et non effacé », pas l'état du contrat. Le plan de repli redirige (307) une fiche encore `publie`
dont l'apporteur n'est plus sollicitable. Le plan du site annoncerait alors une adresse qui redirige (Google
le signale comme erreur). Quand le repli sera codé, le plan du site, `images-equipe.xml` et `llms.txt` doivent
appeler la **même** fonction de décision que la page (`repli-fiche-regles.ts` du plan de repli) : servie
= listée, redirigée = absente.

**S6. Lien vers la page du département ou de la ville absent du corps de la fiche.** Le fil d'Ariane
géographique est construit (`buildBreadcrumbGeographiqueJsonLd`) mais volontairement non émis (décision G4 en
attente). En attendant, un lien visible « Axion-IA.com en Département » vers
`/implantations/<région>/departement/<code>` dans la section « zone » (`ZoneCollaborateur`) relie la fiche à
sa page locale indexée, sans second `BreadcrumbList`. Faible coût, gain local direct.

**S7. Page provisoire : description à aligner.** `gabaritProvisoire`
(`src/features/apporteurs-reseau/page-provisoire-regles.ts:251`) : « Écrivez : l'équipe Axion-IA.com vous
répond. » La page est `noindex`, donc aucun effet de classement, mais la description sert au partage
(LinkedIn, messageries). Remplacer par « Écrivez à Prénom depuis cette page. »

**S8. Tuile « N secteurs » : chiffre et icônes ne concordent pas.** `RepereCollaborateur.tsx:45-53` affiche
`v2.secteurs.length` mais seulement `slice(0, 3)` illustrations : 4 annoncés, 3 icônes (D3). Sans effet de
référencement (la tuile n'est dans aucune donnée structurée). La retirer, comme demandé (§ 3.2).

---

## 3. Si le paragraphe du haut (D1) et le nombre de secteurs (D3) sont retirés : ce qui doit rester, et où

### 3.1 Le paragraphe du haut (D1)

**Ce qu'il faut garder pour les moteurs** : une réponse directe de 40 à 60 mots (bornes du contrôle
d'examen `REPONSE_COURTE_MIN_MOTS` / `MAX_MOTS`, `src/server/equipe/examen/bornes.ts`), qui dit **qui**,
**où**, **pour qui**, **quoi**. C'est elle que les moteurs IA citent, et elle alimente `Person.description`.
Supprimer le texte sans le remplacer ferait aussi tomber `estIndexable` (`src/lib/equipe/regles.ts:359`,
réponse de 280 à 450 caractères) et rougir le contrôle `geo_reponse_courte` du dossier d'examen.

**Texte proposé** (gabarit, accord féminin ; masculin et neutre sur le même modèle) :

> Prénom est une collaboratrice d'Axion-IA.com à Ville, en Département. Elle met en relation avec
> Axion-IA.com les dirigeants d'entreprises et d'organisations de toutes tailles : TPE, PME, ETI,
> associations, fédérations. Tout commence par la Journée IA, qui analyse votre organisation et propose des
> solutions concrètes, comme exemple. La Journée IA se prolonge par la formation de votre équipe.

- environ 55 mots et 380 caractères : dans les deux bornes ;
- phrases simples, une idée par phrase, aucun « : » en chaîne, aucun secteur, aucun nombre ;
- plus de « Écrivez à Axion-IA.com » (le bouton suffit) ;
- un seul exemple concret (`listeExemples(slug, 1)`) ; la boucle `composer()` réduit d'abord l'exemple, puis
  le département, si un nom de ville très long fait déborder ;
- `segmenterReponse` n'a plus de secteur à marquer « personne » : la réponse entière est d'origine
  « commun ». Adapter ses tests.

**Où la placer pour que la page reste claire** — recommandation :

1. **Retirer le paragraphe du héros.** Le héros garde : H1 (prénom, rôle, ville), une ligne de sous-titre,
   le bouton « Écrire à Prénom », la photo. C'est ce que demande le collaborateur et ce que veut la charte
   (pages visuelles, peu de texte).
2. **Placer la réponse en première question de la FAQ, ouverte par défaut** : « Qui est Prénom ? ».
   `FaqFiche` ouvre déjà la première question sur les fiches v2 (`ouvrirPremiere`). Porter
   `data-answer` sur ce `<p>` (le `speakable` de `ProfilePage` vise déjà `[data-answer]`) et mettre à jour le
   commentaire de `FaqFiche.tsx` qui réserve `data-answer` au héros. Donner à cette question l'origine
   « personne » ou « locale » pour qu'elle entre dans le `FAQPage` (le filtre de
   `buildGrapheCollaborateur` ne garde pas l'origine « commun »).
3. **Garder `Person.description` et `ProfilePage.description` = ce même texte.** Il est visible (FAQ), donc
   le balisage reste fidèle à la page.
4. Supprimer alors la question localisée « Qui peut m'aider à mettre l'IA dans mon entreprise à Ville ? »
   **ou** la garder et retirer la nouvelle : elles disent la même chose. Recommandation : garder la question
   localisée (elle porte la ville dans la question, ce qui est la requête réelle d'un dirigeant), et faire
   d'elle la première question ouverte, avec le texte ci-dessus comme réponse. Une seule réponse, un seul
   endroit.

Variante si Will veut une ligne visible en haut malgré tout : une seule phrase sous le H1, au plus 20 mots,
sans « : » (« Elle met les dirigeants de Département en relation avec Axion-IA.com pour l'IA et la
formation. »), et la réponse complète reste dans la FAQ.

### 3.2 Le nombre de secteurs (D3)

**Ce qu'il faut garder** : les **noms** des secteurs. Ils portent la pertinence (« IA bâtiment + ville »), pas
leur nombre.

| Où | Garder | Changer |
| --- | --- | --- |
| Tuile « N secteurs qu'elle connaît » (`RepereCollaborateur`) | — | **Retirer.** Le bloc de repères se cache seul sous 2 tuiles (`retenus.length < 2`) : vérifier qu'il reste au moins « ans de métier » + une autre tuile, sinon il disparaît, ce qui est acceptable. |
| Section secteurs (`SectionsPersonneA`, id `secteurs`) | les cartes des secteurs, leurs liens `lienDuSecteur` | Titre : « Exemples de secteurs que Prénom connaît ». Sous les cartes, une ligne : « Axion-IA.com travaille avec tous les secteurs. » Remplacer le bouton « Voir les N secteurs » par « Voir tous ses exemples » (pas de chiffre). Cette section peut être un bloc repliable (`<details>`, zéro JavaScript) au-delà de 3 cartes. |
| FAQ « Quels secteurs Prénom connaît-elle ? » | la réponse de la personne (origine « personne », dans le `FAQPage`) | Ajouter en fin : « Ce sont des exemples : Axion-IA.com travaille avec tous les secteurs. » La question peut devenir « Dans quels secteurs Prénom a-t-elle de l'expérience ? » (moins limitative). |
| `Person.knowsAbout` | les trois sujets communs + les secteurs | rien |
| Bandeau défilant (`RubanFiche`) | décoratif, `aria-hidden` : aucun poids pour les moteurs | D6 (article minuscule devant le département) : utiliser `nomDepartementSansArticle`. |
| Réponse courte | — | plus aucun secteur (§ 3.1) |

### 3.3 La triple mention du rôle (D2), côté référencement seulement

- **H1** « Prénom, collaboratrice Axion-IA.com à Ville » : **à garder**. C'est l'entité et le lieu ; il
  alimente aussi `titreFiche`, le texte alternatif de la photo, `llms.txt` et l'image de partage.
- **Date d'arrivée** : utile à la confiance, mais une seule fois visible suffit (au choix de l'audit UX),
  plus `memberOf.startDate` (déjà là) et la description (S4). Les retirer de la page ne coûte rien en
  référencement tant que le JSON-LD la garde.
- Le choix de la mention visible à garder et le mot « 2026 » relèvent de l'audit UX et des décisions de Will ;
  ce plan ne les tranche pas.

### 3.4 Pastilles « Dirigée par… », « Avis clients relus… » (D7)

Aucun effet de référencement direct (ni balisage, ni titre). « Dirigée par … » est un lien
interne vers « Qui dirige » : si la pastille part, garder le bloc `QuiDirigeFiche` du bas (signal de
confiance, lien vers la page du fondateur).

---

## 4. Indexation : pages provisoires et apporteurs partis

- **Page provisoire** : `noindex, follow`, hors plan du site, hors `llms.txt`, canonique sur elle-même. À
  garder. Le `follow` laisse passer les liens vers la page du département : bon.
- **Apporteur parti** : appliquer le plan `verdict/conception-repli-seo` tel quel (308 vers
  `/fr/contact?depuis=relais-equipe#formulaire` quand la fin est certaine, 307 sinon ; plan du site inchangé ;
  IndexNow inchangé). Ajouter seulement S5 (même règle pour plan du site, plan des images et `llms.txt`).
- **Ne rien réactiver en anglais** : `seulementFr` reste ; le proxy continue de renvoyer `/en/*` en 301.

---

## 5. Plan d'exécution pour le codeur

Fichiers (aucun `HeroCollaborateur.tsx` hors des défauts listés ; aucun fichier du blog ni de `content-gen`) :

1. `src/lib/equipe/reponse-courte.ts` : nouveau texte (§ 3.1), un seul exemple, plus de secteurs ;
   `segmenterReponse` simplifiée ; tests associés.
2. `src/lib/equipe/faq-locale.ts` : « toutes tailles » (S3) ; la question localisée devient la première,
   ouverte, avec la réponse courte (§ 3.1, point 4).
3. `src/lib/equipe/depuis-membre.ts` (`faqV2`) : réponse « Comment joindre » (S2) ; fin de la réponse
   « secteurs » (§ 3.2) ; ordre des questions.
4. `src/components/equipe/FaqFiche.tsx` : `data-answer` sur la réponse de la première question quand elle est
   la réponse courte ; commentaire à jour.
5. `src/components/equipe/HeroCollaborateur.tsx` : retirer le paragraphe `.rep` (D1) pour les fiches v2
   d'un collaborateur ; ne rien changer d'autre que les défauts listés. Garder le paragraphe pour la page du
   fondateur.
6. `src/components/equipe/RepereCollaborateur.tsx` : retirer la tuile des secteurs (D3).
7. `src/components/equipe/SectionsPersonneA.tsx` : titre « Exemples de secteurs… », ligne « tous les
   secteurs », bouton sans chiffre.
8. `src/lib/equipe/titre-meta-v3.ts` : ordre des fins (S4).
9. `src/features/apporteurs-reseau/page-provisoire-regles.ts` : description (S7).
10. `src/components/equipe/ZoneCollaborateur.tsx` : lien vers la page du département (S6).
11. `ProfilCollaborateur.tsx` : `lieux` du ruban sans article (D6).

Tests à écrire ou adapter :

- la réponse courte : 40 à 60 mots, 280 à 450 caractères, aucun « TPE et PME » seul, aucun « Écrivez à
  Axion-IA.com », aucun chiffre de secteurs, pas deux « : » dans une phrase, accords f / m / n ;
- le `@graph` d'une fiche v2 : `Person.description` = texte de la première réponse de FAQ visible ;
  `FAQPage` contient la question localisée ; aucune réponse balisée ne contient « Écrivez à Axion-IA.com » ;
  aucun `LocalBusiness` ;
- le rendu : un seul H1, aucun `.rep` dans le héros d'un collaborateur v2, un seul `[data-answer]` sur la
  page, première `<details>` de la FAQ ouverte ;
- le dossier d'examen (`mesurerPage`) : `geo_reponse_courte` absent pour les fixtures `camille-v2` et
  `thomas-v2` ;
- garde importante à retirer une fois pour voir le test rougir : le filtre d'origine du `FAQPage`.

---

## 6. Budget Web Vitals

- Tout reste rendu côté serveur. Les blocs repliables sont des `<details>` natifs : **zéro JavaScript**,
  aucune hausse du First Load JS.
- Le retrait du paragraphe du héros remonte la photo sur mobile : l'élément LCP (photo `priority`, ratio
  réservé) arrive plus tôt. CLS inchangé (aucun texte injecté après hydratation).
- Interdit : un accordéon en composant client, ou un texte lu côté navigateur (`?depuis=`) pour afficher
  une ligne.
- La page publique d'un collaborateur n'est pas dans `plafonds-poids-apporteur.json` (espace apporteur) ;
  aucune ligne à ajouter.

## 7. À vérifier sur la page en ligne après fusion (non fait ici, accès réseau refusé)

- `curl -s https://axion-ia.com/fr/equipe/<slug> | grep -o '<title>[^<]*'` et la balise `description` ;
- `<link rel="canonical">` et `<link rel="alternate" hreflang>` (fr et x-default seulement) ;
- le `@graph` : `Person.description` = réponse visible, aucun « TPE et PME » seul ;
- test des résultats enrichis de Google sur une fiche (FAQ, fil d'Ariane, ProfilePage) ;
- la page provisoire : `noindex, follow` ; une fiche retirée : code de réponse attendu par le plan de repli.
