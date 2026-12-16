# Revue d'intégration — PR #3760 (`feat/page-ecrire-a`, page « Écrire à <Prénom> »)

**Verdict : BONNE** (après corrections poussées en `b5525a51`), sous réserve que la CI de ce commit soit verte.

Relu le 2026-12-16 sur `feat/page-ecrire-a` à `b5525a51` (diff complet contre `origin/main`).

## Contrôles locaux

- `tsc --noEmit` complet : 0 erreur (les TS2375 `exactOptionalPropertyTypes` étaient déjà corrigées par `ee7eacd7` : `erreur?: string | undefined`).
- Vitest `components/equipe`, `components/forms`, `app/[locale]/equipe/[slug]`, `lib/equipe`, `features/unified-contact` : 149 fichiers, 1 470 tests, verts.
- Prettier et ESLint sur les fichiers touchés : propres.
- Non mesuré ici : First Load JS de la route (l'étape « Poids du bundle » de Gate B fait foi), rendu 360 px, envoi réel.

## Sécurité et RGPD

| Point                                         | État                                                                                                                                                                                                                                          |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rattachement décidé par le serveur            | OK. `submitContactEquipeAction` est liée au slug (`bind`), revérifie interrupteur, fiche publiée, `fichePublique`, membre `publie` non effacé, et ÉCRASE `source`. Aucun champ du navigateur ne choisit le collaborateur.                     |
| Anti-spam                                     | Au moins égal : même action serveur, donc même limite (3 / 10 min / IP), même leurre `website` (`HoneypotField` + `reporterLeurre`), même Turnstile en échec souple (`useTurnstileToken("unified-contact")`, jeton remis à zéro après échec). |
| Consentement                                  | Case obligatoire côté client ET `z.literal(true)` côté serveur ; lien vers `/politique-confidentialite`.                                                                                                                                      |
| Coordonnées / nom de famille du collaborateur | Aucun : la page n'affiche que prénom, ville, portrait ; l'écran final ne reçoit que `IssueEquipe` (booléens, prénom). Test « pas de Dupont / nom de famille ».                                                                                |
| SIRET                                         | Serveur : `siretNet` + `siretValide` ; invalide = ignoré, jamais stocké (doctrine « jamais bloquant »). Client : 14 chiffres.                                                                                                                 |
| Téléphone                                     | Serveur : facultatif mais, s'il est donné, `min 8 / max 30 / telephoneEstLisible`, puis normalisé.                                                                                                                                            |
| Formulaire de contact général                 | Aucune régression : `unifiedContactSchemaEquipe` n'est utilisé que si `equipe` est fourni (action liée au slug) ; `/contact` garde `unifiedContactSchema`. Tests `features/unified-contact` verts.                                            |

## Défauts trouvés et corrigés (`b5525a51`)

1. **Texte faux sur qui reçoit le message.** Sous-titre et étape 2 disaient « et Prénom **est** informé(e) », le bouton « Envoyer à Prénom et à Axion-IA.com ». Or le serveur n'informe le collaborateur que sous conditions (`enregistrerDemandePage` : interrupteur, accord de page, opposition, SIRET/entreprise). Corrigé en « Prénom **peut en être** informé(e) » (formule déjà retenue par `phraseMessageArrive`) et bouton « Envoyer à Axion-IA.com ». L'écran final, lui, dit ce qui s'est réellement passé (`issue.informe`). ⚠️ Ces libellés venaient du « format validé » : si Will veut garder la promesse ferme, il faut d'abord la rendre vraie côté serveur.
2. **Destinataire non annoncé (RGPD, art. 13).** Le message ET les coordonnées du visiteur peuvent être transmis au collaborateur (« avec coordonnées »), sans que la page le dise. Ajouté sous la case de consentement : « Axion-IA.com peut transmettre votre message et vos coordonnées à Prénom pour y donner suite. Aucune revente, aucun profilage. »
3. **Validation du nom client ≠ serveur.** « Jean 123 » ou un prénom de plus de 50 caractères passaient côté client et tombaient sur « Champs invalides. ». Aligné (une lettre dans chaque partie, prénom ≤ 50, nom ≤ 80) ; `scinderNom` mutualisé et testé.
4. **Accessibilité.** `aria-describedby` pointait vers des `…-aide` inexistants sur 5 champs ; seul le SIRET a une aide, seul lui la référence.

Corrigé en parallèle par une autre session pendant la revue : gardes « aucun `use client` dans `components/equipe` » (fichiers déplacés dans `components/forms`, `33a0fbc3`) et poids du bundle public (écran final en import dynamique, `90b5b00d`).

## Points restants, non bloquants

- Pendant la fenêtre de mise en ligne, une page ouverte AVANT (ancien `UnifiedContactForm`, entreprise facultative) peut recevoir « Champs invalides. » si l'entreprise est vide : transitoire, le visiteur recharge.
- Un SIRET à 14 chiffres mais à clé fausse est ignoré sans message au visiteur (choix existant).
- `UnifiedContactForm` garde l'option `champsEquipe`, désormais inutilisée : à retirer dans une PR à part.
