BON AVEC RÉSERVES

# Relecture #4040 — « Page demandes de contact : appliquer le masque de l'offre »

Tête relue : `5aedbf6937bf0aa6a0bb8a6a7bfa7e45da0f98db` (base `6776e5f15`). Relecteur : Sonnet. Aucune PR modifiée.

## Ce qui a été vérifié, et comment

- Lecture du diff complet (4 fichiers) et de `route.ts` (export), `coordonnees-masquees.ts`.
- Banc de rendu réel : la vraie `page.tsx` (composant serveur appelé, `renderToStaticMarkup`), la vraie `lireAccesDemandesContact`, Prisma et le cadre `EspaceCadre` simulés. Fichier joint : `preuve-rendu-4040.spec.tsx.txt`.
- Pour chaque cas, le HTML complet est cherché pour : nom de l'entreprise, nom du contact, téléphone, e-mail, message, SIRET.

| Contrôle                                                         | Résultat         | Preuve                                                                                                                |
| ---------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| Page, avant la prise : aucune identité dans le HTML              | **OK**           | 6 valeurs nominatives absentes ; rendu : « Reçue le 1 décembre 2026 \| Demande n° 1 · Lyon \| … Demande n° 2 · Lyon » |
| Titre (`<title>` / `metadata`, `<h1>`)                           | **OK**           | `title.absolute` statique ; `h1` = « Mes demandes de contact » ; rien de la demande                                   |
| Export JSON avant la prise                                       | **OK**           | spec de la PR : corps sans les 6 valeurs ; `entreprise` = `null`                                                      |
| Après la prise : données visibles, pas de libellé « Demande n° » | **OK**           | banc de rendu + spec de la PR ; la ville n'apparaît qu'une fois                                                       |
| Sans ville                                                       | **OK**           | « Demande n° 1 » seul                                                                                                 |
| Ville piégée (`<b>Paul Martin</b>`)                              | **OK côté HTML** | échappée (`&lt;b&gt;…`), pas d'injection                                                                              |
| tsc                                                              | **OK**           | `tsc --noEmit` complet, sortie 0                                                                                      |
| eslint (dossier `demandes-contact` + `acces-collaborateur.ts`)   | **OK**           | aucune sortie                                                                                                         |
| vitest (`demandes-contact`, `src/server/equipe/demandes`)        | **OK**           | 30 fichiers, 331 tests verts (hors mon banc de rendu, lancé à part)                                                   |

## Mutations (puis remise : `git status` propre)

| #   | Mutation                                           | Spec de la PR            | Mon banc de rendu |
| --- | -------------------------------------------------- | ------------------------ | ----------------- |
| N1  | `masquee: false`                                   | tué                      | tué               |
| N2  | `entreprise` non masquée                           | tué (3 tests)            | tué               |
| N3  | `message` non masqué                               | tué (2 tests)            | tué               |
| N4  | ville affichée **deux fois** (`!d.masquee` retiré) | **survit (8 / 8 verts)** | tué               |
| N5  | libellé « Demande n° » retiré de la page           | tué (grep du source)     | tué               |
| N6  | e-mail non masqué                                  | tué (2 tests)            | tué               |

## Constats

**Aucune fuite d'identité** dans la page, le HTML, le titre ni l'export, avant la prise. Le masque des données est inchangé (la PR n'y touche pas) ; elle ajoute un libellé et un drapeau `masquee`.

**R1 — Réserve, numérotation instable.** `n° = i + 1` sur une liste triée du plus récent au plus ancien (`orderBy creeAt desc`, plafond `MAX` à l'écran). Dès qu'une nouvelle demande arrive, « Demande n° 1 » devient une autre demande et tous les numéros glissent. Si l'apporteur dit « ma demande n° 2 » à Axion-IA.com ou compare avec une capture, la référence est fausse. De plus, l'export JSON ne porte aucun numéro : on ne peut pas rapprocher l'écran de l'export autrement que par la date. Proposition : numéroter du plus ancien au plus récent (stable) ou ne pas numéroter.

**R2 — Réserve, test.** Le test « la page affiche ce libellé » lit le **code source** (`readFileSync` + `toContain`) au lieu de rendre la page. La mutation N4 (ville affichée en double, cf. ci-dessus) passe donc vert. Le banc joint le tue ; à reprendre en vrai test de rendu.

**R3 — Note, la ville est un texte libre du client.** Elle vient de `details.ville` (saisie par l'entreprise), affichée même avant la prise, comme avant la PR (aucune régression). Un client qui y écrit son nom ou son numéro le fait apparaître dans « Demande n° 1 · … ». À l'écran c'est échappé (vérifié). À confirmer que la règle « ville avant la prise » accepte ce risque.

**R4 — Note.** Le champ `masquee` entre dans l'export JSON (`DemandeContactAcces` est sérialisé tel quel). Inoffensif, mais c'est un nouveau champ de l'export (art. 15) non mentionné par la PR.

Aucun défaut bloquant.
