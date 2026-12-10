# Plan d'exécution : « Ma page web », préparée par une équipe d'agents IA

Date : 10/12/2026. Concepteur : session Opus (plan seul : aucun code, aucune fusion).
Base lue : `main` @ `20cad0a1`, plus les PR ouvertes #3517 (questionnaire pas à pas), #3520 (reprise de la photo
de l'espace) et #3518 (kit réseaux sans page). Ce plan **construit dessus** : aucun lot ne les refait.

Décisions de Will du 10/12 appliquées telles quelles (non rediscutées) :
(1) « Ma page web » + « pour booster votre visibilité » ; (2) l'apporteur ne valide plus, les agents publient,
avec un e-mail « en ligne », « demander une modification », « retirer ma page », un accord toujours obligatoire et
tracé, et aucune publication si l'examen échoue (on refait, puis on alerte Will) ; (3) moins de texte à taper ;
(4) une hiérarchie d'agents ; (5) l'e-mail de la page reste celui de l'invitation.

> **Mise à jour du 10/12, 12 h 40 — décisions de Will (commentaire sur la PR #3522), qui priment sur la version
> précédente de ce plan :**
>
> 1. **Accord v3 validé**, mot pour mot : « J'accepte que Axion-IA.com publie ma page web, avec mon prénom, ma
>    photo et mon parcours. Ses agents IA la rédigent et l'optimisent pour moi. Je reçois un e-mail dès qu'elle
>    est en ligne, et je peux à tout moment demander une modification ou la retirer. »
> 2. **Aucune publication sans un clic de Will** dans la console (« Valider et publier »). L'équipe d'agents
>    prépare la page, Will la voit et la valide. L'apporteur, lui, ne valide plus. Il n'y a donc **pas d'acteur
>    `systeme`** dans `publier.ts`, et la validation de la photo par un administrateur (`photoBloquePublication`)
>    **reste** en place.
> 3. **Coût : la qualité passe en premier** (SEO, GEO, design). Pas de petit plafond par page ; seulement un
>    garde-fou contre les boucles.
>
> Les lots 3, 5, 6, 7, 8, 9 et 12 ci-dessous sont réécrits en conséquence.

---

## 0. Ce que le code fait aujourd'hui (constats qui fixent le découpage)

| Sujet               | État dans `main`                                                                                                                                                                                                                                                                                                                                                | Conséquence pour le plan                                                                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rédaction           | `pages-collaborateurs/ameliorer.ts` : rédaction Sonnet, contrôles déterministes (`controles.ts`), contrôle de fidélité, écriture à côté de l'original (`TeamMemberTexte`). Interrupteur `equipe.redaction_auto`.                                                                                                                                                | Le **rédacteur** (c) existe : on l'enrichit (nouvelle version de consigne), on ne le refait pas.                                                       |
| Examen              | `examen/examiner.ts` : étage 0 (interdits, code), dossier, avis SEO et GEO (Sonnet), photo (vision, réglage `equipe.examen_pages.vision`), 2e relecture d'écriture (Opus, consultative), règles écrites de l'arbitre, reprise bornée (`REPRISES_MAX = 2`), arbitre Opus. Verdict `prete / a_refaire / bloquee / non_rendu`. Interrupteur `equipe.examen_pages`. | Le **contrôleur SEO** (d), le **relecteur** (f) et une partie du **chef** (g) existent. On les enchaîne sans l'apporteur et on comble les trous.       |
| Anti-doublon        | `similarite.ts` : shingles + Jaccard, seuil 0,3. Au-dessus, la page passe en **noindex** (DUP-1b). **Jamais bloquant**.                                                                                                                                                                                                                                         | Le lot 9 le rend actif : réécriture ciblée, puis blocage.                                                                                              |
| Interdits           | `lib/equipe/garde-independance.ts` (`VOCABULAIRE_PUBLIC_INTERDIT`) : « indépendant », « Axion-IA » sans « .com », « générée par IA », « Grenoble » hors ville propre, etc.                                                                                                                                                                                      | **Manquent** « depuis 2023 » et « Aucun gain garanti » : à ajouter (lot 10).                                                                           |
| Publication         | `server/equipe/publier.ts` : `publierFicheEquipe`, **seul** endroit qui passe une fiche à `publie`. `ActeurPublication = { type: "admin" }` seulement. Le commentaire dit « pas de publication automatique ».                                                                                                                                                   | **Inchangé** (décision du 10/12, 12 h 40) : Will publie toujours d'un clic. Seule la garde d'accord change (lot 3).                                    |
| Frein n° 1          | `refusMiseEnLigne` exige l'accord **exactement** `team-publication-apporteur-v2`. Le texte de cet accord (`lib/equipe/donnees/consentements.ts`, paragraphe « La reformulation ») dit : « je vois ma page reformulée, je peux la corriger, puis je l'envoie ».                                                                                                  | **Il faut un accord v3** (lot 3). Publier sans aperçu une personne qui a signé la v2 trahirait son accord.                                             |
| Frein n° 2          | `photoBloquePublication` : une page d'apporteur ne se publie qu'avec une photo **validée par un administrateur** (lot 39).                                                                                                                                                                                                                                      | **Gardé** : Will valide la photo en même temps que la page. L'examen photo (vision) lui donne son avis.                                                |
| Aperçu              | `page-equipe-apercu.ts:121` `validerApercu` : seule transition `en_apercu → a_valider`. Elle lance la similarité, l'examen et l'alerte Telegram.                                                                                                                                                                                                                | Avec l'accord v3, la préparation saute `en_apercu` et lance directement le circuit (lot 5).                                                            |
| E-mail « en ligne » | Gabarit `apporteur-page-en-ligne` (`envois.ts:383` `envoyerPageEnLigne`), avec « Voir ma page », « Signaler une correction » (lien vers `aide?sujet=page`) et « Retirer ma page ». Appelé **seulement** après le clic de Will (`collaborateurs.ts:725`).                                                                                                        | Le clic de Will l'envoie déjà : on change ses textes (lots 1 et 5). Il n'existe **pas** de vraie demande de modification sur une page publiée (lot 7). |
| Retrait             | Existe : `ma-page/retirer` → `retirerPageEquipeDeLApporteur` ; lien public à jeton `/fr/equipe/retrait/[jeton]`.                                                                                                                                                                                                                                                | **Réutilisé tel quel**.                                                                                                                                |
| Alertes             | Telegram : `features/apporteurs-reseau/alerte-telegram.ts` (`alerterPageEquipeAttendRelecture`). Console : `collaborateurs/a-valider` + `ExamenPage`. Un examen en échec ne déclenche **ni alerte ni relance**.                                                                                                                                                 | Lot 6.                                                                                                                                                 |
| Coût                | `coutUsd` relevé par amélioration et par examen ; `plafonds.ts` borne la rédaction. **Aucun plafond par page** sur un cycle complet.                                                                                                                                                                                                                            | Qualité d'abord : pas de plafond par page, un garde-fou anti-boucle (lot 6).                                                                           |
| File                | Une seule file `equipe-textes` (`{ tache, ameliorationId, examenId? }`), worker `content-pages-collaborateurs-worker.ts`. **Une tâche inconnue est ignorée en silence.**                                                                                                                                                                                        | Toute nouvelle tâche : le worker la connaît d'abord (PR « worker »), l'application l'émet ensuite (règle D8b, AGENTS.md).                              |
| Minimums            | Source unique `lib/equipe/donnees/questionnaires.ts` (Zod côté serveur **et** compteur côté formulaire via `q.min`) : présentation 300, chemin IA 120, pourquoi Axion-IA.com 80, parcours 20.                                                                                                                                                                   | Abaisser à un seul endroit garde serveur et formulaire cohérents (lot 2).                                                                              |
| Mots-clés           | Données Search Console en base (`GscRequete`, `GscPageRequeteSemaine`…), carte des mots-clés `seo-pilotage/carte-mots-cles` (module pur).                                                                                                                                                                                                                       | L'analyste local (lot 8) lit ces données internes : **aucun service tiers**.                                                                           |
| V10 (session dc)    | `_v10/` : cadre, accès, « Mes entreprises ». Le menu V10 lit `textes-espace.ts`. **Pas encore de vue « Ma page » en V10.**                                                                                                                                                                                                                                      | Chaque lot dit ce que dc reprend.                                                                                                                      |

**Migrations : aucune dans tout le plan.** Tout tient dans les colonnes existantes : statut et versions
d'accord sont des chaînes, `TeamPageAmelioration.nature` (VarChar 16) accepte une nouvelle nature,
`constats` et `raisons` sont en JSON, `TeamMemberTexte.section` (VarChar 40) accepte de nouvelles sections.

---

## 1. Vue d'ensemble des lots

| Lot | Titre                                                              | Dépend de       | Worker à redéployer ?  | Relecteur Opus            |
| --- | ------------------------------------------------------------------ | --------------- | ---------------------- | ------------------------- |
| 1   | Libellé « Ma page web » partout côté apporteur                     | #3517 fusionnée | non                    | non                       |
| 2   | Moins de texte : minimums abaissés, choix à cliquer, aide au micro | #3517 fusionnée | non (2a), oui (2b)     | non                       |
| 3   | Accord v3 et phrase « nos agents IA rédigent »                     | lot 1           | non                    | **oui (données, accord)** |
| 4   | Le worker connaît les nouvelles tâches (sans émetteur)             | —               | **oui, avant 5, 6, 8** | non                       |
| 5   | Préparation par les agents, publication par le clic de Will        | 3, 4, 10        | non (l'app émet)       | **oui (publication)**     |
| 6   | Chef : refaire, garde-fou anti-boucle, alerte à Will               | 4, 5            | oui                    | **oui (publication)**     |
| 7   | « Demander une modification » d'une page en ligne                  | 5               | non                    | **oui (données)**         |
| 8   | Analyste local + mémoire des mots-clés                             | 4               | oui                    | **oui (données)**         |
| 9   | Anti-doublon actif                                                 | 6               | oui                    | non                       |
| 10  | Relecteur charte : interdits manquants                             | —               | oui                    | non                       |
| 11  | Contrôleur SEO local renforcé                                      | 8               | oui                    | non                       |
| 12  | Console : tableau de bord de l'équipe d'agents                     | 6               | non                    | non                       |

Ordre conseillé des fusions : **1 → 10 → 2a → 3 → 4 → (mise en ligne du worker) → 5 → 6 → 9 → 8 → 11 → 7 → 2b → 12.**
Les lots 1, 10 et 2a peuvent partir en parallèle tout de suite. Rien ne s'allume tout seul : chaque lot
« comportement » est sous interrupteur **éteint par défaut** ; Will allume dans la console.

Ordre d'allumage conseillé : `equipe.anti_doublon_actif` et `equipe.analyse_locale` d'abord (elles
améliorent la page sans rien publier), puis `equipe.preparation_auto` sur **une** fiche de test, puis pour tous.
Dans tous les cas, **rien ne se publie sans le clic de Will** : un interrupteur allumé ne fait que préparer.

---

## 2. Les lots en détail

### Lot 1 — « Ma page web » partout côté apporteur

**But.** Remplacer « Ma page » (et « Ma page sur le site », « Votre page sur le site ») par « Ma page web » côté
apporteur, avec le sous-titre « pour booster votre visibilité ». Les adresses (`/ma-page`, `?sujet=page`), la clé
d'onglet `mapage`, les noms de gabarits `apporteur-page-*` et les clés d'envoi **ne changent pas**.

**Fichiers.**

- Menu, une seule source pour l'espace actuel **et V10** : `D/textes-espace.ts:8` (`mapage`) et `:54`
  (`SOUS_ONGLETS.documents`). Ajouter un champ `mapageSousTitre: "pour booster votre visibilité"`.
- Titres : `D/ma-page/page.tsx:42`, `apercu/page.tsx:30`, `retirer/page.tsx:23` (« Retirer ma page web »).
- Textes : `D/ma-page/textes.ts`, `textes-v2.ts`, `D/outils/page.tsx:88,104`. Garder la clause contractuelle
  « Ma page dans l'équipe » (`textes.ts:36`) telle quelle : elle est citée dans l'accord signé.
- E-mails (`src/lib/email/templates/`) : `apporteur-page-invitation.tsx` (invitation, rappel 1, rappel 2,
  accord), `apporteur-page-en-ligne.tsx`, `apporteur-page-precisions.tsx`, `apporteur-page-refusee.tsx`,
  `apporteur-demarrage.tsx:228`. Sujets : « Votre page web sur Axion-IA.com… ».
- **Corriger au passage** `src/server/equipe/questionnaire/inviter.ts:96` : le sujet écrit « Axion-IA » seul
  (contraire à la charte).
- Hors espace, même parcours : `src/app/[locale]/equipe/questionnaire/[jeton]/page.tsx`,
  `src/app/[locale]/equipe/retrait/[jeton]/page.tsx`.

**À ne pas toucher dans ce lot.** Les phrases « vous validez / vous la voyez avant de l'envoyer » : elles
changent avec l'accord v3 (lot 3), pas avant. Sinon le site dirait une chose et l'accord signé une autre.

**Migration** : non. **Interrupteur** : aucun (libellé pur).

**Tests à mettre à jour** : `EspaceCadre.spec.tsx:282-288`, `EspaceCadre-menu-5-entrees.spec.tsx:104`,
`aide/aide.spec.tsx:88,127`, `ma-page/*.spec.tsx` (ma-page, apercu, non-retenue, en-ligne),
`outils/page-ma-page.spec.tsx`, `supports/page.spec.tsx:171`, `supports/kit-reseaux/page.spec.tsx:144`, les tests
des gabarits (`apporteur-page-invitation`, `apporteur-page-en-ligne`, `equipe-collaborateur`,
`famille-apporteur-habillage-commun`, cliquet `cliquets/g7.ts`) et les instantanés HTML
(`__instantanes__/espace-cadre-avant-ds2.html`, `_v10/__tests__/__instantanes__/entreprises-demandes-avant-ds5.html`).
Nouveau test : aucun texte apporteur ne contient « Ma page » sans « web » (sauf la clause contractuelle, listée).

**Risques.** Conflit avec #3517 et #3518 (mêmes fichiers de textes) : partir **après** leur fusion. Un libellé
long dans l'icône d'en-tête mobile : vérifier à 360 px de large.

**dc (V10).** Rien à faire pour le menu (lu dans `textes-espace.ts`). La future vue « Ma page web » V10 reprend
`textes-v2.ts` et affiche `mapageSousTitre` sous le titre.

---

### Lot 2 — Moins de texte à taper

Découpé en deux PR.

**2a. Minimums abaissés et aide au micro (sans IA).**

- `src/lib/equipe/donnees/questionnaires.ts` (source unique, lue par Zod côté serveur ET par le compteur du
  formulaire) : présentation 300 → **40**, chemin IA 120 → **30**, pourquoi Axion-IA.com 80 → **20**, parcours
  20 → **10**. Le libellé « Présentez-vous en quelques lignes (300 à 800 caractères) » devient « Quelques mots
  suffisent : nos agents IA s'occupent de la mise en forme ».
- Aide « Sur téléphone, vous pouvez dicter : touchez le micro de votre clavier. » sous chaque grand champ, sur
  petit écran seulement (CSS, pas de détection d'appareil). Texte dans `ma-page/textes-v2.ts`.
- `src/server/equipe/examen/bornes.ts` : `PRESENTATION_MIN_CARACTERES = 300` mesure le texte **rédigé**, pas la
  saisie. On le garde. La consigne du rédacteur (lot 2b et lot 8) dit de développer à partir des choix cliqués,
  **sans rien inventer**. Si la matière manque, le code de reprise existant s'applique ; au pire la page part chez
  Will (lot 6).
- Tests : `lib/equipe/donnees/__tests__/questionnaire-v2.spec.ts` (nouveaux minimums, un seul endroit) ; un test
  qui vérifie que le compteur du formulaire et le schéma Zod lisent la même valeur ; `ma-page-v2.spec.tsx` pour
  l'aide.
- Migration : non. Interrupteur : non (une réponse plus courte reste valable avec l'ancien circuit).

**2b. Réponses à cliquer.**

- Nouvelles questions à **choix** dans `questionnaires.ts`, toutes facultatives, rangées dans
  `categoryAnswers` (JSON, **pas de migration**) : `types_entreprises` (artisans, commerces, professions
  libérales, PME, associations, collectivités…), `qualites` (à l'écoute, patient, direct, pédagogue…),
  `facon_travailler` (rendez-vous sur place, visio, café, téléphone…). Les secteurs ont déjà leurs puces (#3517).
  Listes **fermées**, écrites par nous : aucune donnée libre ne passe par là.
- Le schéma est strict : ajouter les identifiants comme **optionnels** pour qu'un brouillon v2 déjà enregistré
  reste valable.
- `pages-collaborateurs/questions-envoyees.ts` et `consigne.ts` : envoyer ces choix au rédacteur comme
  **faits** (« la personne se décrit comme : patiente, directe »). Nouvelle version de consigne
  `pc-redaction-v2`, sous l'interrupteur `equipe.redaction_choix` : éteint = `pc-redaction-v1` inchangée.
- `ma-page/FormulaireMaPageV2.tsx` + `ChampsSecteurs.tsx` (#3517) : réutiliser le composant de puces pour les
  nouvelles listes.
- Tests : schéma (valeurs hors liste refusées), consigne figée v2 (comme les tests existants qui figent v1),
  rédaction avec et sans interrupteur.
- **Worker** : la consigne est lue par le worker (`ameliorer.ts`). La PR change le worker : la mise en ligne du
  worker doit précéder l'allumage de `equipe.redaction_choix`. Le formulaire peut être en ligne avant : les choix
  seront simplement ignorés par l'ancienne consigne.

**Risques.** Une liste trop longue sur téléphone (garder 8 choix au plus par liste). Une personne qui ne coche
rien : la page doit rester possible (choix facultatifs).

**dc (V10).** Reprendre les nouvelles listes et le composant de puces quand la vue « Ma page web » V10 sera
faite ; l'aide au micro est un texte à afficher sous chaque grand champ.

---

### Lot 3 — Accord v3 et phrase juste — **relecteur Opus obligatoire (accord, données)**

**But.** Écrire un accord qui dit ce qui se passe vraiment, et changer les phrases du parcours en même temps.

- `src/lib/equipe/donnees/consentements.ts` : nouvelle version `team-publication-apporteur-v3`, avec le texte
  **validé par Will le 10/12, à recopier mot pour mot** : « J'accepte que Axion-IA.com publie ma page web, avec
  mon prénom, ma photo et mon parcours. Ses agents IA la rédigent et l'optimisent pour moi. Je reçois un e-mail
  dès qu'elle est en ligne, et je peux à tout moment demander une modification ou la retirer. » Un test fige ce
  texte. Les autres paragraphes de l'accord v2 (données, photo, retrait, durée) restent si Will ne les a pas
  remplacés : le relecteur Opus vérifie qu'aucun ne parle encore d'aperçu à valider par la personne.
- `src/features/apporteurs-reseau/page-equipe-regles.ts:39` (`ACCORD_PAGE_V2`) : version v3 à côté.
- `src/server/equipe/publier.ts` `refusMiseEnLigne` : accepter v2 **ou** v3. Une fiche v2 garde son parcours
  actuel (aperçu, puis Will) ; une fiche v3 saute l'aperçu (lot 5). Dans les deux cas, c'est Will qui publie.
- Les personnes déjà en v2 et pas encore publiées : leur proposer la v3 par le mécanisme existant « accord à
  renouveler » (`ma-page/accord-a-renouveler.spec.tsx`, gabarit `apporteur-page-invitation` variante `accordV2`).
  Les pages **déjà en ligne** ne changent pas.
- Phrases du parcours, **seulement pour une fiche v3** (ou nouvelle) :
  - `ma-page/textes-v2.ts:29` : « Nos agents IA rédigent et optimisent votre page web pour qu'elle soit la
    meilleure possible : écrivez simplement, nous nous occupons du reste. »
  - `textes-v2.ts:53`, `:122`, `:126`, `:138` : plus de « vous voyez votre page avant de l'envoyer ».
  - Le picto « Vous validez avant publication » apporté par #3517 devient « Rédigée par nos agents IA ».
  - E-mails : `apporteur-page-invitation.tsx:36` et `:70`, `equipe-collaborateur.tsx:26,29`,
    `questionnaire/inviter.ts:93` (« Vous pourrez relire votre page… »).
- L'accord reste **obligatoire** (case non cochée = refus serveur, comme aujourd'hui) et **tracé** :
  `publicationConsentAt`, `publicationConsentVersion = v3`, ligne `consent_events` (`page-equipe.ts:431`).
- Migration : non (version = chaîne). Interrupteur : `equipe.accord_v3` (éteint = on propose encore la v2).
- Tests : `publier` accepte v2 et v3, refuse toute autre version ; la case non cochée est refusée côté serveur ; la
  ligne `consent_events` porte la v3 ; les phrases « vous validez » n'apparaissent plus pour une fiche v3 ; elles
  restent pour une fiche v2 (pas de mensonge dans un sens ni dans l'autre).
- Risques : publier la phrase nouvelle alors que l'accord signé est l'ancien (c'est pourquoi les phrases
  dépendent de la version, pas de l'interrupteur seul).
- **dc (V10)** : la vue V10 « Ma page web » affiche le texte d'accord selon la version, en lisant les mêmes
  constantes ; aucune copie du texte d'accord dans `textes-v10`.

---

### Lot 4 — Le worker connaît les nouvelles tâches (sans émetteur)

**But.** Respecter la règle D8b : un worker plus ancien ignore une tâche inconnue sans rien dire. Cette PR
apprend au worker les tâches `chef` (lots 5-6) et `analyse_locale` (lot 8), **sans que l'application les émette**.

- `src/server/queue/types.ts` (liste des tâches de `equipe-textes`), `workers/content-pages-collaborateurs-worker.ts`
  (aiguillage vers des fonctions qui, dans cette PR, se contentent de vérifier leur interrupteur et de rendre
  « éteinte »).
- Migration : non. Interrupteurs : déclarer `equipe.preparation_auto`, `equipe.analyse_locale`,
  `equipe.anti_doublon_actif`, `equipe.accord_v3`, `equipe.redaction_choix`, `equipe.modification_page` dans
  `src/server/equipe/interrupteurs.ts`, **tous éteints**.
- Tests : l'aiguillage reconnaît chaque tâche ; interrupteur éteint = aucun appel au modèle, aucune écriture.
- **Mettre le worker en ligne et le vérifier (grep du contenu dans le conteneur, AGENTS.md) avant de fusionner
  le lot 5.**
- dc : rien.

---

### Lot 5 — Préparation par les agents, publication par le clic de Will — **relecteur Opus obligatoire (publication)**

**But.** Une fiche v3 qui a été préparée par l'apporteur passe seule par l'analyse, la rédaction et l'examen,
**sans aperçu côté apporteur**. Elle arrive ensuite dans la console « À valider », prête, et **Will clique
« Valider et publier »**. Rien n'est publié sans ce clic (décision du 10/12, 12 h 40).

- `src/server/equipe/publier.ts` : **aucun nouvel acteur**. `ActeurPublication` reste `{ type: "admin" }` ; le
  commentaire « pas de publication automatique » reste vrai. Seul changement, déjà au lot 3 : l'accord v3 est
  accepté. La garde photo `photoBloquePublication` (photo validée par un administrateur) **reste**.
- Parcours (`ma-page/actions-v2.ts` `traiterPreparation`, `page-equipe.ts`) : pour une fiche v3 avec
  `equipe.preparation_auto` allumé, la préparation crée la fiche en `a_valider` (on saute `en_apercu` et
  `validerApercu`) et pose une tâche `chef`. Éteint : parcours actuel inchangé (aperçu, puis Will).
- Le chef (`src/server/equipe/chef/` nouveau dossier, appelé par la tâche `chef`) enchaîne ce qui existe :
  (analyse locale, lot 8) → `executerAmelioration` → similarité → `executerExamen`. Il **s'arrête là** : il ne
  publie jamais. Verdict `prete` → `alerterPageEquipeAttendRelecture` (Telegram existant) : « une page est prête
  à publier ». Dans ce lot : **une seule tentative** ; « refaire » et l'alerte d'échec arrivent au lot 6.
- Console `collaborateurs/a-valider` (`ExamenPage`) : la fiche montre « Préparée par l'équipe d'agents IA,
  examen : prête », l'avis de l'examen photo (vision) à côté de la photo, et le bouton existant « Valider et
  publier ». Will valide la photo et la page dans le même passage (l'action `publierCollaborateur` existante).
- Après le clic, `publierCollaborateur` (`collaborateurs.ts:725`) envoie déjà `envoyerPageEnLigne` : rien à
  ajouter. Ses textes (`apporteur-page-en-ligne.tsx`) : « Votre page web est en ligne », bouton « Voir ma page
  web », « Demander une modification » (vers `aide?sujet=page` jusqu'au lot 7), « Retirer ma page web » (lien
  existant `ma-page/retirer`). L'adresse d'envoi = celle de l'invitation (décision 5, rien ne change).
- Côté apporteur, après la préparation : « Nos agents IA préparent votre page web, puis l'équipe
  d'Axion-IA.com la met en ligne. Vous recevez un e-mail dès qu'elle est en ligne. » (au lieu de l'aperçu).
- Migration : non. Interrupteur : `equipe.preparation_auto` (éteint par défaut ; à allumer d'abord sur une fiche
  de test).
- Tests : une fiche v3 ne passe jamais par `en_apercu` quand l'interrupteur est allumé ; une fiche v2 garde
  l'aperçu ; le chef **n'appelle jamais** `publierFicheEquipe` (test qui l'espionne) ; rejouer la tâche `chef` ne
  double ni la rédaction ni l'examen ; la publication par Will est inchangée (tests existants verts) ; aucun
  prénom, nom ni e-mail dans les journaux et événements.
- Risques : une fiche bloquée entre deux états si la tâche `chef` se perd (le lot 6 ajoute la reprise) ; une
  fiche v2 envoyée par erreur sur le circuit v3 (la version d'accord est lue en base, jamais dans le formulaire).
- **dc (V10)** : l'écran « après préparation » et l'écran « en ligne » V10 affichent les nouveaux états
  (« nos agents préparent », « en ligne ») en lisant `textes-v2.ts`.

---

### Lot 6 — Le chef : refaire, garde-fou anti-boucle, alerte à Will — **relecteur Opus obligatoire (publication)**

**But.** Une page dont l'examen échoue n'arrive pas chez Will comme « prête » : le chef refait, puis alerte
Will. La **qualité passe avant le coût** (décision du 10/12) : pas de petit plafond par page.

- `src/server/equipe/chef/` :
  - Verdict `a_refaire` : un **nouveau cycle** complet (rédaction avec les codes de l'examen en consigne, via
    `reprendreSections` déjà existant, puis examen). **Plafond : 2 cycles** en plus des 2 reprises internes de
    l'examen (`REPRISES_MAX`). Constante `CYCLES_CHEF_MAX = 2` dans `src/server/equipe/examen/bornes.ts`.
  - Verdict `bloquee` (cause `personne`, `photo`, `gabarit`) ou `non_rendu` après plafond : **on ne refait pas**,
    on alerte.
  - **Garde-fou anti-boucle, pas un plafond de coût** : ce qui borne, c'est `CYCLES_CHEF_MAX` et un
    **coupe-circuit** `COUPE_CIRCUIT_PAGE_USD` réglé **haut** (ordre de grandeur : 10 fois le coût d'une page
    normale, mesuré sur les premières pages, pas inventé), dont le seul rôle est d'arrêter une boucle anormale.
    Il ne doit jamais toucher une page normale : s'il se déclenche, c'est un défaut à corriger, et Will est
    alerté. Les plafonds globaux existants (`verifierPlafonds`, `textes/plafonds.ts`) restent ; si l'équipe
    d'agents les atteint en usage normal, ils se relèvent (réglage), on ne baisse pas la qualité.
  - Le coût de chaque page est **relevé et affiché** (lot 12), pour décider en connaissance de cause.
- Alerte : nouvelle fonction `alerterPageEquipeBloquee` dans `features/apporteurs-reseau/alerte-telegram.ts`
  (même `alerter`, même dédoublonnage, prénom + initiale seulement, comme l'existant), et la fiche reste dans
  la console « À valider » avec une étiquette « Bloquée par l'équipe IA : <cause> » (`ExamenPage` lit déjà le
  verdict ; ajouter la cause du chef). Will garde « Relancer l'examen » et « Publier quand même » (forçage
  tracé, inchangé).
- Reprise d'une tâche perdue : une fiche v3 en `a_valider` sans examen terminé depuis plus de 30 min reçoit une
  nouvelle tâche `chef` (même balayage que les examens périmés, `EXAMEN_PERIME_APRES_MIN`), dans la limite des
  cycles.
- L'apporteur n'est pas laissé sans nouvelle : après 48 h sans publication, l'écran dit « Votre page web demande
  un dernier regard de l'équipe d'Axion-IA.com » (pas d'e-mail automatique en plus).
- Traces : `teamMemberEvent` `chef_cycle` (numéro, verdict, coût), codes seulement.
- Migration : non (cycle, cause et coût dans `TeamPageExamen.raisons` / `teamMemberEvent.details`).
- Tests : `a_refaire` relance une fois, puis deux, puis alerte ; `bloquee` alerte sans relancer ; le
  coupe-circuit arrête une boucle simulée et alerte ; une page au coût normal n'est jamais arrêtée par lui ;
  l'alerte n'a ni nom ni e-mail ; rejouer la tâche ne double pas les cycles ; le chef n'appelle jamais
  `publierFicheEquipe`.
- Risques : boucle de rédaction (cycles + coupe-circuit) ; alertes en rafale (dédoublonnage existant) ; un
  coupe-circuit réglé trop bas qui dégraderait la qualité (le régler sur la mesure, jamais avant).
- dc : l'état « un dernier regard » dans la vue V10.

---

### Lot 7 — « Demander une modification » d'une page en ligne — **relecteur Opus obligatoire (données)**

**But.** Le bouton de l'e-mail et de l'espace ouvre une vraie demande, traitée par l'équipe d'agents.

- Nouvelle page `D/ma-page/modifier/` (adresse ajoutée sous `ma-page`, aucune adresse existante ne change) :
  un champ « Ce que vous voulez changer » (quelques mots suffisent, micro), choix à cliquer « une erreur sur
  moi / un mot à changer / la photo / autre ».
- Enregistrement : `TeamMemberTexte` section `demande_modification`, version `personne`, statut `proposition`
  (**pas de migration**). Jamais dans les journaux.
- Traitement : la tâche `chef` (lot 6) avec la demande en consigne, qui ne touche **que** les sections visées ;
  l'examen ; les nouveaux textes sont écrits en `proposition` (comme `reprendre.ts` le fait déjà pour une page
  publiée), **jamais en vigueur** : la page en ligne ne change pas tant que Will n'a pas cliqué « Valider » dans
  la console. Après son clic : e-mail court « votre page web a été mise à jour ». Une demande de **photo** passe
  par la validation de photo existante.
- Limite : 3 demandes par mois (même règle que `redemanderAmeliorationAction` : 3 par mois, 10 min d'écart).
- Liens : `apporteur-page-en-ligne.tsx:128` et `textes-v2.ts` `enLigne.corriger` pointent vers `ma-page/modifier`
  quand `equipe.modification_page` est allumé, sinon vers `aide?sujet=page` (comme aujourd'hui).
- « Retirer ma page web » : **rien de nouveau**, on réutilise `ma-page/retirer` et `/fr/equipe/retrait/[jeton]`.
- Migration : non. Interrupteur : `equipe.modification_page`.
- Tests : jeton et dossier contrôlés (une personne ne peut pas modifier la page d'une autre) ; texte de la demande
  absent des journaux ; limite mensuelle ; la page reste en ligne pendant le traitement ; aucun texte ne passe
  en vigueur sans le clic de Will ; une demande refusée par l'examen ne remplace rien.
- dc (V10) : écran « Demander une modification » à faire en V10 avec les mêmes actions serveur.

---

### Lot 8 — Analyste local et mémoire des mots-clés — **relecteur Opus obligatoire (données)**

**But.** Agents (a) et (b) : chaque page vise des recherches locales que les autres pages du même département
ne visent pas déjà.

- `src/server/content-gen/pages-collaborateurs/analyse-locale/` (nouveau) :
  - **Entrées, toutes internes** : département et villes voisines (`lib/equipe/departements.ts`,
    `content/villes/core`), requêtes Search Console déjà en base (`GscRequete`, `GscPageRequeteSemaine`) sur les
    pages du département, secteurs et types d'entreprises choisis par la personne. **Aucun service tiers**, aucun
    outil de recherche externe ; seul le fournisseur IA déjà utilisé est appelé.
  - **Mémoire (b)** : lecture des analyses déjà faites pour les autres fiches **du même département** (puis
    France) : mots-clés et angles « déjà pris ». Stockées comme `TeamPageAmelioration` de nature
    `analyse_locale`, résultat dans `constats` (JSON : `motsCles`, `angle`, `villes`). **Pas de migration.**
  - Sortie : un plan court (2 ou 3 mots-clés principaux, un angle, les villes voisines à citer) que le rédacteur
    reçoit (consigne `pc-redaction-v2`, lot 2b, ou `v3` si 2b n'est pas fusionné).
- Modèle : la qualité passe en premier. La PR compare Sonnet et Opus pour l'analyste **et** pour le rédacteur
  sur 5 fiches de test (notes de l'examen SEO/GEO et de la relecture d'écriture) et garde le meilleur ; le
  modèle choisi est une constante versionnée, comme aujourd'hui. Coût relevé (lot 12), soumis seulement au
  coupe-circuit anti-boucle du lot 6.
- Données : la sortie ne contient **aucun** prénom ni nom ; la mémoire est rangée par identifiant de fiche ; on
  n'envoie au modèle que des textes déjà publics des autres pages (jamais leurs réponses brutes).
- Migration : non. Interrupteur : `equipe.analyse_locale` (éteint = le rédacteur fait comme aujourd'hui).
- Tests : deux fiches du même département ne reçoivent pas le même mot-clé principal ; aucun nom dans la
  consigne envoyée ; interrupteur éteint = aucun appel ; module pur testé sans base.
- Risques : mots-clés inventés que personne ne cherche (s'appuyer sur la Search Console d'abord) ; bourrage de
  mots-clés (le contrôle d'écriture `ecr_repetition` existe, et le lot 11 compte les occurrences).
- dc : rien (serveur seulement).

---

### Lot 9 — Anti-doublon actif

**But.** Agent (e) : une page trop proche d'une autre n'est plus seulement mise en noindex, elle est réécrite.

- Dans le chef (lot 6), après la rédaction : `calculerSimilarite` (existant). Au seuil (`SEUIL_SIMILARITE = 0,3`)
  ou au-dessus : reprise ciblée des sections les plus proches avec la consigne « angles à éviter » (ceux du voisin,
  lus dans la mémoire du lot 8 si allumée), dans la limite des cycles du lot 6. Toujours au-dessus après le
  dernier cycle : la page n'est pas présentée comme « prête », elle est marquée bloquée (cause `texte`) et Will
  est alerté.
- Le noindex existant (DUP-1b) reste comme filet pour les pages déjà en ligne.
- Calcul par section (en plus du total) dans `similarite.ts`, pour ne réécrire que ce qui est proche.
- Migration : non. Interrupteur : `equipe.anti_doublon_actif` (`equipe.anti_doublon` continue de mesurer).
- Tests : au-dessus du seuil = reprise, jamais « prête » ; sous le seuil = rien ne change ; un voisin est
  désigné par identifiant, jamais par prénom.
- Risques : deux pages qui se réécrivent l'une contre l'autre (la page déjà publiée ne bouge pas : seule la
  nouvelle est réécrite).
- dc : rien.

---

### Lot 10 — Relecteur charte : les interdits manquants

**But.** Agent (f) : il existe déjà (étage 0 de l'examen + relecture d'écriture Opus + contrôle de fidélité).
Il manque des interdits.

- `src/lib/equipe/garde-independance.ts` `VOCABULAIRE_PUBLIC_INTERDIT` : ajouter « depuis 2023 » et « Aucun gain
  garanti » (et « généré par une IA » au masculin, ainsi que « rédigée par IA »). Vérifier que « Axion-IA »
  sans « .com » couvre « axion-ia » en minuscules.
- `examen/relecture-ecriture.ts` (`ecr_vocabulaire`) : même liste dans la consigne (nouvelle version figée
  `pc-relecture-ecriture-v2`).
- « Rien d'inventé sur la personne » : le contrôle de fidélité existe (`ameliorer.ts`, verdict `fidele`) ; le
  rendre **bloquant** dans le chef (une section non fidèle garde le texte d'origine, c'est déjà le cas ; ajouter :
  un fait daté, chiffré ou nommé absent des réponses = code majeur).
- Charte : la consigne cite `docs/charte/CHARTE-AXION-IA-COM.md` (voix, « Axion-IA.com ») ; pas de changement de
  la charte elle-même.
- Migration : non. Interrupteur : aucun pour la liste (un interdit de plus ne publie rien) ; la consigne v2 sous
  `equipe.examen_pages.relecture_ecriture` existant.
- Tests : chaque nouvel interdit est trouvé ; « Grenoble » reste permis pour une personne de Grenoble ; consigne
  figée.
- **Worker** : oui (la liste est lue par le worker).
- dc : rien.

---

### Lot 11 — Contrôleur SEO local renforcé

**But.** Agent (d) : vérifier que la page « parle » de sa zone, sans bourrage.

- `src/server/equipe/examen/dossier.ts` et les codes `CODES_SEO_CODE` (`examen/codes.ts`) : contrôles du code
  sur le titre, la description, le H1 et les H2 (`contenu.titreSeo`, `metaDescription`, modèles de
  `lib/equipe/contenu.ts`) : mot-clé principal du lot 8 présent dans le titre ou le H1, lieu (ville ou
  département selon `afficherVille`) présent, longueurs (`TITRE_MAX`, `META_MAX`), pas plus de N fois le même
  mot-clé.
- JSON-LD : la page a déjà un `ProfilePage` / `Person` (`profilepage-toutes-categories.spec.ts`) ; ajouter
  `areaServed` (département, villes voisines **seulement si `afficherVille`**, règle RGPD B1). **Pas de
  `LocalBusiness`** : la personne n'est pas une entreprise distincte, et ce serait contraire à la ligne « jamais
  indépendant ».
- Maillage : lien vers la page du département et vers 2 ou 3 pages de villes voisines qui existent
  (`cheminsZoneCollaborateur`), vérifié par le contrôleur.
- Migration : non. Interrupteur : les nouveaux codes passent par l'examen existant (`equipe.examen_pages`).
- Tests : `metadata-v2.spec.ts`, `profilepage-toutes-categories.spec.ts`, nouveaux codes ; ville jamais dans le
  JSON-LD quand `afficherVille` est faux.
- Budget Web Vitals : le JSON-LD est rendu côté serveur, aucun JavaScript client en plus.
- dc : rien.

---

### Lot 12 — Console : tableau de l'équipe d'agents

- Dans `collaborateurs/a-valider` : par fiche, les étapes du chef (analyse, rédaction, anti-doublon, examen,
  décision), le nombre de cycles, le coût de la page, la cause d'un blocage. Codes et libellés seulement.
- Total du mois : pages préparées, publiées par Will, bloquées, coût moyen par page (pour décider, pas pour
  brider).
- Migration : non. Interrupteur : aucun (lecture seule).
- dc : rien (console admin, hors budget public).

---

## 3. Ce que dc doit reprendre en V10 (récapitulatif)

| Lot          | À reprendre dans `_v10`                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| 1            | Rien pour le menu (lu dans `textes-espace.ts`). Future vue « Ma page web » : titre + sous-titre `mapageSousTitre`.      |
| 2            | Puces pour `types_entreprises`, `qualites`, `facon_travailler` ; aide au micro ; minimums lus dans `questionnaires.ts`. |
| 3            | Texte d'accord selon la version (constantes partagées, jamais recopiées) ; nouvelles phrases.                           |
| 5            | États « nos agents préparent », « en ligne ».                                                                           |
| 6            | État « un dernier regard de l'équipe ».                                                                                 |
| 7            | Écran « Demander une modification ».                                                                                    |
| #3517, #3520 | L'assistant pas à pas et la reprise de la photo de l'espace : mêmes actions serveur.                                    |

---

## 4. Règles communes à tous les lots

- PR **en brouillon** pendant le travail, passée en « prête » une seule fois (AGENTS.md).
- Aucun prénom, nom ni e-mail dans les journaux, `erreur`, `motif`, `details` d'événement : **codes seulement**
  (règle déjà suivie par `ameliorer.ts` et `examiner.ts`).
- Aucun envoi à un tiers hors du fournisseur IA déjà utilisé (`appel-modele.ts`).
- Chaque consigne de modèle nouvelle est une **chaîne figée versionnée** avec son test (comme l'existant).
- Contrat app ↔ worker : le worker connaît une tâche ou une valeur **avant** que l'application ne l'émette ; ne
  jamais retirer une valeur dans la même PR que son dernier usage.
- Pas de fusion par les sessions Sonnet : une seule session tient la file.

## 5. Points tranchés par Will (10/12, 12 h 40)

1. Texte de l'accord v3 : **validé** (repris mot pour mot au lot 3).
2. Publication : **toujours par le clic de Will**, photo comprise (lots 5 à 7). Pas d'acteur `systeme`.
3. Coût : **la qualité d'abord**, seulement un garde-fou anti-boucle (lot 6). Nombre de cycles proposé : 2.

Reste ouvert, sans bloquer aucun lot : la valeur du coupe-circuit, à régler sur la mesure des premières pages.
