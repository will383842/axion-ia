# C43 : le stratège ne jette plus un brief pour une raison de forme

Règle du propriétaire : la **forme** se corrige seule ou avertit ; le **fond** reste strict. Un brief refusé est un contenu payé jeté.
Code : `src/server/content-gen/chaine/roles/strateg-brief.ts`, fonction `valider` et `strategeBrief`.
Les avertissements sont rendus dans `ResultatStrateg.avertissements` (champ existant) et écrits au journal de l'orchestrateur (« avertissements SEO du brief »), donc visibles dans la console.

## Tableau forme / fond

| Code (`problemes.push` / `invalide`)                                                                | Classe                   | Traitement                                                                                                                                               |
| --------------------------------------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ecart_format_non_justifie`                                                                         | FORME                    | Avertissement. Si `ecartFormat` est vide, le code écrit une justification (« Format du gabarit imposé par le plan ; pages lues au format X » si imposé). |
| `lien_interne_invalide` (hors `/fr/…`, `/appel`, réservation)                                       | FORME                    | Lien retiré + avertissement. Un lien `/appel` ou de réservation n'est jamais gardé.                                                                      |
| `marque_*` (`verifierReglesMarque`)                                                                 | **FOND**                 | Reste bloquant (`brief_invalide`).                                                                                                                       |
| `pas_de_matiere` (moins de 2 apports distincts, ni B ni C)                                          | **FOND**                 | Reste bloquant (verdict `pas_de_matiere`).                                                                                                               |
| questions sans origine réelle                                                                       | FOND (déjà non bloquant) | Écartées et listées dans `questionsEcartees`, inchangé.                                                                                                  |
| `question_principale_absente`                                                                       | FOND (garde-fou)         | Inatteignable (la question du besoin est rattachée avant) ; gardé bloquant.                                                                              |
| `question_non_couverte`                                                                             | FORME                    | La question est ajoutée à `faqPrevue` + avertissement.                                                                                                   |
| `question_inconnue`                                                                                 | FORME                    | La référence du H2 passe à `null` + avertissement.                                                                                                       |
| `faq_questions_insuffisantes`                                                                       | FORME                    | Gabarit non imposé : bascule sur « guide ». Gabarit imposé : avertissement seul. Dans les deux cas avertissement.                                        |
| `h1_longueur`, `h1_sans_mot_cle`, `h1_marque_ou_separateur`                                         | FORME                    | Avertissement (le H1 vient du plan ; mot-clé imposé ou non).                                                                                             |
| `h2_nombre`, `h2_longueur`, `h2_generique`, `h2_doublon`, `h2_egal_h1`, `motcle_exact_trop_present` | FORME                    | Avertissement. La rédaction et la porte qualité contrôlent la forme finale.                                                                              |
| `plan_trop_long_pour_le_gabarit` (fourchette impossible)                                            | FORME                    | Fourchette par défaut du gabarit (`repliMin`–`repliMax`, méthode `repli-gabarit`) + avertissement.                                                       |
| `champs_manquants`                                                                                  | FORME (incomplétude)     | Une seule redemande au stratège (voir ci-dessous), puis refus si elle échoue.                                                                            |
| `brief_schema`                                                                                      | FORME (incomplétude)     | Même redemande unique.                                                                                                                                   |
| `intention_absente` (dans `strategeBrief`, hors `valider`)                                          | inchangé                 | Hors du périmètre demandé : reste un refus.                                                                                                              |

### Redemande unique

L'orchestrateur ne redemandait rien quand le brief était invalide (`Brief inutilisable` → abandon). `strategeBrief` fait désormais **une seule** redemande (`redemanderBrief`) quand `valider` rend `champs_manquants` ou `brief_schema` : sans outil web, avec la liste des problèmes et la réponse précédente, via `appelerRole` (coût compté, plafond du rôle et du contenu respectés ; un plafond atteint ou une erreur d'appel garde le refus d'origine). Jamais plus d'une fois.

## Plan 2027 : lignes contrôlées

Contrôle : `node docs/contenu/controler-titres-2027.mjs` (lecture seule ; liens sans page du site, angle sans mot significatif commun avec le titre ou le mot-clé ; les lignes à angle vide, volontaires, sont ignorées). Emplacement provisoire : voir l'en-tête du script (à déplacer vers `scripts/contenu/`).

**Lignes corrigées** (identifiant, titre, mot-clé et ordre inchangés ; `titres-2027-donnees.ts` régénéré) :

- **C502** (seuil de rentabilité) : angle et liens d'un autre sujet (relecture avant publication, hallucination, charte IA). Angle réécrit (calcul en clair, charges fixes, marge sur coûts variables, l'IA prépare, le dirigeant valide) ; liens `donnees-pilotage`, `administratif`, `/fr/roi`.
- **C723** (abonnements logiciels inutilisés) : angle juste, mais liens RGPD / données personnelles / Journée IA sans rapport. Liens remplacés par `administratif`, `donnees-pilotage`, `/fr/roi`.
- **C726** (chiffre d'affaires sans recruter) : angle sur « la fiction et l'IA », sans rapport. Angle réécrit (leviers que l'IA peut préparer, validation humaine, aucun résultat promis) ; liens `ventes-prospection`, `donnees-pilotage`, `/fr/roi`.

**Lignes douteuses laissées telles quelles** (le script les signale, l'angle porte bien sur le sujet par un synonyme, sans mot commun) : C496 (« avis de marché » pour appels d'offres), C532, C553, C561, C566, C618, C638, C645, C686, C688, C711, C552, C562.

**Douteuses non signalées par le script, laissées** : C720 (budget prévisionnel) et C722 (facture d'énergie) portent sur les données personnelles confiées à l'IA, angle en rapport lointain avec le titre ; C721 (prix fournisseurs) a seulement deux liens (hallucination, Journée IA) ; aucune erreur évidente, à arbitrer par le propriétaire.

Aucun lien du CSV ne pointe vers une page absente (le générateur le vérifie déjà).
