# Guides par réseau — interrupteurs et secrets

Les routes internes signées du Studio (HMAC + horodatage + nonce) ont chacune leur interrupteur.
Tous sont lus **à l'exécution** (`process.env`, scope RUN, conteneur **app** seulement — jamais un
build-arg) et valent « éteint » sauf si la valeur est exactement `true`.

| Variable                           | Route                                                  | Défaut |
| ---------------------------------- | ------------------------------------------------------ | ------ |
| `GUIDES_RESEAU_ENABLED`            | `POST /api/interne/demandes-guide-reseau`              | éteint |
| `OPPOSITIONS_RESEAU_ENABLED`       | `POST /api/interne/oppositions-reseau`                 | éteint |
| `PAGE_GUIDE_RESEAU_ENABLED`        | `/guide-reseau` (page) et `POST /guide-reseau/envoyer` | éteint |
| `CONFIRMATIONS_PAGE_GUIDE_ENABLED` | `POST /api/interne/confirmations-page-guide`           | éteint |

Éteint → `503 reception_eteinte` ; rien n'est lu ni écrit. (La page `/guide-reseau` éteinte répond
**404**, sa route d'envoi **503** : voir plus bas.)

Pose depuis GitHub (cible `site` seulement) : `gh workflow run coolify-drapeau.yml -f cle=OPPOSITIONS_RESEAU_ENABLED -f valeur=true -f cible=site -f redeploy=true`
(puis `GUIDES_RESEAU_ENABLED`). Éteindre les oppositions exige `-f confirmer_extinction=true`.

## `OPPOSITIONS_RESEAU_ENABLED`

Reçoit le « stop » écrit par une personne en message privé d'un réseau. L'adresse est mise à
l'écart des envois (table `email_oppositions`, empreinte seulement, CRM prévenu, envois
programmés retirés). **Aucune suppression**, jamais le chemin d'effacement. Pas de table, pas de
migration : l'opération est idempotente par nature.

- **L'allumer AVANT `GUIDES_RESEAU_ENABLED`** : on doit pouvoir enregistrer un « stop » avant
  d'envoyer le premier guide.
- **Ne jamais l'éteindre pendant que le Studio tourne** : un « stop » refusé (503) serait perdu
  pour une personne qui a demandé à ne plus être contactée.
- Éteint par défaut.

### Variante « après la page » : `POST /api/interne/oppositions-page-guide`

Même interrupteur (`OPPOSITIONS_RESEAU_ENABLED`), même secret, même accusé (`{ ok, type: "opposition", recue: true }`),
seau de débit à part. Le Studio y transmet le « stop » d'une personne qui avait reçu le lien de la page : corps strict
`{ schemaVersion: 1, cleIdempotence, conv, reseau, occurredAt? }`, **jamais d'adresse**. Le site retrouve les contacts par
`conv_ref` (HMAC de `conv`), met leur adresse à l'écart des envois (CRM prévenu) et passe les contacts à `ecarte`.
Aucune suppression. Référence inconnue : même réponse 200, rien d'écrit. Échec de l'opposition ou du CRM : 500, le contact
n'est pas écarté, le Studio renvoie. Côté Studio : `OPPOSITIONS_PAR_REF_ENABLED`, à allumer après le site.

### Variante « lecture » : `POST /api/interne/oppositions-par-conv`

Même interrupteur (`OPPOSITIONS_RESEAU_ENABLED`, vérifié en premier : éteint = 503, aucune lecture), même secret, seau de
débit à part. Le Studio demande par lot (1 à 100 `conv`, sans doublon) si des conversations sont opposées côté site :
corps strict `{ schemaVersion: 1, convs: [...] }`, réponse `{ ok, schemaVersion: 1, resultats: [{ conv, opposee }] }` dans
l'ordre de la requête. Une conv est opposée si sa marque `oppositions_conv_ref` existe, ou si un contact a un `merci_statut`
écarté, ou si l'adresse du contact est dans `email_oppositions` (effacement compris). Le désabonnement de la lettre ne compte
pas. **Lecture seule**, fermée : toute erreur de lecture = 500, jamais de résultat partiel ni de `false` par défaut.

## `PAGE_GUIDE_RESEAU_ENABLED` — la page « Recevoir le guide » (lot S2)

Page du site, **sans JavaScript client**, ouverte par le lien `https://axion-ia.com/guide-reseau?j=<jeton>`
(jeton signé créé par le Studio, valable **48 h** (décision du 11/11/2026), **usage unique**). La personne y saisit son prénom
(obligatoire, 1 à 50 caractères) et son adresse, et coche l'**unique** case, au texte exact :
« J'accepte de recevoir le guide et des informations d'Axion-IA, désinscription à tout moment »
(`src/content/guides-reseau.ts`, version `page-guide-2026-11-08`, empreinte sha256 écrite avec la preuve).

- **Éteinte par défaut.** Vraie seulement si la valeur est exactement `true` ; lue à la requête, jamais au build.
  Éteinte : page et merci en **404**, route d'envoi en **503**, rien n'est lu ni écrit.
- Pose (cible `site` seulement) : `gh workflow run coolify-drapeau.yml -f cle=PAGE_GUIDE_RESEAU_ENABLED -f valeur=true -f cible=site -f redeploy=true`.
- **Secret du lien : `GUIDES_RESEAU_LIEN_SECRET`** (≥ 32 caractères, scope RUN, conteneur **app**, jamais un build-arg).
  Il doit être **distinct** du secret des appels Studio→site (`GUIDES_RESEAU_HMAC_SECRET`) : à chaque requête,
  `verifierSecretsDistincts` le contrôle. Absent, court ou égal → la page montre sa page neutre (« ce lien ne peut pas
  être utilisé » + lien vers `/fr/guide-ia`), la cause n'est jamais dite à la personne (elle part au journal, sans valeur).
  Le Studio signe avec **le même** secret : le poser des deux côtés avant d'allumer.
- **Durée et tolérance du jeton** : 48 h exactement (`DUREE_JETON_SECONDES`) ; un jeton dont l'expiration
  dépasse `maintenant + 48 h + 5 min` (`DERIVE_HORLOGE_SECONDES`) est refusé comme « champs » (un jeton de 7 jours
  n'a pas été fabriqué par le Studio). Le format ne change pas. **Point final** : `normaliserJetonRecu` retire
  `. , ; : ! ? )` collés à la fin du lien (messagerie qui avale la ponctuation) dans la page ET dans la route
  d'envoi, avant la vérification et avant l'empreinte d'usage unique — avec ou sans point, c'est le même jeton.
  Fixture de référence du Studio : `lien-page-guide.v2.json` (son SHA-256 est inscrit dans le test des deux dépôts).
- À la validation : case obligatoire (422 sinon), adresse **opposée** = réponse identique à un succès (rien d'envoyé ni
  écrit), MX « non » = message d'erreur, MX inconnu = la demande passe, guide déjà parti il y a < 24 h = pas de second
  envoi. Aucune ligne `newsletter_subscribers`. L'e-mail du guide porte un lien de désinscription (porte d'opposition).
- **Écriture atomique (fiche SITE-ORIG).** La ligne `contacts_guide_reseau`, la demande du guide, l'**origine**
  (`guide_reseau_origines` : mot, réseau, compte, post, version M1) et la **preuve du consentement**
  (`consent_events`) sont écrites dans **UNE seule transaction, avant toute réponse**. Un arrêt du conteneur juste
  après la réponse ne peut donc plus laisser une fiche sans origine ni consentement. Si l'une des écritures échoue,
  tout est annulé (rien de partiel), le jeton n'est **pas** consommé et la route répond sa page d'erreur neutre
  (« Erreur. Réessayez dans quelques minutes. ») : la personne peut réessayer avec le même lien. Seul l'e-mail du guide
  part après la réponse (`after`). Aucun changement de contrat ni de schéma, pas de migration.
- **Plancher de durée.** La réponse ne part jamais avant `PLANCHER_REPONSE_MS` (250 ms, `page-confirmation.ts`), quelle
  que soit l'issue (succès, refus, erreur) : une adresse déjà connue et une adresse neuve ne se distinguent pas au
  chronomètre.
- **Ordre d'allumage conseillé** : `OPPOSITIONS_RESEAU_ENABLED` d'abord, puis le secret du lien, puis cette page.
- La route des confirmations (lot S4) n'est **pas** livrée par ce lot ; la synchro CRM est décrite plus bas (lot S3).

## Synchro CRM de la page « Recevoir le guide » (lot S3, 11/11/2026)

- `SYNCHRO_CRM_V3` (site, `true` seulement) : **éteint par défaut**. Allumé, l'événement
  `lead_magnet_requested` v3 d'une demande venue d'un réseau part **au clic** du lien du guide
  (bouton POST de la page du lien, adresse vérifiée, `verifie: true`), **jamais** au POST de la
  page « Recevoir le guide » (une saisie n'est pas une adresse vérifiée). Il porte `source_slug`
  `guide-reseau`, le prénom, la case cochée (`consentements`), le guide reçu (`guides_recus`) et
  l'origine (`payload.origines`). Il passe en plus par `CRM_SYNC_ENABLED` et
  `CRM_SYNC_GUIDE_ENABLED`. Éteint : le chemin v1 est inchangé.
- Opposition à l'adresse et exclusion (`CRM_SYNC_EXCLUSIONS_SHA256`) : contrôlées avant la
  transaction du clic, puis l'opposition **de nouveau, lue par la transaction elle-même**, avant d'écrire.
  Rien n'est supprimé : la demande est marquée traitée.
- `SYNCHRO_CRM_V3_NEWSLETTER_OPTIN` : interrupteur **séparé, éteint**, que rien ne lit encore ;
  il ne s'allumera qu'après l'avis de l'auditeur RGPD (consentement couplé, art. 7.4). Aucune ligne
  `newsletter_subscribers` n'est écrite par ce lot.
- Le chemin « adresse tapée dans la conversation » n'envoie rien au CRM à la réception (D1) ; son origine v3 est écrite sur le site, et **part au premier clic** du lien du guide (voir « Origine complète » ci-dessous).
- stop sans adresse : abandonné (décision de Williams du 11/11/2026, lien de 48 h en contrepartie).
- Pose (cible `les-deux` obligatoire, le workflow refuse `site` ou `worker` seuls) :
  `gh workflow run coolify-drapeau.yml -f cle=SYNCHRO_CRM_V3 -f valeur=true -f cible=les-deux -f redeploy=true`.
  Même commande pour `SYNCHRO_CRM_V3_NEWSLETTER_OPTIN` (à ne **pas** allumer avant l'avis RGPD).
- Pas encore livré : la route « stop sans adresse » (Studio → site, 4.4) et le rattrapage dédié.

## `CONFIRMATIONS_PAGE_GUIDE_ENABLED` — les « merci » à envoyer (lot S4a)

`POST /api/interne/confirmations-page-guide` : le Studio y **réserve** la liste des « merci » à envoyer
après la validation de la page « Recevoir le guide » (`merci_statut = 'a_envoyer'`). Le merci part dès la
validation de la page, pas au clic du lien : la fenêtre de messagerie du réseau est courte.

- **Éteinte par défaut.** Vraie seulement si la valeur est exactement `true`, lue à la requête. Éteinte : `503 reception_eteinte`, rien n'est lu ni écrit. Elle couvre aussi la route d'accusé (lot S4b).
- Pose (cible `site` seulement, `true` ou `false` seulement, aucun secret dans le workflow) : `gh workflow run coolify-drapeau.yml -f cle=CONFIRMATIONS_PAGE_GUIDE_ENABLED -f valeur=true -f cible=site -f redeploy=true`.
- Secret : `GUIDES_RESEAU_HMAC_SECRET` (+ `_PRECEDENT`), **aucun repli** sur celui des vidéos ; absent ou < 32 caractères → `503 reception_non_configuree`. Seau de débit propre : `internal:confirmations-page-guide`.
- Corps (4 Ko max, champ inconnu → `400`) : `{"schemaVersion":1,"limite":50}` (`limite` facultative, 1 à 50). Ni `GET`, ni chaîne de requête.
- Réponse : `{"ok":true,"schemaVersion":1,"confirmations":[{"ref":"<empreinte du jeton>","valideLe":"<ISO 8601>"}]}` — rien d'autre (ni adresse, ni clé d'adresse, ni référence de conversation).
- Une ligne réservée passe à `reserve` : elle ne ressort pas tant que sa réservation a moins de 10 min. Les lignes `a_envoyer` de plus de 48 h passent à `expire` (conservées). Une adresse opposée, la marque `email_key = '-'` et les statuts `ecarte`/`ecartee` ne sont jamais proposés ; leur ligne n'est jamais supprimée, jamais réservée ; elle peut passer à `expire` après 48 h. **Reprise :** une ligne `reserve` depuis plus de 10 min (`DELAI_REPRISE_RESERVATION_MIN`, réponse ou accusé perdu) est reprise : `a_envoyer` si encore dans la fenêtre de 48 h, sinon `expire`. La reprise ne vise que `reserve` : une ligne `envoye` ou `hors_fenetre` n'est jamais reprise. **Engagement du Studio (STU-Z4) : revérifier l'opposition juste avant l'envoi.**
- **Aucune suppression.**

### Accusé de réception (lot S4b) — `POST /api/interne/confirmations-page-guide/issue`

Sans accusé, un merci déjà envoyé serait repris toutes les 10 min pendant 48 h. Même garde que la route de réservation (interrupteur vérifié en premier, `GUIDES_RESEAU_HMAC_SECRET` sans repli, corps 4 Ko, champ inconnu → `400`, ni `GET` ni chaîne de requête).

- Corps : `{"schemaVersion":1,"issues":[{"ref":"<empreinte>","issue":"envoye"|"hors_fenetre"|"echec"}]}` — 1 à 50 issues.
- `envoye` / `hors_fenetre` : `reserve` → statut demandé (mise à jour conditionnelle). Un accusé tardif, arrivé après une reprise (ligne revenue à `a_envoyer`), est aussi accepté : le merci est parti, il ne doit pas repartir.
- `echec` : `reserve` → `a_envoyer` si la ligne est encore dans la fenêtre de 48 h, sinon `expire` — seulement si la réservation date de plus de 10 min (un `echec` retardé d'une ancienne réservation ne doit pas annuler une réservation récente : deux « merci » partiraient).
- Une ligne `envoye` ne change plus jamais (le rejeu est sans effet) ; `hors_fenetre`, `expire`, `ecarte` non plus. Une `ref` inconnue est ignorée sans erreur. Aucune suppression.
- Réponse : `{"ok":true,"schemaVersion":1,"recus":<nombre d'issues reçues>}` — rien d'autre ; le journal ne porte que ce nombre.

## Interrupteurs du lot S3 et ordre d'allumage

Deux interrupteurs de plus figurent dans la liste fermée du workflow `coolify-drapeau.yml`,
**éteints par défaut** (valeur exactement `true` pour allumer, scope RUN) :

| Variable                          | Rôle                                                   | Défaut |
| --------------------------------- | ------------------------------------------------------ | ------ |
| `SYNCHRO_CRM_V3`                  | événement CRM v3 au clic du lien du guide              | éteint |
| `SYNCHRO_CRM_V3_NEWSLETTER_OPTIN` | interrupteur séparé, rien ne le lit encore (avis RGPD) | éteint |

**Ordre d'allumage** (chaque étape n'est faite qu'une fois la précédente vérifiée) :

1. CRM : `ORIGINES_V3_ENABLED` et le drapeau `crm.ingest.personnes_enabled` (côté CRM).
2. `SYNCHRO_CRM_V3`.
3. `CONFIRMATIONS_PAGE_GUIDE_ENABLED` — liste fermée du workflow `coolify-drapeau.yml` (cible `site`, `true`/`false`). **Précondition : n'allumer qu'une fois le Studio prêt à accuser chaque merci** (`envoye`, `hors_fenetre` ou `echec` sur `/issue`) ; sinon chaque merci est repris après 10 min et renvoyé pendant 48 h (un seul interrupteur couvre la réservation et l'accusé).
4. `PAGE_GUIDE_RESEAU_ENABLED`.
5. `LIEN_PAGE_GUIDE_ENABLED` — réglée dans Coolify (portée RUN) par la session de mise en ligne, hors workflow (aucune lecture sur `main` ni dans une PR ouverte au 11/11/2026).

(`OPPOSITIONS_RESEAU_ENABLED` puis le secret du lien restent des prérequis, voir plus haut.)

**Site ET worker redéployés ensemble.** Le rattrapage tourne dans le conteneur **worker**, qui
lirait l'ancien format si seul le site est mis à jour. Les deux sont bâtis différemment : le worker
atterrit 15 à 18 min (mesuré le 17/10/2026) **avant** l'app (voir « DEUX conteneurs » dans `AGENTS.md`). Poser avec
`cible=les-deux`, et ne rien allumer tant que l'app ET le worker ne servent pas le même commit
(contrôler les deux : `x-axion-build-sha` pour l'app, le contenu de `/app/src` pour le worker).

**Secret `GUIDES_RESEAU_LIEN_SECRET`.** Même valeur côté site et côté Studio, posée **avant** d'allumer
la page. Jamais via un workflow (les entrées en sont visibles), jamais dans un dépôt, un journal ou une PR :
saisie directe dans les variables d'environnement Coolify (scope RUN), côté Studio par son propre
mécanisme de secrets. Distinct de `GUIDES_RESEAU_HMAC_SECRET`.

**Tout arrêter** (ordre inverse de l'allumage), chacun avec `valeur=false`, `redeploy=true` :

1. `LIEN_PAGE_GUIDE_ENABLED` — réglée dans Coolify (portée RUN) par la session de mise en ligne, hors workflow (aucune lecture sur `main` ni dans une PR ouverte au 11/11/2026).
2. `PAGE_GUIDE_RESEAU_ENABLED`.
3. `CONFIRMATIONS_PAGE_GUIDE_ENABLED` — liste fermée du workflow `coolify-drapeau.yml` (cible `site`, `true`/`false`).
4. `SYNCHRO_CRM_V3` (et `SYNCHRO_CRM_V3_NEWSLETTER_OPTIN` s'il avait été allumé), cible `les-deux`.
5. Côté CRM : `crm.ingest.personnes_enabled`, puis `ORIGINES_V3_ENABLED`.

`OPPOSITIONS_RESEAU_ENABLED` reste **allumé** (un « stop » refusé serait perdu) ; il ne s'éteint que sur
incident, avec `confirmer_extinction=true`.

## Secret

`GUIDES_RESEAU_HMAC_SECRET` (≥ 32 caractères, + `GUIDES_RESEAU_HMAC_SECRET_PRECEDENT` pendant
une rotation). La route des oppositions n'a **aucun repli** sur `VIDEOS_STUDIO_HMAC_SECRET`
(la route des demandes de guide, elle, en garde un historique). Secret absent ou trop court →
`503 reception_non_configuree`.

## Corps de la requête (oppositions)

```json
{
  "schemaVersion": 1,
  "cleIdempotence": "run_xxx",
  "email": "a@b.fr",
  "motif": "stop",
  "reseau": "instagram",
  "occurredAt": "2026-11-06T10:00:00.000Z"
}
```

Tout autre champ → `422` (seuls les noms de champs sont rendus). Réponse : toujours
`200 {"ok":true,"type":"opposition","recue":true}`, que l'adresse soit nouvelle, déjà écartée ou
inconnue. Plafond du corps : 4 Ko.

## Origine complète vers le CRM, aussi depuis la conversation (lot guide réseau 4, 11/11/2026)

- **Rien à la réception, jamais avant un clic.** Que l'adresse vienne de la page « Recevoir le guide » ou de la
  conversation, l'événement part **au clic** du lien du guide. Il porte `payload.origines` (les **20 plus récentes**
  origines actives de la personne pour ce guide, la plus récente donnant `origine_contenu`). Une demande venue de la
  conversation n'a coché aucune case : **ni `consentements`, ni prénom** (information M1 seulement). Une demande née du
  formulaire `/guide-ia` garde sa source ; ses origines réseau partent quand même (D5, option recommandée).
- **Origines suivantes.** Une origine écrite **après** la transmission part aussitôt, en charge **cumulative** (même
  plafond de 20), si la personne a déjà cliqué ; sinon elle attend le premier clic. Identifiants déterministes
  (`event_id` de l'origine déclenchante) : rejouer = pas de doublon. Chaque origine porte `crm_statut`
  (`NULL` en attente · `transmise` · `ecartee` · `hors_charge`) et `crm_traitee_le`. Un **stop** relu dans la transaction
  l'emporte : les origines de la personne, **de tous ses guides** (l'opposition porte sur l'adresse), passent `ecartee`
  (mise à l'écart, jamais supprimées). `hors_charge` est un statut terminal non destructif : adresse exclue du CRM ou
  origine hors format CRM, qui ne partira jamais (rien n'est supprimé). Les origines `ecartee` et `hors_charge` n'entrent
  jamais dans la charge cumulative, et seules les 20 plus récentes de chaque (personne, guide) sont lues par le rattrapage.
- **Coupure (D3) — valable pour le chemin direct ET le rattrapage.** Ne partent que les origines **écrites après la
  coupure** (`created_at >= ORIGINES_SUIVANTES_DEPUIS`) ; **sans** coupure, seules partent celles écrites **après la
  réservation du clic** (`crm_emitted_at`). Les plus anciennes restent `NULL`, jamais envoyées ni marquées « transmise »,
  même quand une origine plus récente de la même personne part.
- Interrupteurs : `SYNCHRO_CRM_V3` (premier clic) ; `SYNCHRO_CRM_V3_ORIGINES_SUIVANTES` (`true` seulement, site **et**
  worker, **éteint par défaut**) pour les origines suivantes et leur rattrapage. Tous deux derrière `CRM_SYNC_ENABLED`
  et `CRM_SYNC_GUIDE_ENABLED`.
- **Rattrapage — À LANCER À LA MAIN** (`scripts/crm-sync-rattrapage-lettre-guide.ts`, déposé dans le worker avec
  `docker cp`) : il n'y a ni cron ni file, rien ne le lance tout seul et aucune alerte ne prévient d'une origine
  restée `NULL`. Il reprend les origines en attente depuis plus de
  10 min, une charge par (personne, guide). **Sans `ORIGINES_SUIVANTES_DEPUIS` (date ISO), il ne fait rien** : la
  décision D3 (que faire des origines antérieures) revient à Williams. Les origines plus anciennes que la date restent
  `NULL`, jamais marquées à tort (la date est aussi transmise au chemin direct, qui la respecte).
- **`ORIGINES_SUIVANTES_DEPUIS`** (date ISO 8601 UTC, `AAAA-MM-JJTHH:MM:SSZ`) se pose par le workflow
  `coolify-drapeau.yml` (clé de la liste fermée), sur **les-deux** (site et worker, cible imposée) : plus de
  `docker exec -e`. Le workflow **refuse une date antérieure à l'heure du run** : aucun historique par ce chemin. Il refuse aussi une date au-delà de +366 jours et **ne redéploie jamais** pour cette clé (prise en compte au prochain redéploiement) ; la lecture ne l'affiche en clair que si elle a cette forme, sinon « autre ».
  La date n'est pas un secret. Le site la lit pour le chemin direct, le worker pour le rattrapage : sans elle, le site
  n'envoie que les origines écrites après le clic.
- **Lire l'état des drapeaux** : `coolify-lire-drapeaux.yml` (`workflow_dispatch`, **lecture seule** : GET uniquement,
  permissions `contents: read`). Pour le site et le worker, il affiche `CLE = true | false | absent | autre` pour
  `CRM_SYNC_ENABLED`, `CRM_SYNC_GUIDE_ENABLED`, `SYNCHRO_CRM_V3`, `SYNCHRO_CRM_V3_ORIGINES_SUIVANTES`,
  `SYNCHRO_CRM_V3_NEWSLETTER_OPTIN` et `ORIGINES_SUIVANTES_DEPUIS` (en clair, c'est une date). Toute autre valeur
  s'affiche « autre » sans son contenu ; aucune autre variable ni corps brut n'est affiché.
- **Exclusions** : `--exclure` et `--exclure-stdin` valent aussi pour les origines (groupe sauté, origines restées
  `NULL`, compté dans « groupes exclus »), en plus de `CRM_SYNC_EXCLUSIONS_SHA256`. Interrupteurs éteints : le passage
  répond `interrupteurs-eteints` et ne lit rien.
- ⚠️ **Écriture de l'origine par une demande v1** (`traitement.ts`, D4) : une demande v1 écrit désormais une origine ;
  ce changement n'a pas d'interrupteur propre, il n'est derrière que `GUIDES_RESEAU_ENABLED`.
- **Ordre d'allumage** : 1) atterrissage de la migration `guide_reseau_origines_crm` **seule** (AGENTS.md, « DEUX
  conteneurs » : le worker ne doit pas lire des colonnes que l'app n'a pas encore posées) ; 2) accord du CRM Pro sur la
  charge (D2) et une charge cumulative de test acceptée en 2xx ; 3) `SYNCHRO_CRM_V3` ; 4) puis
  `SYNCHRO_CRM_V3_ORIGINES_SUIVANTES`. Retour arrière : éteindre ces interrupteurs (ce qui est parti reste au CRM).

## Jeton de désinscription opaque `op2` (lot guide réseau 3)

Le lien « Ne plus recevoir de sollicitations » portait un jeton `op1` qui contenait l'adresse en
base64url (lisible d'un `atob`). Le nouveau jeton `op2` est **opaque** : AES-256-GCM déterministe,
sans table, sans migration, stable (même adresse, même jeton).

| Variable                  | Rôle                                            | Conteneurs        | Défaut           |
| ------------------------- | ----------------------------------------------- | ----------------- | ---------------- |
| `OPPOSITION_JETON_SECRET` | clé du jeton `op2` (≥ 32 caractères, scope RUN) | app **et** worker | absent (→ `op1`) |
| `OPPOSITION_JETON_V2`     | émission d'`op2` (exactement `true`)            | app **et** worker | éteint           |

- **Lecture à vie.** `op1` ET `op2` sont lus sans date de fin : un e-mail de 2026 ouvert en 2040
  doit encore permettre de dire « stop ». Le code de lecture ne se retire **jamais**.
- **Jamais de secret → jamais « pas de lien ».** Interrupteur allumé mais secret absent ou court :
  repli sur `op1`, un seul avertissement `opposition_jeton_repli_op1` par processus (sans valeur).
- **Rotation.** Elle ajoute un `kid` (`k2`…) et `OPPOSITION_JETON_SECRET_K2` ; l'ancien secret est
  conservé **à vie** pour la lecture. `OPPOSITION_JETON_SECRET` ne se supprime jamais.
- **Page `/desabonnement`.** Le jeton ne figure plus dans son URL : `GET /api/unsubscribe?token=…`
  le pose dans un cookie court `__Host-axion-desinscription` (HttpOnly, Secure, SameSite=Lax,
  15 minutes), puis il est effacé après le POST (succès ou échec). Le One-Click (RFC 8058) garde le jeton dans
  l'URL de l'en-tête `List-Unsubscribe`.

**Ordre d'allumage** (deux conteneurs, AGENTS.md) :

1. **Secret** : vérifier que le code de lecture est en ligne côté **app** (`x-axion-build-sha`), puis lancer
   `coolify-poser-secret-jeton-opposition.yml` (`confirmer=POSER`). Une seule fois : même valeur sur l'app
   et le worker, jamais affichée, refus si la clé existe déjà. Ne jamais la changer ni la supprimer.
2. **Attendre** que le redéploiement du **site** et du **worker** soit terminé et réussi avec le secret
   avant de poser `OPPOSITION_JETON_V2` : sinon des liens de désinscription émis par le worker ne seraient
   pas lus par un site pas encore redémarré.
3. **Drapeau** : `coolify-drapeau.yml`, clé `OPPOSITION_JETON_V2`, valeur `true`, cible `les-deux`
   (imposée). Refusé si le secret manque d'un côté.
4. **Contrôle** : `coolify-lire-drapeaux.yml` (drapeau `true`, secret « présent » des deux côtés), puis un
   e-mail reçu : le lien du pied de page commence par `op2.` et ne contient pas l'adresse.

**Retour arrière** : `coolify-drapeau.yml`, `OPPOSITION_JETON_V2` à `false` (toujours accepté) → retour à
`op1`. Le secret reste en place : les `op2` déjà envoyés restent lisibles.

## Preuve de l'accord de la page « Recevoir le guide » (lot guide réseau 3)

Sur la page, l'accord (case unique) est écrit **« en attente »** : l'adresse n'est qu'une saisie
que n'importe qui peut faire. Trois états, portés par chaque ligne `contacts_guide_reseau` :

| État           | Quand                                                       | Ligne ajoutée à `consent_events` |
| -------------- | ----------------------------------------------------------- | -------------------------------- |
| `en_attente`   | POST de la page (case cochée)                               | `consent_attente`                |
| `confirmee`    | premier POST du bouton du lien du guide, **après** l'accord | `consent_confirme`               |
| `non_verifiee` | **14 jours** après l'accord sans clic — mise à l'écart      | `consent_ecarte`                 |

`sans_objet` : MARQUE d'une adresse opposée (aucune donnée de personne). Une ligne d'avant la
migration (`NULL`) se lit `en_attente`. Les lignes `consent` déjà écrites ne sont pas réécrites
(registre append-only) ; elles se lisent « accord saisi, avant la distinction ».

- **Rien n'est supprimé.** « À l'écart » change un état ; prénom chiffré, empreinte du texte et dates
  restent. Pas de remerciement (lot S4) ni d'événement CRM pour une ligne non confirmée.
  **Le lot S4 ne doit envoyer le remerciement qu'à `preuve_statut = 'confirmee'`** (à traiter dans la
  fiche S4, pas ici).
- **Un « stop » l'emporte.** Il ne change pas l'état de preuve (un fait passé) ; aucune transition
  n'envoie quoi que ce soit ; le CRM reste bloqué par l'opposition.
- **La confirmation ne dépend pas du CRM** : elle a lieu au POST du lien du guide même si
  `CRM_SYNC_GUIDE_ENABLED` est fermé. Un GET ne confirme jamais.
- Un clic **après** la mise à l'écart confirme à nouveau la ligne (c'est le geste de la personne).

| Variable                          | Rôle                                                            | Conteneur  | Défaut |
| --------------------------------- | --------------------------------------------------------------- | ---------- | ------ |
| `PREUVE_PAGE_GUIDE_ECART_ENABLED` | mise à l'écart quotidienne (04:23 UTC) + réparation du registre | **worker** | éteint |

**N** = `JOURS_AVANT_ECART_PREUVE` (14) dans `src/server/guides-reseau/config.ts`, toujours supérieur à
l'horizon du rattrapage du guide (7 jours).

**Ordre d'allumage** (la migration est posée par l'**app** ; le worker peut tourner du code plus
récent pendant ~50 min — AGENTS.md « DEUX conteneurs ») :

1. fusionner ; vérifier que la migration est passée (`prisma migrate status` dans le conteneur app,
   l'entrypoint migre en best-effort) ;
2. vérifier que la confirmation au clic est en ligne côté **app** (`x-axion-build-sha`) ;
3. alors seulement poser `PREUVE_PAGE_GUIDE_ECART_ENABLED=true` sur le **worker**. Avant l'étape 2,
   on écarterait des personnes qui ont cliqué pendant que le clic ne confirmait pas encore.

Le worker attrape une colonne absente (Prisma `P2022`) : journal `colonne_absente`, aucun effet.

**Retour arrière** : éteindre `PREUVE_PAGE_GUIDE_ECART_ENABLED`. Une mise à l'écart déjà posée ne se
défait que sur décision de Williams, par un `UPDATE … SET preuve_statut = 'en_attente'` documenté,
jamais un `DELETE`. Les colonnes ne se suppriment pas (elles portent des dates de preuve).

## `GUIDES_RESEAU_CATALOGUE_ENABLED` — catalogue des guides + un envoi par demande (lot LIA-F)

🔴 **Éteint par défaut** (vrai seulement si la valeur est exactement `true`), lu au runtime, conteneur app.

- **Éteint** : comportement strictement inchangé. Seule la liste figée `GUIDES_RESEAU_CONNUS` fait foi, aucune lecture de `cibles_reseau`, et un seul guide part par adresse sur 24 h.
- **Allumé** : un guide est accepté s'il est dans la liste figée OU si sa ligne `cibles_reseau` est active, de type `guide` et n'est pas une cible d'essai (`test`). Une cible `adresse`, inactive ou d'essai est refusée ; base illisible = liste figée seule. La règle des 24 h de la page se compte par adresse ET par guide (`email_logs.entity_id` = identifiant de la demande) ; la limite de 3 envois par adresse sur 24 h reste. La réponse montrée reste neutre et identique.
- Branchés : `reception.ts` appelle `analyserCorpsAvecCatalogue` et `src/app/guide-reseau/route.ts` appelle `cibleGuideConnue` ; éteint, ces deux chemins gardent la liste figée seule.
- Correctif de sécurité, valable éteint ou allumé : une adresse déjà opposée qui remplit la page depuis une conversation pose aussi la marque `oppositions_conv_ref` de cette conversation (dans la même transaction, sous le verrou de la conversation).

## `GUIDES_RESEAU_FABRIQUE_ENABLED` — guides PDF fabriqués par le site (lots G3 + G4)

🔴 **Éteint par défaut** (vrai seulement si la valeur est exactement `true`), lu au runtime, conteneur **app** seulement (le worker n'interroge jamais la table `guides_reseau_versions`).

- **Éteint** : `POST /api/interne/guides-reseau/contenu` et `GET /api/interne/guides-reseau/versions` répondent 404 ; un chemin versionné `guides-reseau/gde-…/v<n>.pdf` donne la page « indisponible » (200) ; `GET /api/guides-reseau/fichier` répond 404. Le guide-ia et les chemins de `public/` ne changent pas.
- **Variables** (à poser dans Coolify, scope RUN, app) : `GUIDES_RESEAU_STOCKAGE` (`r2` ou `volume`, choix explicite), pour `r2` : `R2_ACCOUNT_ID`, `R2_GUIDES_BUCKET_NAME` (compartiment DÉDIÉ — celui des sauvegardes est refusé), `R2_GUIDES_ACCESS_KEY_ID`, `R2_GUIDES_SECRET_ACCESS_KEY` ; pour `volume` : `GUIDES_RESEAU_VOLUME` (défaut `/var/data/guides-reseau`) et `GUIDES_RESEAU_FICHIER_SECRET` (≥ 32 caractères, distinct de `GUIDES_RESEAU_HMAC_SECRET`). Signature de dépôt : `GUIDES_RESEAU_HMAC_SECRET`, sans repli.
- **Ordre de mise en ligne** : G3, puis G4 ; le Studio ne rattache un chemin versionné qu'APRÈS G4.
- **Retour arrière** : éteindre l'interrupteur. La migration est additive (`rollback.sql` = `DROP TABLE IF EXISTS`), les objets PDF rangés ne sont pas touchés.

### Ordre d'allumage (stockage volume)

1. Mettre en ligne une image qui contient le dossier `/var/data/guides-reseau` (Dockerfile, étape runner).
2. Ajouter dans Coolify, sur l'application site, un stockage persistant de type **Volume** (volume Docker nommé, pas « Directory Mount » : un dossier de l'hôte appartient à root et le site ne pourrait pas y écrire), de destination `/var/data/guides-reseau`.
3. Poser le secret `GUIDES_RESEAU_FICHIER_SECRET` avec le workflow `coolify-secret-fichier-guides.yml` (valeur générée sur le runner, jamais affichée, posée seulement si absente).
4. Poser `GUIDES_RESEAU_STOCKAGE=volume` avec `coolify-drapeau.yml` (cible site, `redeploy=false` : inutile de redéployer pour ce seul réglage).
5. Poser `GUIDES_RESEAU_FABRIQUE_ENABLED=true` avec `coolify-drapeau.yml` (cible site, `redeploy=true` : le site redémarre tout de suite et prend les trois réglages).
6. Vérifier : un `POST` non signé sur `/api/interne/guides-reseau/contenu` répond 404 tant que c'est éteint, 401 une fois allumé.

## `GUIDES_FORMAT_LIVRE_ENABLED` — fabrique du PDF au format « livre » (lot L2)

🔴 **Éteint par défaut** (vrai seulement si la valeur est exactement `true`), lu au runtime, conteneur **app**. Il ne sert que si `GUIDES_RESEAU_FABRIQUE_ENABLED` est déjà allumé.

- **Éteint** : un corps v2 (`schema: 2`) est refusé en 422 `format_livre_desactive`, rien n'est lu ni écrit ; le corps v1 marche exactement comme avant.
- **Allumé** : le corps v2 `{ schema: 2, code, version, sha256Texte, contenu }` est validé (schéma strict de `contenu-livre.ts`, total ≤ 60 000 caractères sinon 400, empreinte, mots interdits sur tous les textes sauf `chiffres[].valeur`) puis rendu par `guide-livre-pdf`. Corps limité à 160 Ko.
- **Retour arrière** : éteindre l'interrupteur. À déclarer dans `coolify-drapeau.yml` avant l'allumage (fichier hors périmètre du lot L2).

## `CONTACTS_REPONSES_RECUES_ENABLED` — réponses des contacts du site (lot L5b, échanges console)

Lu par le **worker** seulement (cible `worker` dans `coolify-drapeau.yml`, scope RUN), **éteint par défaut** :
valeur exactement `true` pour allumer. Absent ou autre valeur : le job `contacts-reponses-entrantes`
(file `apporteur-crons`, minutes 11/26/41/56) se tait, **sans appel Zoho ni lecture de base**.

**Ce qu'il fait.** Relève la boîte Zoho `contact@axion-ia.com` (et le dossier « Spam », pour les seuls
expéditeurs reconnus) et range chaque réponse d'une personne sur la fiche de SA demande : par l'en-tête
`In-Reply-To` / `References` = `<reponse-<id>@axion-ia.com>` (lot L4f), sinon par adresse exacte (la demande
la plus récente, non apporteur, antérieure au message). Le **texte entier** est gardé, chiffré
(`encryptPii`), 20 000 caractères au plus, jamais le HTML, pièces jointes non copiées. La fiche montre le fil.
Aucune alerte Telegram (lot L5c). Aucune suppression automatique : revue à 3 ans, par Will.

**Avant d'allumer.**

1. Les lots L5a (colonnes de `submission_inbound_replies`) et L5b en ligne **sur l'app ET le worker** ;
   `prisma migrate status` dans le conteneur app doit dire que la migration L5a est passée.
2. Idéalement `REPONSES_ENTETES_FIL=true` (lot L4f) allumé avant, pour que les réponses futures portent leur
   en-tête ; sans lui, seul le rattachement par adresse exacte fonctionne.
3. Le jeton Zoho doit avoir la portée `ZohoMail.messages.READ` sur la route « contenu » (non vérifiée en
   production au moment de la livraison). Sinon le relevé garde l'**extrait seul** et le compte rendu le compte
   (`sansCorps`).
4. La clé `PII_ENCRYPTION_KEY` doit être posée sur le worker : sans elle le relevé **refuse** de garder le texte.
5. Rattrapage : le premier passage remonte **30 jours** (la réponse du 11/12 y est comprise si le relevé est
   allumé avant le 10/01/2027).

**Si une migration n'est pas passée** (worker arrivé avant l'app) : le relevé s'arrête, curseur intact, et
reprend tout seul (`P2021` / `P2022`).

**Retour arrière.** Retirer la variable ou la passer à autre chose que `true` ; ce qui a été rangé reste (suit la
fiche, `Supprimer définitivement` l'emporte par cascade). À noter dans le registre des interrupteurs de Will
(`_INTERRUPTEURS-2026-12-05/REGISTRE-INTERRUPTEURS.md`, hors dépôt) : `CONTACTS_REPONSES_RECUES_ENABLED`, worker, éteint.

## `EMAILS_NON_RANGES_ENABLED` — e-mails reçus rattachés à aucun dossier (lot du 28/12/2026)

Lu par le **worker** seulement (cible `worker` dans `coolify-drapeau.yml`, scope RUN), **éteint par défaut**.

| Valeur           | Effet du job `emails-non-ranges` (file `apporteur-crons`, minutes 13/28/43/58)                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------- |
| absent, ou autre | sort aussitôt, **sans appel Zoho ni lecture de base**                                                       |
| `essai`          | lit la boîte et la base, journalise des nombres ; **n'écrit rien**, n'avance pas le curseur, ne retire rien |
| `true`           | inscrit les messages dans `emails_non_ranges`, avance le curseur, retire les lignes rangées depuis          |

**Ce qu'il fait.** Il inscrit chaque message de la réception dont l'identifiant n'est dans aucune table de
réponses, même si l'expéditeur a une fiche, et, du dossier « Spam », les seules candidatures, réponses « Re : » et
messages pour dpo, handicap ou accessibilite. Reprise depuis le 7 décembre 2026, 200 lectures d'en-têtes au plus par
passage. Il **n'envoie rien**, ne crée aucune fiche, ne lit ni corps ni pièce jointe, et ne modifie rien dans Zoho.

**Rangés d'office** (réception) : inscrits dans « Rangés automatiquement », hors pastille et hors « À traiter »,
avec expéditeur, date et objet, jamais d'extrait :

- robots : adresse de type `noreply` ou `mailer-daemon`, ou en-têtes de réponse automatique. L'**objet seul** ne
  suffit jamais (« Absence à la formation de jeudi » reste à traiter) ; rapports DMARC et TLS ;
- lettres d'information (`List-Unsubscribe`, `List-Id`, `Precedence: bulk/list/junk`), sauf réponse « Re : » et
  candidature. Les marques posées par une liste de notre propre domaine sont ignorées ;
- codes et liens de connexion automatiques : ni objet ni extrait.

**Avis d'administration.** Depuis un domaine d'administration, d'OPCO, d'URSSAF, de banque ou de certification
(`administration.ts`), un message reste à traiter, même envoyé par un automate ; l'écran l'étiquette
« Administration » (hors Spam). Il n'est rangé que si son **objet** porte un code.

**Masquage.** La ligne reste visible (expéditeur, date). Objet et extrait sont masqués dès qu'un code ou un lien de
connexion est annoncé ; pour un expéditeur automatique, dès un nombre de 4 à 8 chiffres ou un mot de code, donc
aussi certains numéros, montants et années. Le message se lit dans Zoho.

**Ce qu'il n'inscrit pas.** Ces messages sont seulement comptés, par raison et par jour, pendant 30 jours : envoyés
par notre domaine ; adresses mises à l'écart ; expéditeur illisible ; dans le « Spam », automates, lettres et
publicités. Les messages déjà comptés avant ce changement ne sont pas relus.

**Arrêt signalé.** Relevé à `true` : si la réception ou le Spam n'ont plus de passage réussi, ou restent bloqués,
depuis plus de 3 heures, un message interne part, puis un au retour (`sonde-releve-non-ranges.ts`, passage horaire de
`content-monitoring`, clé `settings` `emails-non-ranges.sonde`).

**Boîtes réservées.** Un message pour dpo, handicap ou accessibilite est toujours inscrit, sans objet ni extrait,
que son expéditeur soit une personne, un robot, de notre domaine ou illisible. En copie cachée, il est reconnu si ses
en-têtes le montrent (`Delivered-To`, `Received … for`, adresse de groupe…) : les en-têtes des messages exclus
d'après leur expéditeur, et de tout le « Spam », sont donc lus aussi, sur le même plafond.

**Personne effacée.** Rien n'est inscrit, que l'effacement vienne d'une demande ou d'un effacement ciblé par
adresse. Seule exception : un message pour une boîte réservée, inscrit sans objet, extrait, nom ni adresse
(« Adresse effacée » à l'écran), qu'il soit antérieur ou postérieur à l'effacement. Une demande réservée déjà
inscrite et ouverte reste à traiter, masquée de même ; « Traité » vide alors l'identifiant du message.

**Relecture quotidienne.** Une fois par jour, la liste de la réception sur 30 jours (10 pages au plus) est comparée
aux messages déjà vus : un message remis du « Spam » à la réception est ainsi retrouvé en un jour environ. Au-delà de
30 jours, il ne l'est pas.

**« Bloqué ».** Le compte rendu le dit quand le curseur n'avance plus, ou quand plus aucun en-tête ne se lit d'un
passage à l'autre.

**Allumage**, dans cet ordre :

1. Les trois PR du lot en ligne sur l'app **et** le worker ; `prisma migrate status` dit que
   `20261228140000_emails_non_ranges` est passée ; la fiche du registre (`docs/rgpd/echanges-par-email-conservation.md`)
   est importée ; `PII_ENCRYPTION_KEY` est posée sur le worker (sans elle, le relevé refuse de démarrer).
2. `essai`, un passage au moins : lire la ligne `[emails-non-ranges]` du journal du worker et expliquer tout écart
   avec le compte attendu. L'essai s'arrête au plafond de lectures (150 en réception, le reste pour le « Spam » ;
   `plafond: true`) et repart du même point à chaque passage : son total est alors partiel. Pour chaque dossier,
   `lus` moins la somme de `enregistres`, `dejaRanges`, `dejaConnus`, `exclus`, `enAttente` et `illisibles` donne les
   messages pas encore examinés.
3. `true`. Après deux passages : contrôler une dizaine de lignes dans Zoho, aucun doublon, aucun nouvel envoi
   attribuable au lot dans « E-mails envoyés ».

**Retour arrière.** `false` : le relevé s'arrête au passage suivant le redémarrage du worker. Lignes et écran
restent, rien n'est supprimé. Rallumé, il reprend à son curseur.

## `APPORTEURS_KBIS_AUTO` — demande de Kbis automatique + relance J+7 (chantier #39, PR 4)

⚠️ Contrairement aux interrupteurs ci-dessus, celui-ci se lit dans le **worker** (conteneur worker,
scope RUN), pas dans l'app. Éteint si absent ; allumé seulement si la valeur est exactement `true`.

**Ce qu'il fait.** À chaque passage horaire (`apporteur-crons`, branche `reseau-facturation`,
minute 10 UTC), pour les dossiers `dossier_en_cours` / `a_completer` / `a_verifier` portant le
marqueur « registre muet » (`_registre_indisponible`) :

1. fiche retirée du réseau, refusée, résiliée, signée, ou **Kbis déjà déposé** → rien ;
2. le registre est relu : s'il répond (admission acceptée ou refusée), **rien ne part** et le
   marqueur est retiré (un refus reste décidé par Williams dans la fiche) ;
3. sinon une **demande** (gabarit `apporteur-kbis-a-deposer`, « Votre dossier : un Kbis et on
   repart »), puis **une seule relance à J+7** (« Petit rappel : votre Kbis »). Jamais de J+14.

**Rattrapage.** Les dossiers `a_verifier` déjà en attente sont servis. Un dossier `dossier_en_cours`
ou `a_completer` marqué depuis plus de 60 jours n'est pas relancé.

**Garde-fous.** 50 actions au plus par passage (envois ou marqueurs retirés ; le reste au suivant). Idempotent : clés d'envoi
`apporteur-kbis-<id>` et `apporteur-kbis-relance-<id>` lues dans `EmailLog`, deux passages =
un seul e-mail. Journaux et Sentry : identifiants et compteurs seulement (aucune adresse, URL ni
jeton). Aucune migration. Chaque e-mail apparaît dans « Historique des e-mails » de la fiche.

**Mise en route.**

1. Le gabarit `apporteur-kbis-a-deposer` (PR 1) doit être en ligne **sur le worker** avant
   d'allumer ; sinon un worker antérieur reporte le job puis rend le repli
   « dossier à compléter ».
2. Compter les dossiers concernés (lecture seule) avant l'allumage : tous les dossiers marqués
   recevront leur demande dans l'heure.
3. Poser `APPORTEURS_KBIS_AUTO=true` sur le conteneur **worker** (Coolify), redéployer le worker.
4. Éteindre : retirer la variable ou la passer à autre chose que `true` ; les relances en vol
   n'ont pas d'autre effet.

## Interrupteur `REPONSES_ENTETES_FIL` (lot L4f, échanges console)

Lu par le **worker** d'e-mails seulement (cible `worker` dans `coolify-drapeau.yml`), **éteint par défaut** : valeur exactement `true` pour allumer. Allumé, une réponse écrite à la main (`submission-reply` uniquement) part avec un `Message-ID` calculé `<reponse-<id>@axion-ia.com>`, `In-Reply-To` / `References` = dernier `Message-ID` reçu de la personne (s'il existe) et le nom d'expéditeur « Williams · Axion-IA.com ». Éteint : envoi identique à avant.

À vérifier avant d'allumer : une sonde manuelle doit prouver que le relais (ZeptoMail, par SMTP) garde notre `Message-ID` (lot L4e). À noter aussi dans le registre des interrupteurs de Will (`_INTERRUPTEURS-2026-12-05/REGISTRE-INTERRUPTEURS.md`, hors dépôt).

## Interrupteur `SONDE_LIVRAISON_ENABLED` (lot L4e, échanges console)

Lu par le **worker** seulement (cible `worker` dans `coolify-drapeau.yml`), **éteint par défaut** : valeur exactement `true` pour allumer. Pose : `gh workflow run coolify-drapeau.yml -f cle=SONDE_LIVRAISON_ENABLED -f valeur=true -f cible=worker -f redeploy=true`.

Allumé, un passage quotidien (06:17 UTC, lecture à 06:27, 06:37 et 06:52) envoie un message de contrôle de notre chaîne d'envoi vers `sonde-livraison@axion-ia.com`, lit ses en-têtes dans Zoho et affiche le verdict (SPF, DKIM, DMARC, `Message-ID` intact, délai) sur l'écran « E-mails envoyés ». Un verdict à corriger ou un message non reçu lève une alerte Sentry neutre. Éteint : aucune lecture de base, aucun envoi, aucun appel Zoho. La sonde est écartée de **tous** les relevés Zoho (réponses des candidats, e-mails envoyés, et ceux à venir) par le client Zoho, qu'elle soit allumée ou non.

À faire avant d'allumer (action de Will, **à vérifier / à créer**, rien n'est supposé exister) :

1. Alias `sonde-livraison@axion-ia.com` dans Zoho Mail, qui aboutit dans la boîte relevée (`contact@`).
2. Règle de rangement Zoho facultative pour cette adresse : marquer comme lu ou poser une étiquette, mais **ne pas** déplacer le message hors de la boîte de réception ni le supprimer (la sonde le cherche dans la boîte de réception ; sinon elle conclut « non reçu »).
3. Variables `ZOHO_MAIL_*` déjà posées sur le worker (les mêmes que les relevés).

À noter dans le registre des interrupteurs de Will (`_INTERRUPTEURS-2026-12-05/REGISTRE-INTERRUPTEURS.md`, hors dépôt) : `SONDE_LIVRAISON_ENABLED`, worker, éteint.

## `CV_ANTIVIRUS_OUVERTURE` — contrôle d'un fichier reçu à son ouverture

Lu par le **site**, et par le **worker** pour l'import ZIP des kits (cible `site` ou `les-deux` dans `coolify-drapeau.yml`, scope RUN), **éteint par défaut** : valeur exactement `true` pour allumer.

Allumé, un CV ou une photo reçus passent à l'antivirus à chaque ouverture ou publication depuis la console. Fichier sain : rien ne change. Fichier refusé : il n'est ni affiché ni publié, et reste conservé. Pas de réponse de l'antivirus : la console propose de réessayer. Éteint : ouverture directe, comme avant.

Allumé, les fichiers qui partent ensuite par e-mail ou vers une personne sont aussi contrôlés avant d'être enregistrés ou publiés : document joint aux apporteurs, document d'intervention publié, document ajouté en console (presse comprise), questionnaire HTML, scan de devis signé. Fichier refusé : ni enregistré ni publié, avec un message ; pour un document d'intervention, le fichier refusé est détaché du brouillon sans être effacé. Antivirus sans réponse, ou fichier trop gros : accepté, noté au journal (`securite.fichier.non_controle`) et signalé à l'équipe. Un brouillon d'intervention modifié pendant le contrôle n'est pas publié : « Réessayez ».

Posé aussi sur le worker, le contrôle couvre l'import ZIP des kits : fichier refusé = document écarté et listé dans le récapitulatif ; antivirus sans réponse = importé, noté au journal et signalé à l'équipe.

Pose : `gh workflow run coolify-drapeau.yml -f cle=CV_ANTIVIRUS_OUVERTURE -f valeur=true -f cible=site -f redeploy=true` (`cible=les-deux` pour couvrir aussi l’import ZIP des kits). Retour arrière : la même commande avec `valeur=false`, sur la même cible.

## `SECURITE_ALERTES_ENABLED` — messages internes de sécurité

Lu par le **site et le worker** (cible `les-deux` dans `coolify-drapeau.yml`, scope RUN), **allumé par défaut**, même absent : seule la valeur exacte `false` met les messages en pause. Le journal, lui, continue dans tous les cas.

Pose : `gh workflow run coolify-drapeau.yml -f cle=SECURITE_ALERTES_ENABLED -f valeur=true -f cible=les-deux -f redeploy=true`. Poser `false` exige en plus `-f confirmer_extinction=true`.

## `ANALYSE_ANCIENS_FICHIERS_ENABLED` — analyse des fichiers déjà reçus

Lu par le **worker** seulement (cible `worker`), **éteint par défaut** : valeur exactement `true` pour allumer.

Allumé, la tâche horaire passe une fois à l'antivirus les fichiers reçus avant son premier passage (dossier des candidatures, vidéos comprises, pièces des messages de contact, pièces enregistrées des apporteurs et des formateurs), au plus 100 par passage et 5 minutes. Elle n'efface, ne déplace et ne modifie aucun fichier : elle note sain, infecté (bloqué) ou à revoir. Un fichier au-delà de `ANTIVIRUS_TAILLE_SURE_MO` (200 par défaut) n'est pas noté sain. Le compte rendu se lit sur la page « Sécurité » de la console. Éteindre arrête l'analyse ; les fichiers notés infectés restent bloqués.

Pose : `gh workflow run coolify-drapeau.yml -f cle=ANALYSE_ANCIENS_FICHIERS_ENABLED -f valeur=true -f cible=worker -f redeploy=true`. Retour arrière : la même commande avec `valeur=false`.

## `ANTIVIRUS_TAILLE_SURE_MO` — taille maximale d'un fichier tenu pour contrôlé

Lu par le **site et le worker** (cible `les-deux` dans `coolify-drapeau.yml`, scope RUN), en Mo, **200 si absent ou vide**. Au-delà, un fichier n'est jamais dit sain : il reste gardé, sans verdict.

Valeur : un entier de 1 à 200, ou vide pour revenir à 200 : le workflow ne permet que d'abaisser. Pour relever, relever d'abord les réglages de taille de l'antivirus lui-même, puis le défaut et la borne du workflow.

Pose : `gh workflow run coolify-drapeau.yml -f cle=ANTIVIRUS_TAILLE_SURE_MO -f valeur=200 -f cible=les-deux -f redeploy=true`.
