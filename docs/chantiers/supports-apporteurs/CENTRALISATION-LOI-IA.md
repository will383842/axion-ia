# Centraliser la fiche « Loi IA » : une seule source, deux gestes manuels

## Où en est-on

- Le dossier a déjà une fiche Loi IA en PDF : id `fiche-loi-ia`, fichier `Fiche-Loi-IA-Axion-IA.pdf`, clé R2
  `CLE_R2_FICHE_LOI_IA` (`src/features/apporteurs-reseau/documents-joints.ts`). Elle est jointe à l'e-mail
  « après notre échange » (`apres-echange-pieces.ts`) et servie dans l'espace. Son registre de versions est étendu
  (`annexes-versions.ts`).
- **Ce lot ne touche NI aux pièces déjà envoyées NI à la clé R2 existante.** Rien n'est déposé, rien n'est remplacé.
- La fiche S04 (catalogue des supports, interrupteur `APPORTEUR_SUPPORTS_FICHES_ENABLED` éteint) et la version neutre
  ci-dessous lisent les mêmes faits.

## Ce que le code apporte

| Quoi                                                                                                                             | Où                                                  |
| -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Les faits (dates, plafonds de sanction, date de mise à jour, texte cité) : **une seule constante**                               | `supports/fiches/loi-ia-faits.ts` (`LOI_IA_FAITS`)  |
| Textes de S04 (client, avec « Votre contact » et QR)                                                                             | `supports/fiches/loi-ia.ts`                         |
| Textes de la version **neutre** (mêmes faits, sans nom d'apporteur, sans contact, sans QR, pied « Axion-IA.com · AXION IA SAS ») | `supports/fiches/loi-ia-neutre.ts`                  |
| Générateur du PDF neutre : `genererFicheLoiIaNeutre()`                                                                           | `supports/fiche-loi-ia-neutre-pdf.tsx`              |
| Écrit le PDF neutre en local (ni R2 ni base)                                                                                     | `scripts/apporteurs/generer-fiche-loi-ia-neutre.ts` |
| Test : faits de S04 **et** de la version neutre comparés à `LOI_IA_FAITS` ; neutre et S04 identiques hors identité               | `supports/__tests__/loi-ia-faits.spec.ts`           |

Changer un fait de loi = modifier `LOI_IA_FAITS`, puis relancer les tests. Les deux fiches suivent ; le test rougit si
un texte écrit en dur s'en écarte.

## Les 2 gestes manuels restants (Will, avec accès R2 et base)

1. **Générer et relire** le PDF neutre :

   ```bash
   pnpm tsx scripts/apporteurs/generer-fiche-loi-ia-neutre.ts ./Fiche-Loi-IA-Axion-IA.pdf
   ```

   Le relire en entier (c'est une information générale, pas un conseil juridique ; Will n'a pas d'avocat).

2. **Déposer** la nouvelle version du registre, d'abord à blanc, puis pour de bon :

   ```bash
   pnpm tsx scripts/apporteurs/deposer-document-joint.ts fiche-loi-ia ./Fiche-Loi-IA-Axion-IA.pdf
   pnpm tsx scripts/apporteurs/deposer-document-joint.ts fiche-loi-ia ./Fiche-Loi-IA-Axion-IA.pdf --appliquer
   ```

   Le script inscrit la version (sha256) au registre, archive l'ancienne sous `documents-apporteurs/archives/` et
   réécrit la clé fixe : les e-mails « après notre échange » partis avant ne changent pas, les suivants joignent la
   nouvelle version.

Rien d'autre à faire côté code : le nom de fichier, l'id et la clé R2 ne changent pas.

## À savoir

- S04 reste éteinte (`valideeParWill: false`) : la décision de l'allumer revient à Will.
- Revérifier les faits à chaque nouvelle publication officielle et au plus tard en juin 2027 : changer `miseAJour`
  seulement après relecture des sources (`VERIFICATION-LOI-IA.md`, branche `docs/supports-apporteurs-maquettes`).
