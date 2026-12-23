// W1-S6 — la trace d'une issue inconnue ne doit pas pouvoir manquer : sans ligne, tout renvoie.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ updateMany: vi.fn(), create: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { emailLog: d } }));

import { noterIssueInconnue } from "../email-log";

const issue = {
  template: "x",
  recipient: "a@domaine-inexistant.fr",
  locale: "fr" as const,
  marketing: false,
  jobId: "job-1",
  attempts: 5,
  error: "[issue-inconnue] Timeout",
};

const MAINT = new Date("2026-12-23T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(MAINT);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("noterIssueInconnue", () => {
  it("remet la ligne du job « en attente », jamais une ligne « envoyé »", async () => {
    d.updateMany.mockResolvedValue({ count: 1 });
    await noterIssueInconnue(issue);
    expect(d.updateMany).toHaveBeenCalledWith({
      where: { jobId: "job-1", status: { not: "sent" } },
      data: { status: "pending", attempts: 5, error: issue.error, failedAt: null, dueAt: MAINT },
    });
    expect(d.create).not.toHaveBeenCalled();
  });

  it("crée la ligne « en attente » quand il n'y en a pas", async () => {
    d.updateMany.mockResolvedValue({ count: 0 });
    await noterIssueInconnue(issue);
    expect(d.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        jobId: "job-1",
        status: "pending",
        error: issue.error,
        dueAt: MAINT,
      }),
    });
  });
});
