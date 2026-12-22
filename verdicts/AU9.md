FAIT — AU9, PR #4556 (brouillon), branche `claude/au9-version-moteur`, partie de #4531 non fusionnée (à fusionner après elle).

**Plan.** (a) Pas de numéro manuel : une empreinte des règles entre dans `GRILLE_VERSION`, un test la recalcule depuis le code. (b) Un devis à ligne négative part en UNE ligne au total du devis : le contrat (HT ≥ 0) et la somme des lignes = total restent vrais.

- (a) `EMPREINTE_REGLES` couvre le moteur, la reconnaissance de ligne et les blocages de devis, hors commentaires et mise en forme. Règle modifiée : test rouge ; le reverdir change la version. Témoins : 7 mutations vues, 2 changements neutres ignorés.
- Effet : grille republiée, `commissions.v5.json` ; seule la version d'événement change. **Partners doit importer la v5 avant l'ouverture.**
- Non couvert : durées et prix des offres (données d'entrée, déjà visibles dans l'événement). Un remaniement du code sans effet change aussi la version : voulu, prudent.
- (b) Ligne négative : événement conforme au contrat v3, « à qualifier », sans montant ; le détail des lignes se lit dans la console. Total négatif : rien ne part, avertissement au journal, signature conservée.
- Moteur (`regles.ts`), contrat v3, migrations, CI, Dockerfile, interrupteurs : non touchés. Canal éteint.
- Tests rouges d'abord : 11. Verts : partners et partners-sync 24 fichiers, 430 tests ; apporteurs-reseau en 2 tranches, 569 fichiers, 7 385 tests (délai de 20 s, comme en CI) ; `tsc` complet, ESLint, Prettier, inertie, cliquet, contrôle de grille.
- Non joués : intégration Postgres, E2E, CI complète (brouillon).
