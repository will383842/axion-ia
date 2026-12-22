À CORRIGER

Relecture finale argent, PR #4531, commit a57f2ef8. Les deux cas du bloquant sont corrigés, mais un troisième cas de même nature reste ouvert. Canal éteint : aucun montant n'est parti.

**Bloquant**
1. `src/server/partners/payloads.ts:516-524` (`remiseCompenseeParUneAutreLigne`) : une formation remisée à côté d'une ligne « à qualifier » vendue EXACTEMENT à son prix public (ou en dessous). La seconde ligne n'est ni « au-dessus » ni « sans prix public » : la garde ne se déclenche pas. La formation part « calculée » avec un montant réduit ; le moteur, qui compte tout le HT de la commande, rend plus, jusqu'au forfait plein. L'écart peut atteindre toute la réduction due à la remise.
   - Reproduit avec les prix réels des offres AXI-OFF-001, 006, 007 et 009 (prix ferme, sans durée, donc jamais calculées), et avec une ligne de 3 jours ou une quantité fractionnaire au prix public.
   - Tirage au hasard « même palier + une ligne de ce type » : 8 585 devis hors borne sur 18 615 portant un montant.
   - Correction : compter comme « sous le prix public » les seules lignes `commission.statut === "calculee"`, et comme compensatrice toute ligne non nulle qui est `"bloquee"`, sans prix public ou au-dessus du sien. Essayée localement puis retirée : 0 hors borne, les 65 tests de `payloads.spec.ts` restent verts. Ajouter un test pour ce cas, et ajuster l'en-tête de `commission.ts:34-37`.

**Bloquant précédent et secondaires 2 à 5**
- Deux cas du bloquant rejoués contre `calculerCommissionSelonGrille` sur le total : toutes les lignes « à qualifier », aucun montant. Corrigé.
- 2 (version de contrat inconnue) et 4 (zéro) : en-tête écrit et exact ; ligne offerte testée. 5 (quantité fractionnaire) : testé.
- 3 (`GRILLE_VERSION`) : commenté seulement, l'empreinte ne couvre toujours pas le moteur. À trancher avant l'ouverture du canal.

**Secondaires**
- Paliers de formation différents dans un devis remisé : la somme égale le moteur appliqué palier par palier, mais le moteur n'accepte qu'un palier par commande. Pas de référence unique ; à écrire dans l'en-tête.
- Ligne à prix négatif : la somme dépasserait le moteur (formation et taux). Le schéma de saisie classique (`champs-classiques.ts:40`) la refuse ; `payloads.ts` ne s'en protège pas.

**Tirages (200 000 devis, 1 à 9 lignes)** : taux, même palier, même palier avec frais ou maintenance, paliers mélangés (palier par palier) : 0 hors de la borne documentée, écart maximal de 2 centimes. Seul le cas du bloquant 1 en sort.

**Tests** : partners 173 verts, partners-sync 231 verts, réseau d'apporteurs (concordance, commissions, règles, grilles, avoirs, passage quotidien) 58 fichiers, 1256 verts, 6 « todo ». `partners:inertie` et `partners:cliquet-ecrivains` OK. `regles.ts` non modifié, aucune régression vue.
**Non vérifié** : `tsc` (mémoire insuffisante, arrêté deux fois), intégration Postgres, E2E, CI (annulée ou sautée, PR en brouillon).
