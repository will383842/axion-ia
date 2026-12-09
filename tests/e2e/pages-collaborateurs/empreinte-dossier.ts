// RED-4z : imprime l'empreinte du dossier d'une page (celle qu'un examen écrit dans `empreinte_dossier`).
// Lancé par `tests/e2e/equipe-examen.spec.ts` dans un processus `tsx` à part : Playwright ne sait pas charger
// `src/lib/prisma` (import de dossier ESM), `tsx` oui. Usage : tsx empreinte-dossier.ts <memberId>
import { construireDossierPage } from "@/server/equipe/examen/dossier";

void (async () => {
  const memberId = process.argv[2] ?? "";
  const dossier = await construireDossierPage(memberId);
  process.stdout.write(dossier?.empreinte ?? "");
  process.exit(0);
})();
