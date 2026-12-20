# Relecture de la PR #4230 (renvoi vers Axion-IA.com quand l'apporteur n'est plus actif)

Lecture et tests seulement : ne pousse RIEN sur `claude/repli-axion-sans-apporteur`. Diff : `git diff origin/main...origin/claude/repli-axion-sans-apporteur`. Plan suivi : `git show origin/verdict/arbitre-repli:PLAN.md` ; rapport du codeur : `git show origin/verdict/code-repli:RAPPORT.md`.
Décisions de Will (20/12) : page générique, apporteur parti, résilié, bloqué ou suspendu → bascule DIRECTE vers le formulaire d'Axion-IA.com ; JAMAIS de 404, de page vide, ni « n'est plus en ligne » ; au plus un petit message discret ; le client ne doit pas pouvoir deviner l'état (aucun mot comme résilié, suspendu, bloqué, retiré). Préavis en cours = page inchangée. Un message déjà tapé n'est jamais perdu.
Ton ANGLE est donné dans le message qui t'a lancé :
- exactitude : chaque état (actif, provisoire, préavis, parti, résilié, bloqué, suspendu, dépublié, slug inconnu) donne le bon code (307/308/200), la bonne cible, sitemap/canonique/noindex cohérents, aucune 404 restante, sous-page contact et aperçu ;
- securite-donnees : aucune fuite de l'état d'un apporteur (texte, en-tête, code, temps de réponse), pas de redirection ouverte, demande enregistrée et visible dans la console, rien de personnel dans les journaux ;
- global (Opus) : tout cela, plus ce qui manque (SEO, performances, accessibilité du message discret).
Tests ciblés. Jamais de marche à suivre de contournement. Verdict dans `verdict/relecture-4230-<angle>:VERDICT.md` : BON / BON AVEC RÉSERVES / À CORRIGER, constats avec fichier:ligne et correctif.
