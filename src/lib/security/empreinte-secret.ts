// Secret des empreintes HMAC dérivées de données personnelles (rotation de PII_ENCRYPTION_KEY, PR-1).
// Modèle : IBAN_EMPREINTE_SECRET. Sans PII_EMPREINTE_SECRET, on retombe sur PII_ENCRYPTION_KEY :
// les empreintes sont alors IDENTIQUES à celles d'avant (aucun changement de comportement).

/** Levée quand une rotation est en cours (PII_ENCRYPTION_KEYS_LECTURE remplie) sans secret d'empreinte dédié. */
export class EmpreinteSecretManquantError extends Error {
  constructor() {
    super(
      "PII_EMPREINTE_SECRET manquant alors que PII_ENCRYPTION_KEYS_LECTURE est remplie : " +
        "les empreintes changeraient à la bascule (runbook R30).",
    );
    this.name = "EmpreinteSecretManquantError";
  }
}

const net = (v: string | undefined): string | undefined => {
  const t = v?.trim();
  return t && t.length > 0 ? t : undefined;
};

/**
 * Secret à utiliser comme clé HMAC d'une empreinte : `PII_EMPREINTE_SECRET` s'il est posé, sinon
 * `PII_ENCRYPTION_KEY` (repli), sinon `undefined` (l'appelant garde sa gestion de clé absente).
 * LÈVE si une rotation est en cours et que `PII_EMPREINTE_SECRET` est absent.
 */
export function secretEmpreinte(): string | undefined {
  const propre = net(process.env["PII_EMPREINTE_SECRET"]);
  if (propre) return propre;
  if (net(process.env["PII_ENCRYPTION_KEYS_LECTURE"])) throw new EmpreinteSecretManquantError();
  return net(process.env["PII_ENCRYPTION_KEY"]);
}
