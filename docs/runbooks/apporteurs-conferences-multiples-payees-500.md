# Conférences multiples payées 500 € : repérer et corriger

Depuis la PR 2521, la commission d'une commande de conférences vaut **500 € par conférence**
(contrat, annexe 1.4 bis), le nombre se lisant sur les lignes du devis. Ce runbook sert à repérer
les lignes de commission où le devis porte **plus d'une conférence** : la ligne a pu être calculée
à 500 € (une seule conférence) alors que le client en a commandé et payé plusieurs.

La requête ci-dessous est en **lecture seule** (`SELECT` uniquement) : elle ne modifie rien.

## Requête de repérage (lecture seule)

```sql
-- Lignes de commission « conférence » dont une ligne du devis porte une quantité > 1.
-- Lecture seule. Une ligne par (commission, ligne de devis « conférence » de quantité > 1).
SELECT
  c.id                          AS commission_id,
  c.statut::text                AS statut_commission,
  c.montant_cents               AS montant_commission_cents,
  f.numero                      AS reference_facture,
  l.ligne ->> 'designation'     AS ligne_devis,
  (l.ligne ->> 'quantite')::numeric AS quantite_conferences,
  c.autofacture_numero IS NOT NULL AS deja_autofacturee,
  c.versee_at IS NOT NULL          AS deja_versee
FROM commissions_apporteur c
JOIN factures_formation f ON f.id = c.facture_id
JOIN devis d              ON d.id = f.devis_id
CROSS JOIN LATERAL jsonb_array_elements(d.lignes) AS l(ligne)
WHERE (c.palier = 'conference' OR c.activite = 'conference')
  -- Même repère que le code : une ligne « conférence », hors frais annexes.
  AND (l.ligne ->> 'designation') ~* 'conf[ée]rence'
  AND (l.ligne ->> 'designation') !~* 'frais|d[ée]placement|h[ée]bergement|transport|repas|support|mat[ée]riel|location'
  AND (l.ligne ->> 'quantite') ~ '^[0-9]+$'
  AND (l.ligne ->> 'quantite')::numeric > 1
ORDER BY c.cree_at;
```

Colonnes rendues : identifiant de la commission, son statut, son montant, la référence de la
facture, la quantité de conférences trouvée sur le devis, et deux drapeaux : la commission est-elle
déjà portée par une autofacture, est-elle déjà versée.

## Que faire de chaque ligne trouvée

### Ligne non encore autofacturée (statut « à qualifier » ou « due » sans numéro d'autofacture)

Le recalcul est possible et sûr : depuis la console, requalifier la ligne avec le palier
« Conférence » et la quantité réellement lue sur le devis. Le montant devient 500 € × quantité
(plafonné au HT facturé), la part du parrain suit toute seule (10 %).

### Ligne déjà autofacturée ou versée

**On ne modifie jamais une autofacture émise.** Le complément se fait à la main :

1. Calculer la différence : 500 € × (quantité du devis − quantité déjà commissionnée), plafonnée
   au HT facturé restant.
2. Ajouter la part du parrain : 10 % de cette différence, si la commande tombe dans ses 6 mois.
3. Enregistrer le complément comme une **nouvelle** ligne (nouvelle autofacture au prochain
   versement), jamais en retouchant la pièce déjà émise.

En cas de doute sur la quantité réelle (devis ambigu, lignes illisibles), ne rien calculer :
laisser la ligne à qualifier et trancher à la main, comme le fait le passage quotidien.
