// Worker de textes SEUL (jamais le worker d'e-mails). Même garde que le reste de l'outillage.
import "./outils";

import { startPagesCollaborateursWorker } from "@/server/queue/workers/content-pages-collaborateurs-worker";

startPagesCollaborateursWorker();
process.stdout.write("worker textes seul démarré\n");
