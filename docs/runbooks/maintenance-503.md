# Mode maintenance du site (R16)

Pendant une coupure prévue, le site répond « revenez plus tard » (503 + `Retry-After`) au lieu d'une
page vide ou d'une erreur 404. Google garde alors les pages dans son index.

| Variable (application **site**, portée RUN) | Valeur                                          |
| ------------------------------------------- | ----------------------------------------------- |
| `MAINTENANCE_SITE`                          | `true` exactement ; toute autre valeur = éteint |
| `MAINTENANCE_RETRY_APRES_S`                 | facultatif, secondes annoncées aux robots (600) |

Allumer, éteindre (cible `site`, redéploiement compris, rien ne passe par le site lui-même) :
`gh workflow run coolify-drapeau.yml -f cle=MAINTENANCE_SITE -f valeur=true -f cible=site`, puis `valeur=false`.
Vérifier : `gh workflow run coolify-lire-drapeaux.yml`. `MAINTENANCE_RETRY_APRES_S` se pose dans Coolify.

Restent servis : la console et sa connexion, `/api/*` (sonde `/api/healthz`, webhooks Calendly, signature et
e-mails, tâches internes, désabonnement en un clic), `robots.txt`, les plans du site, les fichiers, et les liens hors proxy (`/document/…`, `/rdv/…`, `/c/…`, `/qr/…`, dossiers à jeton).
Est coupé aussi : « Voir en tant que », bien qu'il s'ouvre depuis la console.

À savoir avant d'allumer :

- **Pas pendant une formation** : l'émargement (`/fr/portail/emarger/…`), les signatures du portail et l'espace
  formateur répondent 503. Les liens se rouvrent après, sauf ceux dont le délai a expiré entre-temps.
- Un formulaire public envoyé pendant la coupure n'est pas reçu et son texte peut être perdu pour le visiteur
  (contact, devis, candidature, prise d'appel). Voulu : mieux vaut un refus visible qu'une demande à moitié écrite.
- Fusionner reste possible : le 503 porte `x-axion-build-sha`, donc la garde « une seule migration par mise en
  ligne » est jouée. Une nouvelle version garde le site en maintenance. Éviter quand même si la base est coupée.
- Alertes attendues : « Uptime externe » (Telegram), sondes SEO, contrôle par gabarit. Elles se referment après.
- Cloudflare continue de servir les pages qu'il a en cache : purger le cache pour que tous voient le 503.
- Courte durée seulement (quelques heures) : un 503 qui dure plusieurs jours fait sortir les pages de l'index.
