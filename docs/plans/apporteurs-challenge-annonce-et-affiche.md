# Apporteurs : e-mail d'annonce d'un challenge et affiche du challenge

Plan de conception du 5 décembre 2026. **Aucun code dans cette branche** : ce fichier est le seul
livrable. Lecture du code faite sur `origin/main` au commit `840eef32`.

Demande du dirigeant (05/12) : (1) un e-mail automatique qui annonce un challenge aux apporteurs,
une seule fois ; (2) une affiche du challenge, générée depuis le formulaire de la console, visible
dans l'espace, imprimable en A4 et en aperçu dans la console.

Ce plan remplace le § 4.4 et la décision D-15 du plan
`docs/plans/apporteurs-challenges-et-ecran-commissions-2026-11-25.md` : le message d'annonce, jamais
codé, est maintenant autorisé. Toutes les autres règles de ce plan restent en vigueur (facultatif,
sans relance, sans classement, sans compte à rebours, sans compteur de progression).

Abréviations : `AR/` = `src/features/apporteurs-reseau/` ; `ESP/` =
`src/app/apporteur/dossier/[id]/[jeton]/` ; `ADM/` =
`src/app/[locale]/(admin)/[adminPrefix]/apporteurs/` ; `T/` = `src/lib/email/templates/`.

---

## 1. Ce qu'il faut retenir en une page

1. **L'e-mail part du worker, une fois par jour** (passage de 7 h UTC : 8 h à Paris l'hiver, 9 h
   l'été). Jour d'envoi d'un challenge = **le plus tardif** de ces deux jours : le jour de sa
   publication, et le 20 du mois qui précède le mois de son premier jour. Cette seule règle couvre
   les trois cas demandés (publié avant le 20 ; publié après le 20 ; publié le 1er ou en cours de
   mois). Conséquence : « dès la publication » veut dire **au passage du matin suivant** (question
   Q1).
2. **Un seul envoi par challenge et par apporteur**, tenu par trois barrières : une ligne unique en
   base, la clé d'envoi du journal des e-mails, et une vague qui se ferme. Aucune relance n'existe
   dans le code, et un test l'interdit.
3. **Rien ne part rétroactivement.** Un challenge n'est annoncé que si sa ligne porte la décision
   `a_envoyer`. La migration laisse cette colonne **vide** pour tout challenge déjà en base : le
   challenge de décembre 2026, publié avant cette fonction, ne sera **jamais** annoncé tout seul.
   L'annoncer demande un geste explicite du rôle le plus élevé (fiche A6) : c'est la question Q2.
4. **Deux défauts existants bloquent la fonction** et sont corrigés d'abord (lot P) : le lien
   « Lire le règlement » d'un challenge à venir rend une page introuvable jusqu'à son premier jour ;
   et un challenge peut être publié sans date limite de paiement, ce qui suspend toute prime.
5. **L'affiche ne peut pas afficher une règle fausse** : elle est faite de trois sortes de contenu
   seulement. (a) Les chiffres du formulaire, figés à la publication. (b) Des phrases vraies pour
   **tout** challenge parce que le code les applique toujours, chacune liée à un test. (c) Des
   cartes « propres à ce challenge », choisies dans une liste fermée, figées à la publication, et
   refusées si le règlement ne contient pas la règle correspondante. Aucun texte libre.
6. **Poids de l'espace : aucune limite n'est relevée.** L'affiche est rendue côté serveur, sans
   JavaScript. La page A4 est un fichier HTML servi par un gestionnaire de route (comme la charte
   de marque) : elle n'entre dans aucun compartiment de poids. Aucune nouvelle `page.tsx` sous
   `/apporteur`.
7. **La chaîne challenge → prime a 17 défauts** (§ 9), dont un bloquant : rien ne reprend une prime
   devenue indue. Ils ne sont pas créés par ce chantier, mais **une affiche plus visible rend ces
   défauts plus coûteux**. Recommandation : ne pas allumer `APPORTEUR_CHALLENGES_PRIMES_ENABLED`
   avant les corrections C1 à C4.

---

## 2. État des lieux (vérifié dans le code)

| Sujet                                | Constat                                                                                                                                                                               | Où                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Annonce par e-mail                   | Rien n'existe : ni gabarit, ni table, ni colonne.                                                                                                                                     | `prisma/schema.prisma:19518-19578` (deux modèles seulement)                                  |
| Verrou « aucun e-mail de challenge » | Le mot « challenge » est interdit dans `AR/envois*.ts`, `AR/passage-quotidien*.ts`, `AR/retrait*.ts`… ; `AR/challenge-*.ts` ne peut ni importer `./envois` ni appeler `enqueueEmail`. | `AR/__tests__/challenges-invitation-libre.spec.ts:19-32`                                     |
| Encart du mois suivant               | En ligne. Visible dès le 20, sur l'accueil seulement (pas sur l'onglet Challenge).                                                                                                    | `AR/challenge-regles.ts:226-252`, `ESP/_vues/VueAccueil.tsx:467-483`                         |
| Règlement d'un challenge à venir     | **Introuvable (404)** avant le premier jour : `debutLe <= aujourdhui` exigé.                                                                                                          | `AR/challenge-donnees.ts:216`, `ESP/challenge/EncartChallenge.tsx:108`                       |
| E-mail de démarrage                  | Le gabarit `apporteur-dossier-lien` porte un bloc « Le challenge du mois » (titre, période, règlement entier). Il va à des personnes **pas encore sous contrat**.                     | `AR/verification.ts:1160`, `T/apporteur-demarrage.tsx:858-921`                               |
| Passage quotidien                    | `0 7 * * *` UTC, sans fuseau. Chaque étape est isolée ; une étape en erreur alerte.                                                                                                   | `src/server/queue/queues.ts:307`, `AR/passage-quotidien.ts:427-541`                          |
| Plafond d'envoi                      | **40 e-mails par heure**, tous gabarits confondus, 2 en parallèle. Une alarme « e-mails bloqués » sonne dès qu'un e-mail attend plus de 15 min sans délai déclaré.                    | `src/server/queue/workers/email-worker.ts:224,614`, `src/server/email/health.ts:209,772-780` |
| Clé d'envoi                          | BullMQ oublie une clé au bout de 7 jours (30 si échec). Au-delà, seule la lecture du journal (`dejaEnvoye`) tient.                                                                    | `src/server/queue/queues.ts:115-120`, `AR/commissions.ts:320`                                |
| Historique de la fiche               | Lu **par adresse** : tout e-mail passé par `enqueueEmail` y apparaît seul.                                                                                                            | `AR/requetes-console.ts:712-724`                                                             |
| Poids de l'espace                    | Somme des pages : 50,05 kB mesurés pour 51 KB. Marge : moins de 1 kB. Plus un plafond par page (132,7 mesurés, 137,7 autorisés), avec une ligne obligatoire par `page.tsx`.           | `package.json` (clé `size-limit`), `scripts/ci/plafonds-poids-apporteur.json`                |
| Page A4 existante                    | La charte de marque : HTML autonome servi par `route.ts`, `@page { size: A4 }`, aucun JavaScript, hors compartiments de poids.                                                        | `ESP/charte/route.ts`, `AR/charte-de-marque-html.ts`                                         |
| Aperçu console                       | `EncartApercu.tsx`, texte seul, sur la fiche d'un brouillon uniquement.                                                                                                               | `src/components/admin/apporteurs/challenges/EncartApercu.tsx`                                |
| Interrupteur des primes              | `APPORTEUR_CHALLENGES_PRIMES_ENABLED` **n'est pas posable** : absent de la liste du workflow.                                                                                         | `.github/workflows/coolify-drapeau.yml:116-118`                                              |

---

## 3. Règles de conception

### 3.1 Quand l'e-mail part

Fonction pure, ajoutée à `AR/challenge-regles.ts` :

```
jourAnnonce(c) = max( jourParis(c.annonceDecideeAt), « AAAA-MM-20 » du mois qui précède le mois de c.debutLe )

(`annonceDecideeAt` est l'instant de la publication, sauf pour le geste de la fiche A6.)
```

| Cas              | Publication | Premier jour | Jour d'annonce | Départ réel                                              |
| ---------------- | ----------- | ------------ | -------------- | -------------------------------------------------------- |
| Avant le 20      | 10 déc.     | 1er janv.    | 20 déc.        | passage du 20 déc. au matin                              |
| Après le 20      | 24 déc.     | 1er janv.    | 24 déc.        | passage du 25 déc. (ou du 24 si publié avant le passage) |
| Le 1er du mois   | 1er janv.   | 1er janv.    | 1er janv.      | passage du 1er ou du 2 janv.                             |
| En cours de mois | 9 janv.     | 1er janv.    | 9 janv.        | passage du 9 ou du 10 janv.                              |
| Très en avance   | 25 nov.     | 1er janv.    | 20 déc.        | passage du 20 déc.                                       |

Cette règle est la même que celle de l'encart « À venir » (`fenetreAnnonce`) : l'e-mail et l'encart
apparaissent le même jour. Test : pour tout challenge, `annonceVisible(c, jourAnnonce(c))` est vrai
ou le challenge a déjà commencé.

**Garde de fraîcheur.** L'étape n'envoie que si `jourAnnonce <= aujourdhui <= jourAnnonce + 3 jours`
et `aujourdhui <= finLe`. Passé ce délai (worker arrêté, interrupteur rallumé tard), la décision
passe à `expiree`, une alerte interne part, et rien n'est envoyé. Un envoi tardif en masse serait
une surprise : il redevient un geste humain (fiche A6).

### 3.2 À qui

Un apporteur reçoit l'annonce si **tout** ce qui suit est vrai au moment du passage :

| Condition                                | Lecture                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Contrat en cours                         | `statut = "signe"`, `signeParSocieteAt` non nul, `resilieAt` nul                                  |
| Sous contrat **avant** le jour d'annonce | `signeParSocieteAt` < 0 h (Paris) du `jourAnnonce`                                                |
| Non retiré du réseau                     | absent de `idsRetires()` (`AR/retrait.ts:43`)                                                     |
| Non restreint                            | découle des deux lignes précédentes : le mode restreint n'existe que pour un retiré ou un résilié |
| Fiche non effacée                        | `effaceLe` nul                                                                                    |
| Entreprise active                        | pas de ligne `ApporteurControleRegistre` avec `etat` différent de `active`                        |
| Pas le dossier d'essai                   | SIREN différent de `SIREN_SOCIETE` (même règle que l'avenant, `AR/avenant/console.ts:68-77`)      |

Précisions :

- **Préavis de résiliation en cours** (`ApporteurResiliation` notifiée, `resilieAt` encore nul) : le
  contrat est en cours, l'apporteur **reçoit** l'annonce. Les conditions sont les mêmes pour tous
  (question Q4).
- **Entreprise jamais contrôlée** (aucune ligne de contrôle) : l'apporteur reçoit l'annonce. Le
  contrôle hebdomadaire ne fait aucun appel au registre pendant la vague. Le contrôle strict, hors
  cache, reste celui de la validation de la prime.
- **Signé après le jour d'annonce** : ne reçoit rien, jamais. Il voit l'encart et l'affiche dans son
  espace. C'est aussi ce qui évite le doublon avec l'e-mail de démarrage (§ 3.5).
- `envoyer()` refuse de toute façon un retiré (`"fiche-retiree"`) : c'est une seconde barrière.

### 3.3 Une seule fois : les trois barrières

1. **Base.** Table `challenges_annonces`, clé primaire `(challenge_id, apporteur_id)`. Une ligne
   existe = cet apporteur est traité pour ce challenge, pour toujours.
2. **Journal.** Clé d'envoi `apporteur-challenge-annonce-<challengeId>-<apporteurId>`, vérifiée par
   `dejaEnvoye()` sur `EmailLog` avant tout envoi (le journal n'est jamais purgé ; BullMQ seul ne
   suffit pas au-delà de 7 jours).
3. **Vague fermée.** Quand tous les destinataires sont traités, la décision du challenge passe à
   `envoyee` et `annonce_terminee_at` est posé. L'étape ne relit plus ce challenge.

Ordre, pour chaque apporteur : ligne déjà là → rien. Sinon `dejaEnvoye(clé)` vrai → écrire la ligne
(`issue = "deja_au_journal"`), rien d'autre. Sinon `envoyer()` ; résultat `envoye`, `en-validation`,
`retenu` ou `fiche-retiree` → écrire la ligne avec cette issue ; résultat `indisponible` → **ne rien
écrire**, le passage suivant réessaie avec la même clé. Un arrêt du worker entre l'envoi et
l'écriture est rattrapé par la barrière 2.

### 3.4 Deux conteneurs, forme des tâches, plafond

- **L'émetteur et le lecteur de la tâche d'e-mail sont le même conteneur** (le worker). Il n'y a
  donc aucune fenêtre où un worker ancien lit une tâche qu'il ne connaît pas. Par prudence, la
  charge porte quand même `gabaritRepli: "apporteur-lien-espace"` avec ses trois champs (`prenom`,
  `lien`, `origine: "console"`), comme le fait l'avenant (`AR/avenant/console.ts:290-296`).
- **Le seul contrat entre les deux conteneurs est en base** : la colonne `annonce_decision`, écrite
  par le site à la publication, lue par le worker. D'où l'ordre des PR (§ 8) : la migration et le
  gabarit d'abord, l'étape du worker ensuite, l'écriture par le site en dernier. Les colonnes sont
  toutes nullables ; l'étape tolère une colonne ou une table absente (`tableAbsente`, et code Prisma
  `P2022`) en ne faisant rien.
- **Plafond.** 40 e-mails par heure pour tout le site. L'étape **étale** la vague : l'e-mail de rang
  `i` part avec un délai de `i × 2 minutes` (30 par heure, 10 restent pour le reste). Le délai est
  déclaré (`delayMs`), donc `dueAt` est dans le futur et l'alarme « e-mails bloqués » ne sonne pas.
  Cela demande d'ajouter un champ facultatif `delaiMs` à `EnvoiApporteur` et de le passer à
  `enqueueEmail` (`AR/envois.ts:261-266`).
- **Plafond par passage** : 300 destinataires. Au-delà, alerte interne et suite au passage du
  lendemain (toujours une seule fois par personne ; la garde de fraîcheur de 3 jours laisse 900
  envois). Le réseau est loin de ce nombre aujourd'hui.

### 3.5 Pas de doublon avec l'e-mail de démarrage

L'e-mail `apporteur-dossier-lien` (démarrage) montre le challenge **en cours** à une personne qui
n'a pas encore de contrat. L'annonce va aux personnes **sous contrat avant le jour d'annonce**. Un
même challenge ne peut donc arriver deux fois que si, le même jour, la personne reçoit l'e-mail de
démarrage après la publication, signe, est contresignée, puis que la vague passe. La condition
« sous contrat avant 0 h du jour d'annonce » ferme ce cas. Test dédié (fiche A4).

À corriger au passage (fiche P3) : le bloc de l'e-mail de démarrage ne lit aucun interrupteur et
colle les articles du règlement en un seul paragraphe.

### 3.6 Information, jamais objectif ni relance

- Le texte de l'e-mail n'est **pas modifiable** depuis la console : le gabarit n'entre pas dans
  `GABARITS_TEXTE_MODIFIABLE` et ne lit ni `texteLibre` ni `objetLibre`.
- La règle citée dans l'e-mail est **la phrase de l'encart**, produite par la même fonction
  (`phrasesDeLEncart`). L'e-mail, l'encart et l'affiche ne peuvent pas se contredire sur le montant,
  le seuil, les dates.
- Le gabarit repasse le titre et la règle par `formulesInterdites` avant de rendre. Une formule
  refusée : l'étape n'envoie rien pour ce challenge et alerte en interne.
- Aucun décompte, aucun nom d'autre apporteur, aucune date mise en avant comme une échéance, aucun
  point d'exclamation. Le mot « objectif » n'apparaît pas.
- Verrous par test (fiche A2) : un seul gabarit dont le nom contient « challenge » ; un seul fichier
  qui l'envoie ; aucun gabarit, aucune étape, aucune tâche dont le nom contient `relance` ou `rappel`
  à côté de `challenge` ; l'étape n'a aucune branche qui renvoie à une personne déjà en base.

### 3.7 L'affiche : ne jamais afficher une règle fausse

L'affiche est produite par **une seule fonction pure**, `modeleAffiche(challenge)`, qui rend une
structure de données (pas du HTML). Trois rendus lisent cette structure : l'onglet de l'espace,
la page A4, l'aperçu de la console. Un test de parité compare les textes des trois.

**Zone 1 — les chiffres du formulaire (toujours justes, figés à la publication).**

| Élément de la maquette                     | Source                                             |
| ------------------------------------------ | -------------------------------------------------- |
| En-tête mocha                              | fixe : « Prime exceptionnelle » + nom de la maison |
| Héro terracotta : montant HT très grand    | `primeHtCents`                                     |
| Titre                                      | `titre`                                            |
| Dates                                      | `debutLe`, `finLe`                                 |
| Rangée de N cases                          | `seuil` (illustration fixe, voir plus bas)         |
| Calendrier, étape 1 « Période »            | `debutLe`, `finLe`, `produit`                      |
| Calendrier, étape 2 « Paiement du client » | `paiementJusquAu`                                  |

**Zone 2 — phrases vraies pour tout challenge, parce que le code les applique toujours.** Chacune
est liée, dans le même fichier de test, à l'assertion sur le code qui la rend vraie. Si quelqu'un
change la règle dans le code, le test de la phrase rougit.

| Clé                | Phrase proposée                                                                                                                     | Ce qui la rend vraie                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `rien-attendu`     | « Rien n'est attendu de vous. Aucune inscription. Ne pas obtenir cette prime ne change rien à votre contrat ni à vos commissions. » | aucun module de manquement, résiliation, retrait n'importe les challenges (`challenges-invitation-libre.spec.ts`) |
| `memes-conditions` | « Les conditions sont les mêmes pour tous les apporteurs. »                                                                         | le schéma n'a ni seuil individuel ni liste de personnes (même test)                                               |
| `payees-en-entier` | « Seules comptent les Journées IA facturées dans la période et payées en entier par le client. »                                    | `journeeCompte` (`AR/challenge-regles.ts:375-388`)                                                                |
| `complement`       | « La prime est un complément de commission : autofacture, TVA selon votre régime. »                                                 | la prime validée est une `CommissionApporteur` (`prime-validee-entre-dans-l-autofacture-et-le-releve.spec.ts`)    |
| `non-cumul`        | « Cette prime ne se cumule pas avec une autre prime de challenge sur la même période. »                                             | publication refusée en cas de chevauchement (`AR/challenge-donnees.ts:396-409`)                                   |
| `verification`     | étape 3 du calendrier : « Après la période, Axion-IA vérifie puis établit l'autofacture. »                                          | le constat n'a lieu qu'après `finLe` ; validation par le rôle le plus élevé                                       |
| `fait-foi`         | pied : « Seul le règlement fait foi. »                                                                                              | fixe                                                                                                              |

**Zone 3 — cartes « propres à ce challenge ».** Liste **fermée** dans le code, avec paramètres.
L'administrateur coche les cartes dans le formulaire ; elles sont figées à la publication. Aucun
champ de texte libre.

| Clé           | Texte (avec ses paramètres)                                                                                                                                                                                | Le règlement doit contenir |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `virement`    | étape 4 du calendrier : « Virement sous `N` jours après `repère` » ; `repère` dans une liste fermée : « le paiement en entier de la Journée qui atteint le seuil », « la vérification », « l'autofacture » | `N jours`                  |
| `registre`    | « Aucune prime si votre entreprise n'est pas active au registre public au moment de la vérification. »                                                                                                     | `registre`                 |
| `fin-contrat` | « La prime reste due si votre contrat était en cours le jour où le seuil a été atteint. »                                                                                                                  | `contrat` et `en cours`    |
| `reprise`     | « Si une Journée est remboursée après le versement et que le nombre retombe sous le seuil, la prime est reprise (article 4.5 du contrat). »                                                                | `repris`                   |
| `une-fois`    | « Une seule prime par apporteur. »                                                                                                                                                                         | `une seule`                |

Garde-fous de la zone 3 :

1. **Contrôle automatique à la publication** : chaque carte cochée déclare un motif à retrouver dans
   le règlement. Motif absent → publication refusée, avec le nom de la carte. C'est un filet, pas
   une preuve : il attrape l'oubli, pas la nuance.
2. **Case de publication** ajoutée : « Chaque carte de l'affiche correspond à un article du
   règlement. » L'aperçu de l'affiche est affiché juste au-dessus des cases.
3. **Figé avec la règle** : les cartes entrent dans l'empreinte de la règle. Pour ne pas changer
   l'empreinte des challenges déjà publiés, la clé `affiche` n'est ajoutée à la forme canonique que
   si elle n'est pas vide (test : l'empreinte d'un challenge sans cartes est identique à celle
   d'aujourd'hui).
4. **Sans carte cochée, la zone 3 n'existe pas.** L'étape 4 du calendrier devient « Virement après
   l'autofacture », sans délai. Une affiche sans zone 3 reste complète et vraie.
5. **Quatre cartes « Bon à savoir » au plus** sont affichées, dans l'ordre : cartes de la zone 3
   cochées, puis phrases de la zone 2 (`payees-en-entier`, `complement`, `non-cumul`,
   `memes-conditions`) pour compléter jusqu'à quatre.

**Le challenge de décembre 2026** est déjà publié et figé : il n'a aucune carte de zone 3. Son
affiche montre donc les zones 1 et 2, exactes, et un calendrier sans délai de virement. Pour lui
ajouter ses cartes (dont « virement sous 30 jours »), la fiche B6 prévoit un geste unique du rôle le
plus élevé, soumis au même contrôle contre le règlement (question Q3).

**La rangée de cases.** N cases identiques, vides, dessinées en CSS, masquées aux lecteurs d'écran
(`aria-hidden`), avec un texte lisible à côté : « Seuil : dix Journées IA ». Elles ne se remplissent
jamais. Le composant ne reçoit **aucune** donnée d'apporteur : son type d'entrée est le modèle de
l'affiche, rien d'autre. Tests : le rendu est identique pour deux apporteurs ; aucune case n'a de
classe ou d'attribut d'état ; pas de `<progress>`, pas de `role="progressbar"`, pas de « N sur M ».
Au-delà de 31, la rangée n'est pas dessinée (le seuil reste écrit en toutes lettres ou en chiffres).

**Vocabulaire de l'étape 2.** La maquette dit « dernier jour de paiement client ». Les tests de
l'espace interdisent « dernier jour » dans l'annonce (`ESP/challenge/annonce-challenge.spec.tsx:91`)
parce que la formule ressemble à une échéance posée à l'apporteur. Proposition : « Paiement du
client reçu en entier au plus tard le 31 mars 2027 ». Le sujet de la phrase est le client, pas
l'apporteur (question Q5).

### 3.8 Poids de l'espace : rien n'est relevé

| Limite                       | Valeur                   | Effet du plan                                                                                                                                                                                                                          |
| ---------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Somme des pages `/apporteur` | 51 KB (50,05 mesurés)    | **inchangée**. Aucune nouvelle `page.tsx`. L'affiche est un composant serveur ajouté à une page existante : aucun octet de JavaScript de page.                                                                                         |
| Plafond par page             | 137,7 Ko (132,7 mesurés) | **inchangé**. Aucune ligne ajoutée à `plafonds-poids-apporteur.json`.                                                                                                                                                                  |
| Page A4 de l'espace          | —                        | `route.ts` (HTML autonome) : hors des deux compartiments, comme la charte.                                                                                                                                                             |
| Console                      | 639 KB                   | l'aperçu est un composant serveur dans une page existante ; la page A4 de la console est un `route.ts`. Mesurer en CI ; si le compartiment de la console dépasse, c'est une décision à part, jamais un relèvement fait « au passage ». |

Interdits dans ce chantier : `"use client"`, `useState`, `useEffect`, `window.print`, toute
bibliothèque. Le bouton « Imprimer » n'existe pas : un lien ouvre la page A4, qui dit en haut
(masqué à l'impression) « Pour l'imprimer ou l'enregistrer en PDF : menu Imprimer de votre
navigateur ». Si la CI mesure un dépassement malgré tout : **arrêt et question au dirigeant**, pas
de relèvement.

---

## 4. Modèle de données (une migration, additive)

Dossier : `prisma/migrations/<horodatage>_apporteurs_challenges_annonce_affiche/` avec
`migration.sql` et `rollback.sql` (sans `DROP` : renommage en `_archive`, comme les deux migrations
de challenges existantes).

**Colonnes ajoutées à `challenges_apporteur`** (toutes nullables, aucune valeur par défaut) :

| Colonne               | Type                    | Sens                                                                          |
| --------------------- | ----------------------- | ----------------------------------------------------------------------------- |
| `annonce_decision`    | `VARCHAR(20)` + `CHECK` | vide = **jamais d'annonce** ; `a_envoyer` ; `envoyee` ; `expiree` ; `annulee` |
| `annonce_decidee_par` | `VARCHAR(64)`           | identifiant de l'administrateur (publication ou geste A6)                     |
| `annonce_decidee_at`  | `TIMESTAMPTZ(3)`        | instant de la décision : celui de la publication, ou celui du geste A6        |
| `annonce_terminee_at` | `TIMESTAMPTZ(3)`        | fin de la vague                                                               |
| `affiche`             | `JSONB`                 | cartes de la zone 3 : `{ cartes: [{ cle, params }] }` ; vide = aucune carte   |

La migration **n'écrit aucune ligne**. Tout challenge existant garde `annonce_decision` vide.

**Table `challenges_annonces`** (modèle `ChallengeAnnonce`, sans clé étrangère, comme
`ChallengePrime`) :

| Colonne        | Type                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------- |
| `challenge_id` | `UUID`                                                                                            |
| `apporteur_id` | `UUID`                                                                                            |
| `issue`        | `VARCHAR(20)` + `CHECK` : `envoye`, `en_validation`, `retenu`, `fiche_retiree`, `deja_au_journal` |
| `cree_at`      | `TIMESTAMPTZ(3)` défaut `now()`                                                                   |

Clé primaire `(challenge_id, apporteur_id)`. Commentaire du modèle : `/// rgpd: dossier-client`.
La table porte un identifiant d'apporteur : l'inscrire dans l'export et l'effacement RGPD, comme
`ChallengePrime` (`src/lib/rgpd-reseau-apporteur.ts`, `src/lib/rgpd-erase.ts`).

Le verrou de schéma existant reste vrai : le modèle `ChallengeApporteur` ne reçoit aucun champ
`apporteurId` (`challenges-invitation-libre.spec.ts:43-48`).

---

## 5. Texte de l'e-mail, à faire relire mot pour mot

Gabarit `apporteur-challenge-annonce`, famille B, signature habituelle du gabarit (posée par le
châssis pour tout e-mail `apporteur-*` : ne pas écrire de signature dans le corps).

- **Objet** (34 caractères, limite 45, sans point d'exclamation) :
  « Annonce d'une prime exceptionnelle »
- **Pré-en-tête** : « La règle et le règlement sont dans votre espace. »
- **Titre** : le titre du challenge, par exemple « Prime exceptionnelle de janvier 2027 ».

Corps (exemple avec un challenge de janvier ; les passages entre crochets viennent du challenge) :

> Bonjour [Prénom],
>
> Axion-IA annonce une prime exceptionnelle : [Prime exceptionnelle de janvier 2027].
>
> [Une prime de 2 000 € HT est versée à tout apporteur pour qui au moins dix Journées IA ont été
>
> > facturées entre le 1er et le 31 janvier 2027 et payées en entier, paiement reçu au plus tard le
> > 31 mars 2027, à des entreprises qui lui sont attribuées selon son contrat. Cette prime ne se
> > cumule pas avec une autre prime de challenge sur la même période.]
>
> Rien n'est attendu de vous : ne pas l'obtenir ne change rien à votre contrat ni à vos
> commissions. Aucune inscription n'est demandée.
>
> Le règlement complet est dans votre espace, à l'onglet « Challenge ». Seul le règlement fait foi.
>
> Ce message est le seul que vous recevrez au sujet de cette prime. Il n'y aura ni rappel ni
> relance.
>
> **[Bouton] Lire le règlement dans mon espace**

Notes pour la relecture :

- Le deuxième paragraphe est **la phrase de l'encart**, mot pour mot. La changer ici, c'est la
  changer dans l'espace (fonction `phrasesDeLEncart`).
- « Axion-IA » s'écrit avec le trait d'union (un test du châssis refuse « Axion IA »).
- Aucun délai n'est écrit dans l'e-mail (« sous 30 jours » est refusé par la règle `delaiEnDur` du
  châssis, et le délai dépend du challenge).
- Le montant vient de la charge de l'e-mail. Le gabarit est ajouté à la liste des gabarits qui ont
  le droit d'afficher un montant (`HORS_PROSPECTS`).
- Sous le bouton, le châssis ajoute seul « Ce lien vous est personnel : ne le transférez pas. » et,
  en bas de carte, le bouton « Ouvrir mon espace d'apporteur ».
- Version anglaise : les e-mails aux apporteurs partent en `fr`. Le gabarit rend le même texte
  français pour les deux langues, comme `apporteur-photo.tsx`.

Texte de repli (worker qui ne connaîtrait pas le gabarit ; cas théorique, § 3.4) : l'e-mail
existant « Le lien de votre espace d'apporteur », sans mention de la prime.

---

## 6. Fiches d'exécution

Règles communes à toutes les fiches :

- Lire `AGENTS.md` d'abord. PR ouverte **en brouillon**, passée « prête » une seule fois.
- **Tests d'abord** : écrire les tests listés, les voir rouges, puis coder.
- Aucun nom de personne, aucune adresse, aucun lien personnel dans un journal, une alerte ou un test.
- Aucune fiche ne relève une limite de poids de l'espace.
- Une fiche = une PR, sauf mention contraire. Ne pas fusionner soi-même : prévenir la session qui
  tient la file.

### Lot P — préalables (défauts existants qui bloquent la fonction)

#### P1 — Le règlement d'un challenge annoncé est lisible

**Pourquoi.** L'encart « À venir » et le futur e-mail mènent au règlement avant le premier jour.
Aujourd'hui : page introuvable.

**Fichiers.** `AR/challenge-regles.ts` (`reglementVisible`), `AR/challenge-donnees.ts`
(`lireReglementChallenge`, lignes 205-240), tests `AR/__tests__/challenge-annonce-donnees.spec.ts`,
`ESP/challenge/l-espace-ne-montre-que-la-regle.spec.tsx`.

**Tests d'abord.**

1. Challenge publié, premier jour le 1er janvier, lu le 20 décembre : le règlement est rendu.
2. Le même, lu le 19 décembre : introuvable.
3. Brouillon : introuvable à toute date. Archivé avant son début : introuvable.
4. `listerReglementsPasses` ne change pas (un challenge à venir n'est pas « passé »).

**Code.** Un règlement est lisible si le challenge est publié ou archivé après son début, **et** si
`debutLe <= aujourdhui` **ou** `annonceVisible(c, aujourdhui)`. Retirer le filtre `debutLe` de la
requête et l'appliquer en mémoire avec la fonction pure.

**Fait quand.** Depuis l'encart « À venir », le lien ouvre le règlement.

#### P2 — Pas de publication sans date limite de paiement

**Pourquoi.** Sans `paiementJusquAu`, le constat ne crée aucune prime (`AR/challenge-constat.ts:269-287`),
et l'étape 2 du calendrier de l'affiche n'a pas de date.

**Fichiers.** `AR/challenge-donnees.ts` (`publierChallenge`), `AR/challenge-messages.ts` (code
`sans_date_limite`), `ADM/challenges/[id]/page.tsx`, tests
`AR/__tests__/challenges-console-messages-par-code.spec.tsx` et le test de publication existant.

**Tests d'abord.** Publier un brouillon sans date limite → refus `sans_date_limite`. Avec date →
publié. Un brouillon peut toujours être **enregistré** sans date.

**Code.** Refus dans la transaction de publication. Message : « Indiquez la date limite de paiement
du client avant de publier. » Ne rien changer aux challenges déjà publiés.

#### P3 — Bloc « Le challenge du mois » de l'e-mail de démarrage

**Fichiers.** `AR/challenge-donnees.ts` (`lireChallengeDuMois`), `T/apporteur-demarrage.tsx:914-921`,
`AR/__tests__/challenge-du-mois-email.spec.ts`.

**Tests d'abord.** Interrupteur de l'espace éteint → pas de bloc. Règlement de trois lignes → trois
lignes dans le HTML rendu (style `whiteSpace: "pre-line"`, déjà utilisé lignes 607 et 615).

**Attention.** `lireChallengeDuMois` est appelé par le site (`AR/verification.ts`,
`src/features/admin-rendezvous/apercu-contrat-apporteur.ts`) : l'interrupteur de l'espace est une
variable du site, la lecture est donc juste.

### Lot A — l'e-mail d'annonce

#### A1 — Migration, modèle, règles pures (PR 1)

**Fichiers à créer.** `prisma/migrations/<horodatage>_apporteurs_challenges_annonce_affiche/migration.sql`
et `rollback.sql` ; `AR/__tests__/migration-challenges-annonce.spec.ts` (copier la forme de
`migration-challenges-primes.spec.ts`).

**Fichiers à modifier.** `prisma/schema.prisma` (modèle `ChallengeApporteur` : 5 colonnes ; nouveau
modèle `ChallengeAnnonce`) ; `AR/challenge-regles.ts` (`jourAnnonce`, `annonceDansSaFenetre`) ;
`src/lib/rgpd-reseau-apporteur.ts` et `src/lib/rgpd-erase.ts` (nouvelle table).

**Tests d'abord.**

1. Migration : seulement `ADD COLUMN` et `CREATE TABLE` ; aucune instruction `UPDATE`, `INSERT`,
   `DROP`, `NOT NULL` sans défaut ; `rollback.sql` sans `DROP`.
2. `jourAnnonce` : les cinq lignes du tableau du § 3.1, plus janvier (mois précédent = décembre de
   l'année d'avant), plus une publication à 23 h 30 de Paris (le jour de Paris, pas le jour UTC).
3. `annonceDansSaFenetre(c, aujourdhui)` : faux avant `jourAnnonce`, vrai le jour même et les trois
   jours suivants, faux ensuite, faux après `finLe`.
4. Verrou de schéma inchangé (pas d'`apporteurId` dans `ChallengeApporteur`).
5. RGPD : l'export d'un apporteur cite ses lignes `challenges_annonces` ; l'effacement les traite
   comme celles de `ChallengePrime`.

**Fait quand.** `pnpm prisma:generate` et la vérification de types passent ; aucun comportement ne
change.

#### A2 — Le gabarit et ses inscriptions ; verrous réécrits (PR 1, même PR)

**Fichiers à créer.** `T/apporteur-challenge-annonce.tsx` ; `T/__tests__/apporteur-challenge-annonce.spec.tsx`.

**Fichiers à modifier** (les douze inscriptions) :

| #   | Fichier                                              | Quoi                                                                                                                                                                                                                                                                                                                 |
| --- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `T/index.tsx`                                        | import + entrée de `TEMPLATES`                                                                                                                                                                                                                                                                                       |
| 2   | `src/server/queue/types.ts`                          | `EmailJobName`                                                                                                                                                                                                                                                                                                       |
| 3   | `src/server/email/apercu/catalogue.ts`               | fiche : catégorie apporteurs, `quand` : « Une fois, au passage du matin, le jour d'annonce d'un challenge publié », `source` : `src/features/apporteurs-reseau/etape-annonce-challenge.ts` (tant que A3 n'est pas fusionnée : `source: null` et ajout à la liste des dormants du `catalogue.spec.ts`, retirés en A3) |
| 4   | `src/server/email/apercu/payloads-exemple.ts`        | charge d'exemple (un challenge fictif de janvier 2027)                                                                                                                                                                                                                                                               |
| 5   | `src/server/email/apercu/payloads-exemple.spec.ts`   | compteur de fichiers 104 → 105                                                                                                                                                                                                                                                                                       |
| 6   | `src/server/email/outbox-policy.ts`                  | `LIBELLE_TEMPLATE_EMAIL` : « Annonce d'une prime exceptionnelle »                                                                                                                                                                                                                                                    |
| 7   | `T/__tests__/cliquets/g7.ts`                         | groupe G7, **aucune** ligne de dette                                                                                                                                                                                                                                                                                 |
| 8   | `AR/envois.ts`                                       | `GabaritApporteur`, `GABARITS_APPORTEUR`, `GABARITS_VERS_L_APPORTEUR` ; champ facultatif `delaiMs` de `EnvoiApporteur`, passé en `delayMs` à `enqueueEmail`                                                                                                                                                          |
| 9   | `AR/libelle-gabarit.ts`                              | `LIBELLES_CONNUS` + préfixe `apporteur-challenge-annonce-` dans `PREFIXES_JOB_AUTOMATIQUE`                                                                                                                                                                                                                           |
| 10  | `T/__tests__/e-mails-prospects-sans-montant.spec.ts` | `HORS_PROSPECTS`                                                                                                                                                                                                                                                                                                     |
| 11  | `AR/__tests__/challenges-invitation-libre.spec.ts`   | verrous réécrits, voir plus bas                                                                                                                                                                                                                                                                                      |
| 12  | `T/__tests__/champs-vides/g7.ts`                     | rien à ajouter : vérifier que la liste reste vide pour ce gabarit                                                                                                                                                                                                                                                    |

**Ne pas** l'inscrire dans : `GABARITS_ARGENT` (`AR/retrait.ts`), `GABARITS_TEXTE_MODIFIABLE`,
`GABARITS_SANS_LIEN_ESPACE`.

**Charge du gabarit** : `{ prenom?, titre, regle, rassurance, lienEspace? (posé par envoyer()),
gabaritRepli, lien, origine }`. Le bouton vise `` `${lienEspace}/challenge` `` ; sans `lienEspace`,
pas de bouton. Aucun identifiant technique visible hors d'un `href`.

**Tests d'abord** (`apporteur-challenge-annonce.spec.tsx`) :

1. Le rendu contient, mot pour mot, les phrases du § 5 et `regle` reçue dans la charge.
2. Le rendu ne contient aucune formule de `formulesInterdites`, ni « objectif », ni « classement »,
   ni « dernier », ni `%`, ni « N sur M », ni point d'exclamation.
3. Titre ou règle contenant une formule interdite → le gabarit rend la version sans règle (salut,
   phrase « Le règlement est dans votre espace », bouton). L'étape, elle, n'enverra pas (A3).
4. Charge vide `{}` : pas de « undefined », pas de « Bonjour , », pas d'exception.
5. Salutation par `salutation({ prenom }, locale)` (jamais `Bonjour ${…}`).
6. Le gabarit de repli `apporteur-lien-espace` rend sans champ vide avec la charge de l'annonce.
7. `objetLibre` et `texteLibre` dans la charge sont **ignorés**.

**Verrous réécrits** (`challenges-invitation-libre.spec.ts`), avec en tête du fichier la phrase :
« Le message d'annonce unique est autorisé depuis le 05/12/2026 ; rien d'autre ne l'est. »

- Test des modules sans challenge : pour `envois.ts`, retirer du texte lu les seules occurrences de
  la chaîne exacte `"apporteur-challenge-annonce"` puis exiger `not.toMatch(/challenge/i)`. Pour
  `passage-quotidien.ts`, retirer les seules lignes exactes de l'import de
  `./etape-annonce-challenge` et de l'entrée `"annonce-challenge"` de la liste d'étapes (A3), puis
  même exigence. Les autres fichiers gardent le verrou tel quel.
- Nouveau test : dans `EMAIL_TEMPLATE_NAMES`, **un seul** nom contient « challenge ».
- Nouveau test : dans `src/`, hors tests et hors les fichiers d'inscription du tableau ci-dessus,
  **un seul** fichier contient la chaîne `"apporteur-challenge-annonce"` :
  `AR/etape-annonce-challenge.ts`.
- Nouveau test : aucun nom de gabarit, d'étape (`NomEtape`) ni de type de tâche ne contient à la
  fois « challenge » et « relance », « rappel » ou « reminder ».
- Le test « aucun envoi depuis `challenge-*.ts` et `actions-challenges-*.ts` » reste **inchangé**.

#### A3 — L'étape du worker (PR 2, après l'atterrissage de la PR 1)

**Fichiers à créer.** `AR/etape-annonce-challenge.ts` (aucun `server-only` : atteint par le worker) ;
`AR/interrupteur-challenges-annonce.ts` ; `AR/__tests__/etape-annonce-challenge.spec.ts`.

**Fichiers à modifier.** `AR/passage-quotidien.ts` (`NomEtape`, une entrée
`["annonce-challenge", …]` placée **après** `"a-verifier-en-retard"` et avant `"bascule-regle-rendez-vous"` ;
elle ne dépend d'aucune autre étape) ; `src/env.ts` ; `catalogue.ts` (source réelle).

**Déroulé de l'étape** `etapeAnnonceChallenge(maintenant)` :

1. Interrupteur `APPORTEUR_CHALLENGES_ANNONCE_ENABLED` différent de `"true"` → retour.
2. Lire les challenges `statut = "publie"` et `annonce_decision = "a_envoyer"`. Table ou colonne
   absente → retour silencieux.
3. Pour chacun : hors fenêtre et trop tôt → rien. Hors fenêtre et trop tard, ou période finie →
   `annonce_decision = "expiree"` + alerte interne `challenge_annonce_expiree`. Titre ou règle
   refusés par `formulesInterdites` → alerte interne `challenge_annonce_texte_refuse`, rien d'autre.
4. Lister les destinataires (§ 3.2), triés par `id`. Retirer ceux qui ont déjà une ligne.
5. Pour les 300 premiers, rang `i` : barrières du § 3.3, puis `envoyer({ gabarit, destinataire,
entityType: "ApporteurReseau", entityId, jobId, delaiMs: i * 120_000, payload })`.
6. S'il ne reste personne à traiter et qu'aucun envoi n'a rendu `indisponible` :
   `annonce_decision = "envoyee"`, `annonce_terminee_at = maintenant`, par une écriture
   conditionnelle (`where: { id, annonce_decision: "a_envoyer" }`).
7. Journal : identifiant du challenge et compteurs par issue. Jamais d'adresse ni de prénom.

**Tests d'abord.**

1. Interrupteur éteint : aucun appel à la base.
2. `annonce_decision` vide (le cas du challenge de décembre) : **aucun envoi**, interrupteur allumé
   ou non, quelle que soit la date. Ce test porte le nom « rien ne part rétroactivement ».
3. Les cinq cas de date du § 3.1 : rien la veille, envoi le jour dit.
4. Destinataires : un test par ligne du tableau du § 3.2 (non signé, non contresigné, résilié,
   retiré, effacé, registre `fermee`, registre `introuvable`, dossier d'essai, contresigné le jour
   d'annonce → exclus ; préavis en cours, registre jamais contrôlé → inclus).
5. Second passage le même jour, puis le lendemain : zéro envoi.
6. Ligne absente mais journal déjà porteur de la clé : ligne écrite `deja_au_journal`, zéro envoi.
7. `envoyer` rend `indisponible` pour une personne : pas de ligne pour elle, décision toujours
   `a_envoyer` ; passage suivant : elle seule est reprise.
8. Délais : les rangs 0, 1, 2 portent 0, 120 000, 240 000 ms.
9. 301 destinataires : 300 envois, une alerte, le dernier au passage suivant.
10. Fenêtre dépassée de 4 jours : `expiree`, alerte, zéro envoi.
11. Challenge archivé entre la publication et le passage : zéro envoi.
12. La charge porte `regle` égale à `phrasesDeLEncart(c).principale` (égalité stricte).
13. Lecture de code : `etape-annonce-challenge.ts` ne contient aucun `update` ni `delete` sur
    `challengeAnnonce`, et un seul appel à `envoyer(`.
14. Module atteint par le worker : aucun import de `server-only`
    (`tests/unit/ci/aucun-module-du-worker-nimporte-server-only.spec.ts` doit rester vert).

**Fait quand.** Avec l'interrupteur éteint (état par défaut), le passage se comporte comme avant.

#### A4 — Interrupteur posable et documenté (PR 2)

**Fichiers.** `.github/workflows/coolify-drapeau.yml` (ajouter
`APPORTEUR_CHALLENGES_ANNONCE_ENABLED` à la liste fermée ; cible **les deux** : le site le lit à la
publication, le worker à l'envoi) ; `docs/runbooks/allumer-le-reseau-d-apporteurs.md` ;
`AR/__tests__/interrupteurs-de-l-espace.spec.ts` (mêmes cas : absent, `"TRUE"`, `"1"`, espaces →
éteint) ; un test dans `tests/unit/ci/` qui exige la présence de la clé dans la liste du workflow.

**Dans la même fiche** (défaut existant) : ajouter aussi `APPORTEUR_CHALLENGES_PRIMES_ENABLED` à la
liste du workflow (cible : les deux) et au runbook. Elle n'est posable par aucun moyen versionné
aujourd'hui.

**Runbook, à écrire tel quel.** « N'allumer l'annonce que si `APPORTEUR_CHALLENGES_ESPACE_ENABLED`
est allumé : l'e-mail mène à l'onglet Challenge. Allumer sur le worker **et** sur le site. Éteindre
l'un des deux suffit à tout arrêter : plus aucune publication ne décide d'une annonce, plus aucun
envoi ne part. »

#### A5 — La publication décide de l'annonce (PR 3, après l'atterrissage de la PR 2)

**Fichiers.** `AR/challenge-donnees.ts` (`publierChallenge` : nouveau paramètre `annoncer: boolean`) ;
`AR/actions-challenges-console.ts` (`publierChallengeAction`) ; `ADM/challenges/[id]/page.tsx` ;
`AR/challenge-messages.ts` ; test `ADM/challenges/__tests__/fiche-challenge-lot8.spec.tsx` et un
nouveau `AR/__tests__/publication-decide-de-l-annonce.spec.ts`.

**Comportement.**

- Interrupteurs « annonce » **et** « espace » allumés sur le site : la carte « Publier » affiche le
  bloc « Annonce par e-mail » : la date d'envoi calculée (`jourAnnonce`), le nombre de destinataires
  à cet instant (un nombre, sans liste), un lien « Voir l'e-mail » vers l'aperçu du catalogue, et
  une case de plus : « Je sais qu'un e-mail d'annonce partira aux apporteurs sous contrat le
  [date], une seule fois. » La case est revérifiée par l'action ; à la publication,
  `annonce_decision = "a_envoyer"`, `annonce_decidee_par` et `annonce_decidee_at` sont écrits **dans la même transaction**.
- L'un des deux éteint : pas de bloc, pas de case, `annonce_decision` reste vide. Texte affiché :
  « Aucun e-mail d'annonce ne partira pour ce challenge. »
- Fiche d'un challenge publié : ligne d'état en lecture seule (« Annonce prévue le… », « Annonce
  envoyée le… à N apporteurs », « Aucune annonce », « Annonce expirée »).
- **Archiver** un challenge dont l'annonce est `a_envoyer` : la décision passe à `annulee` dans la
  même écriture.

**Attention au verrou.** `actions-challenges-console.ts` et `challenge-donnees.ts` ne doivent
toujours contenir ni `enqueueEmail` ni import de `./envois` : le site **décide**, le worker
**envoie**. Le nombre de destinataires est lu par une fonction de `AR/etape-annonce-challenge.ts`
(`compterDestinataires`), jamais recopiée.

**Tests d'abord.** Publication avec la case → `a_envoyer`. Sans la case → refus `cases`, rien
d'écrit. Interrupteur éteint → publié, décision vide. Archivage → `annulee`. Le journal d'audit
(`activityLog`) trace `challenge_apporteur.annonce_decidee`.

#### A6 — Annoncer un challenge publié avant la fonction (PR 3 ou PR à part ; **seulement si Q2 = oui**)

**Fichiers.** `AR/actions-annonce-console.ts` (nouveau ; nom hors du motif `actions-challenges-*`
pour garder le verrou lisible, et sans aucun envoi lui non plus) ; `ADM/challenges/[id]/page.tsx`
(« Zone sensible ») ; `src/server/auth/habilitations.ts` (acte `decider_annonce`, rôle le plus élevé
seul, comme `valider_prime`).

**Comportement.** Bouton visible seulement si : challenge `publie`, `annonce_decision` vide,
`aujourdhui <= finLe`, interrupteurs allumés, rôle le plus élevé. Il faut cocher « Je décide
d'envoyer maintenant l'annonce de ce challenge à N apporteurs. Elle ne partira qu'une fois. » Le
geste écrit `a_envoyer` ; l'envoi a lieu au passage suivant. Le jour d'annonce est
alors le jour du geste, puisque `annonce_decidee_at` est l'instant du geste (§ 3.1).

**Tests d'abord.** Rôle inférieur → refus. Décision déjà posée → refus. Challenge terminé → refus.
Double clic → une seule écriture.

### Lot B — l'affiche

#### B1 — Le modèle pur et le catalogue des cartes (PR 4)

**Fichiers à créer.** `AR/challenge-affiche.ts` (pur : ni base, ni horloge, ni envoi) ;
`AR/__tests__/challenge-affiche.spec.ts` ; `AR/__tests__/challenge-affiche-phrases-vraies.spec.ts`.

**Contenu.**

- `CARTES_PROPRES` : la liste fermée de la zone 3 (§ 3.7), chaque entrée : `cle`, `texte(params)`,
  `validerParams`, `motifReglement: RegExp`.
- `PHRASES_TOUJOURS_VRAIES` : la zone 2.
- `validerAffiche(brut, reglement)` : clés connues seulement, paramètres valides, motif présent dans
  le règlement ; sinon liste d'erreurs en clair.
- `modeleAffiche(c)` → `{ entete, hero: { montant, titre, periode }, seuil: { nombre, texte,
dessiner }, etapes: [4], cartes: [≤ 4], rassurance, pied }`. Entrée : la règle publiée **et rien
  d'autre** (type sans aucun champ d'apporteur).

**Tests d'abord.**

1. Challenge de décembre 2026 tel que publié (10 Journées, 2 000 € HT, 1er-31 décembre, sans
   cartes) : le modèle attendu est écrit en entier dans le test. Aucun « 30 jours ».
2. Challenge fictif différent (seuil 3, 500 € HT, du 15 février au 15 mars, délai 45 jours) : aucune
   chaîne du modèle ne contient « dix », « 2 000 », « décembre », « 30 jours ». **C'est le test qui
   répond à la demande du dirigeant** : rien de décembre ne fuit dans un autre challenge.
3. Seuil 1 : singulier partout. Seuil 40 : `dessiner = false`.
4. Carte inconnue, paramètre hors liste, motif absent du règlement → refus, avec le nom de la carte.
5. Tous les textes du modèle passent `formulesInterdites` et le motif `INTERDITS_ESPACE` de
   `ESP/l-espace-ne-compare-jamais.spec.ts` (attention : ce motif refuse « 1er » ; le mot n'est
   contrôlé que dans les fichiers que ce test lit, mais écrire les dates de l'affiche avec
   `periodeEnLettres`, déjà admise par les tests de l'encart).
6. `challenge-affiche-phrases-vraies.spec.ts` : pour chaque phrase de la zone 2, une assertion sur
   le code qui la fonde (exemple : `journeeCompte` rend faux pour une Journée non payée → la phrase
   `payees-en-entier` est vraie). Une phrase sans assertion fait échouer le test.
7. Le fichier respecte les verrous des fichiers `challenge-*` (pas de `rang`, `participant`,
   `classement`, `export`).

#### B2 — Formulaire, enregistrement, empreinte (PR 4)

**Fichiers.** `src/components/admin/apporteurs/challenges/FormulaireChallenge.tsx` (cases à cocher
des cartes ; pour `virement` : un nombre et une liste) ; `AR/challenge-regles.ts` (`SaisieChallenge`
reçoit `affiche`, `validerSaisie` appelle `validerAffiche`, `empreinteChallenge`) ;
`AR/challenge-donnees.ts` (`donnees`, `versConsole`, `publierChallenge`) ; `ADM/challenges/[id]/page.tsx`
(case de publication « Chaque carte de l'affiche correspond à un article du règlement. », affichée
seulement s'il y a des cartes).

**Tests d'abord.**

1. Empreinte d'un challenge **sans** cartes : identique, caractère pour caractère, à celle calculée
   par le code actuel (valeur attendue écrite en dur à partir du code actuel avant modification).
2. Empreinte avec cartes : change si une carte ou un paramètre change.
3. Modifier les cartes d'un challenge publié : refus `pas_brouillon`.
4. Publication avec cartes sans la case → refus `cases`.
5. Publication : `validerAffiche` est rejouée dans la transaction (le règlement a pu changer depuis
   l'enregistrement).

**Poids.** Le formulaire est un composant client de la **console** : vérifier le compartiment de la
console en CI. Les cases à cocher sont du HTML simple, sans état React nouveau.

#### B3 — Le composant et l'onglet Challenge de l'espace (PR 5)

**Fichiers à créer.** `ESP/_vues/AfficheChallenge.tsx` (composant serveur, synchrone, entrée : le
modèle de B1) ; `ESP/_vues/__tests__/affiche-challenge.spec.tsx`.

**Fichiers à modifier.** `ESP/_vues/VueChallenge.tsx` ; `ESP/challenge/page.tsx` (lit aussi
`lireAnnoncePourEspace`) ; `ESP/challenge/EncartChallenge.tsx` (ajouter `lireAffichePourEspace` :
même tolérance, `null` si éteint ou illisible) ; `AR/challenge-donnees.ts` (`VueEncartChallenge`
reçoit `affiche`) ; `ESP/challenge/page.spec.tsx` ;
`src/components/admin/apporteurs/espace/OngletConsole.tsx`.

**Écran, mobile d'abord (une colonne à 360 px ; deux colonnes de cartes à partir de 900 px).**

1. Bandeau mocha (`bg-mocha text-mocha-fg`), petit texte.
2. Héro terracotta (`bg-terracotta text-white`) : montant en `font-serif`, très grand
   (`clamp(56px, 18vw, 120px)`), « HT » à côté, titre, période. Seule la graisse 500 de la police
   à empattements est chargée dans l'espace : ne pas en demander une autre.
3. Rangée de cases + phrase du seuil.
4. Calendrier : liste ordonnée `<ol>` de quatre étapes.
5. « Bon à savoir » : quatre cartes au plus.
6. Encadré « Rien n'est attendu de vous ».
7. Pied « Seul le règlement fait foi » + liens « Lire le règlement » et « Version à imprimer (A4) ».

L'onglet montre l'affiche du challenge **en cours**, puis, dès le 20, celle du challenge **à venir**
sous l'intertitre « À venir ». Aucun des deux : « Aucun challenge en cours. » L'accueil garde
l'encart texte actuel, **sans changement** (les tests de l'accueil et de l'encart restent tels
quels).

**Contraintes de test existantes à respecter.** Un seul `<h1>` sur la page (le titre de l'affiche
est un `<h2>`). Aucun `%` dans le texte visible (dans un `style`, oui). Pas de « dernier jour ». Pas
de couleur en hexadécimal dans le fichier : jetons seulement (`pnpm anti-hex:check`). Contrastes :
`pnpm contrast:check` (le terracotta est calibré comme fond sous texte ivoire ou blanc ; ne pas
l'utiliser en texte sur mocha).

**Tests d'abord.**

1. Rendu identique pour deux apporteurs différents (égalité de chaînes).
2. Aucun `<progress>`, aucun `role="progressbar"`, aucun « N sur M », aucun `%` visible.
3. Les cases : exactement `seuil` éléments, tous avec la même liste de classes, parent
   `aria-hidden="true"`, phrase du seuil présente hors du parent.
4. Tout texte du modèle est dans le HTML ; aucun texte visible n'est hors du modèle (hors libellés
   des deux liens).
5. Mode console : aucun `href` vers l'espace, aucun jeton (`LienInerte`), comme l'exige
   `vues-console-accueil-entreprises.spec.tsx:232-239`.
6. Garde statique : `ESP/_vues/AfficheChallenge.tsx` ne contient ni `"use client"`, ni `useState`,
   ni `useEffect`.
7. Challenge à venir affiché le 20, pas le 19.

**Poids.** Avant de passer la PR « prête » : lire la sortie de « Poids du bundle » et de
`pnpm bundle:apporteur` en CI. Attendu : somme inchangée à quelques octets près, aucune page au-dessus
de 137,7 Ko. Sinon : arrêt et question, pas de relèvement.

#### B4 — La page A4 de l'espace (PR 5)

**Fichiers à créer.** `AR/challenge-affiche-html.ts` (pur : `afficheHtml(modele): string`, document
HTML complet, modèle : `AR/charte-de-marque-html.ts`) ;
`ESP/challenge/affiche/[challengeId]/route.ts` (modèle : `ESP/charte/route.ts`) ; leurs tests.

**Règles.** `@page { size: A4; margin: 0 }`, une seule page de 210 × 297 mm. Polices : les fichiers
de `public/documents/apporteurs/outils/polices/`. Couleurs : les valeurs de la charte, écrites dans
ce fichier `.ts` (hors du périmètre du contrôle des couleurs en dur, comme la charte ; le vérifier,
sinon marqueur `// hex-ok:`). Toute valeur du modèle passe par une fonction d'échappement HTML.
Aucun `<script>`. Bandeau d'écran masqué à l'impression. En-têtes : `Cache-Control: private,
no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: same-origin`.

**Garde de la route** (identique au règlement) : interrupteur de l'espace, identifiant valide, lien
personnel valide, dossier signé, non restreint, lien d'exemple exclu, challenge lisible au sens de
P1. Tout autre cas : 404 neutre.

**Tests d'abord.**

1. **Parité** : pour trois challenges (décembre, fictif avec cartes, seuil 40), l'ensemble des
   textes visibles de `afficheHtml(m)` est égal à celui du composant B3 rendu avec le même `m`.
2. Un titre contenant `<script>` ou `"` est échappé.
3. Chaque cas de refus de la garde rend 404 ; le corps ne dit pas pourquoi.
4. Le HTML ne contient ni `<script`, ni jeton, ni identifiant d'apporteur.
5. Test de `route.spec.ts` sur le modèle de `ESP/charte/route.spec.ts`.

**Poids.** Un `route.ts` n'a pas de `page-*.js` : vérifier que `pnpm bundle:check` (partition
exhaustive des pages) reste vert sans nouvelle ligne.

#### B5 — Aperçus dans la console (PR 6)

**Fichiers.** `ADM/challenges/[id]/page.tsx` (remplacer `EncartApercu` par `AfficheChallenge` en
mode console, sur la fiche d'un brouillon **et** d'un challenge publié ou archivé ; garder l'encart
texte en dessous, car l'accueil de l'espace l'affiche toujours) ;
`ADM/challenges/[id]/affiche/route.ts` (A4, garde : `refuserSiHorsConsole`, session, rôle de
consultation ; modèle : `ADM/[id]/contrat/route.ts`) ; `EncartApercu.tsx` (conservé).

**Tests d'abord.** Brouillon : l'aperçu reflète la dernière version **enregistrée** (phrase
existante « Enregistrez d'abord toute modification. » conservée). Route A4 : 401 sans session, 404
hors console, 200 pour un brouillon (la console voit les brouillons, l'espace jamais). L'aperçu ne
contient aucun lien vers l'espace.

#### B6 — Cartes propres pour un challenge déjà publié (**seulement si Q3 = oui**)

**Fichiers.** `AR/actions-annonce-console.ts` ou fichier voisin ; `ADM/challenges/[id]/page.tsx`.

**Comportement.** Rôle le plus élevé. Seulement si `affiche` est vide et le challenge publié avant
cette fonction (`publieAt` antérieur à la date de la migration, écrite en constante). Même
`validerAffiche` contre le règlement publié. Écrit une fois ; ne modifie ni la règle ni son
empreinte (les cartes de ce challenge sont hors empreinte : le dire dans la fiche du challenge,
« Cartes ajoutées le … par … »). Tracé au journal d'audit.

**Tests d'abord.** Second appel → refus. Challenge publié après la migration → refus. Motif absent
du règlement → refus.

### Lot C — défauts de la chaîne challenge → prime (hors de ce chantier, à planifier)

Voir § 9. Ordre recommandé : C1 (reprise), C2 (challenge archivé), C3 (rattrapage du constat),
C4 (litige et avoir partiel). Chaque point demande sa propre fiche et sa décision.

---

## 7. Cohérence de bout en bout : contradictions trouvées

| #   | Contradiction                                                                                                                                                                                                                                                                                   | Où                                                       | Proposition                                                                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1  | **Délai de virement.** Le règlement type dit « 30 jours après le paiement intégral de la dixième Journée ». La maquette dit « virement sous 30 jours » après la vérification. Le code calcule une échéance à partir de l'autofacture et ne suit aucun délai. Trois points de départ différents. | plan du 25/11 § 9.1 art. 5 ; `AR/facturation.ts:281-282` | La carte `virement` oblige à **choisir le repère** dans une liste. Question Q6.                                                                             |
| K2  | **Délai impossible à tenir.** Dixième Journée payée le 20 décembre : les 30 jours finissent le 19 janvier, alors que la prime n'existe qu'à partir du 1er janvier et attend une validation manuelle sans alerte.                                                                                | `AR/challenge-constat.ts:297-300`                        | Défaut C5 (§ 9).                                                                                                                                            |
| K3  | **Non-cumul.** L'encart l'affirme ; le règlement type n'a aucun article qui le dit.                                                                                                                                                                                                             | `AR/challenge-regles.ts:347`                             | Ajouter l'article au règlement type des prochains challenges. Pour décembre : le règlement publié fait foi ; vérifier son texte réel en base (question Q7). |
| K4  | **Date limite de paiement.** Le plan du 25/11 (D-3) la voulait « dans le règlement seulement » ; l'encart l'affiche déjà ; la maquette la met en étape 2.                                                                                                                                       | `AR/challenge-regles.ts:343-345`                         | L'usage a tranché : elle est affichée. Acter D-3 comme levée.                                                                                               |
| K5  | **« Dernier jour »** dans la maquette, interdit par un test de l'espace.                                                                                                                                                                                                                        | `ESP/challenge/annonce-challenge.spec.tsx:91`            | Reformulation du § 3.7 (question Q5).                                                                                                                       |
| K6  | **« Une Journée remboursée ne compte plus »** (règlement art. 3) : faux dans le code pour un devis de plusieurs Journées dont une seule est remboursée.                                                                                                                                         | `AR/challenge-constat.ts:167`                            | Défaut C4. Tant qu'il existe, ne pas mettre cette phrase sur l'affiche (elle n'est pas dans la zone 2).                                                     |
| K7  | **« Au moins dix »** dans l'encart, « Dix Journées » dans le règlement type. Même sens (le code teste `>=`), mots différents.                                                                                                                                                                   | `AR/challenge-regles.ts:340`                             | L'affiche et l'e-mail reprennent la phrase de l'encart. Aligner le règlement type des prochains challenges.                                                 |
| K8  | **E-mail de démarrage** : montre le règlement entier, sans la phrase de l'encart, sans interrupteur.                                                                                                                                                                                            | `T/apporteur-demarrage.tsx:914-921`                      | Fiche P3.                                                                                                                                                   |
| K9  | **Runbook** : « ne pas allumer les challenges dans l'espace tant qu'aucun chemin ne verse la prime ». Un challenge de décembre est publié ; l'état réel des interrupteurs en production n'est pas lisible depuis le dépôt.                                                                      | `docs/runbooks/allumer-le-reseau-d-apporteurs.md:24`     | Question Q7.                                                                                                                                                |

---

## 8. Ordre des PR et mise en ligne

| PR  | Contenu                                        | Condition                                                                                                                      |
| --- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 0   | P1, P2, P3                                     | aucune                                                                                                                         |
| 1   | A1 + A2 (migration, gabarit, verrous réécrits) | inerte : rien n'émet                                                                                                           |
| 2   | A3 + A4 (étape du worker, interrupteur éteint) | **après l'atterrissage de la PR 1** (créneau suivant), pour que la migration soit passée avant que le worker lise les colonnes |
| 3   | A5 (et A6 si Q2 = oui)                         | **après l'atterrissage de la PR 2** : le worker sait lire la décision avant que le site ne l'écrive                            |
| 4   | B1 + B2                                        | indépendante des PR 1 à 3 ; touche la même migration que A1 (colonne `affiche`) : la PR 1 doit être fusionnée avant            |
| 5   | B3 + B4                                        | après PR 0 (P1) et PR 4                                                                                                        |
| 6   | B5 (et B6 si Q3 = oui)                         | après PR 5                                                                                                                     |

Après la PR 1 : vérifier que la migration est passée (`prisma migrate status`, cf. `AGENTS.md`,
« Un déploiement vert ne prouve pas que le schéma a bougé »).

Allumage, dans cet ordre, sur décision du dirigeant : texte de l'e-mail relu → interrupteur
« annonce » posé sur le worker et le site → un challenge **d'essai** n'est pas possible (il serait
visible de tous) : la première vraie publication sert d'essai, avec l'aperçu du catalogue relu avant
de cocher la case.

Retour arrière : éteindre l'interrupteur (effet immédiat, des deux côtés). Les e-mails déjà en file
avec délai partent quand même : pour les retenir, mettre la file en pause ou retirer les tâches dont
la clé commence par `apporteur-challenge-annonce-` (le dire dans le runbook).

---

## 9. Défauts existants de la chaîne challenge → prime

Trouvés par lecture du code (aucun test exécuté). « Confirmé » = lu dans le code ; « plausible » =
dépend d'une donnée de production.

**Bloquant**

| #   | Défaut                                                                                                                                                                                                                            | Où                                                                           | Certitude |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------- |
| C1  | **Aucune reprise n'existe.** Rien n'écrit le statut `reprise` ; aucun écran n'agit sur une prime `a_reprendre` ; le passage à `a_reprendre` ne touche pas la commission, qui est autofacturée et virée si elle ne l'est pas déjà. | `AR/challenge-constat.ts:346-349`, `ADM/challenges/[id]/primes/page.tsx:160` | confirmé  |

**Important**

| #   | Défaut                                                                                                                                                                                                                                                                                                                                         | Où                                                                    | Certitude |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------- |
| C2  | **Challenge archivé** : plus de constat, plus de recompte, plus de validation possible (« Prime introuvable »), alors que l'écran dit « les droits déjà nés restent acquis ». Aucun désarchivage.                                                                                                                                              | `AR/challenge-constat.ts:222`, `AR/actions-primes-console.ts:166`     | confirmé  |
| C3  | **Aucun rattrapage du constat.** Les primes ne se créent que du lendemain de la fin au lendemain de la date limite de paiement. Interrupteur allumé plus tard, ou paiement du dernier jour saisi le lendemain après 8 h : la prime n'est jamais créée, sans alerte. L'alerte dit « relancer le passage à la main » : aucun outil ne le permet. | `AR/challenge-regles.ts:392-397`, `AR/challenge-constat.ts:286,252`   | confirmé  |
| C4  | **Journées mal comptées.** (a) Avoir partiel : un devis de 3 Journées dont une remboursée compte 3. (b) La case « Journée IA » du devis doit être cochée à la main, sinon la Journée ne compte pas. (c) Une facture sans devis ne compte jamais.                                                                                               | `AR/challenge-constat.ts:113,150,167`                                 | confirmé  |
| C5  | **Aucune alerte à la création d'une prime, délai de versement non suivi.**                                                                                                                                                                                                                                                                     | `AR/challenge-constat.ts:297-300`                                     | confirmé  |
| C6  | **Contrôle de litige inopérant** pour une commande en plusieurs factures : la preuve porte la première facture, la commission la dernière. Une prime se valide malgré une contestation.                                                                                                                                                        | `AR/challenge-constat.ts:172`, `AR/actions-primes-console.ts:204-214` | confirmé  |
| C7  | **Refus automatique sans retour** : une prime refusée parce que le compte est passé sous le seuil n'est jamais rouverte si le compte remonte.                                                                                                                                                                                                  | `AR/challenge-constat.ts:296-332`                                     | confirmé  |
| C8  | **Contrat vérifié sur un jour périmé** : la validation lit le jour d'atteinte enregistré, pas celui du recompte.                                                                                                                                                                                                                               | `AR/actions-primes-console.ts:180`                                    | confirmé  |
| C9  | **Règlement d'un challenge à venir introuvable.** Corrigé par P1.                                                                                                                                                                                                                                                                              | `AR/challenge-donnees.ts:216`                                         | confirmé  |
| C10 | **Publication possible sans date limite de paiement.** Corrigé par P2 pour les nouveaux.                                                                                                                                                                                                                                                       | `AR/challenge-regles.ts:78-82`                                        | confirmé  |
| C11 | **Interrupteur des primes non posable** par le workflow. Corrigé par A4.                                                                                                                                                                                                                                                                       | `.github/workflows/coolify-drapeau.yml`                               | confirmé  |
| C12 | Une commission dont la facture aurait disparu bloquerait tous les constats et toutes les validations.                                                                                                                                                                                                                                          | `AR/challenge-constat.ts:144-145`                                     | plausible |

**Mineur**

| #   | Défaut                                                                                                                    | Où                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| C13 | Les erreurs du constat sont avalées : le passage est noté réussi.                                                         | `AR/challenge-constat.ts:363-366`      |
| C14 | Le message d'une source manquante à la validation est « Validation impossible. Réessayez. »                               | `AR/actions-primes-console.ts:283-289` |
| C15 | L'empreinte de la règle n'est vérifiée nulle part ; aucun déclencheur en base n'interdit de modifier un challenge publié. | `AR/challenge-regles.ts:167`           |
| C16 | La page des primes n'affiche ni les preuves ni les contrôles.                                                             | `ADM/challenges/[id]/primes/page.tsx`  |
| C17 | Le constat tourne avant l'étape des avoirs : un jour de retard sur une annulation du jour.                                | `AR/passage-quotidien.ts:459-465`      |

**Conséquence pour décembre 2026.** Le challenge publié sera constaté à partir du 1er janvier si
l'interrupteur des primes est allumé. Avant cette date : traiter au moins C1, C2, C3 et C4, ou
décider par écrit de faire le constat et la reprise à la main.

---

## 10. Questions au dirigeant

Chaque question a une réponse recommandée. Sans réponse, le code suit la recommandation, sauf Q2 et
Q3 (rien n'est fait).

| #   | Question                                                                                                                                                                                                                                  | Recommandation                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Q1  | L'e-mail part au passage du matin (vers 8 h ou 9 h). Un challenge publié à 15 h est donc annoncé **le lendemain matin**. Est-ce bon ? Ce délai laisse une nuit pour archiver un challenge publié par erreur avant que l'e-mail ne parte.  | Oui.                                                                            |
| Q2  | Le challenge de décembre 2026 a été publié avant cette fonction. **Rien ne partira pour lui.** Voulez-vous quand même l'annoncer par e-mail, en cours de mois ?                                                                           | Non. Il est déjà visible dans l'espace, et le mois est entamé.                  |
| Q3  | Voulez-vous ajouter à l'affiche de décembre ses cartes propres (dont « virement sous 30 jours ») ? Sinon son affiche montre le montant, les dates, le seuil et les règles communes, sans délai de virement.                               | Oui, après réponse à Q6.                                                        |
| Q4  | Un apporteur en préavis de résiliation reçoit-il l'annonce ? Son contrat est encore en cours.                                                                                                                                             | Oui : mêmes conditions pour tous.                                               |
| Q5  | Étape 2 du calendrier : acceptez-vous « Paiement du client reçu en entier au plus tard le… » à la place de « dernier jour de paiement client » ?                                                                                          | Oui.                                                                            |
| Q6  | « Virement sous 30 jours » : à partir de quoi ? (a) du paiement en entier de la Journée qui atteint le seuil, comme le dit le règlement ; (b) de la vérification ; (c) de l'autofacture. Aujourd'hui, (a) ne peut pas toujours être tenu. | (c) pour les prochains challenges. Pour décembre, le règlement publié fait foi. |
| Q7  | Pouvez-vous confirmer le texte exact du règlement de décembre tel qu'il est publié, et l'état des interrupteurs des challenges en production ? Ils ne sont pas lisibles depuis le dépôt.                                                  | —                                                                               |
| Q8  | Quelles sont les quatre cartes « Bon à savoir » de la maquette ? Le § 3.7 propose une liste ; dites lesquelles garder et s'il en manque une.                                                                                              | Liste du § 3.7.                                                                 |
| Q9  | Le texte de l'e-mail (§ 5) vous convient-il mot pour mot ?                                                                                                                                                                                | —                                                                               |
| Q10 | Un apporteur qui signe son contrat après l'envoi ne reçoit pas l'e-mail : il voit le challenge dans son espace. Est-ce bon ?                                                                                                              | Oui : un envoi tardif à une seule personne ressemblerait à une relance.         |

---

## 11. Ce que ce plan ne fait pas

- Aucune relance, aucun rappel, aucun second message, aucun compteur, aucun classement.
- Aucun envoi immédiat depuis la console.
- Aucun texte libre sur l'affiche ni dans l'e-mail.
- Aucun PDF généré côté serveur pour l'affiche (le navigateur imprime la page A4).
- Aucune correction du lot C : elles sont listées, pas planifiées en détail.
- Aucune limite de poids relevée.
