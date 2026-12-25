# R15 — Google Indexing API quota dépassé (anticipation V1.5)

- **Code** : R15
- **Version** : 1.0 (anticipation V1.5)
- **Date dernière maj** : 2026-05-15
- **Sévérité** : 🟡 **P1 — important**
- **Statut V1** : worker `content-google-indexing-worker` = skeleton (ADR 0021 G2). Pas de quota consommé V1. **Activation V1.5+** quand JWT service account câblé.

## Trigger (V1.5+)

- Worker logs `content-google-indexing-worker` : `429 Too Many Requests` ou `quota exceeded`.
- Limite gratuite Google Indexing API : **200 URLs/jour** par service account.
- Dashboard Google Cloud Console quota alerts.

## Prérequis (V1.5+)

- Compte de service : possible depuis P-gsc-10, éteint par défaut (`SEO_GOOGLE_COMPTE_SERVICE_ENABLED`, voir R37). Éteint, le client (`src/server/content-gen/seo/indexing-client.ts`) s'authentifie par OAuth (jeton de rafraîchissement). Variables : `GSC_OAUTH_CLIENT_ID`, `GSC_OAUTH_CLIENT_SECRET` (client partagé avec la Search Console) et `INDEXING_OAUTH_REFRESH_TOKEN` (portée `auth/indexing`, obtenu par `scripts/indexing-oauth-init.mjs`). `GOOGLE_INDEXING_SA_JSON` n'est lu par aucun code : ne pas la renseigner.
- Interrupteur `GOOGLE_INDEXING_API_ENABLED` : éteint par défaut, rien n'est mis en file tant qu'il n'est pas `true`. L'allumer est une décision de Will.
- Indexing API activée sur le projet Google Cloud.
- Compteur du jour : clé Redis `google-indexing:quota:<jour Pacifique>`, incrémentée par le worker ; affichée dans la console (Pilotage SEO, onglet Google, bloc « Indexation ») : « envoyées aujourd'hui / 200, interrupteur allumé|éteint ».
- Envois : URL_UPDATED (publication) et URL_DELETED (archivage, tier abaissé, offre dépubliée, changement d'adresse, offre expirée depuis moins de 48 h). `scripts/seo/notifier-offres-google.ts` envoie les retraits avant les mises à jour, avec un quota commun de 200/jour.
- **Retraits quotidiens automatiques** : la tâche `offres-google` du worker `seo-pilotage` (tous les jours, 08 h 12 à Paris ; suivie par le battement, cadence 24 h) envoie URL_DELETED pour les offres dont `validThrough` est dépassé depuis moins de 48 h. Elle ne fait QUE les retraits ; les URL_UPDATED restent au script, à la main. Éteinte sans `GOOGLE_INDEXING_API_ENABLED=true` (et `CONTENT_PILOTAGE_SEO`) ; saute si le compteur Redis est illisible ou si le quota du jour est consommé. Le compteur ne compte que les appels réellement passés à l'API (acceptés ou refusés par elle) : un rafraîchissement OAuth en échec ne consomme rien.

## Étapes V1.5+

### 1. Diagnostiquer consommation

Google Cloud Console → API & Services → Quotas → "Indexing API" :

- Daily limit : 200
- Current usage : XXX

### 2. Réduire usage immédiat

```
/fr/{ADMIN_URL_PREFIX}/content-gen/settings/policies
→ "Google Indexing ping enabled" → OFF
→ ou "Daily URL limit" : 200 → 100 (économie pour seconde moitié journée)
```

### 3. Prioriser URLs critiques

Worker doit prioriser tier-1 only (master prompt § 7.x). Si V1.5 a bypassé cette logique :

```sql
-- Désactiver pings pour tier-2/3
UPDATE "ContentGenConfig"
SET "valueJson" = jsonb_set("valueJson", '{google_indexing_tier_filter}', '"tier_1_only"')
WHERE key = 'indexing_config';
```

### 4. Solution long-terme — paid tier

Google Indexing API en paid tier permet > 200/jour mais nécessite contrat enterprise. ADR à créer si volume justifie.

### 5. Fallback IndexNow only

IndexNow protocole (Bing/Yandex/Google partial) reste actif. Pas de quota strict. Voir R14.

### 6. Demande quota increase (Google)

Google Cloud Console → IAM & Admin → Quotas → "Edit Quotas" → request increase. Justifier business case. Délai : 1-7 jours.

## Vérifications post-fix

- [ ] Quota consumption < limite dans les heures suivantes.
- [ ] Worker `content-google-indexing-worker` skip URLs avec log explicit (pas crash).
- [ ] IndexNow fallback continue de ping (vérif R14).

## Rollback

- Re-enable Google Indexing si quota refreshed (00:00 UTC reset Google).
- Restaurer threshold tier original.

## Escalation

| Niveau | Contact              | Quand                                                    |
| ------ | -------------------- | -------------------------------------------------------- |
| L1     | Will                 | si volume tier-1 > 200/jour soutenu (justifie paid tier) |
| L2     | Google Cloud support | request quota increase                                   |

## Liens

- ADR 0021 — Google Indexing skeleton V1.5+
- Code : `src/server/queue/workers/content-google-indexing-worker.ts`
- R14 — IndexNow (fallback prioritaire)
- Master prompt § 9.8 (indexation perfection 2026)
