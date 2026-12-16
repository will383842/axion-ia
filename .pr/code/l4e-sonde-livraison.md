# L4e — Sonde de livraison quotidienne (interrupteur `SONDE_LIVRAISON_ENABLED`, éteint)

## Ce que ça change

- `src/server/email/sonde-livraison.ts` (neuf) : une fois par jour, envoie un message de contrôle (`sendEmail`, donc par la chaîne ZeptoMail réelle) à `sonde-livraison@axion-ia.com`, retrouve le message dans la boîte Zoho (jeton dans l'objet), lit ses en-têtes et rend un verdict pur `verdictSonde(entetes, contexte)` : SPF / DKIM / DMARC `pass`, `Message-ID` rendu par notre transporteur retrouvé intact, délai (≤ 10 min). Sans réception en 30 min : « non reçu ». Verdict à corriger, non reçu ou envoi refusé : alerte Sentry neutre (aucune adresse).
- État dans la table `settings` (`sonde.livraison.etat`, `sonde.livraison.dernier`) : **aucune migration**.
- `sonde-livraison-adresse.ts` (adresse, interrupteur, sans import) et `sonde-livraison-etat.ts` (lecture du dernier résultat, légère, pour l'écran).
- File : nouveau nom de job `sonde-livraison` dans `apporteur-crons` (type, `NOMS_PAR_TYPE`, aiguillage, programme), `06:17, 06:27, 06:37, 06:52` UTC (envoi, puis trois lectures). Les jobs existants ne changent pas de forme (charge `{ type, tick }` comme les autres) ; un ancien worker ignore ce nom en le journalisant. Posé même interrupteur éteint : le passage sort sans lire la base ni appeler le réseau.
- Exclusion : le client Zoho (`src/server/zoho-mail/client.ts`) écarte la sonde de **toutes** ses listes (réponses des candidats, e-mails envoyés, relevés à venir). Seule la sonde passe `inclureSonde: true`.
- Écran « E-mails envoyés » : carte « Sonde de livraison » (dernier verdict, sans donnée personnelle).
- `coolify-drapeau.yml` : clé ajoutée à la liste fermée, cible imposée `worker`. `docs/guides-reseau-interrupteurs.md` : interrupteur documenté. Je n'ai pas touché `email-worker.ts`, `src/lib/email/client.ts` ni les lignes de `REPONSES_ENTETES_FIL` (#3593).

## Action pour Will (à vérifier / à créer, rien n'est supposé exister)

1. Alias Zoho `sonde-livraison@axion-ia.com` vers la boîte relevée.
2. Règle de rangement facultative : marquer lu ou étiqueter, **sans** déplacer ni supprimer (la sonde cherche dans la boîte de réception).
3. Puis `gh workflow run coolify-drapeau.yml -f cle=SONDE_LIVRAISON_ENABLED -f valeur=true -f cible=worker -f redeploy=true`. À noter dans le registre des interrupteurs.

## Risque

Éteint : aucun effet. Allumé : un e-mail par jour vers une boîte interne. Ordre de déploiement : le worker atterrit avant l'app ; l'app n'enfile rien, et l'écran lit une clé de `settings` absente = « aucune sonde ». Un ancien worker (retour arrière) ignore le nom de job. Point à vérifier au premier passage réel : que l'en-tête renvoyé par l'API Zoho porte `Authentication-Results` et `Message-ID` (sinon « non lisible » est affiché, sans fausse alerte verte).

## Retour arrière

Éteindre l'interrupteur (ou retirer la variable). Rien à défaire en base.

## Contrôles

Tests : `sonde-livraison.spec.ts` (verdict, éteint = rien, machine à états, exclusion du client Zoho), garde du workflow `coolify-drapeau-sonde-livraison.spec.ts`, liste des noms connus mise à jour. Exécutés par la CI seulement (pas de `pnpm install` en local).
