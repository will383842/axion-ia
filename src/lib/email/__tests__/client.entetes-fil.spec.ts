// Lot L4f : `messageId`, `inReplyTo`, `references`, `fromName` sont transmis à nodemailer
// seulement s'ils sont fournis ; absents, le message est celui d'avant.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const createTransportMock = vi.fn();
vi.mock("nodemailer", () => ({
  default: { createTransport: (...a: unknown[]) => createTransportMock(...a) },
}));

const ENV_ORIGINE = { ...process.env };
const sendMail = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
  process.env["SMTP_HOST"] = "smtp.exemple.fr";
  process.env["SMTP_PORT"] = "587";
  process.env["SMTP_USER"] = "utilisateur";
  process.env["SMTP_PASS"] = "secret-de-test";
  sendMail.mockResolvedValue({ messageId: "<m@x>" });
  createTransportMock.mockReturnValue({ sendMail });
});
afterEach(() => {
  process.env = { ...ENV_ORIGINE };
});

const base = { to: "a@exemple.fr", subject: "s", html: "<p>x</p>", text: "x" };

describe("sendEmail : en-têtes de fil facultatifs", () => {
  it("absents : aucune clé de fil dans le message", async () => {
    const { sendEmail } = await import("../client");
    await sendEmail(base);
    const m = sendMail.mock.calls[0]?.[0] as Record<string, unknown>;
    for (const cle of ["messageId", "inReplyTo", "references", "headers"]) {
      expect(cle in m).toBe(false);
    }
    expect(String(m["from"])).toContain("Axion-IA");
  });

  it("fournis : transmis, et le nom d'expéditeur change", async () => {
    const { sendEmail } = await import("../client");
    await sendEmail({
      ...base,
      messageId: "<reponse-r1@axion-ia.com>",
      inReplyTo: "<a@b>",
      references: "<a@b>",
      fromName: "Williams · Axion-IA.com",
    });
    const m = sendMail.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(m["messageId"]).toBe("<reponse-r1@axion-ia.com>");
    expect(m["inReplyTo"]).toBe("<a@b>");
    expect(m["references"]).toBe("<a@b>");
    expect(String(m["from"])).toContain("Williams · Axion-IA.com");
  });
});
