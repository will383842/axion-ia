// ⚠️ AUCUN import : ce module est atteint sous Next ET sous le worker (tsx).
// Ce que Sentry et les journaux reçoivent d'une erreur du réseau d'apporteurs : son NOM,
// jamais son message, sa pile ni un jeton (ils peuvent porter un e-mail, une clé R2, un id).

/** Nom de l'erreur, seul. Tout ce qui n'est pas une erreur nommée → « Error ». */
export function nomErreurNeutre(err: unknown): string {
  try {
    if (
      err instanceof Error &&
      typeof err.name === "string" &&
      /^[A-Za-z0-9_]{1,60}$/.test(err.name)
    ) {
      return err.name;
    }
  } catch {
    // jamais bloquant
  }
  return "Error";
}

/** Nouvelle erreur : message `[contexte] NomErreur`, pile neutre (aucune trace de l'originale). */
export function erreurNeutre(err: unknown, contexte: string): Error {
  const nom = nomErreurNeutre(err);
  const neutre = new Error(`[${contexte}] ${nom}`);
  neutre.name = nom;
  neutre.stack = `${nom}: [${contexte}]`;
  return neutre;
}
