// Écrit en JSON les challenges que la page publique montre, lus à la même source (`lireChallengesPublics`). Lancé par
// `tsx` depuis l'essai de bout en bout : le chargeur de Playwright ne sait pas importer le client Prisma généré.
import { lireChallengesPublics } from "../../../../src/features/apporteurs-reseau/challenge-public";

void lireChallengesPublics().then((challenges) => {
  process.stdout.write(JSON.stringify(challenges), () => process.exit(0));
});
