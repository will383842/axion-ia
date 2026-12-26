import { describe, expect, it } from "vitest";

import { contratCouvreLesPrimes } from "../contrat-primes";

describe("contratCouvreLesPrimes", () => {
  it.each(["2.0", "2.8", "2.9", "2.11", "2.12", "3.0", "", "illisible", null])(
    "aujourd'hui aucune version ne couvre les primes (%s)",
    (version) => {
      expect(contratCouvreLesPrimes(version)).toBe(false);
    },
  );
});
