# Arbitrage — bascule vers Axion-IA.com quand la page d'un collaborateur n'est plus servie

Plan d'exécution pour le codeur qui reprend la branche **`claude/repli-axion-sans-apporteur`** (PR #4230, tête
`924dadfecb`). Base relue : `origin/main` au commit `12bb63028e`. Aucun fichier du site n'est modifié ici.

Sources arbitrées : `verdict/conception-repli-flux:PLAN.md` (« flux »), `verdict/conception-repli-seo:PLAN.md`
(« seo »), diff de #4230. Le plan UX (`verdict/conception-repli-ux`) n'existait pas pendant la fenêtre d'attente : la
partie « ce que voit le client » est tranchée ici (§ 3).

## 0. Règle

1. Sous `/fr/equipe/<slug>` et `/fr/equipe/<slug>/contact`, un client ne voit **jamais** une page vide, une 404, ni
   un texte du type « cette page n'est plus en ligne ». Il est renvoyé **côté serveur, sans page intermédiaire**, vers
   le **formulaire d'Axion-IA.com**.
2. **Au plus une ligne discrète**, et seulement si elle n'introduit aucun décalage de mise en page.
3. Jamais le prénom, la raison du départ, ni les mots « n'est plus en ligne », « introuvable », « 404 »,
   « supprimé », « n'existe plus », « plus disponible », « n'est pas disponible », « retiré », « résilié »,
   « suspendu », « bloqué ».
4. **308 seulement quand la fin est certaine, 307 dans tous les autres cas** (un 308 est gardé par le navigateur sans
   limite : une page qui peut revenir ne doit jamais en porter).
5. Un message tapé dans un formulaire ouvert avant le départ n'est **jamais perdu** : il arrive à Axion-IA.com seule.

## 1. Arbitrages entre les deux plans

| Point | flux | seo | Retenu | Pourquoi |
| --- | --- | --- | --- | --- |
| Cible de la fiche | page du département, sinon `/fr/equipe` | formulaire `/fr/contact` | **formulaire `/fr/contact`** | Décision : « bascule directe vers Axion-IA.com ». Le département et la liste montrent d'autres collaborateurs à la place de celui qu'on cherchait ; le client venait pour écrire. Une seule cible = aucune déduction possible (bloqué ≡ jamais existé ≡ faute de frappe). |
| Paramètre | `?depuis=equipe` | `?depuis=relais-equipe` | **`?depuis=relais-equipe#formulaire`** | Ne commence pas par `equipe-` : `sourceContactDepuis` ne peut jamais en faire un rattachement `equipe-page:`. |
| Affichage de la ligne | composant client qui lit `?depuis=`, ligne en `absolute` dans un conteneur `h-0` | CSS `:target` sur `#formulaire`, rendu serveur | **CSS `:target`** | Zéro JavaScript ajouté, ligne présente dès la première peinture (CLS = 0), `/contact` reste statique. Le conteneur `h-0` + `absolute` chevaucherait le premier champ. |
| Préavis | « `resilieAt` dans le futur » | « `resilieAt` vide pendant le préavis » | **seo a raison** | Lu : `resilieAt` n'est écrit que par `executerResiliation` (`src/features/apporteurs-reseau/resiliation.ts:302`), à la prise d'effet, qui appelle aussitôt `retirerPageEquipeDeLApporteur(…, "fin_contrat")` (l. 352). Pendant le préavis la page reste servie (200). |
| Contrôle direct de l'apporteur sur la fiche | `apporteurParti` nouveau | `collaborateurSollicitable` existant | **`collaborateurSollicitable`** (existant) | Faux seulement si statut ≠ `signe`, `resilieAt` posé, `effaceLe` posé, ou classement ouvert : exactement « parti ». Vrai pendant le préavis. Pas de nouvelle fonction. |
| Filtre des listes / carte (étape 3 de flux) | ajouté | absent | **non fait** | La fenêtre n'existe que si le retrait de la page échoue juste après la prise d'effet ; la fiche, elle, redirige déjà (contrôle direct). Une liste qui montre encore la personne mène à une redirection, jamais à une 404. Hors lot. |
| Retrait par la personne (`personne`) | 307 | 308 | **307** | La personne peut republier sa page ; un 308 la rendrait invisible aux visiteurs déjà passés. |
| Carte de visite `/c/<code>` | inchangée (accueil) | vers le formulaire | **inchangée** | L'accueil est Axion-IA.com, jamais une 404 ; le fichier garantit qu'aucune réponse ne distingue « code inconnu », « page éteinte » et « trop de requêtes ». Ne pas casser cette propriété. |
| Lien d'aperçu expiré | hors périmètre | 307 vers la fiche | **307 vers `/fr/equipe/<slug>`** | Une ligne ; supprime la dernière 404 sous `/fr/equipe/` en `fr`. |
| `not-found.tsx` de #4230 | — | — | **supprimé** | Décision du 20/12 : jamais « Cette page n'est plus en ligne ». |

## 2. Comportement exact par état

Notations :

- **REPLI** = `/fr/contact?depuis=relais-equipe#formulaire`
- **REPLI-ACTIF(slug)** = `/fr/contact?depuis=equipe-<slug>#formulaire` (rattachement EXISTANT, contrôlé côté serveur
  par `resoudreMembreDepuisSource`, inchangé)

### 2.1 Fiche `/fr/equipe/<slug>` (ISR 1 h, inchangé)

| État | Détection (aucune migration) | Réponse | Canonique / robots | Plans du site, `llms`, JSON-LD |
| --- | --- | --- | --- | --- |
| **Actif**, page publiée | `resoudreFicheEquipe` → `membre`, `collaborateurSollicitable` vrai (catégorie `apporteur`) ; formateur, auteur, Williams : pas de contrôle d'apporteur | **200**, page inchangée | inchangés (canonique propre, indexable selon `estIndexable`) | inchangés |
| **Préavis en cours** (résiliation notifiée, pas encore effective) | `membre`, `resilieAt` vide → sollicitable | **200**, inchangé | inchangés | inchangés |
| **Pause d'information**, avenant refusé | `membre`, sollicitable | **200**, inchangé | inchangés | inchangés |
| **Provisoire** visible | `provisoire` | **200**, inchangé | `noindex` (inchangé) | absente (inchangé) |
| **Adresse changée** | `deplace` | **308** → `/fr/equipe/<nouveau>` (inchangé) | — | — |
| **Parti, page encore `publie`** (retrait en échec après la prise d'effet, effacement en cours, classé) | `membre` + `apporteurReseauId` + `collaborateurSollicitable` **faux** | **307** → REPLI | redirection (métadonnées `noindex, nofollow`) | la fiche sort au retrait suivant (passage quotidien, inchangé) |
| **Résilié** (`withdrawnBy = fin_contrat`) | ligne `retire` | **308** → REPLI | redirection | déjà exclue (statut `publie` seul) |
| **Démission** (`demission`), **purge** (`purge`) | ligne `retire` | **308** → REPLI | redirection | déjà exclue |
| **Effacement RGPD** | ligne avec `erasureRequestedAt`, ou aucune ligne et empreinte (`estSlugRedirige`) | **308** → REPLI | redirection | déjà exclue |
| **Retrait par la personne** (`personne`) | ligne `retire` | **307** → REPLI | redirection | déjà exclue ; republication = 200 à la même adresse |
| **Bloqué / « suspendu »** (`blocage`), dépublié console (`admin`), **classé** (`retrait_reseau`) | ligne `retire` | **307** → REPLI | redirection | déjà exclue |
| `withdrawnBy` vide ou inconnu | ligne `retire` | **307** → REPLI | — | — |
| **Jamais publiée** (brouillon, à valider, provisoire éteinte ou retirée) | ligne sans statut `publie`/`retire` servi | **307** → REPLI | — | jamais listée |
| **Slug inconnu**, faute de frappe, auteur inactif, slug mal formé | `null` | **307** → REPLI | — | — |
| Fiche refusée par `fichePublique` (membre ou Williams) | branche existante | **307** → REPLI | — | — |
| Hub de type sans fiche (`/fr/equipe/<type>` vide) | tombe dans `resoudreFicheEquipe` → `null` | **307** → REPLI | — | inchangés |
| Lecture en échec (base stub du build, erreur) | — | **307** → REPLI | — | — |
| Locale `en` | proxy | **301** vers le français (inchangé) | — | — |
| Locale invalide (hors `routing.locales`) | — | `notFound()` **gardé** (seul cas, jamais vu d'un client) | — | — |

Ancienne adresse (`previousSlugs`) d'une fiche retirée : même code que l'adresse actuelle de cette fiche (lecture par
`OR: [{ slug }, { previousSlugs: { has: slug } }]`).

### 2.2 Sous-page « Écrire à » `/fr/equipe/<slug>/contact` (`force-dynamic`, `noindex`, QR imprimés)

Toujours **307**, jamais `permanentRedirect`, jamais `notFound` en `fr`.

| État | Réponse |
| --- | --- |
| Actif ou provisoire visible, interrupteur `equipe.contact_page` allumé | **200**, inchangé |
| Actif ou provisoire visible, interrupteur **éteint** | **307** → REPLI-ACTIF(slug) |
| `deplace` | **307** → `/fr/equipe/<nouveau>/contact` |
| `membre` apporteur non sollicitable | **307** → REPLI |
| Tous les autres états du § 2.1 | **307** → REPLI |

Métadonnées des cas redirigés : `noindex, nofollow` (inchangé).

### 2.3 Aperçu `/fr/equipe/<slug>?apercu=<jeton>`

Jeton absent, invalide ou expiré → **307** → `/fr/equipe/<slug>` (sans paramètre), qui suit le § 2.1. Pas de boucle :
la réécriture vers `apercu` ne se fait que si le paramètre est présent.

### 2.4 `/fr/contact` (cible)

Inchangé : statique (ISR 24 h), canonique `/contact` (le paramètre n'est pas indexé à part), indexable. La variante
`?depuis=relais-equipe` n'apparaît dans aucun plan du site.

## 3. Ce que voit le client

### 3.1 La ligne discrète, texte exact

> Votre message arrive directement chez Axion-IA.com, qui vous répond.

- Une seule ligne, dans la carte du formulaire, juste au-dessus du premier champ.
- `text-fg-muted text-sm`, marge basse `mb-3`. Aucune icône, aucun fond, aucune bordure, aucun `role="alert"` ni
  `aria-live` (elle est là dès le chargement : un lecteur d'écran la lit dans l'ordre).
- **Rendu serveur, masquée par défaut, affichée par CSS** : bloc du formulaire `id="formulaire"` + classe `group` ;
  ligne `hidden group-target:block`. Le fragment `#formulaire` est connu dès la navigation : la ligne est dans la
  première peinture, rien ne bouge (CLS = 0), aucun JavaScript ajouté.
- L'arrivée par `#formulaire` fait descendre la page au formulaire : voulu (le client venait écrire). Ajouter
  `scroll-mt-24` au bloc pour ne pas glisser sous l'en-tête fixe.
- Si le fragment est perdu (navigation interne côté client), la ligne n'apparaît pas : la page reste le formulaire
  normal d'Axion-IA.com, ce qui suffit.
- ⛔ **Si la vérification HTTP (§ 6, E2E 3) montre que `#formulaire` n'est pas dans l'en-tête `location`, ou si la
  capture montre un chevauchement : retirer la ligne, ne PAS la remplacer par un rendu client.** La décision dit
  « au plus ».

### 3.2 Écran après envoi d'un formulaire « Écrire à » ouvert avant le départ

Aucun changement de composant : le repli rend `{ ok: true }` **sans** `equipe`, donc `EcranEnvoyeEcrireA` affiche sa
branche neutre existante :

> C'est envoyé, merci.
> Axion-IA.com a bien reçu votre message et vous répond.

Aucun prénom dans ce texte (vérifié : `src/components/forms/EcranEnvoyeEcrireA.tsx:36-41`).

### 3.3 Supprimé

`src/app/[locale]/equipe/[slug]/not-found.tsx` et son test `__tests__/page-retiree-contact-axion.spec.tsx` (#4230) :
le titre « Cette page n'est plus en ligne » et le texte associé disparaissent. Ne pas les remplacer par un autre
`not-found.tsx`.

## 4. Demandes

| Cas | Enregistrement | Apporteur | Commission |
| --- | --- | --- | --- |
| Formulaire de `/fr/contact?depuis=relais-equipe` | `Submission` normale, `source = "relais-equipe"` | jamais informé | aucune (pas de `TeamMemberDemande`, pas de présentation) |
| « Écrire à » ouvert avant le départ, envoyé après (la course) | action de #4230 : `traiterContactUnifie(copie, { repliAxion: true })`, `source = "relais-equipe"` (au lieu de `"/contact"`), accusé de réception générique | jamais informé | aucune |
| Interrupteur `equipe.contact_page` éteint au moment de l'envoi | **même repli** (au lieu de l'erreur `NON_DISPONIBLE`) | jamais informé | aucune |
| Pendant le préavis | inchangé (demande de page enregistrée, information refusée en aval par `collaborateurSollicitable`, prise refusée par `apporteurAutorise`) | jamais informé (déjà le cas) | aucune |
| **Demandes déjà enregistrées avant le départ** (`TeamMemberDemande` en cours) | **inchangées** : elles restent dans la console, traitées par Axion-IA.com. Aucune écriture, aucune suppression, aucun nouvel e-mail. | plus aucune information (contrôles existants `collaborateurSollicitable` / `decision.ts`) | aucune nouvelle prise possible (`apporteurAutorise`) ; ce qui était déjà réservé suit `executerResiliation`, inchangé |

Seuls deux cas gardent une erreur à l'écran : anti-spam refusé, champs invalides (textes existants). Slug mal formé
(ne peut pas venir d'une vraie page) : `{ ok: false, error: "L'envoi a échoué. Réessayez dans un instant." }` (texte
existant du formulaire) — le texte « Ce formulaire n'est pas disponible… » disparaît du code.

Lecture de `collaborateurSollicitable` en échec au moment de l'envoi : #4230 bascule sur le repli (`.catch(() =>
false)`). **Garder** (échec fermé : rien n'est attribué à une personne sur un doute ; la demande n'est pas perdue).

## 5. Plan d'exécution (codeur, même branche)

Aucune migration, file, tâche planifiée, dépendance ni interrupteur. Aucun `.delete(` (même `Set.delete`) dans `src/`
hors tests. Ne pas toucher : `ActionsFiche.tsx`, `BlocsTransformation.tsx`, `ProfilCollaborateur.tsx`,
`PageHubType.tsx`, `BlocAxionProvisoire.tsx`, `informer.ts`, `src/server/equipe/demandes/copie-interne.ts`,
`carte-resolution.ts`, `src/app/c/**`.

1. `git fetch origin && git checkout claude/repli-axion-sans-apporteur && git merge origin/main` (jamais de rebase).

### Étape 1 — règles pures : `src/lib/equipe/repli-fiche-regles.ts` (nouveau ; ni base, ni `next/*`, ni `server-only`)

```ts
export const DEPUIS_REPLI = "relais-equipe";
export const ANCRE_FORMULAIRE = "formulaire";
export const CIBLE_REPLI = `/fr/contact?depuis=${DEPUIS_REPLI}#${ANCRE_FORMULAIRE}`;
export const LIGNE_REPLI = "Votre message arrive directement chez Axion-IA.com, qui vous répond.";
export type NatureRepli = "definitif" | "temporaire";
// Tableau, pas Set : `.includes`, jamais `.delete` possible.
export const RETRAITS_DEFINITIFS = ["fin_contrat", "demission", "purge"] as const;
export function natureRepli(e: {
  ligne: { status: string; withdrawnBy: string | null; erasureRequestedAt: Date | null } | null;
  empreinte: boolean;
}): NatureRepli;
export function cibleContactActif(slug: string): string; // `/fr/contact?depuis=equipe-${slug}#formulaire`
```

`natureRepli` → `definitif` si `ligne.erasureRequestedAt`, ou `ligne.status === "retire"` et `withdrawnBy` dans
`RETRAITS_DEFINITIFS`, ou `ligne === null && empreinte` ; **sinon `temporaire`** (dont `personne`, `blocage`,
`admin`, `retrait_reseau`, valeur vide ou inconnue, jamais publiée, inconnu).

### Étape 2 — lectures : `src/lib/equipe/repli-fiche.ts` (nouveau, `server-only`)

- `lireNatureRepli(slug): Promise<NatureRepli>` : `teamMember.findFirst({ where: { OR: [{ slug }, { previousSlugs: {
  has: slug } }] }, select: { status, withdrawnBy, erasureRequestedAt } })` ; si aucune ligne, `estSlugRedirige(prisma,
  slug)`. Base stub (`isStubDatabase` / `ouVide`), table absente, erreur → `"temporaire"`. **Ne lève jamais.**
- `ficheApporteurSollicitable(apporteurReseauId: string | null): Promise<boolean>` : `null` (formateur, autre
  catégorie) → `true` ; base stub → `true` ; sinon `collaborateurSollicitable(id)` ; **erreur → `true`** côté page
  (servir la page d'un apporteur actif sur une panne passagère ; l'action garde son échec fermé, § 4).
- `allerAuRepli(slug): Promise<never>` : `lireNatureRepli` puis `permanentRedirect(CIBLE_REPLI)` si `definitif`, sinon
  `redirect(CIBLE_REPLI)` (`next/navigation`). Le `slug` mal formé (> 120 caractères ou hors `[a-z0-9-]`) n'est pas lu
  en base : `redirect(CIBLE_REPLI)` direct.
- `MembrePublic` ne porte pas `apporteurReseauId` : `getPublishedMember` le lit (`collaborateurs.ts:58`) puis le
  retire (l. 77) avant le rendu. Ne pas l'exposer dans `MembrePublic` (objet de rendu) : le lire par une requête
  dédiée `teamMember.findFirst({ where: { slug, status: "publie" }, select: { apporteurReseauId: true } })`
  enveloppée dans `cache()` (une lecture par rendu), via `ouVide`.

### Étape 3 — `src/app/[locale]/equipe/[slug]/page.tsx`

- Garder `notFound()` **seulement** pour `!hasLocale(...)` et `locale !== "fr"` (l. 362-363).
- l. 409 (Williams, `!publique`) → `redirect(CIBLE_REPLI)`.
- l. 459 : `if (!resolu || resolu.type === "retire") notFound();` → `if (!resolu || resolu.type === "retire") return
  allerAuRepli(slug);`.
- Branche `membre` (avant tout rendu) : `if (!(await ficheApporteurSollicitable(<apporteurReseauId>))) redirect(CIBLE_REPLI);`
  (307 : la page peut revenir) ; l. 465 `notFound()` → `redirect(CIBLE_REPLI)`.
- l. 542 `if (resolu.type !== "auteur") notFound();` → `redirect(CIBLE_REPLI)`.
- `generateMetadata` : laisser `noindex, nofollow` pour ces cas.
- Remplacer le commentaire « B3 : … 404 … désindexation plus rapide » (l. 457-458) par : « Décision du 20/12 : jamais
  de 404 sur une fiche. Fin certaine (fin de contrat, démission, purge, effacement) → 308 vers le formulaire
  d'Axion-IA.com ; tout le reste → 307. »
- Vérifier qu'aucun `loading.tsx` n'existe sous `src/app/[locale]/equipe/` (la redirection doit partir en en-tête
  HTTP, pas en balise dans un flux déjà commencé) ; n'en ajouter aucun.

### Étape 4 — `src/app/[locale]/equipe/[slug]/contact/page.tsx`

`lireContexte` rend `{ servir: Contexte } | { vers: string }` selon le § 2.2. La page appelle `redirect(vers)` (307)
au lieu de `notFound()` (l. 173). Importer `redirect` et retirer l'import de `notFound` s'il ne sert plus qu'aux
locales (le garder pour elles).

### Étape 5 — `src/app/[locale]/equipe/[slug]/apercu/page.tsx`

l. 118 `if (!r) notFound();` → `redirect(\`/fr/equipe/${slug}\`)` (slug déjà validé par la route ; sinon
`CIBLE_REPLI`). l. 115 (locale) inchangée.

### Étape 6 — `/contact`

- `src/lib/equipe/source-contact.ts` : `sourceContactDepuis("relais-equipe")` → `"relais-equipe"` (constante importée
  de `repli-fiche-regles.ts`) ; tout le reste inchangé ; jamais une valeur commençant par `equipe-page:`.
- `src/app/[locale]/contact/page.tsx` (ancienne variante, l. 276-288) : sur la carte du formulaire, ajouter
  `id="formulaire"` et `group scroll-mt-24` ; dans `<div className="pt-2">`, avant `<ContactFormDepuis />` :
  `<p className="text-fg-muted mb-3 hidden text-sm group-target:block">{LIGNE_REPLI}</p>`.
- `src/app/[locale]/contact/_v2027/Corps.tsx` (l. 33) : le bloc `cr-carte` porte déjà `id="formulaire"` ; ajouter
  `group scroll-mt-24`, et la même ligne après le `<h2 className="cr-sr">`.
- `ContactFormDepuis.tsx` : **inchangé**.

### Étape 7 — `src/features/unified-contact/actions-equipe.ts` (sur l'état de #4230)

- `repliAxion` : `copie.set("source", DEPUIS_REPLI)` au lieu de `"/contact"`.
- Interrupteur éteint (l. 38) : `return repliAxion(fd)` au lieu de `NON_DISPONIBLE`.
- `NON_DISPONIBLE` ne reste que pour le slug mal formé, avec le texte « L'envoi a échoué. Réessayez dans un instant. ».
  Ajouter ce contrôle de forme en tête (même règle que § Étape 2).
- Corriger le commentaire de #4230 « Sinon (préavis en cours, retrait en cours) » : pendant le préavis l'apporteur
  reste sollicitable ; écrire « Sinon (contrat ayant pris fin, classé, effacé) ou lecture en échec ».
- Le reste de #4230 (option `repliAxion` de `traiter.ts`, schéma `unifiedContactSchemaEquipe`, aucun `equipe`)
  est **gardé tel quel**. Vérifier dans `traiter.ts` que `relais-equipe` part bien dans `details.source` (branche
  l. 495-498 : `data.source` non `equipe-page:` → `{ source: data.source }`).

### Étape 8 — console

`src/app/[locale]/(admin)/[adminPrefix]/collaborateurs/types/page.tsx:27` : libellé `"Absent (404)"` →
`"Absent (renvoi vers le contact)"` ; mettre à jour `tests/e2e/equipe-hubs-type.spec.ts:220` en conséquence.

## 6. Tests

Unitaires (Vitest, base simulée) :

1. `src/lib/equipe/__tests__/repli-fiche-regles.spec.ts` : un cas par ligne du § 2.1 pour `natureRepli` (dont
   `personne` → temporaire, `admin` → temporaire, valeur inconnue → temporaire, empreinte sans ligne → définitif) ;
   `CIBLE_REPLI` exacte ; `cibleContactActif("marie-lyon")` exacte.
2. `src/lib/equipe/__tests__/repli-fiche.spec.ts` : `lireNatureRepli` avec ancienne adresse (`previousSlugs`) → même
   nature que l'adresse actuelle ; base stub → `temporaire` sans appel Prisma ; erreur → `temporaire` ;
   `ficheApporteurSollicitable(null)` → vrai ; erreur → vrai.
3. `src/app/[locale]/equipe/[slug]/__tests__/redirection-page-retiree.spec.tsx` **réécrit** (il porte B3) : un test
   par état du § 2.1 → `redirect` (307) ou `permanentRedirect` (308) avec `CIBLE_REPLI` ; `deplace` → 308 nouvelle
   adresse ; actif et préavis → rendu sans redirection ; apporteur non sollicitable → `redirect` (jamais
   `permanentRedirect`) ; et un test qui parcourt **tous** les types rendus par `resoudreFicheEquipe` plus `null` en
   `fr` et vérifie que `notFound` n'est **jamais** appelé.
4. `resolution-et-robots.spec.tsx`, `contact-sous-page.spec.tsx`, tests d'`apercu` : remplacer les attentes de 404
   par les redirections des § 2.2 et 2.3 ; sous-page : jamais `permanentRedirect`.
5. `src/features/unified-contact/__tests__/contact-equipe.spec.ts` (de #4230) : `verifierRepli` attend
   `d.source === "relais-equipe"` ; ajouter : interrupteur éteint → repli (plus de refus) ; slug mal formé →
   `ok: false`, aucune `Submission`, texte « L'envoi a échoué… ».
6. `src/lib/equipe/__tests__/source-contact.spec.ts` : `relais-equipe` → `relais-equipe` ; `equipe-x` inchangé ;
   aucune entrée ne rend `equipe-page:` hors forme `equipe-<slug>`.
7. `src/app/[locale]/contact/**/__tests__` (rendu serveur des deux variantes) : la ligne est présente avec
   `hidden` et `group-target:block`, le bloc porte `id="formulaire"` et `group` ; texte exact.
8. **Textes refusés** `tests/unit/equipe/repli-textes-refuses.spec.ts` : lit `repli-fiche-regles.ts`,
   `actions-equipe.ts`, les fichiers de `src/app/[locale]/equipe/[slug]/**` (hors `__tests__`) et rend la ligne ;
   échoue sur `/n'est plus en ligne|plus en ligne|introuvable|\b404\b|supprim|n'existe plus|plus disponible|n'est pas
   disponible/i` dans un texte destiné au client ; `LIGNE_REPLI` contient « Axion-IA.com » en entier et ne contient
   ni « retir », « résili », « suspendu », « bloqu », « parti ».
9. **Garde anti-404** `tests/unit/ci/equipe-jamais-404.spec.ts` (lecture de fichiers) : dans
   `equipe/[slug]/page.tsx`, `contact/page.tsx`, `apercu/page.tsx`, tout `notFound()` est sur une ligne qui teste la
   locale ; aucun `permanentRedirect` dans `contact/page.tsx` ; aucun fichier `not-found.tsx` sous
   `src/app/[locale]/equipe/`.
10. Pour chaque garde importante (308 réservé aux fins certaines, contrôle `ficheApporteurSollicitable` de la page,
    repli de l'action à interrupteur éteint, absence de `notFound`) : la retirer une fois, voir le test rougir, la
    remettre. Le noter dans le compte rendu.

E2E (Playwright, `maxRedirects: 0` partout) :

1. `tests/e2e/equipe-publication.spec.ts:215` : avant publication → **307**, `location` se terminant par
   `/fr/contact?depuis=relais-equipe#formulaire` ; après publication → 200 (inchangé). Si le test dépublie ensuite,
   attendre 307 (dépublication console = `admin`).
2. `tests/e2e/equipe-hubs-type.spec.ts:222-225` : hub sans fiche → 307 vers le repli (au lieu de 404).
3. Nouveau : `/fr/equipe/slug-qui-nexiste-pas` → 307 **en en-tête HTTP** (pas une balise de redirection dans un 200),
   `location` contient `#formulaire` ; puis page `/fr/contact?depuis=relais-equipe#formulaire` : la ligne est
   visible, absente sur `/fr/contact`, et la somme des `layout-shift` (PerformanceObserver) vaut 0 ; captures
   mobile 390 px et bureau, deux variantes de `/contact`.
4. Crochet `beforeAll` avec `loginAsAdmin` : `test.setTimeout(240_000)`.

Avant de finir : `tsc`, Prettier 3.9.6, ESLint des fichiers touchés, `vitest related --run`, `tests/unit/ci` en
entier, `tests/unit/a11y/structure-document.spec.ts`, `src/lib/rate-limit.spec.ts`,
`src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts`. Poids :
`/contact` gagne une ligne de texte rendue serveur, aucun JavaScript ; pages `/equipe/*` : aucun JavaScript client
ajouté. PR **en brouillon**, titre et description neutres (aucun motif de départ, aucun nom).

## 7. Effet sur Google (pour mémoire, rien à coder)

- 308 vers `/contact` : l'ancienne adresse quitte l'index ; Google peut la classer « soft 404 ». Effet voulu
  (désindexation), aucune pénalité. Désindexation un peu plus lente qu'avec un 404 : abandon assumé de B3.
- 307 : l'adresse peut rester connue quelque temps ; si la page revient, elle reprend sa place sans perte.
- Signal IndexNow au retrait (`signalerRetraitAuxMoteurs`) : gardé, il fait revenir le robot qui voit la redirection.
- Search Console : les adresses `/fr/equipe/*` passent de « Introuvable (404) » à « Page avec redirection » ou
  « Soft 404 ». Attendu, à ne pas « corriger ». Effacement RGPD urgent : outil « Suppressions » à la main.
