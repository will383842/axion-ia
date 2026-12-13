## Quoi

Tests seulement (aucune logique produit) pour le suivi des échanges console :

- sonde de livraison : après un échec d'envoi, l'état est vidé et la sonde du lendemain part ;
- `leverReservation` : 2 essais puis journal neutre sans identifiant ; réservation levée quand `notify` renvoie `rateLimited` ;
- Telegram : `CONTACT_REPLIED` avec une entrée piège (nom, e-mail, téléphone, objet, extrait) : rien ne ressort ;
- registre RGPD : compteurs d'échecs `contacts.reponses-entrantes.echecs` (identifiant Zoho + date du premier échec, 30 jours, jamais journalisés).

Pas de migration, pas de `ci.yml`, pas de `schema.prisma`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
