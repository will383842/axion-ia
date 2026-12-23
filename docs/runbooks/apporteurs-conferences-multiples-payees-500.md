# Conférences multiples payées 500 € : repérer et corriger

Depuis la PR 2521, la commission d'une commande de conférences vaut **500 € par conférence**
(contrat, annexe 1.4 bis), le nombre se lisant sur les lignes du devis (ou de la facture quand
elle n'a pas de devis). Ce runbook sert à repérer les lignes de commission où la commande porte
**plus d'une conférence** : la ligne a pu être calculée à 500 € (une seule conférence) alors que
le client en a commandé et payé plusieurs.

La requête ci-dessous est en **lecture seule** (`SELECT` uniquement) : elle ne modifie rien.

## Requête de repérage (lecture seule)

```sql
-- Commissions « conférence » sous-payées : la commande porte plus d'une conférence et le montant
-- saisi est inférieur à 500 € × quantité, plafonné au HT facturé. Lecture seule. Une ligne par
-- commission (la quantité est la SOMME des lignes de conférence, pas une ligne de devis isolée).
WITH lignes AS (
  SELECT
    c.id                             AS commission_id,
    c.statut::text                   AS statut_commission,
    c.montant_cents                  AS montant_commission_cents,
    c.facture_ht_cents               AS facture_ht_cents,
    f.numero                         AS reference_facture,
    c.autofacture_numero IS NOT NULL AS deja_autofacturee,
    c.versee_at IS NOT NULL          AS deja_versee,
    -- Même source que le code : les lignes du devis s'il existe, sinon celles de la facture
    -- (une facture sans devis reste donc repérable).
    COALESCE(d.lignes, f.lignes)     AS lignes
  FROM commissions_apporteur c
  JOIN factures_formation f ON f.id = c.facture_id
  LEFT JOIN devis d         ON d.id = f.devis_id
  WHERE (c.palier = 'conference' OR c.activite = 'conference')
    -- La part du parrain suit la commission du filleul : jamais repérée ici.
    AND NOT c.parrainage
),
avec_code AS (
  SELECT
    l.*,
    -- Même repère que le code : dès qu'une ligne porte un code catalogue « conférence »
    -- (offreCode/offreTierId), seules ces lignes comptent ; la désignation ne sert qu'à défaut.
    EXISTS (
      SELECT 1
      FROM jsonb_array_elements(l.lignes) AS x(ligne)
      WHERE (x.ligne ->> 'offreCode')   ~* 'conf[ée]rence'
         OR (x.ligne ->> 'offreTierId') ~* 'conf[ée]rence'
    ) AS par_code
  FROM lignes l
),
conferences AS (
  SELECT
    l.commission_id,
    l.statut_commission,
    l.montant_commission_cents,
    l.facture_ht_cents,
    l.reference_facture,
    l.deja_autofacturee,
    l.deja_versee,
    SUM(
      CASE
        WHEN (o.ligne ->> 'quantite') ~ '^[0-9]+$'
        THEN (o.ligne ->> 'quantite')::numeric
      END
    ) AS quantite_conferences
  FROM avec_code l
  CROSS JOIN LATERAL jsonb_array_elements(l.lignes) AS o(ligne)
  WHERE
    -- Priorité au code catalogue dès qu'une ligne en porte un.
    (
      l.par_code
      AND (
        (o.ligne ->> 'offreCode')   ~* 'conf[ée]rence'
        OR (o.ligne ->> 'offreTierId') ~* 'conf[ée]rence'
      )
    )
    -- À défaut de tout code : la désignation, hors frais annexes.
    OR (
      NOT l.par_code
      AND (o.ligne ->> 'designation') ~* 'conf[ée]rence'
      AND (o.ligne ->> 'designation') !~* 'frais|d[ée]placement|h[ée]bergement|transport|repas|support|mat[ée]riel|location'
    )
  GROUP BY
    l.commission_id, l.statut_commission, l.montant_commission_cents, l.facture_ht_cents,
    l.reference_facture, l.deja_autofacturee, l.deja_versee
)
SELECT
  commission_id,
  statut_commission,
  montant_commission_cents,
  reference_facture,
  quantite_conferences,
  LEAST(50000 * quantite_conferences, facture_ht_cents) AS montant_attendu_cents,
  deja_autofacturee,
  deja_versee
FROM conferences
WHERE quantite_conferences > 1
  AND montant_commission_cents < LEAST(50000 * quantite_conferences, facture_ht_cents)
ORDER BY commission_id;
```

Colonnes rendues : identifiant de la commission, son statut, son montant, la référence de la
facture, la **somme** des quantités de conférence trouvées (devis, ou facture sans devis), le
montant attendu (500 € × quantité, plafonné au HT facturé), et deux drapeaux : la commission
est-elle déjà portée par une autofacture, est-elle déjà versée. Les lignes déjà justes sont
écartées par la condition `montant_commission_cents < LEAST(...)`. Une quantité illisible ou
absente ne peut pas être additionnée : ces commandes ne ressortent pas de la requête et restent à
trancher à la main.

## Que faire de chaque ligne trouvée

### Ligne encore « à qualifier »

Le recalcul est possible et sûr : depuis la console, qualifier la ligne avec le palier
« Conférence » et la quantité réellement lue sur le devis. Le montant devient 500 € × quantité
(plafonné au HT facturé), la part du parrain suit toute seule (10 %).

La qualification depuis la console n'est possible que sur une ligne au statut **« à qualifier »**.
Une ligne « due » n'y est plus modifiable.

### Ligne déjà « due », autofacturée ou versée

**On ne retouche jamais une ligne déjà calculée ni une autofacture émise.** Le complément se
calcule à la main et s'enregistre sur une **nouvelle** ligne, traitée comme les lignes déjà
autofacturées :

1. Calculer la différence : 500 € × (quantité du devis − quantité déjà commissionnée), plafonnée
   au HT facturé restant.
2. Ajouter la part du parrain : 10 % de cette différence, si la commande tombe dans ses 6 mois.
3. Enregistrer le complément comme une **nouvelle** ligne (nouvelle autofacture au prochain
   versement), jamais en retouchant la pièce déjà émise ni la ligne existante.

En cas de doute sur la quantité réelle (devis ambigu, lignes illisibles), ne rien calculer :
laisser la ligne à qualifier et trancher à la main, comme le fait le passage quotidien.
