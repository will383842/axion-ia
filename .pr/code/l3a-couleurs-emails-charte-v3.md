# L3a — Couleurs des e-mails conformes à la charte (§ 13.2)

## Ce que ça change

Un changement centralisé dans le châssis `src/lib/email/templates/_layout.tsx` (palette `C`), sans toucher aux gabarits :

- bouton et accents `#c24a1b` → `#b23f16` (terracotta de la charte) ; ombre du bouton alignée ;
- liens du corps (`emailStyles.COLORS.accent`) : bleu `#1a4dd9` → `#b23f16` ; la clé `blue` devient `lien` ;
- fond `#f6f1e8` → ivoire `#faf8f3` (aussi dans `appel-rappel.tsx`) ;
- texte `#241d15` → `#1a1815`, secondaire `#6b6153` → `#524b41`, titres `#1c150e` → `#1a1815` ;
- dégradés du bouton et du filet supérieur : `#cf5527` et `#d1561f` retirés (bouton à plat, filet `#b23f16` → `#8c3010`).

Test neuf `couleurs-charte.spec.tsx` : aucune couleur retirée dans le code des gabarits, et le rendu du châssis égale `COULEURS_MARQUE`. Liens des gabarits `appel-rappel`, `rencontre-invitation`, `opco-suivi-entreprise`, `preavis-sous-traitants` : soulignés (plus de bleu, donc le souligne signale le lien). Mis à jour : deux instantanés (`l-invitation-dit-d-ou-vient-l-adresse`, `guide-ia-octet-pour-octet`, valeurs de couleur seulement) et le test du lien « Supprimer ma candidature » (attend `#b23f16`).

## Risque

Touche tous les e-mails, mais seuls les **nouveaux envois** changent (HTML figé en base). Le worker rend lui-même certains gabarits : la couleur change quand chaque conteneur atterrit, sans effet fonctionnel. Aucun nouveau nom de gabarit, aucune nouvelle charge ; PR 3601 (lettre personnelle) non modifiée.

## Ce que je ne touche pas

Mode sombre (palette propre), fonds d'appoint pêche (`#f7ebe2`, `#ecd9c9`), bordure `#eee2d2`, `#f6f3ee` de `candidature-commercial-recap.tsx`, couleurs locales des gabarits autres que ci-dessus, `src/server/email/apercu/catalogue.ts` (aucune couleur y est codée), page web du guide (`page-du-lien.ts`), e-mails hors châssis.

## Retour arrière

Revert de la PR ; aucun état à défaire.

## Contrôles

Rien lancé en local (clone léger, pas de pnpm) : la CI juge. Instantanés modifiés à la main par substitution de valeurs, à confirmer en CI.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
