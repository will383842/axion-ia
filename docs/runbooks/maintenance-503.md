# Mode maintenance du site (R16)

Pendant une coupure prévue, le site répond « revenez plus tard » (503 + `Retry-After`) au lieu d'une
page vide ou d'une erreur 404. Google garde alors les pages dans son index.

| Variable (application **site**, portée RUN) | Valeur                                          |
| ------------------------------------------- | ----------------------------------------------- |
| `MAINTENANCE_SITE`                          | `true` exactement ; toute autre valeur = éteint |
| `MAINTENANCE_RETRY_APRES_S`                 | facultatif, secondes annoncées aux robots (600) |

Allumer : poser la variable dans Coolify, puis redéployer le site. Éteindre : la retirer, redéployer.

Restent servis : la console, `/api/*` (donc la sonde `/api/healthz`), `robots.txt`, les plans du site,
les fichiers, et les liens hors proxy (`/document/…`, `/rdv/…`, `/c/…`, `/qr/…`, dossiers à jeton).
Est coupé aussi : « Voir en tant que », bien qu'il s'ouvre depuis la console.

À savoir avant d'allumer :

- **Aucune fusion sur `main` pendant la maintenance.** La mise en ligne lit la version en service sur
  `/fr` ; avec un 503 elle ne la lit plus, et le contrôle « une seule migration par mise en ligne »
  n'est alors pas évalué.
- Cloudflare continue de servir les pages qu'il a en cache : purger le cache pour que tous voient le 503.
- Courte durée seulement (quelques heures) : un 503 qui dure plusieurs jours fait sortir les pages de l'index.
