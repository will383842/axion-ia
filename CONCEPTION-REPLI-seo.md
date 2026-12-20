# Conception : bascule professionnelle quand l'apporteur n'est plus là (Will, 20/12, IMPORTANT)

Décision de Will, mot pour mot sur le fond : un client ne doit JAMAIS tomber sur une page vide ni sur une page 404, ni lire « Cette page n'est plus en ligne » (pas pro, ne lui plaira pas). Il faut que ça bascule directement, avec au plus un petit message discret, pas un gros bandeau. Même chose pour un apporteur bloqué ou suspendu. Will veut que ce soit vérifié en profondeur.

Ceci REMPLACE le point 3a de REPLI-AXION-SI-PAS-D-APPORTEUR.md (routine 460, branche `claude/repli-axion-sans-apporteur`) : la page 404 avec message est refusée.

Tu es CONCEPTEUR (tu ne codes pas). Angle : référencement et technique (codes HTTP, Google, sitemaps, liens imprimés, retour d'une page suspendue, cache).
1. Lis le code réel : `src/app/[locale]/equipe/[slug]/page.tsx`, `contact/page.tsx`, `apercu`, `resoudreFicheEquipe` (`src/lib/equipe/collaborateurs`), le test `redirection-page-retiree.spec.tsx` (décision B3 : 404 pour désindexer vite), les états d'un apporteur (retire, deplace, resilie_at, suspendu, bloqué, avenant refusé…), les sitemaps et le JSON-LD des pages collaborateurs, les liens entrants (cartes, QR codes et supports imprimés qui pointent vers `/equipe/<slug>` ou `/equipe/<slug>/contact`), la branche `claude/repli-axion-sans-apporteur` si elle existe déjà.
2. Propose LA solution la plus professionnelle pour chaque état (parti, résilié, préavis fini, suspendu, bloqué, page jamais publiée, slug inconnu), en précisant :
   - ce que voit le client (adresse d'arrivée, texte exact du petit message discret s'il y en a un, emplacement, taille ; jamais le nom de l'apporteur ni la raison ; jamais « n'est plus en ligne », « introuvable », « 404 », « supprimé » ; « Axion-IA.com » en entier) ;
   - le code HTTP (redirection 301/308 vers quelle page : page du département, page de l'équipe, formulaire de contact Axion-IA.com pré-rempli `?depuis=` ?) et l'effet sur Google (désindexation, pas de soft-404, sitemaps, canonique) ;
   - le cas `/equipe/<slug>/contact` (QR codes imprimés) : formulaire Axion-IA.com directement ;
   - le cas suspendu/bloqué TEMPORAIRE (la page doit pouvoir revenir sans perte SEO : redirection 302/307 ? même page avec contact Axion-IA.com ?) ;
   - où part la demande (Axion-IA.com seul, console, aucune commission, aucun e-mail ni coordonnée à l'apporteur) ;
   - la course « page ouverte avant, envoi après le départ ».
3. Plan d'exécution précis pour un codeur Sonnet : fichiers, fonctions, tests (dont un test par état, et un test qui interdit les textes refusés). Sans migration si possible ; si une migration est indispensable, dis-le.
Ne modifie aucun fichier du dépôt. Écris ton plan dans `PLAN.md` sur la branche `verdict/conception-repli-seo` (poussée), puis termine. Aucun montant, secret ni détail de faille.
