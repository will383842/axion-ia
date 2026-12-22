CARTE-14 : FAIT. PR brouillon n° 4419 « feat(carte): zoom sur la carte de la page équipe », branche claude/carte-zoom-equipe.
Commit 5deb6dc1 : src/components/equipe/hub-maquette/CarteHub.tsx (cadre data-cadre-carte + points métropole fournis à ChargeurZoom) et son test carte-hub-zoom.spec.tsx.
Tests : vitest equipe + carte-france 60 fichiers, 633 tests verts ; le nouveau test échoue sans le changement (2 sur 3). Prettier, ESLint, pre-commit verts.
bundle:check vert (build webpack en mode compile) : public 302,8 kB pour une limite de 304, aucune limite relevée.
Poids de /fr/equipe : chunk de page 714 octets gzip après changement ; First Load avant/après : non mesuré (un seul build).
Libellés des points : déjà accordés au genre connu (libelleRoleAccorde), rien à changer.
