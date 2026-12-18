# Verdict — PR #4039 (tête 392ff414) — relecture 2, Opus, angle argent / contrat / sécurité

**VERDICT : BON**

Lecture seule. Diff lu via l'API (15 fichiers, +564 −26).

## Points demandés après la 1re relecture : tous tenus

1. Régime garde sans `garde` : « J'ai parlé au client » n'est plus rendu, en V10
   (`_v10/VueDemandesV10.tsx:108-112`, `&& !d.regimeOffre`) comme dans l'ancienne vue
   (`demandes/VueDemandes.tsx:92-96`). Les deux constantes de régime valent `"garde_v3"`.
   Tests : `_v10/__tests__/offres-en-cours-doublon.spec.tsx`, `demandes/__tests__/demandes-rappel.spec.tsx`.
2. « J'ai essayé » masqué après `repriseAt` dans les deux vues, avec tests ; refusé aussi côté
   serveur, vérifié de bout en bout par `demandes/__tests__/essai-puis-reprise.spec.ts`.
3. La phrase « Ce clic évite un double appel… » est sous la confirmation de « J'ai parlé » seulement
   (`demandes/BoutonRappel.tsx:51`), avec test.
4. `demandes/lecture.ts:138-165` : `take: 200` filtré sur les `demandeId` lus ; erreur de lecture →
   carte sans note.
5. Test de hiérarchie présent : « J'ai essayé » secondaire, un seul fond plein (« J'ai parlé »).

## Angle argent / contrat

- Aucun chemin d'interface ne mène à une acceptation ou une réservation sans appel réel pour une
  demande du régime garde ; `CarteGarde` et `CaseRappelGarde` ne sont pas touchés.
- « J'ai essayé » n'écrit qu'un événement `demande.essai_personne` : ni `rappelPersonneAt`, ni
  présentation, ni déclaration, ni e-mail. Reprise, alertes et relances continuent. Aucun
  consommateur du journal ne compte cette action : aucun effet sur attribution ou commission.

## Sécurité

- Propriété vérifiée côté serveur (dossier relu par son lien, statut signé, demande filtrée sur
  l'apporteur) ; test d'intégration A/B ajouté avec témoin positif. Débit distinct, refus neutres.

## Remarques non bloquantes

1. `demandes/actions.ts:146-166` — anti-doublon non atomique : deux envois simultanés peuvent écrire
   deux événements de journal. Sans effet sur l'argent.
2. Préexistant, hors périmètre : `demandes/actions.ts:71-79` — l'action historique garde une branche
   régime garde. Plus atteignable depuis l'interface ; à simplifier dans un lot dédié.

## CI à la tête

Gate A · per-commit, Gate D, Portée : verts. Les deux verdicts exigés sont rouges : attendu en
brouillon. La CI complète fera foi au passage en « prête ».
