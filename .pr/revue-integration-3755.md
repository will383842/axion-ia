# Revue de la PR 3755 : `feat/equipe-integration` : BONNE

Relecture en lecture seule, le 2026-12-16, de `origin/main...origin/feat/equipe-integration` (tête `5a10b690`, main `46dc6fea`). CI déjà verte. Aucun code modifié.

## Bloquants de la revue groupée 5 : tous corrigés

| PR   | Bloquant | État |
| ---- | -------- | ---- |
| 3742 | Deux liens `/equipe` sous la carte de l'équipe dans `/a-propos` | Corrigé : un seul lien (`src/app/[locale]/a-propos/page.tsx:580`), celui de `main` dans son `Container`, avec le texte « Toute l'équipe d'Axion-IA.com, fondée par {FOUNDER.fullName} ». `HUB_TYPE_REJOINDRE_HREF` sans `/fr`. |
| 3743 | Retrait d'accord par le worker sans mise à jour de la page de Williams | Corrigé : `CHEMIN_PAGE_WILLIAMS` est dans la liste unique `cheminsPublicsFiche` (`src/lib/equipe/chemins-publics.ts:41`), avant les extras (hors plafond de purge) ; le worker la poste donc aussi. Test dédié dans `revalider-distant.spec.ts`. Ajoutée aussi à la revalidation de mise en ligne. |
| 3751 | Purge de `/api/og/equipe/{slug}` retirée ; `zone.spec.ts` rouge | Corrigé : l'image de partage reste en 3ᵉ position ; `/sitemaps/equipe.xml` est ajouté sans rien retirer ; `zone.spec.ts` attend bien `/api/og/equipe/alice` en 3ᵉ. Conflit `revalider.ts` résolu (un seul import, un seul export). |
| 3732 | FAQ en double (« Qui contacter » / « Qui peut m'aider »), réponse répétée, contradiction sur le rôle | Corrigé : `depuis-membre.ts:624-626` retire `faq-client-contact` et `faq-client-automatiser` dès qu'une ville est affichée ; `faq-locale.ts:88` dit désormais « {Prénom} vous met en relation avec Axion-IA.com, qui vous accompagne puis forme votre équipe », cohérent avec `faq-client-role`. « Comment joindre » reste en dernier. |

## Critères

- **Nom de famille / photo** : section de Williams nourrie par `membresIndexablesEquipe` puis `fichePublique` (prénom seul, `section-williams.ts:40-48`), sans photo ; `ItemList` sans `worksFor` ni `employee` ; `equipe.xml` ne publie que des slugs ; `llms` par prénom et lieu. Rien d'exposé.
- **Retrait d'accord** : propagé (fiche, hub, image de partage, page de Williams, `pages.xml`, `equipe.xml`, `images-equipe.xml`, index, `llms.txt`), y compris par le worker.
- **FAQ en double** : plus de question ni de réponse répétée par intention.
- **Vocabulaire** : aucun « apporteur », « indépendant », « réseau » ni « commercial » ajouté côté public (seuls des identifiants internes, la catégorie `apporteur` et l'adresse existante `/devenir-commercial-ia`). « Axion-IA.com » et « Williams Jullin » en entier.

## Remarques non bloquantes

- Une fiche sans contenu v2 mais avec une ville perd « Qui contacter » et « Comment automatiser » sans recevoir la FAQ localisée (qui n'existe qu'en v2) : pas de doublon, juste deux questions en moins. À revoir si l'on veut ces questions sur les anciennes fiches.
- `faq-local-ville` garde « {Prénom} accompagne les dirigeants… » : pas contradictoire avec « ne réalise pas la mission », mais une formule unique serait plus nette.
- Remarques de la revue 5 toujours ouvertes (deux `<script>` JSON-LD sur la page de Williams, fiches présentes dans trois plans, filtre `origine !== "client"` dans `faq-v2.spec.ts`) : hors bloquants.

**Verdict : BONNE.**

🤖 Generated with [Claude Code](https://claude.com/claude-code)
