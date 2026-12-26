/**
 * La phrase automatique de l'encart d'un challenge (espaces, console, e-mail d'annonce) : montant,
 * seuil, période, puis renvoi aux conditions du règlement. La prime n'y est jamais promise sans
 * condition. Le règlement publié, figé en base avec son empreinte, fait foi et n'est pas touché.
 *
 * ⚠️ `phrasesDeLEncart` de `challenge-regles.ts` porte encore l'ancienne phrase : les écrans
 * importent CELLE-CI (test `challenge-encart.spec.ts`).
 */
import {
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  jourEnLettres,
  montantEnLettres,
  nombreEnLettres,
  periodeEnLettres,
  phrasesDeLEncart as phrasesDOrigine,
} from "./challenge-regles";

export function phrasesDeLEncart(c: Parameters<typeof phrasesDOrigine>[0]): {
  principale: string;
  rassurance: string;
} {
  const periode = periodeEnLettres(c.debutLe, c.finLe);
  const produit =
    c.seuil === 1
      ? `au moins une ${LIBELLE_PRODUIT[c.produit]} facturée ${periode} et payée en entier`
      : `au moins ${nombreEnLettres(c.seuil)} ${LIBELLE_PRODUIT_PLURIEL[c.produit]} facturées ${periode} et payées en entier`;
  const paiement = c.paiementJusquAu
    ? `, paiement reçu au plus tard le ${jourEnLettres(c.paiementJusquAu, true)}`
    : "";
  return {
    principale: `Une prime de ${montantEnLettres(c.primeHtCents)} HT est proposée pour ${produit}${paiement}, à des entreprises qui vous sont attribuées selon votre contrat. Elle est versée si toutes les conditions du règlement sont remplies. Lisez-le : lui seul fait foi. Cette prime ne se cumule pas avec une autre prime de challenge sur la même période.`,
    rassurance: phrasesDOrigine(c).rassurance,
  };
}
