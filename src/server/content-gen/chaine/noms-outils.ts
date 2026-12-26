/**
 * Noms d'outils et d'éditeurs courants, pour DÉTECTER un nom cité (aucun n'est appelé ici).
 * Hors de `roles/` : la garde des rôles refuse d'y lire le nom d'un autre fournisseur.
 */
export const NOMS_D_OUTILS = [
  "chatgpt|openai|gpt|claude|anthropic|gemini|copilot|mistral|perplexity|deepseek",
  "microsoft|google|apple|amazon|meta|facebook|instagram|linkedin|whatsapp|tiktok|youtube",
  "excel|word|outlook|teams|windows|office|gmail|drive|dropbox|notion|trello|slack|zoom|canva",
  "sage|ebp|cegid|pennylane|salesforce|hubspot|zapier|make|n8n|odoo|sap|oracle|adobe|android|iphone",
].join("|");
