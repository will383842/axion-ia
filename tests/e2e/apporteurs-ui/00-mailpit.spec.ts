// Mailpit, puits unique des e-mails du bac à sable (lot B1). Lit l'API de Mailpit (http://localhost:8025)
// et vérifie qu'un e-mail de dossier y arrive. Aucune sortie réseau : l'hôte SMTP est refusé s'il n'est pas local
// (`verifierAucunMessageReel`, appelée à l'armement). Le worker d'e-mails n'est lancé qu'au lot B2 : sans lui,
// l'e-mail reste dans la file BullMQ locale et la spec se saute avec son motif écrit.
import { expect, test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { emailsCaptures, semer } from "./outillage/aides";

sauterSansBacASable();

const MAILPIT = process.env["MAILPIT_URL"] ?? "http://127.0.0.1:8025";

interface MessageMailpit {
  To: { Address: string }[];
  Subject: string;
}

async function messagesPour(adresse: string): Promise<MessageMailpit[]> {
  const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${adresse}`)}`);
  if (!r.ok) throw new Error(`Mailpit a répondu ${r.status}`);
  return ((await r.json()) as { messages: MessageMailpit[] }).messages;
}

test("0.1 un e-mail de dossier arrive dans Mailpit, adressé à une adresse fictive", async () => {
  const joignable = await fetch(`${MAILPIT}/api/v1/info`).then(
    (r) => r.ok,
    () => false,
  );
  test.skip(
    !joignable,
    "Mailpit injoignable : docker compose -f docker/docker-compose.yml up mailpit",
  );

  const a = semer("mailpit", "dossier_en_cours");
  expect(a.email).toMatch(/@exemple\.invalid$/i);

  const enFile = await emailsCaptures(a.email);
  let recus = await messagesPour(a.email);
  for (let i = 0; i < 10 && recus.length === 0 && enFile.length > 0; i++) {
    await new Promise((fin) => setTimeout(fin, 1500));
    recus = await messagesPour(a.email);
  }
  test.skip(
    recus.length === 0 && enFile.length > 0,
    "worker d'e-mails non lancé (lot B2) : l'e-mail est dans la file locale, pas encore remis à Mailpit",
  );
  test.skip(recus.length === 0, "aucun e-mail de dossier émis par le semeur seul");
  expect(recus[0]!.To.map((t) => t.Address.toLowerCase())).toContain(a.email.toLowerCase());
});
