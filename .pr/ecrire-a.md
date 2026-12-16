# Page « Écrire à <Prénom> » : mise au format validé

La page existait (`/fr/equipe/<slug>/contact`, `noindex`, interrupteur `equipe.contact_page`). Elle ne suivait pas la structure validée : pas de schéma « Mise en relation », pas de lien de retour ni de « Ce qui se passe ensuite », entreprise facultative, bouton « Envoyer ma demande », case de rappel sans accord, écran final « Message bien reçu. ». Elle est donc refaite, pas laissée telle quelle.

## Changements

- `contact/page.tsx` : titre, sous-titre « Quelques lignes suffisent. Axion-IA.com vous répond, et Prénom est informé(e). », schéma Vous → Axion-IA.com → portrait/avatar + prénom + ville (aucun nom de famille), lien « Revenir à la page de Prénom », bloc « Ce qui se passe ensuite » (3 étapes), fil d'Ariane Accueil > Équipe > Prénom > Écrire à Prénom.
- `components/equipe/FormulaireEcrireA.tsx` (nouveau, natif, sans react-hook-form pour alléger la route) : Prénom et nom, Entreprise (obligatoires), SIRET (facultatif, 14 chiffres, « Pas de SIRET ? Le nom de l'entreprise suffit. »), E-mail, Téléphone (facultatif), case de rappel accordée (rappelée / rappelé / rappelé(e)), message, mention RGPD + lien vers la politique de confidentialité, bouton « Envoyer à Prénom et à Axion-IA.com », lien « Réserver un appel », écran « C'est envoyé, merci. ». Anti-spam repris : leurre, Turnstile en échec souple, limite de fréquence serveur.
- `features/unified-contact/schema-equipe.ts` + 1 ligne dans `traiter.ts` : pour cette page seulement, entreprise obligatoire, téléphone et ville facultatifs, objet « autre ». Aucune migration (ces champs étaient déjà nuls en aval). Même action serveur `submitContactEquipeAction`.
- `lib/equipe/ecrire-a.ts` (accords, étapes) ; `corpsReussiteEquipe` accepte l'accord (défaut inchangé).
- `UnifiedContactForm` (option `champsEquipe`) n'est plus utilisé par cette page ; laissé en place, hors périmètre.

## À vérifier à la revue

- First Load JS de la route et 360 px : non mesurés ici (build complet non lancé). Le formulaire retire react-hook-form/zod de cette route, ce qui doit réduire le poids.
- `tsc` complet saturé en mémoire dans la routine : types vérifiés sur page + `traiter.ts` seulement. La CI fait foi.
- Aucun message réel envoyé.
