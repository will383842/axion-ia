# R40 : allumer les vidéos du site (et règle d'allumage des avis)

Rédigé le 23/12/2026 (fiche P-images-9). Rien ici ne s'exécute seul. L'allumage est une décision de
Will (D11 : à **3 vidéos publiées** au moins). Références : ADR 0070 (§ 4 et § 6), ADR 0071.

## Ce que fait l'interrupteur

`VIDEOS_SITE_ENABLED`, sur le **site et le worker** (cible `les-deux`, la seule que le workflow accepte),
valeur exacte `true`, lu au runtime, jamais un build-arg. Éteint : `/fr/videos` et
`/sitemap-videos.xml` répondent 404 (voulu), aucun encart.

## Avant

1. Le schéma : `prisma migrate status` à jour sur la production, tables `site_videos` et
   `site_video_receptions` présentes.
2. `VIDEOS_STUDIO_HMAC_SECRET` posé (32 caractères au moins), sinon la réception reste éteinte.
3. LCP et INP de `/fr/videos/[slug]` mesurés (ADR 0071 : cibles LCP ≤ 1 800 ms, INP ≤ 100 ms,
   médiane de plusieurs runs). La page vidéo n'existe pas interrupteur éteint : mesurer sur un
   environnement d'essai.
4. `VIDEOS_SITE_ENABLED` se pose par le workflow `coolify-drapeau.yml` (bouton « Run workflow » sur
   GitHub, ou la commande ci-dessous) ; `coolify-lire-drapeaux.yml` lit son état.

## Allumage

La réception du studio est elle aussi éteinte avec l'interrupteur (503) : on allume d'abord, on
publie ensuite.

1. Poser l'interrupteur ; `redeploy=true` redéploie le site et le worker (un « Restart » ne recharge pas
   les variables) :

   ```bash
   gh workflow run coolify-drapeau.yml -f cle=VIDEOS_SITE_ENABLED -f valeur=true -f cible=les-deux -f redeploy=true
   ```

2. Publier 3 vidéos depuis le studio. Chaque publication revalide les surfaces et purge le cache
   d'edge (`src/server/videos/apres-publication.ts`). Compter en base :
   `SELECT count(*) FROM site_videos WHERE statut = 'publiee'` doit rendre 3 ou plus.
3. Si `/fr/videos` répond encore 404 (ISR d'une heure sur un `notFound()`, comportement **supposé**,
   non vérifié) : purger le cache Cloudflare de `/fr/videos` et `/sitemap-videos.xml`, ou attendre
   une heure.

## Vérifications

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://axion-ia.com/fr/videos          # 200
curl -s https://axion-ia.com/sitemap-videos.xml | grep -c '<video:video>'        # 3 ou plus
curl -s https://axion-ia.com/sitemap-index.xml | grep -c sitemap-videos.xml      # 1
curl -s https://axion-ia.com/llms.txt | grep -ci 'vid'                           # section présente
```

Puis : inspection d'URL de 3 pages vidéo dans la Search Console ; suivi `searchType=video`
(`GSC_TYPES_ENABLED=true` sur le worker) à J+14 et J+28. Aucune impression vidéo n'est attendue avant
2 à 4 semaines (ordre de grandeur, non garanti).

## Éteindre

Même commande avec `-f valeur=false`, puis suivre ADR 0070 § 6 : éteindre ne revalide rien, il faut purger l'edge
et attendre l'ISR, puis vérifier les 404.

## Avis : règle d'allumage

- Les avis ne sont **jamais incités ni rémunérés**, et **aucune sélection** : on demande à tous les
  clients éligibles, on publie favorables comme défavorables, dans les limites de la charte `/avis/charte`.
- Le texte d'un avis est rendu en **texte simple**, sans lien cliquable. S'il devait un jour porter un
  lien, il porterait `rel="ugc nofollow"`. Gardé par `tests/unit/seo/avis-sans-lien-injecte.spec.ts`.
