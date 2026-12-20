# Bascule professionnelle quand la page d'un collaborateur n'est plus servie — conception (données et flux)

Base relue : `origin/main` au commit `6b6fe0bbc`. Aucun fichier du dépôt n'est modifié par ce plan.
La branche de l'ancienne proposition (« 404 avec message ») n'existe pas sur le dépôt : rien à reprendre, rien à défaire.

## 0. Ce que fait le code aujourd'hui (constats)

| Point | Où | Ce qui se passe |
| --- | --- | --- |
| Résolution d'une adresse `/equipe/<slug>` | `src/lib/equipe/collaborateurs.ts`, `resoudreFicheEquipe` | ordre : `williams` → membre `publie` → page provisoire visible → ancienne adresse (`deplace`) → `AuthorProfile` actif → empreinte d'adresse retirée (`retire`) → `null`. |
| Fiche retirée | `src/app/[locale]/equipe/[slug]/page.tsx` (l. ~457-460) | `retire` et `null` → `notFound()` (décision B3 : 404 pour désindexer vite). Verrouillé par `__tests__/redirection-page-retiree.spec.tsx`. |
| Sous-page « Écrire à » | `src/app/[locale]/equipe/[slug]/contact/page.tsx` | interrupteur `equipe.contact_page` éteint, fiche non publiée, apporteur parti : `notFound()`. |
| Envoi du formulaire | `src/features/unified-contact/actions-equipe.ts` | si la fiche n'est plus `membre`/`provisoire` au moment de l'envoi : erreur « Ce formulaire n'est pas disponible. Écrivez-nous depuis la page Contact. » — **le message du client est perdu**. |
| Retrait de la page | `src/features/apporteurs-reseau/page-equipe-retrait.ts` | la ligne `TeamMember` RESTE (statut `retire`, `withdrawnBy` = `personne` / `fin_contrat` / `retrait_reseau` / `purge` / `demission` / `blocage`, `departmentCode` conservé). Empreinte d'adresse notée si la page a été publiée (`noterRedirection`). Signal aux moteurs (`signalerRetraitAuxMoteurs`). |
| Fin de contrat | `rattraperPagesEquipeApporteurs` (passage quotidien) | la page n'est retirée qu'au passage suivant la date d'effet : **fenêtre jusqu'à ~24 h** (+ 1 h d'ISR) où la fiche reste en ligne alors que le contrat est fini. |
| Information de l'apporteur | `src/server/reviews/collaborateur-actif.ts` (`collaborateurSollicitable`) → `decision.ts` | dès que `resilieAt` est posé (préavis compris), effacement, ou retrait ouvert : `non_envoye_dossier_inactif`. Rien n'est transmis. ✅ |
| Prise d'une demande | `controles-contact.ts` (`apporteurAutorise`) | même règle : aucune prise, donc aucune présentation réservée, donc aucune commission. ✅ |
| Rattachement par `/contact?depuis=equipe-<slug>` | `src/lib/equipe/source-contact.ts` + `copie-interne.ts` (`resoudreMembreDepuisSource`) | ne rattache que si la fiche est encore `membre`. ✅ |
| Carte de visite (QR `/c/<code>`) | `src/features/apporteurs-reseau/carte-resolution.ts` | déjà jamais de 404 : 302 vers la fiche, sinon vers l'accueil `/fr`. |
| Affiche (QR) | `supports/affiche-journee-ia-donnees.ts` | QR direct vers `/fr/equipe/<slug>`. |
| Page du département | `src/app/[locale]/implantations/[region]/departement/[code]/page.tsx` | existe pour tous les départements, ISR 1 h, se remplit avec les voisins puis la région quand le département n'a personne : **jamais vide**. |
| Aperçu signé | `[slug]/apercu/page.tsx` | outil interne à jeton de 10 min, jamais vu d'un client : **hors périmètre, inchangé**. |

Il n'existe pas d'état « suspendu » de l'apporteur dans le code. Les états temporaires réels sont :
la **pause d'information** (la page reste, rien n'est transmis), le **blocage** (page retirée, contrat intact, republication possible avec de nouveaux accords), le **retrait du réseau** (« Classer », réversible par « Remettre »), et l'interrupteur `equipe.contact_page`.

## 1. Principe retenu

1. **Un client ne voit jamais de 404 sous `/fr/equipe/…`** : toute adresse qui ne sert plus une fiche redirige, côté serveur, vers une vraie page d'Axion-IA.com.
2. **Fiche** (`/equipe/<slug>`) → la **page du département** de la personne quand il est connu et public, sinon la **liste de l'équipe** `/fr/equipe`. **Aucun message** : la page du département est une page normale d'Axion-IA.com, le client y trouve des interlocuteurs et le contact. Un message sur cette page obligerait à la rendre dépendante de l'adresse d'arrivée (ISR cassé ou décalage visuel) et laisserait deviner un départ.
3. **« Écrire à »** (`/equipe/<slug>/contact`, QR imprimés) → directement le **formulaire d'Axion-IA.com** `/fr/contact?depuis=equipe`, avec **une seule ligne discrète**.
4. **Envoi tardif** (page ouverte avant le départ) → le message n'est **jamais perdu** : il est enregistré comme une demande d'Axion-IA.com, sans aucun lien avec l'apporteur.
5. **Définitif = 308, réversible = 307.** Un 308 est gardé par les navigateurs : il ne doit servir que lorsque la page ne peut plus revenir.
6. Jamais le prénom, la raison, ni les mots « n'est plus en ligne », « introuvable », « 404 », « supprimé », « n'existe plus », « plus disponible ».

## 2. Décision état par état

« Dépt » = `/fr/implantations/<region>/departement/<code>` (fonction existante `cheminDepartement`, code normalisé par `codeDepartementNormal`, région par `getRegionByDepartement`). « Équipe » = `/fr/equipe`. « Contact » = `/fr/contact?depuis=equipe`.

| État | Détection (sans migration) | `/equipe/<slug>` | `/equipe/<slug>/contact` | Formulaire déjà ouvert |
| --- | --- | --- | --- | --- |
| **Actif, publié** | `membre` | 200, inchangé | 200, inchangé | normal |
| **Préavis en cours** (`resilieAt` dans le futur) | `membre` | 200, inchangé (contrat en vigueur) | 200 ; promesse déjà fausse : le texte dit qu'Axion-IA.com répond | demande enregistrée sur la page, **rien transmis**, aucune prise possible (déjà le cas) |
| **Préavis fini, page pas encore retirée** (fenêtre du passage quotidien) | NOUVEAU contrôle direct : `resilieAt <= maintenant` | **308 → Dépt** (sinon Équipe) | **307 → Contact** | repli Axion-IA.com (§ 5) |
| **Résilié, page retirée** (`withdrawnBy = fin_contrat`) | ligne `retire` | **308 → Dépt** | **307 → Contact** | repli |
| **Démission / purge** | `withdrawnBy ∈ {demission, purge}` | **308 → Dépt** | **307 → Contact** | repli |
| **L'apporteur retire lui-même sa page** (`personne`) | `withdrawnBy = personne` | **307 → Dépt** (il peut republier) | **307 → Contact** | repli |
| **Bloqué** (`blocage`) | `withdrawnBy = blocage` | **307 → Dépt** (réversible) | **307 → Contact** | repli |
| **Retiré du réseau** (« Classer », retrait ouvert) | retrait ouvert (`remisLe = null`), contrôle direct + ligne `retrait_reseau` | **307 → Dépt** | **307 → Contact** | repli |
| **Pause d'information** (vraie suspension temporaire) | `membre` | 200, inchangé : la page reste, sans perte SEO | 200, inchangé ; rien n'est promis, rien n'est transmis | normal (déjà en place) |
| **Avenant refusé / non accepté** | `membre` | 200, inchangé ; demandes hors régime, traitées par Axion-IA.com | 200, inchangé | normal |
| **Effacement RGPD** | ligne absente ou `erasureRequestedAt` posé, empreinte `effacement` | **308 → Équipe** (jamais le département : rien ne doit rester de la personne) | **307 → Contact** | repli |
| **Page jamais publiée** (brouillon, à valider, provisoire jamais en ligne) | aucune fiche servie, `publishedAt = null` | **307 → Équipe** (jamais Dépt : ne pas révéler le lieu d'une personne qui n'a jamais consenti) | **307 → Contact** | repli |
| **Page provisoire retirée ou éteinte** | `publishedAt = null` | **307 → Équipe** | **307 → Contact** | repli |
| **Slug inconnu / faute de frappe / ancien auteur inactif** | `null` | **307 → Équipe** | **307 → Contact** | repli |
| **Interrupteur `equipe.contact_page` éteint, fiche active** | `membre` | 200 (le bouton mène déjà à `/contact?depuis=equipe-<slug>`) | **307 → `/fr/contact?depuis=equipe-<slug>`** (rattachement existant, contrôlé par le serveur) | repli |
| **Ancienne adresse d'une fiche publiée** (`deplace`) | inchangé | 308 → nouvelle adresse (inchangé) | 307 → `/fr/equipe/<nouveau>/contact` | normal |
| **Locale `en`** | proxy | 301 vers FR (inchangé) | idem | — |

Règle de l'empreinte : une ancienne adresse (`previousSlugs`) d'une fiche retirée suit la même règle que l'adresse actuelle de cette fiche (lecture par `previousSlugs: { has: slug }`).

Règle anti-déduction : « jamais publiée », « effacée », « inconnue » rendent **exactement** la même réponse (307 → Équipe pour la fiche, 307 → Contact pour l'écriture). Seule une page qui a été publique (donc dont le département était déjà public) mène à son département.

## 3. Ce que voit le client

### Fiche `/equipe/<slug>`
- Redirection serveur, sans page intermédiaire, vers la page du département (ou la liste de l'équipe).
- **Aucun message.** Pas de paramètre ajouté à l'adresse (pas de `?depuis=` sur la page du département : elle reste en ISR et propre pour le partage).

### « Écrire à » `/equipe/<slug>/contact` et formulaire déjà ouvert
- Arrivée sur `/fr/contact?depuis=equipe` : le formulaire habituel d'Axion-IA.com.
- **Une ligne discrète**, texte exact :
  > Votre message arrive directement chez Axion-IA.com, qui vous répond.
- Emplacement : juste au-dessus du premier champ du formulaire, dans `ContactFormDepuis` (les deux variantes de `/contact`, l'actuelle et `_v2027`, passent par lui).
- Taille : `text-sm`, couleur `text-fg-muted`, une seule ligne, aucune icône, aucun fond, aucun bandeau.
- **CLS = 0 obligatoire** : `/contact` est statique et lit `?depuis=` dans le navigateur. La ligne est donc posée en position absolue dans un conteneur de hauteur nulle (`relative h-0` puis `absolute`), dans l'espace déjà réservé au-dessus des champs. Si une capture d'écran (mobile 390 px et bureau, deux variantes) montre un chevauchement, **on n'affiche rien** : Will a dit « au plus » un message.
- Écran après envoi (formulaire « Écrire à » resté ouvert, repli) : texte neutre, sans prénom :
  > Merci, votre message est bien arrivé chez Axion-IA.com. Nous vous répondons rapidement.

## 4. Effet sur Google

- 308 vers une page voisine et pertinente (Axion-IA.com dans le même département) : l'ancienne adresse sort de l'index (la cible devient canonique). Google peut la classer en « soft 404 » : sans conséquence, c'est la désindexation voulue. La désindexation est un peu plus lente qu'avec un 404 (abandon assumé de B3, décision de Will).
- Le signal IndexNow déjà envoyé au retrait (`signalerRetraitAuxMoteurs`) est **gardé** : il fait revenir le robot plus tôt, qui voit alors la redirection.
- 307 (blocage, retrait par la personne, retrait du réseau) : la page peut revenir à la même adresse sans perte ; tant qu'elle ne revient pas, le robot suit vers le département.
- Sitemaps, `llms` et JSON-LD : rien à changer pour les fiches retirées (déjà exclues, statut `publie` seul). La page du département garde son propre JSON-LD et sa canonique. NOUVEAU : la fiche dont le contrat est fini sort aussi des listes dans l'heure (§ 6, étape 3), sans attendre le passage quotidien.
- Les métadonnées des cas redirigés restent `noindex, nofollow` (jamais lues, sans risque).

## 5. Où part la demande

| Cas | Enregistrement | Console | Apporteur | Commission |
| --- | --- | --- | --- | --- |
| Formulaire sur `/fr/contact?depuis=equipe` | `Submission` normale, `source = "equipe-repli"` (sans slug, sans prénom) | file générale des demandes d'Axion-IA.com | jamais informé, aucune coordonnée | aucune : pas de ligne `TeamMemberDemande`, pas de présentation |
| Formulaire « Écrire à » envoyé après le départ (course) | idem, `source = "equipe-repli"`, **sans** `TeamMemberDemande`, **sans** copie interne nominative | idem | jamais informé | aucune |
| Pendant le préavis | inchangé : demande de page enregistrée, motif `non_envoye_dossier_inactif` | onglet des demandes de page | jamais informé (déjà le cas) | aucune (prise refusée par `apporteurAutorise`) |

La course est fermée au moment de l'envoi : l'action relit l'état en direct (fiche ET contrat) ; si la page n'est plus servie, elle bascule sur le repli au lieu de répondre par une erreur. Une course plus fine (départ entre la lecture et l'écriture de la demande) est couverte par les contrôles déjà en place en aval (`collaborateurSollicitable`, `apporteurAutorise`) : rien n'est transmis, rien n'est pris. Aucune transaction nouvelle n'est nécessaire.

Seuls deux cas gardent une erreur à l'écran : envoi refusé par l'anti-spam, ou champs invalides (textes existants, inchangés).

## 6. Plan d'exécution (codeur Sonnet)

**Aucune migration, aucune file, aucun interrupteur, aucune dépendance.** Toutes les données utiles existent : `TeamMember.status`, `withdrawnBy`, `publishedAt`, `departmentCode`, `previousSlugs`, `erasureRequestedAt`, `apporteurReseauId` ; `ApporteurReseau.resilieAt`, `effaceLe` ; `apporteurReseauRetrait.remisLe` ; l'empreinte de `redirections.ts`.

### Étape 1 — règle pure de repli
Nouveau fichier `src/lib/equipe/repli-fiche.ts` (pur : ni base, ni `next/*`, ni `server-only`) :
- `type MotifRepli = "contrat_fini" | "definitif" | "reversible" | "efface" | "jamais_publie" | "inconnu"`.
- `cibleRepliFiche({ motif, departementCode }): { chemin: string; permanent: boolean }` :
  - `contrat_fini`, `definitif` → Dépt si code valide et région trouvée, sinon Équipe ; `permanent: true` ;
  - `reversible` → Dépt sinon Équipe ; `permanent: false` ;
  - `efface` → Équipe, `permanent: true` ;
  - `jamais_publie`, `inconnu` → Équipe, `permanent: false`.
- `CHEMIN_EQUIPE = "/fr/equipe"`, `CHEMIN_CONTACT_REPLI = "/fr/contact?depuis=equipe"`, `SOURCE_REPLI_EQUIPE = "equipe-repli"`.
- `motifDeRetrait(withdrawnBy)` : `fin_contrat`/`demission`/`purge` → `definitif` ; `personne`/`blocage`/`retrait_reseau` → `reversible` ; autre ou vide → `reversible` (prudence : 307).
- `TEXTE_REPLI_CONTACT` et `TEXTE_REPLI_ENVOYE` (textes exacts du § 3), seuls textes client du repli.

### Étape 2 — lecture
Dans `src/lib/equipe/collaborateurs.ts` :
- `apporteurParti(apporteurId, maintenant)` (via `ouVide`, faux sur base stub) : `resilieAt <= maintenant` OU `effaceLe` posé OU retrait ouvert (table absente = pas de retrait). Rend `"contrat_fini" | "reversible" | null`. Ne PAS réutiliser `collaborateurSollicitable` : il est vrai dès le préavis, et la page doit rester pendant le préavis.
- `getPublishedMember` : si la fiche a un `apporteurReseauId` et que `apporteurParti` ≠ `null`, rendre `null` (la fiche n'est plus servie).
- `FicheEquipeResolue` : remplacer `{ type: "retire" }` par `{ type: "repli"; chemin: string; permanent: boolean }`. À la fin de `resoudreFicheEquipe`, au lieu de `null` / `retire` : lire `teamMember.findFirst({ where: { OR: [{ slug }, { previousSlugs: { has: slug } }] }, select: { status, withdrawnBy, publishedAt, departmentCode, erasureRequestedAt, apporteurReseauId } })` puis :
  - effacement demandé, ou empreinte trouvée sans ligne → `efface` ;
  - `publishedAt = null` → `jamais_publie` ;
  - fiche `publie` mais apporteur parti → motif de `apporteurParti` ;
  - fiche `retire` → `motifDeRetrait(withdrawnBy)` ;
  - rien → `inconnu`.
  `resoudreFicheEquipe` ne rend plus jamais `null` pour un slug bien formé ; il garde `null` pour un slug mal formé (longueur > 120, caractères hors `[a-z0-9-]`) → même repli « inconnu » côté page.
- Mettre à jour les consommateurs du type : `carte-resolution.ts` (traiter `repli` comme aujourd'hui `retire` : accueil, inchangé), `copie-interne.ts` (déjà « membre seul »), `actions-equipe.ts`, `contact/page.tsx`, `page.tsx`. Chercher `type === "retire"` et `"retire"` dans `src/` pour n'en oublier aucun.

### Étape 3 — listes (fenêtre de fin de contrat)
`listPublishedMembers` et `listMapPoints` : une seule requête de plus par liste (`apporteurReseau.findMany({ where: { id: { in }, OR: [{ resilieAt: { lte: maintenant } }, { effaceLe: { not: null } }] } })` + `idsRetires()` ou équivalent local), pour écarter les fiches d'apporteurs partis. Sans cela, pendant la fenêtre, la carte du département montrerait encore la personne et sa carte ramènerait sur la même page. Vérifier aussi `lireCarteCollaborateurs` (`carte-source.ts`) et le hub (`hub.ts`) : s'ils lisent la base sans passer par ces deux fonctions, y appliquer le même filtre.

### Étape 4 — page de la fiche
`src/app/[locale]/equipe/[slug]/page.tsx` :
- `if (resolu?.type === "repli") resolu.permanent ? permanentRedirect(resolu.chemin) : redirect(resolu.chemin)` (`redirect` de `next/navigation`, 307).
- `!resolu` (slug mal formé) → `redirect(CHEMIN_EQUIPE)`.
- Les autres `notFound()` liés à une fiche (`publique` refusée, type inattendu) → `redirect(CHEMIN_EQUIPE)`. Seuls restent en `notFound()` : locale invalide ou ≠ `fr` (jamais vus d'un client : le proxy redirige `en`).
- Commentaire B3 remplacé par la règle du § 1 (décision de Will du 20/12).

### Étape 5 — sous-page « Écrire à »
`src/app/[locale]/equipe/[slug]/contact/page.tsx` :
- `lireContexte` rend un résultat à trois issues : contexte, `{ redirection: "/fr/contact?depuis=equipe-<slug>" }` (interrupteur éteint ET fiche active : rattachement existant), ou `{ redirection: CHEMIN_CONTACT_REPLI }` (tout le reste). `deplace` → `/fr/equipe/<nouveau>/contact`.
- Toujours `redirect` (307), jamais `permanentRedirect` : sous-page `noindex`, un QR imprimé doit pouvoir revivre.
- Métadonnées des cas redirigés : `noindex, nofollow` (inchangé).

### Étape 6 — envoi (la course)
`src/features/unified-contact/actions-equipe.ts` :
- Garder le refus pour un slug mal formé seulement.
- Tous les autres cas où la page n'est plus servie (interrupteur éteint, fiche absente, refusée, membre introuvable, apporteur parti) → `traiterContactUnifie(copie, { repliEquipe: true })` avec `copie.set("source", SOURCE_REPLI_EQUIPE)`.
- `src/features/unified-contact/traiter.ts` : nouvelle option `repliEquipe?: true` → valide avec `unifiedContactSchemaEquipe` (les champs du formulaire « Écrire à » : entreprise obligatoire, pas de ville ni d'objet), MAIS aucun `equipe` : pas d'`enregistrerDemandePage`, pas d'`envoyerCopieInterne`, pas de `pageDe`, accusé de réception générique (`emailTemplateFor(type)`), aucun champ `siret`/`rappelSouhaite` écrit dans `details.equipe`. Le résultat porte `repli: true`.
- `src/components/forms/FormulaireEcrireA.tsx` : si `r.repli`, `EcranEnvoye` affiche `TEXTE_REPLI_ENVOYE`, sans prénom ni étapes de rappel.
- Supprimer le texte `NON_DISPONIBLE` « Ce formulaire n'est pas disponible… » sauf pour le slug mal formé (texte neutre : « L'envoi a échoué. Réessayez dans un instant. »).

### Étape 7 — `/contact`
- `src/lib/equipe/source-contact.ts` : `depuis=equipe` (exact) → `SOURCE_REPLI_EQUIPE`. La forme `equipe-<slug>` ne change pas. `equipe` seul ne correspond pas à la forme `equipe-<slug>` : aucune collision possible avec un slug.
- `src/components/forms/ContactFormDepuis.tsx` : si la source vaut `SOURCE_REPLI_EQUIPE`, poser la ligne `TEXTE_REPLI_CONTACT` (conteneur `relative h-0`, ligne `absolute`, `text-sm text-fg-muted`). Rendu serveur : rien.
- Côté serveur, `traiterContactUnifie` sans option : `equipe-repli` ne commence pas par `equipe-page:` → aucun rattachement (vérifier par un test).

### Étape 8 — supports
- Carte de visite `/c/<code>` : inchangée (302 vers l'accueil, déjà jamais de 404, règle d'uniformité du fichier à respecter).
- Affiche (QR direct vers `/fr/equipe/<slug>`) : couverte par l'étape 4, rien à changer.

### Tests (un par état, plus les garde-fous)
1. `src/lib/equipe/__tests__/repli-fiche.spec.ts` (pur) : chaque motif → chemin et `permanent` attendus ; département invalide ou sans région → Équipe ; `efface` et `jamais_publie` → jamais Dépt même avec un code.
2. `src/lib/equipe/__tests__/resolution-repli.spec.ts` (Prisma simulé) : actif ; préavis futur → `membre` ; préavis fini sans retrait → `repli` 308 Dépt ; `fin_contrat`/`demission`/`purge` → 308 ; `personne`/`blocage`/`retrait_reseau` → 307 ; retrait du réseau ouvert sur fiche encore `publie` → 307 ; effacement → 308 Équipe ; jamais publiée (avec département) → 307 Équipe ; inconnu → 307 Équipe ; ancienne adresse d'une fiche retirée → même cible que l'adresse actuelle ; base stub → aucun appel.
3. `__tests__/redirection-page-retiree.spec.tsx` **réécrit** : plus aucun `NEXT_NOT_FOUND` pour un slug en `fr` ; `permanentRedirect` / `redirect` appelés avec la bonne cible selon `permanent`.
4. `__tests__/contact-sous-page.spec.tsx` : chaque état → `redirect` 307 vers `CHEMIN_CONTACT_REPLI` ; interrupteur éteint + fiche active → `/fr/contact?depuis=equipe-<slug>` ; `deplace` → nouvelle sous-page ; jamais `permanentRedirect`, jamais `notFound` en `fr`.
5. `src/features/unified-contact/__tests__/actions-equipe-repli.spec.ts` : page ouverte puis apporteur parti → succès `repli: true`, `source = equipe-repli`, `enregistrerDemandePage` et `envoyerCopieInterne` **jamais appelés**, aucun identifiant d'apporteur dans la `Submission`.
6. `src/lib/equipe/__tests__/source-contact.spec.ts` : `equipe` → `equipe-repli` ; `equipe-x` inchangé ; `equipe-` et valeurs bizarres → `/contact`.
7. `src/components/forms/__tests__/contact-form-depuis.spec.tsx` : ligne affichée seulement pour `?depuis=equipe`, texte exact, classes `absolute` présentes, aucun prénom.
8. **Garde des textes refusés** `src/lib/equipe/__tests__/repli-textes-refuses.spec.ts` : rend les écrans du repli (ligne de `/contact`, écran envoyé en repli) et lit `repli-fiche.ts` ; échoue sur `/n'est plus en ligne|introuvable|\b404\b|supprim|n'existe plus|plus disponible|n'est pas disponible/i` ; exige « Axion-IA.com » écrit en entier ; vérifie qu'aucun texte n'interpole un prénom.
9. **Garde anti-404** `tests/unit/ci/equipe-jamais-404.spec.ts` (lecture de fichiers) : aucun `notFound()` dans `equipe/[slug]/page.tsx` et `contact/page.tsx` hors des lignes de locale ; aucun `permanentRedirect` dans `contact/page.tsx`.
10. Listes : `listPublishedMembers` / `listMapPoints` écartent un apporteur au contrat fini, gardent un apporteur en préavis.

Pour chaque garde importante (motif `efface` → Équipe, filtre des listes, repli de l'action, absence de `notFound`) : la retirer une fois, voir le test rougir, la remettre.

### Vérifications finales
- `tsc`, Prettier, ESLint des fichiers touchés, `vitest related --run`, puis tout `tests/unit/ci` et les quatre fichiers listés par les règles du dépôt.
- Poids : `/contact` gagne quelques octets côté client (une ligne conditionnelle), à lire dans « Poids du bundle » ; les pages `/equipe/*` n'ajoutent aucun JavaScript client.
- Capture `/fr/contact?depuis=equipe` (mobile et bureau, deux variantes) pour le chevauchement de la ligne.

## 7. Points laissés à Will

- **Message sur la page du département** : recommandé **aucun** (raisons au § 1). S'il en veut un, il faudra un composant client à hauteur réservée ; ce plan ne le prévoit pas.
- **Carte de visite `/c/<code>`** : aujourd'hui vers l'accueil pour un apporteur parti ; la faire pointer vers le département est possible mais casse l'uniformité voulue par ce fichier. Recommandé : ne rien changer.
- **Préavis** : la fiche reste en ligne jusqu'à la date d'effet (contrat), alors que rien n'est plus transmis à la personne dès la résiliation notifiée. C'est cohérent, mais si Will préfère retirer la fiche dès la notification, c'est une décision de contrat, hors de ce lot.
