/**
 * 301 des ANCIENS cas concrets (retrait juridique du 2026-11-08 : cas inventés présentés comme livrés).
 *
 * - Refonte éteinte : tout `/fr/cas-concrets` part vers `/fr/methodologie`, comme depuis le retrait.
 * - Refonte allumée : `/fr/cas-concrets` appartient au nouveau hub ; seules les anciennes adresses restent en 301
 *   (les cinq anciens cas, les pages par secteur, le flux RSS). Les autres pages décident elles-mêmes
 *   (404 pour tout cas hors d'une vague publiée).
 *
 * Module sans alias `@/` : il est lu par `next.config.ts`. Les slugs sont comparés à `case-studies.ts` par
 * `src/content/__tests__/cas-concrets-eteints.spec.ts`.
 */
export const SLUGS_ANCIENS_CAS = [
  "industrie-comptabilite",
  "cabinet-juridique-comptes-rendus",
  "retail-tickets-sav",
  "banque-onboarding",
  "tpe-artisan-prospection",
] as const;

const versMethodologie = (source: string) => ({
  source,
  destination: "/fr/methodologie",
  statusCode: 301 as const,
});

export function redirectionsAnciensCasConcrets(refonteAllumee: boolean) {
  const francais = refonteAllumee
    ? [
        // Une seule règle pour les cinq adresses : le nombre de redirections est borné
        // (`tests/unit/redirects/un-seul-saut.spec.ts`).
        `/fr/cas-concrets/:ancien(${SLUGS_ANCIENS_CAS.join("|")})`,
        "/fr/cas-concrets/secteur/:path*",
        "/fr/cas-concrets/feed.xml",
      ]
    : ["/fr/cas-concrets", "/fr/cas-concrets/:path+"];
  return [...francais, "/en/case-studies/:path*"].map(versMethodologie);
}
