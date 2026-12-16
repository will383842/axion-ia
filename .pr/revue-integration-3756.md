# Revue d'intégration PR 3756 (fix/equipe-restes)

**Verdict : BONNE**

CI : 15 contextes verts, 3 sautés, aucun rouge (SHA de tête de la branche).

Bloquants vérifiés :
- Liens légaux : sur les fiches V2, le pied global est masqué par CSS (`body:has(.fv4)`), mais `PiedFiche` (rendu dans la même branche V2) porte « Mentions légales » et « Confidentialité », et ajoute « Nous écrire ». La fiche Williams garde le pied global. Rien de perdu.
- E-mail : le diff ne touche aucun e-mail ni lien direct ni jeton ; rien à vérifier de ce côté.
- Vocabulaire : « Axion-IA » devient « Axion-IA.com » partout où le diff passe ; `/a-propos` n'emploie plus « apporteur » (« Rejoindre l'équipe d'Axion-IA.com »). Les occurrences « apporteur » de `/memo-isere` existaient déjà, le diff n'y ajoute que « .com ».
- `legal.ts` : non modifié.
- Pied : `/sitemap.xml` → `/sitemap-index.xml` (la route existe).
- « En bref » : lu depuis `en-bref-apporteurs.ts`, test de garde ajouté.
