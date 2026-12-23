# Cartes de visite des apporteurs : plan d'exécution (à appliquer tel quel)

Rédigé le 08/12/2026 sur origin/main `015aa82e4`. Entrées qui font foi : `plan.md` § 7 (décisions validées) et
`maquette-carte-visite.html` (exemples 1 et 2). Dépôt : `C:\Users\willi\Documents\Projets\Axion-IA\axionia`.

## 0. Règles pour la routine qui applique ce plan

- Lire le code sur origin/main au moment du codage (`git fetch origin main`) et REVÉRIFIER les signatures du § 1 :
  d'autres sessions fusionnent ce soir sur les pages collaborateurs.
- Fichiers INTERDITS (autre session, axion-ia-32) : `src/components/equipe/**`, `src/app/[locale]/equipe/**`,
  `src/app/apporteur/dossier/[id]/[jeton]/ma-page/**`, tout `layout.tsx`, `globals.css`,
  `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page.tsx` (PR #3344). On APPELLE leurs fonctions, on ne les modifie pas.
- Une seule migration, dans la PR 1, additive. Aucun DROP, DELETE ni UPDATE de données. Rien n'est jamais supprimé :
  un code de carte n'est ni effacé ni réattribué, même après résiliation.
- Tests écrits AVANT le code. Tests ciblés en local ; suite complète, build et poids en CI.
- Ordre : PR 1 → PR 2 → PR 3 (la PR 3 peut être codée en parallèle, empilée sur la branche de la PR 2).
- Relecture : une relecture Opus par PR après CI verte ; PR 1 : en plus un auditeur Opus sécurité/données.

## 1. Ce que le code dit aujourd'hui (signatures à revérifier)

| Sujet                     | Où                                                                                                                                                              | À retenir                                                                                                                                                                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page publique en ligne    | `src/lib/equipe/collaborateurs.ts` `resoudreFicheEquipe(slug)`                                                                                                  | SEULE source de vérité. `{type:"membre", membre}` = fiche publiée (`status 'publie'`, `erasureRequestedAt null`) ; tout le reste (retrait, effacement, fin de contrat : `redirections.ts` `estSlugRedirige`) n'est pas « membre ». Tolère base stub et table absente. |
| Lien fiche ↔ apporteur    | `TeamMember.apporteurReseauId` (unique, sans clé étrangère)                                                                                                     | `prisma.teamMember.findUnique({ where: { apporteurReseauId }, select: { slug: true, categoryAnswers: true } })`                                                                                                                                                       |
| Palette                   | `src/lib/equipe/palette.ts` `paletteDe(categoryAnswers)` → `"collaboratrice" \| "collaborateur" \| null` ; `jetonsFiche(p)`                                     | appeler, ne pas recopier                                                                                                                                                                                                                                              |
| Accord                    | `src/lib/equipe/depuis-membre.ts` `accordDe({categoryAnswers})` → `"f" \| "m" \| "n"`                                                                           | « n » = la page ne dit rien                                                                                                                                                                                                                                           |
| Retrait du réseau         | `src/features/apporteurs-reseau/retrait.ts` `retraitDe(id)` → `Date \| null`                                                                                    | tolère la table absente                                                                                                                                                                                                                                               |
| Garde de l'espace         | `lireDossierParLien(id, jeton)`, `etatDeLaPage(statut)`, `ID_DOSSIER_EXEMPLE`, `dossier.restreint`                                                              | copier la garde de `challenge/affiche/[challengeId]/pdf/route.ts`                                                                                                                                                                                                     |
| PDF                       | `src/features/apporteurs-reseau/challenge-affiche-pdf.tsx`                                                                                                      | `@react-pdf/renderer` ^4.6.1, `enBuffer`/`txt` de `registre-pdf`, `enTeteContentDisposition`                                                                                                                                                                          |
| QR                        | paquet `qrcode` ^1.5.4 (`QRCode.create`)                                                                                                                        | déjà utilisé par `ma-page/qr-page.ts` (non modifié)                                                                                                                                                                                                                   |
| Limite de débit           | `src/lib/rate-limit.ts` `checkRateLimit(cle, {limit, windowSec, surPanne})` ; `src/lib/client-ip.ts` `ipDepuisEntetes` ; `src/lib/security/ip-hash.ts` `hashIp` | Redis, fenêtre glissante                                                                                                                                                                                                                                              |
| Proxy                     | `src/proxy.ts` `config.matcher`                                                                                                                                 | toute route racine non localisée DOIT y être exclue (sinon règle « 0bis » : 301 vers `/fr/...` puis 404)                                                                                                                                                              |
| Interrupteurs de l'espace | `process.env.X === "true"` (ex. `interrupteur-challenges-espace.ts`), déclarés 2 fois dans `src/env.ts`                                                         | absent = éteint                                                                                                                                                                                                                                                       |
| Logos                     | `public/images/axion-ia-logo-vectoriel-blanc-fond-sombre.svg`, `...-couleur.svg`                                                                                | identiques à ceux de la maquette (même empreinte)                                                                                                                                                                                                                     |

`/qr/[slug]` existe déjà (`QrLink`, admin) mais répond 404 et COMPTE les scans : ne pas le réutiliser.

## 2. Conception du lien du QR

### 2.1 Stockage : NOUVELLE TABLE, pas de colonne sur `ApporteurReseau`

Table `apporteur_carte_codes` (modèle `ApporteurCarteCode`), sans relation Prisma ni clé étrangère. Raisons :

1. DEUX conteneurs : une colonne ajoutée à `ApporteurReseau` entre dans le SELECT par défaut de TOUTES les requêtes
   Prisma sur ce modèle, app ET worker. Si le worker (reconstruit depuis main par Coolify) tourne avant que
   l'entrypoint de l'app ait migré, toutes ses lectures d'apporteurs échouent (« column does not exist »).
   Une table à part ne touche aucune requête existante.
2. `ApporteurReseau` porte des coordonnées bancaires : même doctrine que `TeamMember.apporteurReseauId`.
3. Aucune donnée personnelle dans la table : un code aléatoire, un UUID, une date.

Schéma Prisma (après `model ApporteurReseau`, sans champ de relation d'aucun côté) :

```prisma
/// Code court et aléatoire du QR de la carte de visite (`/c/<code>`). Un par apporteur, stable à vie,
/// jamais supprimé ni réattribué. Aucune donnée personnelle. Lu par l'app seulement (jamais par le worker).
model ApporteurCarteCode {
  code        String   @id @db.VarChar(16)
  apporteurId String   @unique @map("apporteur_id") @db.Uuid
  creeLe      DateTime @default(now()) @map("cree_le") @db.Timestamptz(3)

  @@map("apporteur_carte_codes")
}
```

Migration `prisma/migrations/<AAAAMMJJHHMMSS>_apporteur_carte_codes/` (horodatage STRICTEMENT postérieur à la
dernière migration de main au moment du codage ; le 08/12 : `20261208150000_pilotage_seo_v2_indexation`).
`migration.sql`, exactement deux instructions :

```sql
CREATE TABLE IF NOT EXISTS "apporteur_carte_codes" (
  "code" VARCHAR(16) NOT NULL,
  "apporteur_id" UUID NOT NULL,
  "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "apporteur_carte_codes_pkey" PRIMARY KEY ("code")
);
CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_carte_codes_apporteur_id_key" ON "apporteur_carte_codes"("apporteur_id");
```

`rollback.sql` : met de côté sans rien supprimer. Renommer AUSSI la contrainte et l'index, sinon une ré-application
échoue (`relation "apporteur_carte_codes_pkey" already exists`) :

```sql
BEGIN;
ALTER TABLE IF EXISTS "apporteur_carte_codes" RENAME CONSTRAINT "apporteur_carte_codes_pkey" TO "apporteur_carte_codes_mdc_<AAAAMMJJ>_pkey";
ALTER INDEX IF EXISTS "apporteur_carte_codes_apporteur_id_key" RENAME TO "apporteur_carte_codes_mdc_<AAAAMMJJ>_apporteur_id_key";
ALTER TABLE IF EXISTS "apporteur_carte_codes" RENAME TO "apporteur_carte_codes_mise_de_cote_<AAAAMMJJ>";
COMMIT;
```

Contrôle : sur une base de test, `pnpm prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url <base jetable> --script` doit être vide.

### 2.2 Le code

- Alphabet Crockford minuscule, 32 signes : `0123456789abcdefghjkmnpqrstvwxyz` (sans i, l, o, u).
- 10 signes = 50 bits : `crypto.randomBytes(10)`, chaque octet `& 31` → un signe (sans biais, 256 = 8 × 32).
- Jamais dérivé de l'id, du nom, de l'e-mail ni d'une date. Validation : `toLowerCase()` puis
  `/^[0-9a-hjkmnp-tv-z]{10}$/` ; tout autre texte → accueil SANS requête en base.
- URL du QR : `${SITE_URL}/c/<code>` (33 signes en production : QR version 3, correction M).

### 2.3 Apporteurs existants : création PARESSEUSE, aucun lot

Ni remplissage dans la migration, ni script. `assurerCodeCarte(apporteurId)` crée le code à la première ouverture
de l'onglet Supports ou au premier PDF, seulement si la garde passe (signé, hors mode restreint, hors dossier d'exemple) :

1. `findUnique({ where: { apporteurId } })` → s'il existe, le rendre (jamais de mise à jour).
2. Sinon, jusqu'à 5 essais `create({ data: { code: nouveauCode(), apporteurId } })` ; P2002 sur `apporteur_id`
   (deux onglets en même temps) → relire et rendre ; P2002 sur `code` (collision) → nouvel essai.
3. P2021 (table absente : migration pas encore passée) → `null` ; l'onglet affiche « Bientôt disponible », le PDF 404 neutre.
   La console (lecture seule) appelle `lireCodeCarte` et ne crée JAMAIS de code.

### 2.4 Résolution au scan

Route Handler `src/app/c/[[...code]]/route.ts` (segment optionnel : `/c`, `/c/x`, `/c/x/y` passent tous par la
route, donc jamais de 404). `runtime = "nodejs"`, `dynamic = "force-dynamic"`, exporte `GET` et `HEAD` (même
fonction). Next 16.3.1 : un GET de Route Handler n'est pas mis en cache par défaut ; `force-dynamic` en plus, comme `/qr/[slug]`.

Ordre (module `src/features/apporteurs-reseau/carte-resolution.ts`, `server-only`) :

1. Limite de débit AVANT toute lecture : clé `carte:scan:<hashIp(ipDepuisEntetes(headers))>`, 30 par 60 s,
   `surPanne: "laisser-passer"`. Dépassement → la MÊME réponse que les autres cas (302 vers l'accueil), pas de 429.
   La clé ne contient jamais le code.
2. Exactement un segment, valide (§ 2.2), sinon accueil.
3. `apporteurCarteCode.findUnique({ where: { code }, select: { apporteurId: true } })` ; absent → accueil.
4. `apporteurReseau.findUnique({ where: { id }, select: { statut: true, effaceLe: true, resilieAt: true } })`
   (select EXPLICITE, aucune colonne chiffrée lue). Accueil si : absent, `statut !== "signe"`, `effaceLe` non nul,
   `resilieAt` non nul (prudent : dès qu'une résiliation est notée, la carte mène à l'accueil).
5. `retraitDe(id)` non nul → accueil (retiré du réseau / archivé).
6. `teamMember.findUnique({ where: { apporteurReseauId: id }, select: { slug: true } })` ; absent → accueil.
7. `resoudreFicheEquipe(slug)` : cible `/fr/equipe/<slug>` SEULEMENT si `type === "membre"`,
   `membre.category === "apporteur"` et `membre.slug === slug` ; sinon accueil. Garde : slug conforme à
   `/^[a-z0-9-]{1,120}$/`, sinon accueil.
8. Toute exception (base en panne, P2021…) → accueil. Aucun `console.*`, aucun Sentry, aucun logger, aucune
   écriture en base (ni compteur, ni date de scan).

Réponse, identique dans tous les cas sauf l'en-tête `Location` :

```ts
new Response(null, {
  status: 302,
  headers: {
    Location: cible, // `${SITE_URL}/fr` ou `${SITE_URL}/fr/equipe/<slug>` : absolue, sans « ? »
    "Cache-Control": "private, no-store, max-age=0",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  },
});
```

Ne pas utiliser `Response.redirect` (en-têtes immuables).

Écart assumé avec la consigne de départ : l'interrupteur `equipe.ma_page_v2` N'EST PAS lu. Il ne règle que
l'écran de saisie de l'apporteur, pas la mise en ligne (précision de la session pages collaborateurs, qui fait foi).
La route `/c/` n'a pas d'interrupteur non plus : une carte imprimée doit toujours mener quelque part.

### 2.5 Cache, SEO, proxy

- Cache : `private, no-store` ; la règle Cloudflare (`scripts/cf-cache-rule.mjs`) est en `respect_origin` : rien
  n'est gardé à l'edge. Jamais de 301/308 (un 301 fige l'ancienne cible chez le visiteur).
- SEO (session axion-ia-c7, fait foi) : redirection SERVEUR 302 (pas une page qui redirige) ; hors sitemap ;
  AUCUN `Disallow` dans `robots.ts` ; `X-Robots-Tag: noindex` ; aucun paramètre de suivi vers la cible ; aucun lien
  vers `/c/` depuis le site (ni pages publiques, ni espace : l'onglet Supports montre le QR, pas un lien).
- Proxy : ajouter `c(?:/|$)|` dans la liste négative du matcher de `src/proxy.ts` (à côté de `qr/`), avec un
  commentaire du même style. Vérifié le 08/12 : aucune route racine ni fichier de `public/` ne commence par `c/` ;
  les routes localisées commencent par `fr/` ou `en/` et restent filtrées ; pas de `middleware.ts` racine ; aucune
  redirection `next.config.ts` sur `/c`. Le proxy ne passant plus, la route pose ses propres en-têtes (ci-dessus).

### 2.6 DEUX conteneurs

- Le worker ne lit ni n'écrit la nouvelle table ; aucune énumération ni forme de job BullMQ ne change.
- « Nouveau worker avant la migration » : sans effet. « Nouvelle app, migration ratée » : la route rend l'accueil
  (P2021 attrapé), l'onglet affiche « Bientôt disponible ». Rien ne casse.
- Une seule migration dans le lot de fusions ; prévenir les autres sessions avant la mise en ligne ; pas de
  « Redeploy » manuel du worker tant que la migration n'est pas en ligne.

## 3. La carte (PDF)

- IMPRIMEUR : 2 pages de 88 × 58 mm (recto, verso) = carte 85 × 55 mm + fond perdu 1,5 mm (gabarit Vistaprint) ; zone de sécurité 4,5 mm
  (géométrie de la maquette). Sans traits de coupe (ils tomberaient dans le fond perdu) : voir § 6.
- PLANCHE A4 : 2 pages A4 (recto, verso), 10 cartes jointives (2 × 5), zone utile x 20→190 mm, y 11→286 mm
  (marges 20/11 mm), traits de coupe dans les marges seulement, comme la maquette (`.cell` à left 17/102 mm,
  top 8/63/118/173/228 mm, fond perdu rogné côté jointif). Planche symétrique : le verso s'aligne en recto-verso.
- Données : prénom + NOM COMPLET (décision validée : PAS de variante « prénom seul »), téléphone (ligne masquée si
  vide), e-mail, mention « Apporteur d'affaires indépendant » / « Apporteuse d'affaires indépendante »,
  « L'IA concrète pour votre entreprise », « Axion-IA.com », logo, QR. RIEN d'autre (ni SIREN, adresse, IBAN, TVA,
  dénomination, slug ou id).
- Accord : `accordDe` de la fiche si « f » ou « m » (choix verrouillé) ; si « n » ou pas de fiche, choix dans
  l'onglet (`accord=f|m`, défaut « m » comme `lireAccordPage`). Jamais déduit du prénom.
- Palette : si `resoudreFicheEquipe` rend « membre » à la génération → `paletteDe(categoryAnswers)` ; sinon neutre.
  Valeurs de la maquette (`vif, clair, sol, solc, tendre, fond, nuit, halo`) :
  - collaboratrice : `#8c1d5e #d97bb0 #e5a419 #f2c867 #ffcfb0 #fff3e6 #2a0d22 rgba(217,123,176,.8)`
  - collaborateur : `#1c5b38 #6fbf8c #bcc93c #d6df7a #d4efb4 #f7f9ee #0e2217 rgba(111,191,140,.62)`
  - neutre (brique et safran) : `#b23f16 #eb8560 #ffb000 #ffd27a #f5e3d8 #faf8f3 #2a2520 rgba(255,176,0,.5)`
    Parité testée : `vif` = `jetonsFiche(p).accent` de `palette.ts` ; neutre = `#b23f16`.
- Tailles : prénom 22 pt ; nom 13, puis 11, puis 9,5 pt selon la longueur (seuils de départ ≤ 14, ≤ 18, au-delà ;
  coupure au trait d'union) ; e-mail 8 pt, 7 pt au-delà de 30 signes, coupé à « @ » sur deux lignes au-delà de 38,
  jamais tronqué. Seuils ajustés après rendu réel (contrôle visuel de la PR 2).
- Téléphone : 10 chiffres FR → « 06 12 34 56 78 » ; « +33… » → « +33 6 12 34 56 78 » ; autre → tel quel, épuré.
- Dessin : dégradés et halos en `<Svg>` (`LinearGradient`, `RadialGradient`), arche en `<Path>`, QR VECTORIEL
  (`QRCode.create(url, { errorCorrectionLevel: "M" })`, modules sombres en `<Rect>` fusionnés par plages d'une
  ligne), logo en chemins lus dans le SVG officiel de `public/images/` (repli : `public/logo-axion-ia.png`).
- Métadonnées du PDF : titre « Carte de visite Axion-IA.com », auteur et créateur « Axion-IA.com », ni sujet ni
  mots-clés. Nom de fichier neutre : `carte-visite-axion-ia-com-imprimeur.pdf` / `carte-visite-axion-ia-com-planche-a4.pdf`.
- Pastille sous le QR : constante `LIBELLE_QR` (voir § 6) ; défaut proposé « Ma page » si la page est en ligne à
  la génération, « Le site » sinon.

## 4. Découpe en PR

### PR 1 : code de carte et redirection `/c/` (LA seule migration)

Branche `feat/cartes-visite-1-code-et-redirection`.
Fichiers :

- `prisma/schema.prisma` (modèle `ApporteurCarteCode`, § 2.1)
- `prisma/migrations/<horodatage>_apporteur_carte_codes/migration.sql` et `rollback.sql`
- `src/features/apporteurs-reseau/carte-code.ts` (`server-only`) : `ALPHABET_CARTE`, `LONGUEUR_CODE_CARTE`,
  `nouveauCode()`, `normaliserCode(texte): string | null`, `lireCodeCarte(apporteurId)`,
  `assurerCodeCarte(apporteurId)`, `urlCarte(code)` (= `${SITE_URL}/c/${code}`)
- `src/features/apporteurs-reseau/carte-resolution.ts` (`server-only`) : `cibleDuScan(etat)` PURE et
  `resoudreScanCarte(segments, headers): Promise<string>` (§ 2.4)
- `src/app/c/[[...code]]/route.ts`
- `src/proxy.ts` : une alternative de plus dans le matcher et son commentaire. Rien d'autre.
  Tests à écrire d'abord :
- `tests/unit/ci/apporteur-carte-codes-migration-additive.spec.ts` (calqué sur
  `apporteur-connexions-migration-additive.spec.ts`) : 2 instructions exactement ; aucun DROP, ALTER, UPDATE,
  DELETE, INSERT, REFERENCES, ENUM ; rollback = BEGIN, 3 renommages, COMMIT ; horodatage postérieur au précédent.
- `src/features/apporteurs-reseau/__tests__/carte-code.spec.ts` : 10 000 codes tous conformes et distincts, sans
  i/l/o/u ; `normaliserCode` refuse vide, 9 et 11 signes, « ../ », espaces, accents, UUID ; majuscules acceptées
  puis mises en minuscules ; `assurerCodeCarte` : code existant rendu sans écriture ; P2002 sur `apporteur_id` →
  relit ; P2002 sur `code` → réessaie ; P2021 → `null` ; le code ne contient ni l'id, ni le prénom, ni le nom.
- `src/features/apporteurs-reseau/__tests__/carte-resolution.spec.ts` (Prisma, `retraitDe`, `resoudreFicheEquipe`,
  `checkRateLimit` simulés). Chaque cas vérifie `Location` ET l'égalité stricte des autres en-têtes et du corps
  (vide) avec le cas « accueil » :
  1. page publiée, apporteur signé → `${SITE_URL}/fr/equipe/<slug>`, sans « ? » ;
  2. apporteur RÉSILIÉ (`statut: "resilie"`) → accueil ; `resilieAt` posé, statut encore `signe` → accueil ;
  3. page ÉTEINTE (`resoudreFicheEquipe` rend `retire`, `null` ou `deplace`) → accueil ;
  4. CODE INCONNU → accueil ; code mal formé → accueil SANS appel à Prisma ;
  5. retiré du réseau (`retraitDe` non nul) → accueil ; `effaceLe` non nul → accueil ;
  6. pas de fiche `TeamMember` → accueil ; fiche d'une autre catégorie → accueil ; slug non conforme → accueil ;
  7. Prisma lève une erreur ou P2021 → accueil ;
  8. limite dépassée → accueil sans lecture en base ; la clé de limite ne contient pas le code ;
  9. aucun `create`, `update`, `upsert`, `$executeRaw` ; aucun `console.*` ni Sentry (espions) ;
  10. `/c` et `/c/x/y` → accueil.
- `src/app/c/[[...code]]/route.spec.ts` : 302 (jamais 404, 301 ni 308), en-têtes exacts du § 2.4, `HEAD` = `GET`.
- `tests/unit/ci/proxy-exclut-carte-courte.spec.ts` (harnais de `proxy-exclut-medias.spec.ts`) : `/c` et `/c/abc`
  NON vus par le proxy ; `/fr/a-propos`, `/fr/contact`, `/fr/admin-dev-x7k2n9/x`, `/contact`, `/carrieres`, `/cgv`
  TOUJOURS vus (les chemins qui commencent par « c » sans « / » restent filtrés). Relancer aussi
  `proxy-nexclut-pas-les-routes-localisees.spec.ts` et `routes-console-hors-proxy.spec.ts`.
- `tests/unit/ci/carte-courte-hors-sitemap-et-robots.spec.ts` : `robots.ts` ne contient aucun `disallow` sur `/c` ;
  `sitemap.ts` et les sitemaps ne contiennent pas `/c/` ; aucun fichier de `src/app/[locale]`, `src/components`
  ni `src/app/apporteur` ne contient `"/c/` ou `` `/c/ `` (seul `carte-code.ts` fabrique l'adresse).
  Vérification :

```
pnpm prisma validate && pnpm prisma generate
pnpm vitest run tests/unit/ci/apporteur-carte-codes-migration-additive.spec.ts src/features/apporteurs-reseau/__tests__/carte-code.spec.ts src/features/apporteurs-reseau/__tests__/carte-resolution.spec.ts src/app/c tests/unit/ci/proxy-exclut-carte-courte.spec.ts tests/unit/ci/proxy-nexclut-pas-les-routes-localisees.spec.ts tests/unit/ci/routes-console-hors-proxy.spec.ts tests/unit/ci/carte-courte-hors-sitemap-et-robots.spec.ts
pnpm typecheck && pnpm lint
```

Test de la migration SUR UNE COPIE, jamais en production : Postgres jetable (conteneur de la routine ou CI),
toutes les migrations appliquées, puis `psql -f migration.sql` deux fois (idempotent), `psql -f rollback.sql`,
`psql -f migration.sql` de nouveau (doit réussir grâce aux renommages) ; `\d apporteur_carte_codes` et la table
mise de côté présentes ; nombre de lignes de `apporteurs_reseau` et `team_members` identique avant et après.
Après mise en ligne (aucun code n'existe encore : tout mène à l'accueil) :
`curl -sI https://axion-ia.com/c/0000000000` → `302`, `location: https://axion-ia.com/fr`,
`cache-control: private, no-store…`, `x-robots-tag: noindex…`, pas de `cf-cache-status: HIT` ; idem `/c`, `/c/a/b`
(`/c/` : 308 de Next puis 302, accepté).
Relecture : Opus, plus auditeur Opus sécurité/données.

### PR 2 : modèle de carte, PDF, route de téléchargement, interrupteur

Branche `feat/cartes-visite-2-pdf`. Dépend de la PR 1.
Fichiers :

- `src/features/apporteurs-reseau/interrupteur-carte-visite.ts` : `carteVisiteActive()` =
  `process.env.APPORTEUR_CARTE_VISITE_ENABLED === "true"`
- `src/env.ts` : `APPORTEUR_CARTE_VISITE_ENABLED: z.string().optional()` aux deux endroits (comme `APPORTEUR_CHALLENGES_ESPACE_ENABLED`)
- `src/features/apporteurs-reseau/carte-visite-libelles.ts` : mention m/f, phrase, « Axion-IA.com », `LIBELLE_QR`
- `src/features/apporteurs-reseau/carte-visite-palettes.ts` : les 3 palettes du § 3 (clé `PaletteFiche | "neutre"`)
- `src/features/apporteurs-reseau/carte-visite.ts` (PUR, sans Prisma) : `IdentiteCarte = Pick<DossierVue, "prenom" | "nom" | "telephone" | "email">`,
  `identiteCarteDe(dossier)` (copie ces 4 champs et RIEN d'autre), `modeleCarte(identite, { palette, accord, pageEnLigne, urlQr })`
  → `ModeleCarte` (textes, couleurs, tailles, URL du QR), `formaterTelephone`, `tailleNom`
- `src/features/apporteurs-reseau/carte-visite-donnees.ts` (`server-only`) : `lireContexteCarte(dossierId)` →
  `{ pageEnLigne, palette, accordPage }` (lit `TeamMember` par `apporteurReseauId`, appelle `resoudreFicheEquipe`,
  `paletteDe`, `accordDe` ; toute erreur → hors ligne, neutre, « n »)
- `src/features/apporteurs-reseau/carte-visite-logo.ts` : chemins du SVG officiel, lus une fois (mémoïsés)
- `src/features/apporteurs-reseau/carte-visite-pdf.tsx` : `CarteRecto`, `CarteVerso`, `DocumentImprimeur`,
  `DocumentPlanche`, `rendreCartePdf(modele, format)`, `reponseCartePdf(octets, format, telecharger)`
- `src/app/apporteur/dossier/[id]/[jeton]/supports/carte/pdf/route.ts` (sous `apporteur/dossier/`, déjà exclu du
  proxy) : garde identique à l'affiche + `carteVisiteActive()` ; `format` ∈ {imprimeur, planche} sinon 404 neutre ;
  `accord` ∈ {f, m} pris seulement si `accordPage === "n"` ; `assurerCodeCarte` (null → 404 neutre) ; en-têtes
  `private, no-store`, `noindex, nofollow, noarchive`, `Referrer-Policy: same-origin` ; `dl=1` → pièce jointe.
- `src/features/apporteurs-reseau/__tests__/interrupteurs-de-l-espace.spec.ts` : ajouter `APPORTEUR_CARTE_VISITE_ENABLED` à `CAS`.
  Tests à écrire d'abord :
- `__tests__/carte-visite.spec.ts` : DONNÉES PERSO — fixture `DossierVue` complète, avec des sentinelles dans
  `siren`, `siret`, `adresse`, `ibanMasque`, `numeroTva`, `denomination`, `codeNaf`, `declarations`, `id` :
  `JSON.stringify(modeleCarte(identiteCarteDe(d), …))` ne contient AUCUNE sentinelle ni l'id ; les clés de
  `IdentiteCarte` sont exactement les 4 prévues ; URL du QR = `${SITE_URL}/c/<code>` (ni slug, ni nom, ni « ? »).
  Textes : mention toujours présente (m/f) ; « Axion-IA.com », jamais « Axion-IA » seul ; aucun « ! » ; aucune
  formule de `formulesInterdites` ; aucun « Grenoble » ; aucune somme ni « € » ; téléphone vide → pas de ligne ;
  nom complet toujours présent ; noms longs (« Marie-Gabrielle », « Della Chiesa-Montmorency ») → taille réduite ;
  e-mail de 45 signes jamais tronqué.
- `__tests__/carte-visite-palettes.spec.ts` : parité `vif` ↔ `jetonsFiche(p).accent` ; neutre `#b23f16` ; page hors
  ligne → neutre même si `categoryAnswers` dit « collaboratrice ».
- `__tests__/carte-visite-donnees.spec.ts` : accord « f » de la fiche verrouille le choix ; « n » laisse le choix ;
  erreur Prisma → hors ligne, neutre, « n ».
- `__tests__/carte-visite-pdf.spec.tsx` : `rendreCartePdf` rend un `Buffer` qui commence par `%PDF`, pour les deux
  formats ; imprimeur 88 × 58 mm (249,45 × 164,41 pt), planche A4 ; 2 pages chacun ; props du `<Document>` neutres,
  sans aucune sentinelle ; `QRCode.create` reçoit l'URL exacte (espion) ; le fichier n'importe ni `donnees`, ni
  `prisma`, ni `DossierVue` (lecture du source).
- `supports/carte/pdf/route.spec.ts` (calqué sur `challenge/affiche/[challengeId]/pdf/route.spec.ts`) : 404 neutre si
  interrupteur éteint, dossier d'exemple, lien invalide, non signé, RESTREINT (résilié ou retiré avec argent en jeu),
  format inconnu, table absente ; 200 sinon ; en-têtes privés ; `accord=f` ignoré si la page dit « m » ; nom de fichier neutre.
- Garde de poids (si aucun équivalent n'existe) `tests/unit/ci/carte-visite-pdf-hors-pages.spec.ts` : aucun
  `page.tsx`, `layout.tsx` ni fichier `"use client"` n'importe `@react-pdf/renderer` ni `carte-visite-pdf`.
  Vérification :

```
pnpm vitest run src/features/apporteurs-reseau/__tests__/carte-visite.spec.ts src/features/apporteurs-reseau/__tests__/carte-visite-palettes.spec.ts src/features/apporteurs-reseau/__tests__/carte-visite-donnees.spec.ts src/features/apporteurs-reseau/__tests__/carte-visite-pdf.spec.tsx src/features/apporteurs-reseau/__tests__/interrupteurs-de-l-espace.spec.ts "src/app/apporteur/dossier/[id]/[jeton]/supports" tests/unit/ci/carte-visite-pdf-hors-pages.spec.ts
pnpm typecheck && pnpm lint && pnpm qualiopi:isolation-check
```

Contrôle visuel obligatoire avant la relecture : produire les deux PDF pour 3 fixtures (exemple 1 Léa Marchand,
palette prune ; exemple 2 Karim Delorme, neutre ; un nom très long) avec un script `tsx` non commité, convertir en
PNG (`pdftoppm -r 300`), comparer à la maquette ; scanner le QR au téléphone : il lit `https://<hôte>/c/<code>`.
Relecture : Opus (données personnelles).

### PR 3 : onglet « Supports » de l'espace (et sa vue console)

Branche `feat/cartes-visite-3-onglet-supports`. Dépend de la PR 2.
Fichiers :

- `src/app/apporteur/dossier/[id]/[jeton]/textes-espace.ts` : `supports: "Supports"` dans `ONGLETS`
- `src/app/apporteur/dossier/[id]/[jeton]/EspaceCadre.tsx` : `SUFFIXES.supports = "/supports"`, une icône, et dans
  `ongletsVisibles()` : `if (carteVisiteActive()) onglets.push("supports")` juste après « documents »
- `src/app/apporteur/dossier/[id]/[jeton]/supports/page.tsx` : composant serveur, `force-dynamic`, métadonnées
  `noindex, nofollow, nocache`, `referrer: same-origin` (comme `outils/page.tsx`) ; interrupteur éteint, non signé,
  restreint, dossier d'exemple → écran « Réservé » (jamais 404) ; `assurerCodeCarte` (null → « Bientôt disponible »)
- `src/app/apporteur/dossier/[id]/[jeton]/_vues/VueSupports.tsx` : aperçu recto/verso en HTML/CSS (dimensions
  fixes en mm, classes Tailwind et `style` en ligne, AUCUNE nouvelle feuille CSS), QR d'aperçu en SVG `data:`
  fabriqué par le serveur, formulaire GET (`accord` seulement si la page ne le dit pas), deux liens de
  téléchargement par `lienDocument(ctx, "/supports/carte/pdf?format=…&accord=…&dl=1")` (donc absents en console),
  conseils d'impression (`plan.md` § 5)
- `src/components/admin/apporteurs/espace/onglets-console.ts` : `supports: "supports"`
- `src/components/admin/apporteurs/espace/OngletConsole.tsx` : cas `supports` → `VueSupports` en lecture seule avec
  `lireCodeCarte` (jamais `assurerCodeCarte`)
  Tests à écrire d'abord :
- `supports/page.spec.tsx` : interrupteur éteint → « Réservé » et onglet absent ; non signé, restreint, exemple →
  « Réservé » ; signé → aperçu avec nom complet, mention m/f, téléphone, e-mail et RIEN d'autre (sentinelles de la
  fixture absentes du HTML) ; accord « f » de la page → aucun choix affiché ; aucun `<a href` vers `/c/` ; liens de
  téléchargement vers `/supports/carte/pdf`.
- `_vues/__tests__/vue-supports-console.spec.tsx` : en console, aucun lien de téléchargement, `assurerCodeCarte`
  jamais appelé ; sans code : phrase neutre.
- `ongletDepuisSegments(["supports"])` → `"supports"` (test console existant à compléter).
- Garde « aucun `use client` » sur `supports/**` et `VueSupports.tsx` (lecture du source).
- Mettre à jour les tests qui listent les onglets (`EspaceCadre.spec.tsx`, tests console) sans changer leur intention.
  Vérification :

```
pnpm vitest run "src/app/apporteur/dossier/[id]/[jeton]/supports" "src/app/apporteur/dossier/[id]/[jeton]/_vues" "src/app/apporteur/dossier/[id]/[jeton]/EspaceCadre.spec.tsx" src/components/admin/apporteurs/espace
pnpm typecheck && pnpm lint
```

Poids (en CI ou routine cloud, jamais sur le PC sous 1 Go libre) : `next build --experimental-build-mode compile`
sur main puis sur la branche ; relever le First Load JS de `/apporteur/dossier/[id]/[jeton]`, `/fr` et
`/fr/equipe/[slug]` : écart attendu 0 KB ; `pnpm bundle:check` vert. Le PDF est fabriqué sur le serveur ;
`@react-pdf/renderer` n'est importé que par la route PDF ; aucune route publique n'est touchée (la route `/c/`
ne renvoie que des en-têtes).
Tests d'interface (Playwright, harnais e2e existant, base de test) : barre du bas à 320, 360 et 390 px avec
l'onglet en plus (10 onglets : vérifier les deux rangées) ; aperçu sans décalage (CLS 0) ; téléchargement des deux
PDF ; scan : `GET /c/<code>` → page publiée ; apporteur passé `resilie` → `/fr` ; fiche retirée → `/fr`.
Relecture : Opus (données personnelles affichées).

## 5. Allumage (après les 3 PR en ligne)

1. Le pilote ajoute `APPORTEUR_CARTE_VISITE_ENABLED` au registre
   `Axion-IA\_INTERRUPTEURS-2026-12-05\REGISTRE-INTERRUPTEURS.md` (absent = éteint ; app seulement, pas le worker).
2. Après validation (§ 6) : variable Coolify (scope RUN, app), redémarrage.
3. Vérifier en production avec un dossier réel signé : onglet visible, deux PDF, QR scanné → sa page.

## 6. Points à valider (l'interrupteur reste éteint d'ici là ; ne rien trancher dans le code)

- Pastille sous le QR : la maquette disait « Ma page » / « La Journée IA » ; le QR mène désormais à la page OU à
  l'accueil. Proposition : « Ma page » si la page est en ligne à la génération, « Le site » sinon.
- Format imprimeur sans traits de coupe (norme des imprimeurs en ligne) ; traits sur la planche A4 seulement
  (`plan.md` § 3 en prévoyait sur les deux).
- Conversion CMJN (Fogra39) hors code ; épreuve papier avant diffusion (`plan.md` § 5).
