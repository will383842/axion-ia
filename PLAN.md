# Plan — bascule vers Axion-IA.com quand la page d'un collaborateur n'est plus servie (angle référencement et technique)

Branche de conception, aucun fichier du dépôt n'est modifié ici. Base lue : `origin/main` au commit `6b6fe0bbc8`.

## 0. Décision à appliquer

Un client ne tombe **jamais** sur une page vide, une page 404 ou un texte du type « cette page n'est plus en ligne ».
L'adresse **bascule tout de suite** vers le formulaire d'Axion-IA.com, avec au plus une ligne discrète. Même règle
pour un collaborateur bloqué ou suspendu. Cela **remplace** la décision B3 (404 pour désindexer vite) sur
`/fr/equipe/<slug>` et `/fr/equipe/<slug>/contact`.

## 1. Ce que fait le code aujourd'hui (lu, pas supposé)

| Endroit                                                                        | Comportement actuel                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/[locale]/equipe/[slug]/page.tsx` (ISR 1 h)                            | `deplace` → `permanentRedirect` (308) ; `retire` ou `null` → `notFound()` (404, décision B3) ; fiche refusée par `fichePublique` → 404 ; auteur inactif → 404.                                                                                                                                                                                                                                                                         |
| `resoudreFicheEquipe` (`src/lib/equipe/collaborateurs.ts:208`)                 | ordre : `williams` → membre `publie` non effacé → page provisoire visible → ancienne adresse (`previousSlugs`) → auteur actif → `retire` si l'empreinte du slug est dans `team_member_redirections` → sinon `null`. Ne lit **pas** l'état du contrat.                                                                                                                                                                                  |
| `.../[slug]/contact/page.tsx` (`force-dynamic`, `noindex`)                     | interrupteur `equipe.contact_page` éteint, page absente, retirée, non apporteur → `notFound()`.                                                                                                                                                                                                                                                                                                                                        |
| `.../[slug]/apercu/page.tsx`                                                   | jeton invalide ou expiré → 404 (lien interne, jamais donné à un client).                                                                                                                                                                                                                                                                                                                                                               |
| `submitContactEquipeAction` (`src/features/unified-contact/actions-equipe.ts`) | fiche disparue entre l'ouverture et l'envoi → erreur « Ce formulaire n'est pas disponible. Écrivez-nous depuis la page Contact. » : **le message tapé est perdu**. Fiche encore `publie` mais contrat fini → la demande est quand même rattachée à la fiche (l'information est refusée plus loin par `collaborateurSollicitable`).                                                                                                     |
| `/c/<code>` (QR des cartes, `src/app/c/[[...code]]/route.ts`)                  | 302 `no-store` ; apporteur résilié, effacé, classé, code désactivé → **accueil**.                                                                                                                                                                                                                                                                                                                                                      |
| Affiche Journée IA                                                             | QR vers `/fr/equipe/<slug>` si pas de carte (`affiche-journee-ia-donnees.ts:68`).                                                                                                                                                                                                                                                                                                                                                      |
| `/contact?depuis=equipe-<slug>`                                                | `sourceContactDepuis` → source `equipe-page:<slug>` ; `resoudreMembreDepuisSource` ne rattache que si la fiche est `membre` publiée.                                                                                                                                                                                                                                                                                                   |
| Plans du site (`sitemaps/equipe.xml`, `images-equipe.xml`)                     | fiches `publie` seulement : une fiche retirée en sort déjà.                                                                                                                                                                                                                                                                                                                                                                            |
| Retraits                                                                       | `retirerPageEquipeDeLApporteur` : statut `retire`, `withdrawnBy` = `personne`, `fin_contrat` (à la prise d'effet, jamais pendant le préavis), `retrait_reseau`, `purge`, `demission`, `blocage` ; empreinte notée (`retrait` ou `fin_contrat`) si la page a été publiée ; revalidation + purge du cache + signal IndexNow. Dépublication console : `withdrawnBy = "admin"`. Effacement RGPD : ligne supprimée, empreinte `effacement`. |
| « Suspendu / bloqué »                                                          | il n'existe pas d'état « suspendu » de l'apporteur dans le schéma. Le geste console « Retirer la page et couper les demandes » (`page-provisoire-retrait.ts`, motif `blocage` ou `demission`) retire la page et met l'information en pause. Le « classement » (`apporteur_reseau_retrait`, réversible par `remisLe`) est refusé pour un contrat signé. Un avenant refusé ne touche pas la page.                                        |
| Préavis                                                                        | `resilieAt` n'est posé qu'**à la prise d'effet** : pendant le préavis, l'apporteur est actif, la page reste, rien ne change.                                                                                                                                                                                                                                                                                                           |

Vérifié dans les tests e2e : depuis cette route, `notFound()` rend un vrai 404 (`equipe-publication.spec.ts:215`)
et `permanentRedirect` un vrai 308 avec `location` (`equipe-hubs-type.spec.ts:311-318`). Il n'y a pas de
`loading.tsx` sous `[locale]/equipe` : la redirection part bien en en-tête HTTP, pas en balise côté navigateur
(la doc locale de Next, `guides/streaming.md`, prévient que ce serait le cas si le flux avait commencé).

## 2. La solution

### 2.1 Une seule adresse de repli, neutre

`/fr/contact?depuis=relais-equipe#formulaire`

- **Formulaire d'Axion-IA.com directement**, pas une page intermédiaire : le client voulait écrire, il écrit.
- `relais-equipe` ne commence **pas** par `equipe-` : `sourceContactDepuis` ne le transforme jamais en
  `equipe-page:<slug>`, donc **aucun rattachement**, aucune commission, aucune copie liée à l'apporteur. L'adresse
  ne contient ni prénom ni slug.
- Canonique de `/contact` inchangée (`/contact`) : la variante avec paramètre n'est pas indexée à part.
- `#formulaire` : identifiant posé sur le bloc du formulaire (ancienne et nouvelle version 2027 de `/contact`). Le
  navigateur descend directement au formulaire.

Pourquoi pas la page du département ou la liste `/equipe` : elles obligent le client à chercher quelqu'un d'autre,
et elles montreraient d'autres prénoms à la place de celui qu'il cherchait. Pourquoi pas l'accueil : le client a
scanné ou tapé l'adresse **pour écrire**.

### 2.2 La ligne discrète

- Texte exact : **« Votre message arrive directement chez Axion-IA.com, qui vous répond. »**
- Emplacement : une ligne juste au-dessus du premier champ du formulaire de `/contact`, dans la carte du formulaire.
- Taille : `text-sm`, couleur `text-fg-muted`, sans icône, sans fond, sans bordure, sans `role="alert"`.
- Jamais de prénom, de raison, ni « n'est plus en ligne », « introuvable », « 404 », « supprimé ».
- **Affichage sans JavaScript et sans décalage de mise en page (CLS = 0)** : la ligne est rendue côté serveur dans
  `/contact` (qui reste statique, ISR 24 h), masquée par défaut, et affichée par la pseudo-classe CSS `:target`
  quand l'adresse se termine par `#formulaire` (Tailwind v4 : `group` sur le bloc `id="formulaire"`, `hidden
group-target:block` sur la ligne). Le fragment est connu dès le premier rendu : la ligne est là d'emblée, rien ne
  bouge. Lire `?depuis=` côté navigateur pour l'afficher ferait apparaître la ligne après l'hydratation, donc un
  décalage : **interdit**.
- Si le fragment est perdu (navigation interne), la ligne n'apparaît pas : la page reste le formulaire normal
  d'Axion-IA.com, ce qui suffit.
- Repli si l'essai montre que le fragment ne survit pas à la redirection : **pas de ligne du tout** (la décision
  dit « au plus »). Ne pas la remplacer par un rendu client.

### 2.3 Codes HTTP par état

Règle : **307 dès qu'un retour est possible ou que l'état est douteux ; 308 seulement quand la fin est certaine.**

Raison technique : un 308 (comme un 301) peut être gardé en mémoire **par le navigateur** sans limite de temps ; si
la page revient, ce visiteur continuerait d'être renvoyé au formulaire. Un 307 n'est jamais gardé par le navigateur
sans en-tête de fraîcheur explicite. Côté Cloudflare et ISR, les deux sont purgés par la revalidation existante.

| État                                                                                                                                                                                  | Adresse `/fr/equipe/<slug>`                                      | Code    | Effet Google                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------- |
| Apporteur actif, page publiée                                                                                                                                                         | page servie                                                      | 200     | inchangé                                                                                    |
| Préavis en cours (`resilieAt` vide)                                                                                                                                                   | page servie                                                      | 200     | inchangé (l'apporteur travaille encore)                                                     |
| Avenant refusé, information en pause                                                                                                                                                  | page servie                                                      | 200     | inchangé (le formulaire part déjà chez Axion-IA.com seule)                                  |
| Adresse changée (`deplace`)                                                                                                                                                           | nouvelle adresse                                                 | 308     | inchangé                                                                                    |
| Fin de contrat effective (`withdrawnBy = fin_contrat`)                                                                                                                                | repli                                                            | **308** | l'adresse sort de l'index au prochain passage, remplacée par `/contact`                     |
| Démission (`demission`)                                                                                                                                                               | repli                                                            | **308** | idem                                                                                        |
| Retrait par la personne (`personne`), purge (`purge`)                                                                                                                                 | repli                                                            | **308** | idem                                                                                        |
| Effacement RGPD (pas de ligne, empreinte `effacement`, ou `erasureRequestedAt`)                                                                                                       | repli                                                            | **308** | idem ; pour un retrait urgent : outil « Suppressions » de la Search Console, à la main      |
| Bloqué (`blocage`), dépublié depuis la console (`admin`), classé (`retrait_reseau`)                                                                                                   | repli                                                            | **307** | l'adresse reste connue quelque temps ; si la page revient, elle reprend sa place sans perte |
| Page publiée mais apporteur plus sollicitable (`collaborateurSollicitable` faux : statut ≠ `signe`, `resilieAt`, `effaceLe`, classement ouvert) — fenêtre avant le retrait de la page | repli                                                            | **307** | page servie de nouveau dès que l'état revient                                               |
| Page provisoire masquée (interrupteur, accord, délai)                                                                                                                                 | repli                                                            | **307** | jamais indexée (`noindex`), aucun enjeu                                                     |
| Page jamais publiée (`brouillon`, `a_valider`)                                                                                                                                        | repli                                                            | **307** | jamais indexée                                                                              |
| Auteur inactif, fiche refusée par `fichePublique`                                                                                                                                     | repli                                                            | **307** | —                                                                                           |
| Slug inconnu (faute de frappe, adresse inventée)                                                                                                                                      | repli                                                            | **307** | une adresse sans page n'a jamais été indexée                                                |
| Langue autre que `fr`                                                                                                                                                                 | inchangé (le proxy renvoie déjà `/en/*` en 301 vers le français) | —       | —                                                                                           |

Au moindre doute (lecture en échec, base stub du build) : **307**.

**Soft 404.** Google peut classer une redirection vers une page sans rapport comme « soft 404 ». Ici l'effet est le
même que celui recherché par B3 : l'ancienne adresse quitte l'index. Aucune pénalité pour le site ; la Search
Console montrera ces adresses sous « Page avec redirection » ou « Soft 404 » : c'est attendu, à ne pas « corriger ».

**Plans du site** : inchangés (fiches `publie` seulement). **JSON-LD** : une redirection n'émet rien ; aucune autre
page ne cite une fiche non publiée (hub, carte, Williams, llms lisent les fiches publiées). **IndexNow** : le signal
de retrait existant reste utile (le moteur repasse et voit la redirection).

**Fuite d'information** : 307 et 308 ne disent rien au client. Un slug inconnu et un collaborateur bloqué rendent la
même réponse (307, même adresse) : on ne peut pas distinguer « bloqué » de « n'a jamais existé ».

### 2.4 Sous-page `/fr/equipe/<slug>/contact` (QR imprimés)

Toujours **307** (sous-page `noindex`, lue à chaque visite : aucun enjeu de référencement, et l'interrupteur peut
changer).

| Cas                                                                                       | Cible                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Apporteur actif, interrupteur allumé                                                      | page servie (200), inchangé                                                                                                                                                    |
| Apporteur actif ou page provisoire visible, interrupteur `equipe.contact_page` **éteint** | `/fr/contact?depuis=<depuisDeLaFiche(slug)>#formulaire` : même rattachement que le bouton « Écrire à Axion-IA.com » de la fiche (comportement existant de `liensContactFiche`) |
| Tous les autres états du tableau 2.3                                                      | `/fr/contact?depuis=relais-equipe#formulaire`                                                                                                                                  |

### 2.5 Carte de visite `/c/<code>`

Code valide mais apporteur plus actif (résilié, effacé, classé) ou page retirée : **`/fr/contact?depuis=relais-equipe#formulaire`**
au lieu de l'accueil. Code désactivé depuis la console, code inconnu, adresse mal formée, limite dépassée :
**accueil**, inchangé. Reste 302 `no-store` (la cible change au scan).

### 2.6 Lien d'aperçu expiré

`/fr/equipe/<slug>?apercu=<jeton invalide>` → 307 vers `/fr/equipe/<slug>` (sans paramètre), qui suit ensuite le
tableau 2.3. Plus jamais de 404 sur cette adresse. Pas de boucle : la réécriture vers `apercu` ne se fait que si le
paramètre est présent.

### 2.7 Où part la demande

- Arrivée par le repli : formulaire général d'Axion-IA.com, source `relais-equipe`. **Axion-IA.com seule** : demande
  dans la console comme tout contact, accusé de réception standard (« Axion-IA.com a bien reçu votre message et vous
  répond. »), **aucun rattachement à la fiche, aucune commission, aucun e-mail ni coordonnée à l'apporteur**.
- Le régime de reprise dans la console (s'il est créé par un autre chantier) se branchera sur cette source ; ce plan
  ne l'exige pas.

### 2.8 Course « page ouverte avant, envoi après »

`submitContactEquipeAction` relit l'état **au moment de l'envoi** :

1. slug mal formé → refus (ne peut pas venir d'une vraie page) ;
2. fiche `membre` publiée **et** `collaborateurSollicitable(apporteurId)` vrai → chemin actuel, inchangé ;
3. page provisoire visible → chemin actuel, inchangé ;
4. **tout le reste** (fiche disparue, retirée, bloquée, contrat fini, interrupteur éteint entre-temps) → la demande
   est **acceptée** et traitée comme un contact d'Axion-IA.com seul : `traiterContactUnifie(copie)` **sans** l'option
   `equipe`, avec `source = "relais-equipe"`. Le client voit l'écran standard « C'est envoyé, merci. Axion-IA.com a
   bien reçu votre message et vous répond. » (`EcranEnvoyeEcrireA`, branche `issue` absente) : **son message n'est
   jamais perdu**, et on ne lui dit rien de l'apporteur.
5. Lecture de `collaborateurSollicitable` en échec → chemin actuel (le contrôle `dossierActif` existant ferme déjà
   l'information en cas de doute) : on ne fait pas perdre une demande à un apporteur actif sur une panne passagère.

## 3. Plan d'exécution (codeur)

**Sans migration.** Tout se lit dans des colonnes existantes (`team_members.status`, `withdrawn_by`,
`erasure_requested_at`, `previous_slugs`, `team_member_redirections.motif`, état du dossier).

Ne pas toucher : `ActionsFiche.tsx`, `BlocsTransformation.tsx`, `ProfilCollaborateur.tsx`, `PageHubType.tsx`,
`BlocAxionProvisoire.tsx` (autre chantier en cours), `informer.ts`, `src/server/equipe/demandes/copie-interne.ts`.
Aucun interrupteur nouveau ni allumé.

### Étape 1 — règles pures : `src/lib/equipe/repli-fiche-regles.ts` (nouveau, sans base)

```ts
export const DEPUIS_REPLI = "relais-equipe";
export const ANCRE_FORMULAIRE = "formulaire";
export const CIBLE_REPLI = `/fr/contact?depuis=${DEPUIS_REPLI}#${ANCRE_FORMULAIRE}`;
export const LIGNE_REPLI = "Votre message arrive directement chez Axion-IA.com, qui vous répond.";
export type NatureRepli = "definitif" | "temporaire";
export const RETRAITS_DEFINITIFS = new Set(["fin_contrat", "demission", "personne", "purge"]);
export function natureRepli(e: {
  ligne: { status: string; withdrawnBy: string | null; erasureRequestedAt: Date | null } | null;
  motifEmpreinte: string | null;
}): NatureRepli;
export function cibleContactActif(slug: string): string; // `/fr/contact?depuis=${depuisDeLaFiche(slug)}#formulaire`
```

`natureRepli` : `definitif` si `ligne.erasureRequestedAt`, ou `ligne.status === "retire"` et `withdrawnBy` dans
`RETRAITS_DEFINITIFS`, ou pas de ligne et `motifEmpreinte` dans `effacement` / `fin_contrat` ; **sinon
`temporaire`**.

### Étape 2 — lectures : `src/lib/equipe/repli-fiche.ts` (nouveau)

- `lireNatureRepli(slug): Promise<NatureRepli>` : une lecture `teamMember.findFirst({ where: { OR: [{ slug }, {
previousSlugs: { has: slug } }] }, select: { status, withdrawnBy, erasureRequestedAt } })` et, si aucune ligne,
  le motif de l'empreinte. Base stub (`isStubDatabase`), table absente, erreur → `"temporaire"`. Ne lève jamais.
- Dans `src/lib/equipe/redirections.ts` : ajouter `motifSlugRedirige(client, slug): Promise<string | null>` (même
  garde que `estSlugRedirige`, `select: { motif: true }`). `estSlugRedirige` inchangée.
- `ficheSollicitable(slug): Promise<boolean>` : lit `apporteurReseauId` de la fiche publiée ; pas d'apporteur
  (formateur, autre catégorie) → `true` ; sinon `collaborateurSollicitable` (`src/server/reviews/collaborateur-actif.ts`).
  Base stub → `true`. Erreur → `true` côté page (on sert la page), mais l'action utilise sa propre règle (2.8 point 5).
- `allerAuRepli(slug): Promise<never>` : `lireNatureRepli` puis `permanentRedirect(CIBLE_REPLI)` si `definitif`,
  sinon `redirect(CIBLE_REPLI)` (`next/navigation`).

### Étape 3 — `src/app/[locale]/equipe/[slug]/page.tsx`

- Garder `notFound()` **seulement** pour locale ≠ `fr`.
- Remplacer `if (!resolu || resolu.type === "retire") notFound();` par `await allerAuRepli(slug)`.
- Branche `membre` : avant le rendu, `if (resolu.membre.category === "apporteur" && !(await ficheSollicitable(slug)))
await allerAuRepli(slug);` (lu avec `cache()` comme les autres lectures) ; `if (!publique || …) notFound()` →
  `allerAuRepli(slug)`.
- `if (resolu.type !== "auteur") notFound();` → `allerAuRepli(slug)`.
- `generateMetadata` : laisser `noindex, nofollow` pour ces cas (sans effet sur une redirection, sans risque).
- Remplacer le commentaire « 404 : la désindexation est plus rapide » par la règle 2.3.

### Étape 4 — `src/app/[locale]/equipe/[slug]/contact/page.tsx`

`lireContexte` rend une décision `{ servir: Contexte } | { vers: string }` : interrupteur éteint et fiche active ou
provisoire visible → `cibleContactActif(slug)` ; contexte absent → `CIBLE_REPLI`. La page appelle `redirect()` (307)
au lieu de `notFound()`. Fiche `membre` dont `ficheSollicitable` est faux → `CIBLE_REPLI`.

### Étape 5 — `src/app/[locale]/equipe/[slug]/apercu/page.tsx`

Jeton invalide → `redirect(\`/fr/equipe/${slug}\`)`.

### Étape 6 — `/contact`

- `src/lib/equipe/source-contact.ts` : `sourceContactDepuis("relais-equipe")` → `"relais-equipe"` (constante
  exportée) ; tout le reste inchangé. Jamais `equipe-page:`.
- `src/app/[locale]/contact/page.tsx` (ancienne version) : envelopper le formulaire (`<ContactFormDepuis />`)
  dans `<div id="formulaire" className="group scroll-mt-24">` (aucun `id="formulaire"` n'y existe aujourd'hui).
  `src/app/[locale]/contact/_v2027/Corps.tsx` : le bloc `<div className="cr-carte" id="formulaire">` existe déjà,
  lui ajouter `group`. Dans les deux, juste avant le formulaire :
  `<p className="text-fg-muted mb-3 hidden text-sm group-target:block">{LIGNE_REPLI}</p>`.

### Étape 7 — `src/features/unified-contact/actions-equipe.ts`

Appliquer 2.8. Isoler la décision dans une fonction pure testable (`choisirChemin(...)` → `"page" | "provisoire" |
"axion"`). Chemin `axion` : copie du `FormData`, `source = "relais-equipe"`, `traiterContactUnifie(copie)` sans
second argument. Interrupteur éteint au moment de l'envoi → chemin `axion` (et plus `NON_DISPONIBLE`).

### Étape 8 — `src/features/apporteurs-reseau/carte-resolution.ts`

Dans `cibleDuScan`, distinguer `REPLI_CONTACT` (apporteur plus actif, classement ouvert, fiche absente ou retirée
alors que le code est valide) et `ACCUEIL` (code désactivé, inconnu, mal formé, limite). Mettre à jour le
commentaire d'en-tête de `src/app/c/[[...code]]/route.ts`.

### Étape 9 — tests

Unitaires (Vitest, base simulée) :

1. `repli-fiche-regles.spec.ts` : un cas par ligne du tableau 2.3 pour `natureRepli` ; doute → `temporaire`.
2. `[slug]/__tests__/redirection-page-retiree.spec.tsx` (réécrit, il porte B3) : un test **par état** du tableau
   2.3, attendu `redirect` (307) ou `permanentRedirect` (308) vers `CIBLE_REPLI` ; `deplace` → 308 vers la nouvelle
   adresse ; actif → rendu sans redirection ; et un test qui parcourt **tous** les types rendus par
   `resoudreFicheEquipe` plus `null` en `fr` et vérifie que `notFound` n'est **jamais** appelé.
3. `resolution-et-robots.spec.tsx`, `contact-sous-page.spec.tsx`, `apercu/__tests__` : remplacer les attentes de
   404 par les redirections (2.4, 2.6).
4. `actions-equipe` : actif → `traiterContactUnifie` reçoit `equipe` ; non sollicitable, retirée, `null`,
   interrupteur éteint → appelée **sans** `equipe`, `source === "relais-equipe"`, résultat `ok: true` ;
   `enregistrerDemandePage` jamais appelée ; lecture en échec → chemin actuel.
5. `source-contact` : `relais-equipe` ne rend jamais une valeur qui commence par `equipe-page:`.
6. `carte-resolution` : code valide + résilié / effacé / classé → `REPLI_CONTACT` ; désactivé, inconnu → accueil.
7. **Textes refusés** (`tests/unit/equipe/repli-textes-refuses.spec.ts`) : `LIGNE_REPLI`, le texte d'erreur de
   l'action, et le rendu HTML de la ligne ne contiennent ni « n'est plus en ligne », « plus en ligne »,
   « introuvable », « 404 », « supprim », « n'existe plus », « plus disponible », « retiré », « résili »,
   « suspendu », « bloqué », « parti » ; ils contiennent « Axion-IA.com » en entier ; aucun prénom.
8. Garde : retirer une fois la vérification `ficheSollicitable` de la page et de l'action, voir les tests 2 et 4
   rougir, la remettre.

E2E (Playwright) :

- `tests/e2e/equipe-publication.spec.ts:215` : après dépublication, attendre `307` (`maxRedirects: 0`) et un
  `location` qui finit par `/fr/contact?depuis=relais-equipe#formulaire`. Si la console permet de republier une fiche
  retirée, ajouter le retour : republier → `200` sur la même adresse.
- `tests/e2e/equipe-hubs-type.spec.ts:222-225` : un hub sans fiche n'est plus 404 mais 307 vers le repli.
- Nouveau test sur `/fr/contact?depuis=relais-equipe#formulaire` : la ligne est visible, absente sur `/fr/contact`, et
  la somme des `layout-shift` (PerformanceObserver) vaut 0.
- Vérifier sur une vraie réponse (pas un rendu de composant) que le code est 307/308 **en en-tête** et non une
  balise de redirection dans un 200, et que le fragment `#formulaire` est bien dans `location`.

Avant de finir : `tsc`, Prettier, ESLint des fichiers touchés, `vitest related --run`, `tests/unit/ci` en entier et
les quatre tests fixes des règles du dépôt. Poids : seule `/contact` gagne une ligne de texte, aucun JavaScript.

## 4. Points à surveiller après mise en ligne

- Search Console : les adresses `/fr/equipe/*` passent de « Introuvable (404) » à « Page avec redirection » ou
  « Soft 404 ». Attendu.
- Effacement RGPD urgent : demander la suppression dans la Search Console à la main (le 308 fait le reste).
- Un commentaire de `src/app/[locale]/equipe/[slug]/page.tsx` et de `page-provisoire-retrait.ts` dit « 404 » :
  à remettre à jour avec la règle 2.3.
