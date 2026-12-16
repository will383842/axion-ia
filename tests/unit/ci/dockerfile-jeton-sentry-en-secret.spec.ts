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
  it("SENTRY_ORG et SENTRY_PROJECT (non secrets) passent en build-args jusqu'au RUN build", () => {
    const wf = lire(".github/workflows/deploy-coolify.yml");
    expect(wf).toContain("SENTRY_ORG=${{ secrets.SENTRY_ORG_SLUG }}");
    expect(wf).toContain("SENTRY_PROJECT=axion-ia");
    expect(sansCommentaires).toMatch(/^ARG SENTRY_ORG$/m);
    expect(sansCommentaires).toMatch(/^ARG SENTRY_PROJECT$/m);
    expect(sansCommentaires).toMatch(
      /SENTRY_ORG="\$\{SENTRY_ORG:-\}" \\\n\s+SENTRY_PROJECT="\$\{SENTRY_PROJECT:-\}" \\\n\s+pnpm build/,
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
});
