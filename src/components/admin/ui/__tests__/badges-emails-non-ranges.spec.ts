import { describe, expect, it } from "vitest";

import { badgeEmailsNonRanges } from "../badges-emails-non-ranges";

const HREF = "/b/contacts/emails-non-ranges";

describe("pastille « E-mails non rangés »", () => {
  it("rien à zéro, sans compte, ou sur une autre entrée", () => {
    expect(badgeEmailsNonRanges(HREF, "/b", 0)).toBeNull();
    expect(badgeEmailsNonRanges(HREF, "/b", undefined)).toBeNull();
    expect(badgeEmailsNonRanges("/b/contacts", "/b", 4)).toBeNull();
    expect(badgeEmailsNonRanges(`${HREF}/x`, "/b", 4)).toBeNull();
  });
  it("le nombre à traiter", () => {
    expect(badgeEmailsNonRanges(HREF, "/b", 4)).toEqual({
      count: 4,
      tone: "warn",
      label: "e-mails non rangés à traiter",
    });
    expect(badgeEmailsNonRanges(HREF, "/b", 1)?.label).toBe("e-mail non rangé à traiter");
  });
});
