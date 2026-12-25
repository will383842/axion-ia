/**
 * Signalement Sentry de la garde sur le texte des envois : canal, gabarit, job et NOMS de champs
 * seulement. Jamais de valeur, d'adresse ni d'extrait. Ne lève jamais.
 */
export async function signalerTexteChiffre(infos: {
  canal: "email" | "telegram";
  champs: readonly string[];
  gabarit?: string;
  jobId?: string | undefined;
}): Promise<void> {
  const texte =
    `[garde-texte-envois] ${infos.canal} : texte illisible écarté` +
    ` (gabarit ${infos.gabarit ?? "-"}, job ${infos.jobId ?? "-"}, champs ${infos.champs.join(", ")})`;
  console.warn(texte);
  try {
    const sentry = (await import("@sentry/nextjs")) as unknown as {
      captureMessage: (m: string, o: { level: "error" }) => void;
    };
    sentry.captureMessage(texte, { level: "error" });
  } catch {
    // Sentry absent : le journal ci-dessus suffit
  }
}
