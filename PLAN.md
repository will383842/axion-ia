# Plan unique : page publique d'un collaborateur (apporteur actif)

Arbitrage des trois plans (`verdict/audit-page-apporteur-ux`, `-parcours`, `-seo`) et du rapport
`verdict/audit-page-apporteur-gabarits`. Ce document ne contient aucun code de l'application.

- **Base de travail du codeur** : partir de `origin/claude/pages-sans-contact-direct` (PR #4231, tête lue
  `6188a317`). Branche suggérée : `claude/page-apporteur-claire`. Mise à niveau par `git merge`, jamais par
  rebase. Si #4231 est fusionnée avant la fin, faire `git merge origin/main`.
- **PR #4229** (autre session) touche la partie **carte** de `HeroCollaborateur.tsx` (figure du portrait :
  `libelleCarte`, `TuileDepartement`, tuiles `.tl`, `Tampon`). Ce plan n'y touche **que deux endroits
  minuscules** (§ 2.9 et § 2.10) ; en cas de conflit, garder la version de #4229 et ré-appliquer ces deux
  changements à la main.
- **Tout est automatique** : chaque correction vient du gabarit ou des données (`src/lib/equipe`,
  questionnaire). Aucun texte écrit pour une seule personne. Aucun nom de personne réelle dans le dépôt
  (exemples : `Camille` au féminin, `Thomas` au masculin, `Léa`, `Hugo`, comme dans les fixtures).
- Mesures faites pour ce plan (script jetable, non poussé) : le gabarit du § 2.1 a été composé sur
  **122 400 combinaisons** (tous les codes de département, sans département, 5 villes dont une de 47
  caractères, « Le Mans », 5 états de secteur, 3 prénoms dont un de 25 caractères, toutes les rotations
  d'exemples concrets) : **0 échec** des bornes 280–440 caractères et 40–60 mots.

---

## 1. Arbitrages (désaccords tranchés)

| Sujet                                                                    | UX                                                                    | SEO                               | Parcours / gabarits                                           | **Décision**                                                                                                                                                                                                            | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1 paragraphe sous la photo                                              | réécrire, garder visible                                              | retirer du héros, déplacer en FAQ | réécrire court                                                | **Réécrire** (§ 2.1) ; **PC : visible en entier ; mobile : seule la 1re phrase visible**, le reste masqué par `.dbl` (texte gardé dans le HTML)                                                                         | `reponseQui` porte l'indexabilité (280–450 car.), la `description` JSON-LD et `speakable` ; le déplacer en FAQ casse trois contrats pour un gain nul. Le masquage mobile par `.dbl` existe déjà (`fiche-v4-mobile-css.ts`), zéro JS, et chaque phrase masquée a son équivalent visible plus bas sur mobile (§ 3).                                                                                                                                    |
| Longueur de la réponse                                                   | 280–450 car.                                                          | 40–60 mots aussi                  | —                                                             | **Les deux bornes** : 280–440 car. ET 40–60 mots                                                                                                                                                                        | Le contrôle d'examen `geo_reponse_courte` (`src/server/equipe/examen/bornes.ts:21-22`) compte les mots ; le texte UX (≈ 66–74 mots) l'aurait fait rougir.                                                                                                                                                                                                                                                                                            |
| Secteur dans la phrase                                                   | prénom + « connaît bien » + 1er secteur                               | aucun secteur                     | ne plus coller de nom libre                                   | **« {Prénom} connaît notamment {secteur avec article}. »**, 1er secteur **de la liste fermée** seulement, via une table de formes ; suivi de « Axion-IA.com accompagne tous les secteurs. »                             | Garde la personnalisation et le mot-clé métier ; « notamment » + « tous les secteurs » = exemple, jamais limite (D3). Un nom libre ou « Autre » n'entre jamais dans une phrase.                                                                                                                                                                                                                                                                      |
| D3 tuile « N secteurs »                                                  | « Tous secteurs » + icônes                                            | retirer                           | retirer ou « tous »                                           | **Remplacer** par « Tous / les secteurs » + « par exemple » + 3 icônes (§ 2.6)                                                                                                                                          | Demande du collaborateur (plus de nombre) + idée de Will (exemples, tous secteurs). La tuile reste visuelle (page visuelle).                                                                                                                                                                                                                                                                                                                         |
| D4 deux boutons                                                          | —                                                                     | —                                 | masquer les contacts d'Axion-IA.com de l'en-tête/pied par CSS | **Retenu** (§ 2.12), CSS `:has()` posée par la fiche, 0 JS                                                                                                                                                              | Décision du 20/12 : sur la page d'un apporteur actif, tout contact va à l'apporteur.                                                                                                                                                                                                                                                                                                                                                                 |
| Ligne « X vous répond, avec l'appui d'Axion-IA.com » (parcours, étape 4) | —                                                                     | —                                 | proposée                                                      | **Rejetée**                                                                                                                                                                                                             | Pas toujours vraie : sans SIRET d'entreprise libre, X est seulement prévenu(e) et Axion-IA.com répond (`promesse-reponse.ts`, en-tête). On garde la source unique `phraseAccroche` / `reponseFaqSuite`, déjà vraie.                                                                                                                                                                                                                                  |
| FAQ « Comment joindre X ? »                                              | réutiliser `phraseAccroche` (donc `promesse` en paramètre de `faqV2`) | texte fixe                        | texte fixe                                                    | **Texte fixe vrai dans tous les cas** (§ 2.4), sans `promesse`                                                                                                                                                          | `faqV2` est pur et calculé hors du rendu ; ne pas y faire entrer l'état des interrupteurs. Le texte retenu est vrai que X soit informé(e) ou non.                                                                                                                                                                                                                                                                                                    |
| D5 bouton collant                                                        | bouton du héros dans le flux + barre séparée animée au défilement     | —                                 | —                                                             | **Retenu**, avec la barre existante `BarreContact` et deux propriétés distinctes (`translate` / `transform`) pour les deux timelines (§ 2.11)                                                                           | CSS seule, CLS 0 ; aucun recouvrement du premier écran.                                                                                                                                                                                                                                                                                                                                                                                              |
| D7 pastilles                                                             | fusionner + « X en bref »                                             | sans effet SEO                    | « Axion-IA.com en bref »                                      | **Une pastille « Axion-IA.com, start-up française dirigée par {fondateur} »** sous le titre « {Prénom} en bref » ; « Avis clients relus… » déplacé dans le chapeau des avis (§ 2.8)                                     | Le nom de marque en tête lève l'ambiguïté « dirigée » (accord) ; « start-up » n'est pas modifié.                                                                                                                                                                                                                                                                                                                                                     |
| D9 logo                                                                  | non traité                                                            | `alt=""`                          | non traité                                                    | **Calque HTML** du logo rectangulaire existant `public/logo-axion-ia-rectangle-sombre.png` (pilule noire, texte blanc et orange) posé sur la photo du héros ; la photo n'est plus servie avec le logo incrusté (§ 2.10) | Le logo actuel est **incrusté** dans les variantes de la photo (`composerLogo`, `src/server/equipe/photo-variantes.ts:90-110` : logo **rond**, 10 % de la largeur). Changer l'incrustation obligerait à retraiter toutes les photos, et sur PC l'arche (`aspect-ratio:9/10`, `object-position:50% 12%`) rogne ~10 % du bas de l'image : un logo incrusté en bas serait coupé. Le calque est net, toujours entier, appliqué à tous sans retraitement. |
| D6 ruban                                                                 | sans article, ordre ville → dép. → région                             | idem                              | idem + tuile « le Rhône · 69 »                                | **Retenu**, + même correction pour l'étiquette de carte sans ville (§ 2.9)                                                                                                                                              |                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| D10 questionnaire                                                        | aide modifiée, règle 2–5 gardée, option (a)                           | —                                 | —                                                             | **Option (a)** (§ 2.15)                                                                                                                                                                                                 | Aucune réponse existante n'est invalidée ; personne ne refait rien.                                                                                                                                                                                                                                                                                                                                                                                  |
| Bouton vers une 404 si `equipe.contact_page` est éteint (#4231)          | —                                                                     | —                                 | bloquant                                                      | **Corrigé dans ce lot** (§ 2.13)                                                                                                                                                                                        | Le seul bouton de la page ne doit jamais mener à une 404.                                                                                                                                                                                                                                                                                                                                                                                            |
| Lien visible vers la page du département (SEO S6)                        | —                                                                     | proposé                           | —                                                             | **Hors lot** (à proposer à part)                                                                                                                                                                                        | Pas un défaut remonté ; garder le lot centré.                                                                                                                                                                                                                                                                                                                                                                                                        |
| Plan du site = même règle que le repli (SEO S5)                          | —                                                                     | proposé                           | —                                                             | **Hors lot** (dépend du code de repli, non écrit)                                                                                                                                                                       |                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

---

## 2. Changements, dans l'ordre d'exécution

### 2.1 `src/lib/equipe/secteurs-phrase.ts` (NOUVEAU, module pur)

`export function secteurDansPhrase(nom: string): string | null` : table fermée des formes avec article,
clé = libellé exact de `SECTEURS_CHOIX_V2` (`src/lib/equipe/donnees/questionnaires.ts:372-408`). Rend `null`
pour « Autre », pour tout libellé hors table (anciens noms libres, précision de « Autre »).

| Libellé enregistré                                         | Forme dans la phrase                      |
| ---------------------------------------------------------- | ----------------------------------------- |
| Bâtiment et travaux publics                                | le bâtiment et les travaux publics        |
| Artisanat du bâtiment (plomberie, électricité, menuiserie) | l'artisanat du bâtiment                   |
| Immobilier et agences                                      | l'immobilier                              |
| Architecture et bureaux d'études                           | l'architecture et les bureaux d'études    |
| Industrie et fabrication                                   | l'industrie                               |
| Agroalimentaire                                            | l'agroalimentaire                         |
| Agriculture, viticulture et pêche                          | l'agriculture, la viticulture et la pêche |
| Commerce de détail                                         | le commerce de détail                     |
| Commerce de gros et négoce                                 | le commerce de gros et le négoce          |
| E-commerce et vente à distance                             | le e-commerce                             |
| Hôtellerie                                                 | l'hôtellerie                              |
| Restauration et métiers de bouche                          | la restauration et les métiers de bouche  |
| Tourisme et loisirs                                        | le tourisme et les loisirs                |
| Transport et logistique                                    | le transport et la logistique             |
| Automobile et garages                                      | l'automobile et les garages               |
| Énergie et environnement                                   | l'énergie et l'environnement              |
| Santé : cabinets médicaux et paramédicaux                  | la santé                                  |
| Pharmacie et optique                                       | la pharmacie et l'optique                 |
| Services à la personne et aide à domicile                  | les services à la personne                |
| Établissements médico-sociaux                              | le médico-social                          |
| Droit : avocats, notaires, huissiers                       | le droit                                  |
| Comptabilité, expertise comptable et finance               | la comptabilité et la finance             |
| Assurance et banque                                        | l'assurance et la banque                  |
| Conseil et services aux entreprises                        | le conseil aux entreprises                |
| Ressources humaines et recrutement                         | les ressources humaines et le recrutement |
| Marketing, communication et publicité                      | le marketing et la communication          |
| Informatique et numérique                                  | l'informatique et le numérique            |
| Formation et enseignement                                  | la formation et l'enseignement            |
| Associations et économie sociale                           | les associations et l'économie sociale    |
| Collectivités locales et administrations                   | les collectivités et les administrations  |
| Sport et bien-être                                         | le sport et le bien-être                  |
| Beauté et coiffure                                         | la beauté et la coiffure                  |
| Culture, médias et édition                                 | la culture, les médias et l'édition       |
| Artisanat d'art et métiers d'art                           | l'artisanat d'art                         |
| Nettoyage, sécurité et services généraux                   | le nettoyage et la sécurité               |
| Autre                                                      | `null`                                    |

Aussi exporter `premierSecteurEnPhrase(secteurs: ReadonlyArray<{ nom: string }>): string | null` : le premier
secteur de la liste (ordre enregistré = ordre de la liste fermée) qui a une forme, sinon `null`.

### 2.2 `src/lib/equipe/reponse-courte.ts` : la réponse courte (D1)

Réécrire `phrases()`, `assembler()`, `composer()`, `segmenterReponse()`. Supprimer `formeSecteur` seulement
si plus aucun appelant (`grep -rn formeSecteur src`) ; sinon le garder.

**Gabarit** (au plus 5 phrases, aucun « : », aucun pronom « Elle / Il » : le texte est identique pour une
femme, un homme et l'accord neutre, donc aucun accord à rater) :

1. `{Prénom} aide les dirigeants{ZONE} à mettre l'IA au travail, dans les TPE, PME, ETI, associations et fédérations.`
2. `Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme {UN exemple}.`
3. _(si `premierSecteurEnPhrase` ≠ `null`)_ `{Prénom} connaît notamment {forme}.`
4. `Axion-IA.com accompagne tous les secteurs.`
5. _(seulement si les bornes le permettent)_ `La Journée IA se prolonge par la formation de votre équipe.`

**ZONE** (réutiliser `deVille` et `duDepartement` existants) :

| Mode | Rendu                                                                                                     | Exemple                                                                                                     |
| ---- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `vd` | ` {deVille(ville)} et {duDepartement(dep)}` (le département est omis s'il égale la ville, règle actuelle) | « de Nantes et de la Loire-Atlantique », « du Mans et de la Sarthe », « de Lyon et du Rhône »               |
| `v`  | ` {deVille(ville)}`                                                                                       | « d'Aix-en-Provence »                                                                                       |
| `d`  | ` {duDepartement(dep)}`                                                                                   | « de la Loire-Atlantique », « du Rhône », « des Yvelines », « de l'Isère », « de La Réunion », « de Paris » |
| `-`  | rien                                                                                                      | « Léa aide les dirigeants à mettre l'IA au travail… »                                                       |

Sans ville : les modes `vd` et `v` se réduisent à `d`. Sans ville ni département connu : `-`.

**UN exemple** : candidats = `tirerExemples(slug ?? nom)` dans l'ordre du tirage (exporter `tirerExemples`
depuis `exemples-concrets.ts` si besoin, ou ajouter `exemplesCandidats(slug)` qui rend les libellés). Jamais
deux exemples : plusieurs libellés contiennent déjà une virgule ou un « et ».

**Règle de composition** (déterministe, mesurée : 0 échec sur 122 400 cas) — rendre le **premier** texte qui
satisfait `280 ≤ longueur ≤ 440` ET `40 ≤ mots ≤ 60` (même découpage en mots que `compterMots` de
`src/server/equipe/examen/mesures.ts` ; l'importer ou le recopier dans `src/lib`) :

```
pour secteur dans [forme, null]          (si forme existe ; sinon [null])
  pour zone dans [vd, v, d, -]
    pour formation dans [oui, non]
      pour exemple dans candidats
        si bornes OK → rendre
repli (jamais atteint dans les mesures) : texte (secteur null, zone d, sans formation, exemple le plus court)
```

Le secteur prime sur la formation et sur le lieu complet ; un nom de ville démesuré fait tomber la ville,
jamais le département.

**Textes obtenus** (rendus réels du script de mesure) :

- Femme, Nantes, Loire-Atlantique, BTP (386 car., 57 mots) :
  > Camille aide les dirigeants de Nantes et de la Loire-Atlantique à mettre l'IA au travail, dans les TPE, PME, ETI, associations et fédérations. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme l'analyse des avis clients. Camille connaît notamment le bâtiment et les travaux publics. Axion-IA.com accompagne tous les secteurs.
- Homme, Lyon, Rhône, transport :
  > Thomas aide les dirigeants de Lyon et du Rhône à mettre l'IA au travail, dans les TPE, PME, ETI, associations et fédérations. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme des mémoires techniques réutilisés d'un dossier à l'autre. Thomas connaît notamment le transport et la logistique. Axion-IA.com accompagne tous les secteurs.
- Sans ville, Yvelines, aucun secteur de la liste (« Autre » seul) :
  > Léa aide les dirigeants des Yvelines à mettre l'IA au travail, dans les TPE, PME, ETI, associations et fédérations. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme un suivi des prospects qui n'en oublie aucun. Axion-IA.com accompagne tous les secteurs. La Journée IA se prolonge par la formation de votre équipe.
- Sans ville, Isère, santé :
  > Hugo aide les dirigeants de l'Isère à mettre l'IA au travail, dans les TPE, PME, ETI, associations et fédérations. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité et propose des solutions concrètes, comme des demandes et rendez-vous traités hors horaires d'ouverture. Hugo connaît notamment la santé. Axion-IA.com accompagne tous les secteurs.

**Nouvelle fonction** `phrasesReponse(texte: string): string[]` : découpe la réponse en phrases (sur `". "`
suivi d'une majuscule ; les libellés d'exemples et les formes ne contiennent aucun point). Sert au rendu
(§ 2.9) ; `phrasesReponse(t).join(" ") === t` (test).

**`segmenterReponse`** : repère `" connaît notamment "` (au lieu de `" connaît bien "`), puis la forme rendue
par `premierSecteurEnPhrase` ; ce morceau seul porte `personne: true` (marquage `data-origine="personne"`).
La concaténation redonne toujours le texte exact (test existant à garder).

**`libellePastille`** (pastille réservée aux lecteurs d'écran) : accord neutre
`"Collaborateur(trice) · Axion-IA.com"` → **`"Équipe · Axion-IA.com"`** (D8 : plus d'écriture à parenthèses).

### 2.3 `src/lib/equipe/faq-locale.ts` (D1, « TPE et PME »)

- `:75` (question « Qui peut m'aider à mettre l'IA dans mon entreprise à {Ville} ? ») :
  `` `${prenom} accompagne les dirigeants de TPE, de PME, d'ETI, d'associations et de fédérations ${aVille(ville)}${secteurGeo}. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre activité. Elle débouche sur des solutions concrètes : ${s}. La Journée IA se prolonge par la formation de votre équipe.` ``
  (la phrase « formation » reste ici : c'est elle qui garde le mot-clé quand le haut ne l'a pas.)
- `:88` : « Pour une TPE ou une PME » → **« Pour une entreprise ou une organisation »**.
- Vérifier que `assembler` garde chaque réponse entre `FAQ_REPONSE_MIN_MOTS` (15) et `FAQ_REPONSE_MAX_MOTS`
  (80) ; sinon il retire un exemple (comportement existant).

### 2.4 `src/lib/equipe/depuis-membre.ts`

- **FAQ « Comment joindre {Prénom} ? »** (`:397-403`) → texte vrai dans tous les cas (rattachement par
  l'adresse de la page, fait par le serveur) :
  `` `Avec le bouton « Écrire à ${prenom} » de cette page, en quelques lignes et sans engagement. Votre message est enregistré au nom de ${prenom}, et Axion-IA.com organise la suite avec vous.` ``
  Plus aucun « Écrivez à Axion-IA.com », plus aucun « réservez un appel ».
  ⚠️ Cette FAQ n'existe que pour un collaborateur : vérifier que la page du fondateur ne l'emploie pas (elle
  a sa propre FAQ, `FicheWilliams.tsx`, non touchée). Si `faqV2` sert aussi au fondateur, garder l'ancien
  texte pour `estDirigeantPrincipal`.
- **FAQ « Quels secteurs {Prénom} connaît-{elle|il} ? »** (`:369-386`) :
  - chaque ligne : forme connue → `` `${Majuscule(forme)} : ${phrase}` `` (« La santé : je connais… ») ; sans
    forme (« Autre », ancien nom libre) → `` `${s.nom} : ${phrase}` `` (inchangé). Plus de double « : »
    (« Droit : avocats… : … »).
  - ajouter en fin : **« Ce sont des exemples. Axion-IA.com accompagne tous les secteurs. »**
  - garder sous 80 mots : si la somme dépasse, couper les phrases de la personne après la 3e ligne (les noms
    restent).
- **Sous-titre du héros** (`:599-602`) : pour un apporteur, `mentionDepuis(...) ?? libelleRole(pub)` →
  **`arrivee ? `Dans l'équipe depuis ${arrivee.moisAnnee}` : ""`** (même texte femme / homme / neutre ; vide
  sans date d'arrivée). Utiliser le champ « mois année » déjà calculé par `depuis-arrivee.ts` (celui qui rend
  « décembre 2026 »). La méta description et le JSON-LD (`startDate`) gardent la mention complète.

### 2.5 `src/lib/equipe/titre-meta-v3.ts` (méta description, SEO S4)

Dans `metaBesoinVilleV3`, remplacer la liste `fins` par :
`[...(depuis ? [""] : []), `Écrivez à ${prenom} depuis sa page.`, `Écrivez à ${prenom} via Axion-IA.com.`, `Contactez ${prenom} depuis sa page.`]`.
Le titre `<title>`, la canonique, hreflang, Open Graph : **inchangés**.

### 2.6 `src/components/equipe/RepereCollaborateur.tsx` (D2, D3)

- **Retirer** la tuile d'arrivée (`:55-61`, « … depuis »). `roleCollaborateur` : retirer l'import s'il n'est
  plus utilisé.
- **Tuile secteurs** (`:45-54`) : `valeur: "Tous"`, `unite: "les secteurs"`, `libelle: "par exemple"`,
  `illustrations` : 3 premiers (inchangé). Ajouter au type un champ `exemplesSr?: string` rendu dans le `<dd>`
  en `<span className="sr">` : « par exemple : {formes des 3 premiers secteurs, ou leurs noms bruts} ». Les
  icônes restent `aria-hidden`. Plus aucun chiffre de secteurs. Même texte aux trois accords.
- La règle « moins de deux tuiles : rien » ne change pas (tuiles possibles : ans de métier, secteurs, langues).

### 2.7 `src/components/equipe/SectionsPersonneA.tsx` + `src/lib/equipe/sections-page.ts` (D3)

- Titre de la section secteurs (`sections-page.ts:68`) : « Les secteurs que {Prénom} connaît » →
  **« Des exemples de secteurs que {Prénom} connaît »**.
- Sous les cartes (visible PC et mobile, hors `.sup`) : `<p>` **« Axion-IA.com accompagne tous les
  secteurs. »**
- Bouton de repli (`:199-201`) : « Voir les {N} secteurs » → **« Voir les autres exemples »**.

### 2.8 `src/components/equipe/ProfilCollaborateur.tsx` + `PreuvesFiche.tsx` (D6, D7)

- **Ruban** (`:186-192`, `lieux`) : `[fiche.ville, nomDepartementSansArticle(fiche.departement), v2?.regionNom]`
  (ordre ville → département → région, sans article) → « Nantes • Loire-Atlantique • Pays de la Loire ».
  « La Réunion » garde sa majuscule (la fonction ne retire que les articles en minuscule).
- **Pastilles** (`PREUVES_COLLABORATEUR`, `:52-61`) : **une seule** pastille, lien `#qui-dirige-titre`,
  libellé **« Axion-IA.com, start-up française dirigée par {nom du fondateur} »** (reprendre la constante
  existante, ne pas réécrire le nom à la main ; les mots « start-up » ne changent pas). Retirer « Avis clients
  relus avant publication ».
- **Chapeau des avis** (`:214`) : `` `Des avis sur les prestations d'Axion-IA.com, relus avant publication. Ils ne portent pas sur ${fiche.nom}.` ``
- **Titre du rang** (`PreuvesFiche.tsx:86`) : « {Prénom} en chiffres » → **« {Prénom} en bref »** pour une
  fiche v2 de collaborateur (le `aria-label` suit) ; inchangé pour le fondateur.

### 2.9 `src/components/equipe/HeroCollaborateur.tsx` (D1, D2, D6 : défauts seulement)

1. **Paragraphe `.rep`** (`:161-179`) : pour `v2 && !fiche.estDirigeantPrincipal`, rendre
   `phrasesReponse(fiche.reponseQui)` phrase par phrase : la 1re telle quelle, les suivantes dans
   `<span className="dbl">`, en gardant les morceaux `data-origine="personne"` de `segmenterReponse`
   (segmenter chaque phrase, ou segmenter le tout puis répartir). Une espace entre les phrases **hors** des
   `<span className="dbl">` pour que le texte lu reste exact. `data-answer`, `speakable`, `itemProp` : sur le
   même `<p>`, inchangés. Fondateur : inchangé.
2. **Sous-titre `.acc`** (`:140-147`) : ne pas rendre le `<p>` si `contenu.sousTitre` est vide.
3. **`.ras`** (`:203-204`) : retirer « Vous pouvez aussi réserver une visio. » (plus aucun bouton de visio).
4. **Étiquette de carte sans ville** (`:73`, **une ligne**, hors JSX) : `nomDepartement(...)` →
   `nomDepartementSansArticle(...)` (« Rhône · 69 » au lieu de « le Rhône · 69 »). Changer l'import.
   ⚠️ Zone de #4229 : si conflit, ré-appliquer cette seule ligne.

Ne rien changer d'autre dans ce fichier (ni « Grenoble » de la branche du fondateur, ni le `Tampon`).

### 2.10 Logo rectangulaire sur la photo (D9)

Fichier existant de la charte (§ 3) : **`public/logo-axion-ia-rectangle-sombre.png`** (1276 × 541, pilule
noire à liseré orange, texte blanc et orange, fond transparent). Aucune image nouvelle, aucune image IA.

1. `src/app/[locale]/equipe/[slug]/page.tsx` : lire `interrupteurEquipeActif(CLES_EQUIPE.logoPhoto)` au même
   endroit que `contactPage` (`:468`) et passer `logoPhoto` à `ProfilCollaborateur` → `HeroCollaborateur`.
   Aperçus (`equipe/[slug]/apercu`, console, « Ma page ») : passer la même valeur s'ils lisent déjà les
   interrupteurs, sinon `false`.
2. `HeroCollaborateur.tsx`, **dans** `<div className="arche plein">` juste après `<PortraitCollaborateur … />`
   (**seul ajout** dans la figure), si `logoPhoto && v2 && !fiche.estDirigeantPrincipal` :
   `<Image src="/logo-axion-ia-rectangle-sombre.png" width={1276} height={541} alt="" aria-hidden="true" className="logo-photo" sizes="(min-width: 600px) 132px, 88px" fetchPriority="low" />`
   (`next/image`, déjà chargé par `PortraitCollaborateur` : 0 octet de JS en plus ; l'optimiseur sert une
   petite image au lieu du PNG de 32 Ko). Décoratif : le H1 dit déjà « Axion-IA.com ».
3. `fiche-v4-ajouts-css.ts` : `.fv4 .logo-photo{position:absolute;z-index:2;right:6%;bottom:6%;width:36%;max-width:132px;height:auto;pointer-events:none}`
   (mobile : arche de 240 px → logo ≈ 86 × 37 px ; PC : 132 × 56 px). Toujours entier : posé sur le cadre,
   pas sur l'image rognée.
4. **La photo n'est plus servie avec le logo incrusté** (sinon deux logos) :
   - `src/server/equipe/photo-logo.ts` : `lireVariantePublique` lit toujours `nomDisque(…, false)` ; retirer la
     lecture de l'interrupteur ; mettre à jour le commentaire d'en-tête.
   - `src/app/equipe/photo/[fichier]/route.ts:76-81` : ETag sans l'interrupteur (`…-n`). Les navigateurs qui
     ont l'ancienne étiquette `…-l` reçoivent la nouvelle photo (étiquette différente) ; cache 300 s inchangé.
   - `src/server/equipe/interrupteurs.ts:538-542` : nouveau texte de l'interrupteur, **sans changer son état**
     : `allume: "logo Axion-IA.com rectangulaire, sur fond noir, posé sur la photo du haut de la page d'un collaborateur"`,
     `eteint: "photo sans logo"`.
   - **Ne rien supprimer** : `composerLogo` et les fichiers `-l` restent (génération inchangée dans ce lot).
     Noter en commentaire qu'ils ne sont plus servis.
5. SEO : l'`alt` de la photo, son adresse, le plan des images et l'image de partage (`/api/og/equipe/…`, qui
   ne lit pas `lireVariantePublique`) sont inchangés.

### 2.11 Bouton collant qui recouvre le texte sur mobile (D5)

`src/components/equipe/fiche-v4-ajouts-css.ts` et `ProfilCollaborateur.tsx` :

1. `:25` : sous 600 px, `.fv4 .hero .actions` **n'est plus** `position:fixed` (supprimer `position`, `left`,
   `right`, `bottom`, `z-index`, `padding` de fond, `background`, `box-shadow` de cette règle ; garder la grille
   et la taille des boutons). Le bouton « Écrire à {Prénom} » est dans le flux, sous la 1re phrase : visible au
   premier écran, ne recouvre rien.
2. `:31` : retirer `.fv4{padding-bottom:calc(88px + …)}` ; l'espace est fourni par `.barre-espace`.
3. `BarreContact.tsx` : prop facultative `libelle?: string` (défaut actuel « Contacter Axion-IA.com » : la page
   du fondateur ne change pas). `ProfilCollaborateur` rend, pour un collaborateur v2 seulement, en fin de
   `.fv4` : `<BarreContact libelle={`Écrire à ${fiche.nom}`}>` avec **un** lien bouton plein vers
   `contactPerso.contact.href`, libellé « Écrire à {Prénom} ».
4. CSS (à la suite des règles `.barre-fiche` existantes, `:97-102`) :
   ```
   .fv4{timeline-scope:--hero,--fin}.fv4 .hero{view-timeline:--hero}.fv4 #appel{view-timeline:--fin}
   @supports (animation-timeline:view()){@media(max-width:767px){
     .fv4 .barre-fiche{animation:barre-entre linear both,barre-sort linear both;
       animation-timeline:--hero,--fin;animation-range:exit 60% exit 100%,entry 0% entry 40%}}}
   @keyframes barre-entre{from{translate:0 110%}to{translate:0 0}}
   @keyframes barre-sort{from{transform:none}to{transform:translateY(110%)}}
   @media(prefers-reduced-motion:reduce){…même chose : c'est un déplacement lié au défilement, pas une animation autonome ; le garder}
   ```
   Deux propriétés différentes (`translate` puis `transform`) : les deux animations s'additionnent au lieu de
   s'écraser. Sans prise en charge : la barre reste visible (comportement d'aujourd'hui) mais le premier
   écran n'est plus recouvert grâce au point 1.
5. Garder la règle écran bas (`max-height:500px`) : barre masquée.
6. Aucun `<script>`, aucun composant client. CLS 0 (barre hors flux, espace réservé fixe).

### 2.12 Contacts d'Axion-IA.com masqués sur la page d'un apporteur actif (D4)

1. `ProfilCollaborateur.tsx` : si `!fiche.estDirigeantPrincipal` et fiche non provisoire, attribut
   `data-page-apporteur=""` sur `<div className="fv4">` et ajout, dans le `<style>` déjà rendu, de :
   ```
   body:has([data-page-apporteur]) :is([data-cta="header-primary"],[data-cta="header-primary-compact"],
   [data-cta="header-mobile-primary"],[data-cta="header-secondary"],[data-cta="header-mobile-secondary"],
   [data-cta="header-megamenu-appel"],[data-cta="footer-primary"],[data-cta="footer-secondary"],
   [data-cta="footer-contact"],[data-cta="footer-appel"],[data-cta="footer-email"]){display:none!important}
   ```
2. `src/components/nav/Footer.tsx` (hors `v2027`) : `data-cta="footer-contact"` sur « Nous écrire » (`:94`),
   `data-cta="footer-appel"` sur « Réserver un appel » (`:96-99`, ajouter un champ `cta` à l'entrée de liste),
   `data-cta="footer-email"` sur le `mailto:` (`:199`).
3. `HeaderV2027.tsx` / `FooterV2027.tsx` (zone de PC 1) : **ne pas les modifier** ; leurs `data-cta` existent
   déjà (`header-*`, `footer-primary`, `footer-secondary`). Le `mailto` de `FooterV2027` reste visible : le
   signaler dans la PR (demande à PC 1 : `data-cta="footer-email"`).
4. Page provisoire, page du fondateur, `/equipe`, hubs, départements : **aucun** marqueur.
5. CLS 0 : la règle est dans le HTML servi. Vérifier par capture que l'en-tête ne bouge pas (boutons à droite,
   hauteur fixe).

### 2.13 Bouton « Écrire à » jamais vers une 404 (#4231)

`ProfilCollaborateur.tsx:197-207` : `href` = `contactPage ? `/equipe/${slug}/contact` : `/contact?depuis=${depuisEquipe(slug)}``
(libellé inchangé « Écrire à {Prénom} »). Le rattachement `equipe-page:<slug>` existant donne alors à
Axion-IA.com la copie nominative. Même règle pour la barre (§ 2.11) et l'encart FAQ. Aucun interrupteur
touché.

### 2.14 Page provisoire et textes communs (D8, délai)

- `src/features/apporteurs-reseau/page-provisoire-regles.ts:230` : `Arrivé(e) en ${arrivee}.` →
  **`Dans l'équipe Axion-IA.com depuis ${arrivee}.`**
- `:251-252` (description, page `noindex`) : `Écrivez : l'équipe Axion-IA.com vous répond.` →
  **`Écrivez à ${prenom} depuis cette page : l'équipe Axion-IA.com vous répond.`** (vrai : sur une page
  provisoire, Axion-IA.com répond seule).
- `src/lib/equipe/promesse-reponse.ts:41` (étape 1) : retirer « Vous pouvez aussi réserver une visio. » →
  « Depuis cette page, en quelques lignes. » `phraseAccroche` et `reponseFaqSuite` : **inchangées** (vraies).
- `src/components/equipe/ServicesEtDirection.tsx:23` : « Rapport chiffré sous N jours ouvrés » →
  **« Un rapport chiffré »** (décision : aucun délai de rapport affiché). Retirer l'import de la constante s'il
  devient inutile.

### 2.15 Questionnaire (D10) : textes seulement, `src/lib/equipe/donnees/questionnaires.ts`

- `GROUPES_MA_PAGE_V2.secteurs.titre` (`:483`) → **« Les secteurs que vous connaissez le mieux »**.
- `…secteurs.aide` (`:484`) → **« Cochez de 2 à 5 secteurs que vous connaissez bien. Ils sont montrés comme
  des exemples : votre page dit aussi qu'Axion-IA.com accompagne tous les secteurs. Le premier de la liste
  apparaît en haut de votre page. Puis dites en une ou deux phrases ce que vous connaissez des trois premiers,
  dans l'ordre de la liste (au moins le premier). »**
- Aide du champ `secteur_autre` : ajouter **« Un nom de secteur court, sans deux-points. »**
- `SECTEURS_MIN_V2`, `SECTEURS_MAX_V2`, `secteursCoches`, les clés : **inchangés**. Aucune réponse existante
  invalidée, aucune personne à relancer.

---

## 3. PC et mobile, bloc par bloc (CSS seule, aucun JS ajouté)

| Bloc                                                                           | PC (≥ 600 px)          | Mobile (< 600 px)                                           | Où est le texte masqué sur mobile                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------ | ---------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fil d'Ariane, H1 « {Prénom}, collaboratrice Axion-IA.com à {Ville} »           | visible                | visible                                                     | —                                                                                                                                                                                                                                 |
| Sous-titre « Dans l'équipe depuis {mois année} »                               | visible                | visible                                                     | —                                                                                                                                                                                                                                 |
| Réponse courte, phrase 1 (qui aide qui, où, quelles organisations)             | visible                | **visible**                                                 | —                                                                                                                                                                                                                                 |
| Réponse courte, phrases 2 à 5                                                  | visibles               | **`.dbl`** (dans le HTML, `speakable`, JSON-LD)             | Journée IA + exemples : bloc de mise en relation / porte d'entrée et FAQ « Que peut changer… » ; secteur : section « Des exemples de secteurs… » ; « tous les secteurs » : ligne sous les cartes (§ 2.7) ; formation : FAQ locale |
| Bouton « Écrire à {Prénom} » du héros                                          | visible                | **visible, dans le flux**                                   | —                                                                                                                                                                                                                                 |
| `.ras` (phrase sous le bouton)                                                 | visible                | masquée (règle existante)                                   | bandeau final                                                                                                                                                                                                                     |
| Photo + logo rectangulaire                                                     | visible (132 px)       | visible (≈ 86 px)                                           | —                                                                                                                                                                                                                                 |
| Ruban de lieux et de secteurs                                                  | visible                | visible                                                     | décoratif, `aria-hidden`                                                                                                                                                                                                          |
| « {Prénom} en bref » : 1 pastille + tuiles (ans, tous secteurs, langues)       | visible                | visible                                                     | —                                                                                                                                                                                                                                 |
| Sections, FAQ, avis, qui dirige, bandeau final                                 | inchangés              | inchangés (replis `.rpl`/`.bsc` existants)                  | —                                                                                                                                                                                                                                 |
| Barre collante « Écrire à {Prénom} »                                           | absente (≥ 768 px)     | apparaît **après** le héros, disparaît sur le bandeau final | —                                                                                                                                                                                                                                 |
| Boutons « Réserver », « Nous écrire », e-mail d'Axion-IA.com de l'en-tête/pied | masqués sur cette page | masqués sur cette page                                      | —                                                                                                                                                                                                                                 |

Le masquage `.dbl` est conditionné à `@supports selector(:has(*))` (fichier existant) : sans `:has`, rien
n'est masqué, la page reste complète.

---

## 4. Référencement (titre, description, JSON-LD, H1–H3)

- `<title>` : inchangé. Description : fins changées (§ 2.5), bornes 140–155 tenues par le code existant.
- JSON-LD : `Person.description` et `ProfilePage.description` = nouvelle réponse courte (plus de redite,
  plus de faute, plus de « Écrivez à Axion-IA.com »). `FAQPage` : réponses localisées corrigées (§ 2.3).
  `memberOf.startDate`, `knowsAbout`, `workLocation`, `areaServed` : inchangés. Pas de `LocalBusiness`.
- Titres : un seul H1 (inchangé) ; H2 de la section secteurs reformulé ; « {Prénom} en bref » reste un `<p>`
  stylé (pas de H2 vide). Aucun niveau sauté.
- Indexabilité : 280–450 car. garantis par construction ; contrôle `geo_reponse_courte` (40–60 mots) vert.
- Rien n'est retiré du HTML : seulement masqué sur mobile ou déplacé.

---

## 5. Tests à écrire ou à changer

**Purs (Vitest)**

1. `src/lib/equipe/__tests__/secteurs-phrase.spec.ts` (nouveau) : chaque libellé de `SECTEURS_CHOIX_V2` sauf
   « Autre » a une forme qui commence par `le |la |les |l'`, sans « : » ni « ( » ; « Autre » et un nom libre →
   `null` ; un libellé ajouté à la liste sans forme fait rougir.
2. `src/lib/equipe/__tests__/reponse-courte.spec.ts` (réécrit ; les lignes `:37,44,72,98` verrouillent
   l'ancien défaut) — **matrice** : accord `f`/`m`/`n` × {ville « Nantes », « Le Mans », ville de 47 car.,
   sans ville} × départements {« 44 », « 69 », « 78 », « 38 », « 974 », « 75 », inconnu, absent} × secteurs
   {aucun, « Autre » seul, 1, 3, 5, ancien nom libre} × prénoms {court, 25 car.} × 3 slugs. Pour **chaque**
   cas : 280 ≤ longueur ≤ 440 ; 40 ≤ mots ≤ 60 (même compteur que l'examen) ; aucun « : » ; aucun « Elle »,
   « Il », « TPE et de PME », « Écrivez à Axion-IA.com », « Grenoble », « (e) », « connaît bien » ; aucun
   espace double ni « . . » ; contient « ETI », « associations », « tous les secteurs » ; zone sans article en
   minuscule après « de » mal formé (pas de « de le », « de les », « à le ») ; texte identique pour `f` et `m`
   à prénom égal. Cas nommés : « connaît notamment le bâtiment et les travaux publics » ; sans ville →
   « des Yvelines », « de l'Isère », « du Rhône ». `segmenterReponse` : concaténation exacte, la forme du
   secteur marquée `personne`. `phrasesReponse(t).join(" ") === t`.
3. `faq-v2.spec.ts` : « Comment joindre » contient « Écrire à {Prénom} », ni « réservez » ni « Écrivez à
   Axion-IA.com » ; FAQ secteurs : jamais deux « : » dans une ligne, finit par « tous les secteurs. »,
   ≤ 80 mots.
4. `faq-locale` : aucune réponse ne contient « TPE et de PME » ni « TPE ou une PME » ; 15–80 mots.
5. `titre-meta-v3` : aucune description ne contient « prend ensuite en charge » ; bornes 140–155 tenues
   (matrice existante).
6. `titre-fiche.spec.ts:59`, `exemples-concrets.spec.ts:93` : adapter au nouveau début de phrase.
7. Page provisoire : aucun « (e) », la description contient « Écrivez à {Prénom} ».
8. `promesse-reponse` : l'étape 1 ne contient plus « visio ».

**Rendu (Vitest, rendu serveur)**

9. `src/components/equipe/__tests__/reperes.spec.tsx` : aucune tuile avec un chiffre de secteurs ni « depuis » ;
   tuile « Tous / les secteurs / par exemple » ; texte `.sr` qui nomme les secteurs ; 5 secteurs → 3 icônes,
   aucun « 5 ».
10. `src/components/equipe/__tests__/haut-de-page-sans-redite.spec.tsx` (nouveau), fixtures femme, homme,
    neutre : dans le `<header>`, « Axion-IA.com depuis » 0 fois ; sous-titre « Dans l'équipe depuis … » ; pas
    de `<p class="acc">` vide ; `.rep` : 1re phrase hors `.dbl`, toutes les suivantes dans `.dbl`, texte du
    `<p>` = `reponseQui` exact ; une seule pastille « Axion-IA.com, start-up française dirigée par … » ; aucune
    pastille « Avis clients relus » ; ruban sans lieu commençant par « la », « le », « les », « l' » ;
    étiquette de carte sans ville = « Rhône · 69 » ; aucun « réserver une visio ».
11. Logo : avec `logoPhoto` → une `img` `alt=""` dont la source vise `logo-axion-ia-rectangle-sombre` ; sans →
    aucune ; fondateur → aucune ; jamais `logo-axion-ia.png` (rond).
12. `photo-logo` / route photo : interrupteur allumé → variante **sans** `-l` lue ; ETag sans `-l`.
13. Barre et D5 (`fiche-mobile-allegee.spec.tsx`) : la CSS `< 600 px` ne met plus `.hero .actions` en
    `position:fixed` ; `BarreContact` rendue pour un collaborateur avec le libellé « Écrire à {Prénom} » et
    l'`href` de `contactPerso` ; règles sous `@supports (animation-timeline:view())` ; aucune balise
    `<script>` ajoutée ; fondateur : barre inchangée (`aria-label` « Contacter Axion-IA.com »).
14. `entete-sans-contact-axion.spec.tsx` (nouveau) : fiche de collaborateur actif → `data-page-apporteur` +
    règle CSS citant les 11 `data-cta` ; provisoire et fondateur → aucun marqueur.
15. `tests/unit/ci/entete-cta-attrapes-par-la-fiche.spec.ts` (nouveau, lecture de fichiers) : chaque `data-cta`
    de la règle existe dans `Header.tsx`, `HeaderV2027.tsx`, `Footer.tsx` ou `FooterV2027.tsx` (sauf
    `footer-email` de `FooterV2027`, demande à PC 1, listé en exception nommée) ; tout lien de ces fichiers vers
    `ROUTES.appel`, `/appel`, `ROUTES.contact`, `/contact` ou `mailto:` porte un `data-cta` présent dans la
    règle (un bouton ajouté plus tard fait rougir).
16. Bouton : `contactPage=false` → `href` `/contact?depuis=equipe-<slug>` ; `true` → `/equipe/<slug>/contact`.
17. `questionnaires` : titre sans « (de 2 à 5) » ; `SECTEURS_MIN_V2 === 2`, `SECTEURS_MAX_V2 === 5`
    (inchangés).

**Gardes à retirer une fois** (voir rougir, remettre) : la boucle de bornes de `composer` (remplacer par le
premier texte) ; la table `secteurDansPhrase` (rendre le nom brut) ; la règle CSS `:has` de § 2.12 ; la branche
`contactPage=false` ; la suppression du `position:fixed`.

**E2E (Playwright, 390 × 844)** sur une page d'essai : au premier écran, le rectangle du `.rep` visible et du
bouton du héros ne croise aucun élément `position:fixed` ; aucun bouton « Réserver » ni « Nous écrire »
visible ; la barre est hors écran au chargement. Crochet `beforeAll` avec `loginAsAdmin` →
`test.setTimeout(240_000)`.

---

## 6. Vérifications finales (avant de rendre la PR en brouillon)

1. `pnpm tsc --noEmit` (ou `pnpm typecheck`), Prettier 3.9.6 et ESLint sur les fichiers touchés.
2. `pnpm vitest related --run <fichiers touchés>`, puis **en entier** `tests/unit/ci`,
   `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`,
   `src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts`,
   `src/server/equipe/__tests__/interrupteurs.spec.ts`, `src/components/admin/collaborateurs/__tests__/etat-interrupteurs.spec.tsx`,
   `src/app/api/og/equipe/[slug]/route.test.ts`, `src/components/nav/Footer.apporteur.spec.tsx`.
3. `pnpm pre-pr` si la mémoire le permet ; `pnpm bundle:check` : poids JS **inchangé** (aucun composant
   client, aucun `<script>`). La page publique n'est pas dans `plafonds-poids-apporteur.json` : rien à ajouter.
4. Rendu réel (`pnpm dev`, bac à sable, base d'essai ; annuler toute modification d'`AGENTS.md`) : captures
   390 px et 1280 px de la fiche fixture femme, homme, sans ville, 5 secteurs, provisoire, et de la page du
   fondateur (inchangée). Contrôles à l'œil : premier écran mobile = H1, sous-titre, une phrase, bouton, photo
   avec logo rectangulaire entier ; aucun recouvrement ; en-tête sans « Réserver » sur la fiche, avec sur la
   page du fondateur ; aucun décalage visible au chargement.
5. `grep` sur le diff : aucun nom de personne réelle ajouté, aucun montant, « Grenoble », « Aucun gain
   garanti », « 2026 » écrit en dur, ni « start-up » modifié ; `FicheWilliams.tsx` et les fichiers du blog non
   touchés ; aucun `.delete(` ajouté dans `src/` ; aucun interrupteur allumé, aucune migration, aucune
   dépendance.
6. Description de la PR : signaler (a) la demande à PC 1 (`data-cta="footer-email"` dans `FooterV2027`) ;
   (b) les deux lignes de `HeroCollaborateur.tsx` proches de la carte (§ 2.9-4, § 2.10-2) pour #4229 ; (c) que
   `equipe.logo_photo` change de sens (calque au lieu d'incrustation) sans changer d'état.

## 7. Laissé à Will (signalé, non fait)

- Le bloc « remboursement de la Journée IA » affiché sur la page d'un apporteur (condition chiffrée) : à
  confirmer.
- Le texte d'engagement signé `src/lib/equipe/donnees/consentements.ts:55` (« Si une entreprise écrit à
  Axion-IA.com depuis ma page… ») : texte de contrat, non touché.
- Les fichiers de photo `-l` (logo incrusté) ne sont plus servis : leur génération pourra être retirée dans un
  lot à part.
- Lien visible vers la page du département et alignement du plan du site sur le repli : lots à part.
