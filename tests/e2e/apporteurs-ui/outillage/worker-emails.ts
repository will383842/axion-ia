// Le VRAI worker d'e-mails (`startEmailWorker`), seul, pour le bac à sable : la file locale est remise à Mailpit.
// Les autres workers (`src/server/queue/worker.ts`) ne sont pas lancés : certains appellent des services extérieurs.
// Refuse tout hôte d'envoi qui n'est pas local (`verifierAucunMessageReel`), avant d'ouvrir la moindre connexion.
//
// Usage (même environnement que le serveur et que Playwright, depuis la racine du dépôt) :
//   npx tsx tests/e2e/apporteurs-ui/outillage/worker-emails.ts
import { verifierTransport } from "./transport-local";

verifierTransport();
const { startEmailWorker } = await import("@/server/queue/workers/email-worker");
startEmailWorker();
process.stdout.write("worker d'e-mails du bac à sable : en attente de la file « emails »\n");
