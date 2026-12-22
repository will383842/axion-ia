# CARTE-8 : verdict

Branche `claude/carte-finitions`, commit 91916899. Tests `src/components/carte-france` + `src/components/equipe` : 59 fichiers, 631 tests verts.

1. Cadre : `tabIndex` et `aria-label` retirés (posés à l'application de la vue et nettoyés au démontage). Les flèches remontent des boutons et liens jusqu'au cadre ; test depuis le bouton « Zoomer ».
2. Pastille au zoom maximum : lien vers la ville seulement si tous les membres ont la même ancre ; sinon lien vers la section des listes (`id="listes-…"` posé sur la colonne des listes, transmis par `ChargeurZoom`). Tests : deux villes → liste générale, une ville → ancre de la ville.
3. Non joué : build, bundle:check.
