// S-W09 / S-W10 : joue le contrôle après publication (PUB-3) à la main, comme le passage du worker.
//  1. contre le site local : le contrôle doit rendre vert ;
//  2. contre un FAUX site qui répond 500 partout (127.0.0.1:3999) : l'échec déclenche l'alerte n° 18, qui reste
//     dans la file Redis locale (aucun worker d'e-mails, rien n'est envoyé).
import "./outils";

import { createServer } from "node:http";

import { controlerPagesPubliees } from "@/lib/equipe/controle-publication";
import { prisma } from "@/lib/prisma";

void (async () => {
  const site = process.env["NEXT_PUBLIC_SITE_URL"] ?? "http://localhost:3000";
  const plus1h = (): Date => new Date(Date.now() + 3 * 3600e3);
  const vert = await controlerPagesPubliees(plus1h());
  process.stdout.write(`vert : ${JSON.stringify(vert)}\n`);

  // Un contrôle par fiche : on efface la ligne du contrôle vert pour rejouer le contrôle contre le faux site.
  await prisma.teamPageControle.deleteMany({});
  // Le faux site sert le plan du site tel quel (pour que le contrôle ne le juge pas « indisponible ») mais répond
  // 500 sur la page : trois essais espacés, puis l'alerte n° 18.
  const faux = createServer((q, r) => {
    if (q.url?.startsWith("/sitemaps/equipe.xml")) {
      void fetch(`${site}${q.url}`).then(async (x) => r.writeHead(200).end(await x.text()));
      return;
    }
    r.writeHead(500).end("faux 500");
  }).listen(3999, "127.0.0.1");
  process.env["NEXT_PUBLIC_SITE_URL"] = "http://127.0.0.1:3999";
  for (let i = 0; i < 3; i++) {
    const rouge = await controlerPagesPubliees(new Date(Date.now() + 3 * 3600e3 + i * 90 * 60e3));
    process.stdout.write(`rouge essai ${i + 1} : ${JSON.stringify(rouge)}\n`);
  }
  faux.close();
  process.env["NEXT_PUBLIC_SITE_URL"] = site;
  await prisma.$disconnect();
  process.exit(0);
})();
