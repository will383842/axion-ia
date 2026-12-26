// Lecture de Mailpit (puits local d'e-mails) et contrôles du texte des messages reçus. Aucune sortie réseau.
const MAILPIT = process.env["MAILPIT_URL"] ?? "http://127.0.0.1:8025";

export interface Message {
  id: string;
  objet: string;
  texte: string;
  html: string;
}

export async function mailpitJoignable(): Promise<boolean> {
  return fetch(`${MAILPIT}/api/v1/info`).then(
    (r) => r.ok,
    () => false,
  );
}

async function json<T>(chemin: string): Promise<T> {
  const r = await fetch(`${MAILPIT}${chemin}`);
  if (!r.ok) throw new Error(`Mailpit a répondu ${r.status}`);
  return (await r.json()) as T;
}

/** Tous les messages reçus par cette adresse, du plus ancien au plus récent. */
export async function messagesPour(adresse: string): Promise<Message[]> {
  const q = encodeURIComponent(`to:${adresse}`);
  const { messages } = await json<{ messages: { ID: string }[] }>(
    `/api/v1/search?query=${q}&limit=200`,
  );
  const lus = await Promise.all(
    messages.map((m) =>
      json<{ ID: string; Subject: string; Text: string; HTML: string; Date: string }>(
        `/api/v1/message/${m.ID}`,
      ),
    ),
  );
  return lus
    .sort((a, b) => a.Date.localeCompare(b.Date))
    .map((m) => ({ id: m.ID, objet: m.Subject, texte: m.Text, html: m.HTML }));
}

/** Traces qu'aucun e-mail ne doit montrer : chiffré, valeur absente, gabarit non rempli, accents cassés. */
export const INTERDITS: readonly RegExp[] = [
  /enc:v1:/,
  /\bundefined\b/,
  /\[object/,
  /\{\{/,
  /\bnull\b/,
  /\bNaN\b/,
  /Ã[©¨ª«®¯´¶»¼§\u00a0]|â€|\uFFFD/,
];
