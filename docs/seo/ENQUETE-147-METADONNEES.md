# Enquête 147 : les métadonnées de la page quittée restent dans le `head`

Date : 24/12/2026. Versions : Next 16.5.2, qui embarque son propre React (`19.3.0-canary-89d7b2b4-20261123`).
C'est ce React-là qui tourne dans le navigateur, pas le `react-dom` 19.2.8 de `package.json`.

## En bref

- **Le défaut** : si l'on clique sur un lien interne juste après l'ouverture d'une page, avant que React ait repris ses
  métadonnées, le titre, la description, `robots`, la canonique et les balises `og:` de la page quittée restent dans le
  `head`, à côté de ceux de la nouvelle page.
- **La cause est prouvée** : un oubli de React, que toute application Next de cette version peut rencontrer.
- **Le correctif** : `src/components/nav/MenageMetadonnees.tsx`, monté une fois dans le layout `[locale]`.
- **L'effet réel est faible** : voir plus bas.

## Mesures avant correctif

Site construit comme en production, Chromium, 10 essais par case, vers `/fr/tarifs`. Nombre d'essais où au moins une
balise est en double (`title`, `description`, `robots`, canonique : toujours les quatre ensemble, 2 au lieu de 1).

| Départ         | Processeur  | Clic dès que React tient le lien | Clic de souris dès que la page est lisible | Clic après 3 s |
| -------------- | ----------- | -------------------------------- | ------------------------------------------ | -------------- |
| `/fr/contact`  | normal      | 10 / 10                          | 2 / 10                                     | 0 / 10         |
| `/fr/contact`  | ralenti 4 × | 10 / 10                          | 10 / 10                                    | non mesuré     |
| `/fr/contact`  | ralenti 6 × | 10 / 10                          | 10 / 10                                    | non mesuré     |
| `/fr/a-propos` | normal      | 10 / 10                          | 0 / 10                                     | 0 / 10         |
| `/fr/a-propos` | ralenti 4 × | 10 / 10                          | 10 / 10                                    | non mesuré     |
| `/fr/a-propos` | ralenti 6 × | 10 / 10                          | 10 / 10                                    | non mesuré     |

Le défaut existe donc **aussi à vitesse normale**, contrairement à ce qui avait été noté d'abord. Ce qui compte est
de cliquer dans une fenêtre, dont la durée a été mesurée sur `/fr/contact` (8 essais) :

| Processeur  | React tient le lien après | Fenêtre avant la reprise des métadonnées (min, médiane, max) |
| ----------- | ------------------------- | ------------------------------------------------------------ |
| normal      | environ 0,25 s            | 10 ms, **31 ms**, 40 ms                                      |
| ralenti 4 × | environ 0,8 s             | 163 ms, **182 ms**, 284 ms                                   |
| ralenti 6 × | environ 1,3 s             | 288 ms, **385 ms**, 529 ms                                   |

Un clic plus tôt que la fenêtre recharge la page entière (pas de défaut). Un clic plus tard est sain. Un clic de souris
donné trop tôt peut attendre que la page réponde, puis tomber dans la fenêtre : d'où les 10 / 10 du robot de test.

## La cause, étape par étape

Chemins sous `node_modules/next/dist/`. « Client » désigne `compiled/react-dom/cjs/react-dom-client.production.js`.

1. `lib/metadata/metadata.js:97-116` : Next rend les métadonnées dans `<div hidden><Suspense name="Next.Metadata">`.
2. `compiled/react-dom/cjs/react-dom-server.edge.production.js:1884-1901` (titre ; même principe pour `meta` et `link`)
   puis `:7395-7397` : le serveur sort ces balises du `Suspense` et les écrit dans le `head`. Il ne reste dans la page
   que `<div hidden=""><!--$--><!--/$--></div>`, vide.
3. Client `:7177-7207` : au démarrage, React ne reprend pas le contenu d'un `Suspense`. Il en garde une image
   « déshydratée » et le remet à plus tard. Jusque-là, il ne sait pas que des balises du `head` en dépendent.
4. `client/components/app-router.js:385` et `client/components/router-reducer/create-segment-key.js:30-34` : le bloc des
   métadonnées porte une clé tirée de la route. Changer de route détruit l'ancien bloc et en crée un neuf.
5. Client `:10273-10288` : pour détruire le `<div hidden>`, React met `hostParent` à `null` avant de visiter ses enfants.
6. Client `:10319-10333` : le `Suspense` déshydraté (`case 18`) n'agit que si `hostParent` n'est pas `null`. **Il ne fait
   donc rien.** Même sans cela, il n'effacerait que les nœuds situés entre ses deux commentaires, pas ceux du `head`.
7. Client `:10237-10251` : le retrait d'une balise du `head` n'existe que pour une balise déjà reprise (`case 26`).
8. Client `:10594-10607` et `:10683-10685` : la nouvelle page crée ses balises. Le nouveau titre est posé **avant**
   l'ancien, la nouvelle canonique **après** l'ancienne.

### Ce qui est prouvé

- Les huit étapes sont lues dans le code installé.
- Au moment du clic, le titre n'était pas repris par React dans les essais « dès que React tient le lien ».
- L'étape 6 a été **observée** : une trace ajoutée au `case 18` d'une application Next de deux pages, sans rien de notre
  code, montre `hostParent = null`, le parent `<div hidden=""><!--$--><!--/$--></div>`, et l'ancien titre encore dans le
  `head`. Cette petite application a le défaut 5 fois sur 5, et 0 fois sur 5 si l'on attend. Rien ne vient donc du site.
- Le même défaut se reproduit avec React 19.2.8 seul, sans Next : c'est l'un des tests unitaires.

### Ce qui est supposé

- Que React ou Next le corrigera un jour. Aucun ticket public n’a été cherché.
- Que Safari et Firefox sont touchés aussi : le code est le même, mais ils n'ont pas été essayés.

## Les options de Next

| Option                               | Résultat                                                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `htmlLimitedBots: /.*/`              | **Essayée** (petite application) : défaut identique, 5 / 5. Le `Suspense` reste, seul un bloqueur s'ajoute. |
| `experimental.hydrationChangeEvent`  | Lue, non essayée : fait passer au React expérimental, dont le `case 18` est le même (`:10859`).             |
| `experimental.parallelRouteMetadata` | Lue, non essayée : ne concerne que les routes parallèles.                                                   |

Aucune option de la documentation locale n'évite le défaut.

## Le correctif

Au montage, le composant note les métadonnées présentes dans le HTML de départ. Quand un nouveau titre créé par React
arrive dans le `head`, il retire celles que React n'a jamais reprises, puis il s'arrête pour de bon : les pages suivantes
sont posées par React, qui les retire lui-même.

- **Balises visées** : titre, `description`, `keywords`, `author`, `robots`, `googlebot`, `twitter:*`, `og:*`,
  `article:*`, canonique, `hreflang`. Jamais les icônes, feuilles de style, scripts, préchargements, JSON-LD, flux RSS.
- **Jamais une balise de la page courante** : une balise reprise par React est gardée, et rien ne bouge tant que le titre
  d'une autre page n'est pas là.
- **HTML servi inchangé pour les balises** : le composant ne rend rien et n'agit qu'après une navigation interne.
- **Sûr si React change** : il repère les balises reprises à la clé interne `__reactFiber$…`. Si ce nom change, il ne
  retire plus rien (testé) ; le défaut reviendrait, et le test e2e le dirait.

### Mesures après correctif

- Les 14 séries du premier tableau rejouées à l'identique : **0 défaut sur 140 essais**, contre 102 avant.
- Clic précoce, puis retour, avance et troisième page, à 1280 et 390 px : toujours une seule canonique, la bonne. Avant,
  l'ancienne suivait le visiteur sur toutes les pages, jusqu'au rechargement.
- Décalage visuel sur ce parcours : 0 avant, 0 après.
- Balises du `head` dans le HTML servi de `/fr/contact` : identiques avant et après.
- Poids : le fichier du layout prend 262 octets compressés (7 265 à 7 527). `bundle:check` vert : public 301,05 puis
  301,08 kB (limite 304), socle partagé 129,56 puis 129,57 kB (limite 139).

### Limites

- Il couvre les pages sous `src/app/[locale]`. Les quelques pages hors de ce layout (`/tour-france-ia`, espaces à jeton)
  n'ont pas le composant.
- Les icônes et `p:domain_verify` de la première page restent en double dans ce cas : mêmes valeurs, sans effet.
- À retirer quand Next aura corrigé : enlever `<MenageMetadonnees />` et vérifier que le test e2e reste vert.

## L'effet réel du défaut

- **Visiteurs** : rien de visible. L'onglet affiche le bon titre, car le nouveau est posé en premier (mesuré). L'adresse
  et le contenu sont justes. Le défaut disparaît au premier rechargement.
- **Robots** : aucun effet connu. Un robot charge chaque adresse directement et reçoit le HTML du serveur, qui n'a
  qu'une balise de chaque. Il faudrait un robot qui exécute le JavaScript ET clique dans la page.
- **Partage par lien** : les aperçus (réseaux, messageries) sont fabriqués à partir de l'adresse, chargée à neuf. Pas
  d'effet. Seul doute : certains boutons « Partager » de navigateurs mobiles liraient la canonique de la page ouverte ; ils
  pourraient alors proposer l'adresse de la page précédente. **Non vérifié.**
- **Outils** : une extension ou un script qui lit la canonique dans la page peut lire la mauvaise.

C'est donc un défaut de propreté, rare sur un ordinateur, plus probable sur un téléphone lent. Aucune perte de
référencement ne lui a été attribuée, et il ne faut pas en attendre un gain.
