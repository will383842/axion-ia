import { describe, expect, it } from "vitest";

import { badgeDemandes } from "../badges-demandes";

const BASE = "/fr/admin";
const HREF = `${BASE}/collaborateurs/demandes`;

describe("pastille « Demandes reçues » [DEM-1j]", () => {
  it("0 → rien ; autre entrée → rien ; sans compte → rien", () => {
    expect(badgeDemandes(HREF, BASE, { maintenant: 0, nonRecontactes: 0 })).toBeNull();
    expect(
      badgeDemandes(`${BASE}/collaborateurs`, BASE, { maintenant: 2, nonRecontactes: 0 }),
    ).toBeNull();
    expect(badgeDemandes(HREF, BASE, undefined)).toBeNull();
  });
  it("2 dont 0 non recontacté → warn", () => {
    expect(badgeDemandes(HREF, BASE, { maintenant: 2, nonRecontactes: 0 })).toEqual({
      count: 2,
      tone: "warn",
      label: "À rappeler maintenant : 2",
    });
  });
  it("3 dont 1 → danger et libellé long, avec accord du pluriel", () => {
    expect(badgeDemandes(HREF, BASE, { maintenant: 3, nonRecontactes: 1 })).toEqual({
      count: 3,
      tone: "danger",
      label: "À rappeler maintenant : 3, dont 1 client non recontacté",
    });
    expect(badgeDemandes(HREF, BASE, { maintenant: 3, nonRecontactes: 2 })?.label).toBe(
      "À rappeler maintenant : 3, dont 2 clients non recontactés",
    );
  });
});
