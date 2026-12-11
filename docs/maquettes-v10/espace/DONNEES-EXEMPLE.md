# Jeu de données d'exemple : Camille Roux (espace et console)

Mêmes faits dans l'espace et dans la console. Si l'un des deux change, l'autre change dans la même PR.

| Fait                     | Valeur                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Présentée comme          | elle (`presenteeComme` = « collaboratrice »)                                                                        |
| Ventes (Mes commissions) | 7 lignes de vente, dont 6 trouvées par elle (1 trouvée par Axion-IA.com), plus la prime de décembre 2026 (150 € HT) |
| Pièce d'identité         | « Validée »                                                                                                         |
| Attestation de vigilance | « Déposée le 8 décembre 2026, en vérification »                                                                     |
| Justificatif d'activité  | « Reçue »                                                                                                           |
| Texte de la page web     | « J'aide les dirigeants de Lyon à comprendre l'IA »                                                                 |
| Avenant                  | « Avenant 2.8 » (texte d'exemple), version lue dans le code ; E-15 et E-25 portent la même                          |
| Motif de modification    | « Pouvez-vous retirer le nom de la ville dans le titre ? » (même motif dans la console)                             |
| Aperçu de la page web    | Camille : « Camille Roux · Collaboratrice », initiales CR. Hugo : « Hugo Martin · Collaborateur », initiales HM     |

Contrôle par script : la console doit afficher « 7 ventes, 6 trouvées par elle », « Validée » (et non « Acceptée ») et le même texte de page web.

Jury 3 : l'attestation de vigilance de Camille est « Déposée le 8 décembre 2026, en vérification » dans l'espace ; la console doit afficher la même chose (autre branche, à aligner sur ce fichier).
