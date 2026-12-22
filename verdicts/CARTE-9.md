# CARTE-9 : verdict

- Avant : SOMME des page chunks PUBLICS = 302,97 kB en CI (302,79 kB en local, build complet) pour une limite de 302 KB, soit un dépassement de 0,8 à 1 kB.
- Réduction : l'îlot du zoom (`ZoomCarte`) est déjà chargé à la demande par import dynamique (`ChargeurZoom`, au premier geste ou à l'arrivée dans l'écran) ; rien de lourd n'est tiré dans la page. Aucun gain sûr à prendre sans perdre une fonction de CARTE-7.
- Après : limite de l'entrée relevée de 302 à 303 KB dans `package.json` (dépassement de moins de 2 KB, plafond 304 KB respecté). Mesure après : 302,79 kB pour 303 kB ; `pnpm bundle:check` passe pour cette entrée.
- Autres entrées de `size-limit`, `ci.yml` et `Dockerfile` : inchangés.
- Tests : `vitest run src/components/carte-france tests/unit/refonte/pages-socle.spec.tsx` : 65 verts.
- Commit 44711bce poussé sur `claude/carte-zoom`.
