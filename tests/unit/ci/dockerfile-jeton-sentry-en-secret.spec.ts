/**
 * P-obs-5 : l'image GHCR est PUBLIQUE — le jeton Sentry de build ne doit jamais
 * y entrer par ARG, ENV ou build-arg ; seulement par secret BuildKit.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const dockerfile = lire("Dockerfile");
const sansCommentaires = dockerfile
  .split("\n")
  .filter((l) => !l.trim().startsWith("#"))
  .join("\n");

describe("jeton Sentry de build", () => {
  it("le Dockerfile ne déclare ni ARG ni ENV SENTRY_AUTH_TOKEN", () => {
    expect(sansCommentaires).not.toMatch(/^\s*(ARG|ENV)\s+SENTRY_AUTH_TOKEN/m);
  });
  it("il n'arrive que par secret BuildKit sur l'étape build", () => {
    expect(sansCommentaires).toContain("--mount=type=secret,id=sentry_auth_token");
    expect(sansCommentaires).toContain("/run/secrets/sentry_auth_token");
  });
  it("le runner porte SENTRY_RELEASE issu de BUILD_SHA", () => {
    expect(sansCommentaires).toMatch(/^ENV SENTRY_RELEASE=\$\{BUILD_SHA\}/m);
  });
  it("le workflow le passe en secrets:, jamais en build-args", () => {
    const wf = lire(".github/workflows/deploy-coolify.yml");
    expect(wf).toContain("sentry_auth_token=${{ secrets.SENTRY_AUTH_TOKEN }}");
    expect(wf).not.toMatch(/^\s*SENTRY_AUTH_TOKEN=/m);
  });
  it("SENTRY_ORG et SENTRY_PROJECT passent en secrets BuildKit, jamais en build-args", () => {
    const wf = lire(".github/workflows/deploy-coolify.yml");
    expect(wf).toContain("sentry_org=${{ secrets.SENTRY_ORG_SLUG }}");
    expect(wf).toContain("sentry_project=${{ vars.SENTRY_PROJECT_SLUG || 'axion-ia' }}");
    expect(wf).not.toMatch(/^\s*SENTRY_(ORG|PROJECT)=/m);
    expect(sansCommentaires).not.toMatch(/^\s*ARG\s+SENTRY_(ORG|PROJECT)/m);
    expect(sansCommentaires).toContain("--mount=type=secret,id=sentry_org");
    expect(sansCommentaires).toContain("--mount=type=secret,id=sentry_project");
    expect(sansCommentaires).toContain("/run/secrets/sentry_org");
    expect(sansCommentaires).toContain("/run/secrets/sentry_project");
  });
  it("le plugin Sentry n'est pas silencieux au build", () => {
    expect(lire("next.config.ts")).toMatch(/silent: false,/);
  });
  it("sentry-query.yml n'écrit aucun JSON brut ni titre dans les journaux", () => {
    const wf = lire(".github/workflows/sentry-query.yml");
    expect(wf).not.toMatch(/head -c/);
    expect(wf).not.toMatch(/\.title/);
    expect(wf).not.toMatch(/\{contexts|\.request|breadcrumbs\[/);
    // Seuls identifiants, comptes, dates, statut, type d'exception et fichier:ligne.
    const code = wf
      .split("\n")
      .filter((l) => !l.trim().startsWith("#"))
      .join("\n");
    expect(code).not.toMatch(/\.(title|message|culprit|user|request|contexts|tags|metadata)\b/);
    expect(code).not.toMatch(/\|\s*jq\s+['"]?\.['"]?\s*(\||$)/m);
    expect(code).not.toMatch(/cat \/tmp\/(issue|event)\.json/);
    expect(code).toContain("lineNo");
  });
  it("le build passe NEXT_PUBLIC_SENTRY_RELEASE (release navigateur) = BUILD_SHA", () => {
    expect(sansCommentaires).toMatch(
      /NEXT_PUBLIC_SENTRY_RELEASE="\$\{BUILD_SHA:-dev\}"[^\n]*\\\n[\s\S]*?pnpm build/,
    );
  });
  it("ARG BUILD_SHA du runner vient après les COPY --from=builder, avant USER (cache)", () => {
    const runner = sansCommentaires.slice(sansCommentaires.indexOf("AS runner"));
    const dernierCopy = runner.lastIndexOf("COPY --from=builder");
    const arg = runner.indexOf("ARG BUILD_SHA");
    expect(arg).toBeGreaterThan(dernierCopy);
    expect(arg).toBeLessThan(runner.indexOf("USER nextjs"));
  });
  it("sentry-query.yml se replie sur SENTRY_AUTH_TOKEN", () => {
    const wf = lire(".github/workflows/sentry-query.yml");
    expect(wf).toContain("secrets.SENTRY_READ_TOKEN || secrets.SENTRY_AUTH_TOKEN");
  });
  it("sentry-query.yml › sonde-site appelle le point d'API du site et n'affiche que le code HTTP", () => {
    const wf = lire(".github/workflows/sentry-query.yml");
    const code = wf.slice(wf.indexOf("            sonde-site)"));
    expect(code).toContain("/api/0/organizations/$ORG_ENC/events/");
    const src = lire("src/server/seo-pilotage/sources-site/sentry.ts");
    for (const [cle, val] of [
      ["statsPeriod", "7d"],
      ["dataset", "errors"],
      ["per_page", "100"],
      ["sort", "-count()"],
    ]) {
      expect(src).toContain(`${cle}: "${val}"`);
      expect(code).toContain(`"${cle}=${val}"`);
    }
    expect(src).toContain("/api/0/organizations/${org}/events/");
    expect(code).toContain('"field=url"');
    expect(code).toContain('"field=count()"');
    expect(code).toContain("-o /dev/null -w '%{http_code}'");
    expect(code).toContain('[ "${code:-000}" = "200" ] || {');
  });
});
