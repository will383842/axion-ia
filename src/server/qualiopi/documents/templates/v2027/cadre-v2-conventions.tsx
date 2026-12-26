/**
 * Cadre des pièces signées en charte v2 (refonte 2027) : convention, convention tripartite, contrat
 * de formation. Copie distincte du cadre du lot P6a (`cadre-v2.tsx`, autre PR) : les pièces
 * signées n'utilisent pas `QualiopiPage`, seulement la zone de signature, l'assainissement des
 * espaces et le type des preuves de `base-layout`.
 *
 * ⛔ `base-layout.tsx` et `charte/v1` ne sont pas modifiés. La zone de signature est celle de
 * `base-layout` (preuves de signature apposées, tirées de la base) : sable et mocha, aucun bleu.
 */

export {
  SignatureZone,
  assainirEspacesPdf,
  type PreuvesParPartie,
} from "@/server/qualiopi/documents/base-layout";
