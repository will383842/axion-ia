// /ai-policy.json — alias racine de /.well-known/ai-policy.json (même contenu).
// Route racine hors `[locale]`, exclue du proxy de langue (cf. `matcher` de `src/proxy.ts`),
// comme robots.txt et ai.txt.
export { GET } from "@/app/.well-known/ai-policy.json/route";

export const dynamic = "force-static";
export const revalidate = false;
