import { beforeAll, describe, expect, it } from "vitest";
import { signFormateurSession, verifyFormateurSession } from "./formateur-session";
import { cleSessionFermee } from "./session-fermee";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

beforeAll(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-0123456789abcdef0123456789";
});

describe("cleSessionFermee", () => {
  it("64 caractères hexadécimaux, distincts d'une session à l'autre", async () => {
    const a = await cleSessionFermee(await signFormateurSession("sujet-1", "formateur"));
    const b = await cleSessionFermee(await signFormateurSession("sujet-2", "formateur"));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(b).not.toBe(a);
  });

  it("une autre écriture de la même signature donne la même clé", async () => {
    const jeton = await signFormateurSession("sujet-1", "formateur");
    let variante: string | null = null;
    for (const c of ALPHABET) {
      const essai = jeton.slice(0, -1) + c;
      if (essai !== jeton && (await verifyFormateurSession(essai, "formateur")).ok) {
        variante = essai;
        break;
      }
    }
    expect(variante).not.toBeNull();
    expect(await cleSessionFermee(variante!)).toBe(await cleSessionFermee(jeton));
  });

  it("un contenu écrit avec une espace en plus, s'il est accepté, donne la même clé", async () => {
    // Longueurs variées : l'espace n'est tolérée que selon le remplissage base64.
    let acceptes = 0;
    for (const sujet of ["s", "su", "suj", "suje"]) {
      const jeton = await signFormateurSession(sujet, "formateur");
      const [contenu, signature] = jeton.split(".");
      const essai = `${contenu} .${signature}`;
      if (!(await verifyFormateurSession(essai, "formateur")).ok) continue;
      acceptes += 1;
      expect(await cleSessionFermee(essai)).toBe(await cleSessionFermee(jeton));
    }
    expect(acceptes).toBeGreaterThan(0);
  });
});
