// Espaces de noms lus par des composants CLIENT (useTranslations) et donc envoyés au navigateur
// sur CHAQUE page publique. Les autres (home, press, knowledge, observatoire : ~25 Ko) ne sont lus
// que côté serveur. `podcast` et `chatbot` ne servent qu'à un formulaire et au widget : ils sont
// fournis là où ils servent (`podcast/layout.tsx`, réponse de `/api/chatbot/widget-config`).
export const NAMESPACES_CLIENT = [
  "_",
  "common",
  "nav",
  "cta",
  "footer",
  "errors",
  "breadcrumb",
] as const;

export function messagesClient(messages: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    NAMESPACES_CLIENT.filter((ns) => ns in messages).map((ns) => [ns, messages[ns]]),
  );
}
