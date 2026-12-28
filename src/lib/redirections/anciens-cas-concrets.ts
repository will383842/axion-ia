/**
 * 301 des ANCIENS cas concrets (retrait juridique du 2026-11-08 : cas inventés présentés comme livrés).
 *
 * - Refonte éteinte : tout `/fr/cas-concrets` part vers `/fr/methodologie`, comme depuis le retrait.
 * - Refonte allumée : `/fr/cas-concrets` appartient au nouveau hub ; seules les anciennes adresses restent en 301
 *   (les cinq anciens cas, les pages par secteur, le flux RSS). Les autres pages décident elles-mêmes
 *   (404 pour tout cas hors d'une vague publiée). Les adresses anglaises mènent au hub, en un seul saut.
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

const vers = (destination: string) => (source: string) => ({
  source,
  destination,
  statusCode: 301 as const,
});

export function redirectionsAnciensCasConcrets(refonteAllumee: boolean) {
  const francais = refonteAllumee
    ? [
        ...SLUGS_ANCIENS_CAS.map((s) => `/fr/cas-concrets/${s}`),
        "/fr/cas-concrets/secteur/:path*",
        "/fr/cas-concrets/feed.xml",
      ]
    : ["/fr/cas-concrets", "/fr/cas-concrets/:path+"];
  // Refonte éteinte, le hub redirige lui-même : l'anglais va droit à la méthodologie, sans chaîne.
  const cibleAnglaise = refonteAllumee ? "/fr/cas-concrets" : "/fr/methodologie";
  return [
    ...francais.map(vers("/fr/methodologie")),
    vers(cibleAnglaise)("/en/case-studies/:path*"),
  ];
}
