/** Mentions interdites du procédé de création d'une image (règle de fer de Will). */
export const FORBIDDEN_PRODUCTION_MENTION =
  /\b(?:générée?s?|créée?s?|réalisée?s?)\s+(?:par|avec)\s+(?:l['’]\s*)?(?:IA|intelligence artificielle)\b|\bAI[-\s]generated\b|\bgenerated\s+(?:by|with)\s+(?:an?\s+)?AI\b|\bMidjourney\b|\bDALL[\s·-]?E\b|\bStable\s+Diffusion\b|\bgpt-image\b/i;
