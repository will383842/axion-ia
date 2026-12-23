// Liste UNIQUE des référents « assistants IA » (fiche GEO V1-10).
//
// SERVEUR uniquement : utilisée par la console (`src/server/analytics/visites-ia.ts`).
// `tracking-referer.ts` (bundle public) ne l'importe PAS — sa liste d'expressions régulières
// est inchangée ; `referents-ia.spec.ts` vérifie que les deux restent alignées.

import "server-only";

export * from "./referents-ia-pur";
