import { describe, expect, it } from "vitest";
import { secretsEpingles } from "@/server/epingles/config";

const S = "s".repeat(32);
const V = "v".repeat(32);

describe("secretsEpingles — jamais la clé des vidéos", () => {
  it("refuse la clé des vidéos seule", () => {
    expect(secretsEpingles({ VIDEOS_STUDIO_HMAC_SECRET: V })).toBeNull();
    expect(
      secretsEpingles({ VIDEOS_STUDIO_HMAC_SECRET: V, VIDEOS_STUDIO_HMAC_SECRET_PRECEDENT: V }),
    ).toBeNull();
  });

  it("refuse la clé des vidéos même si la clé propre est trop courte", () => {
    expect(
      secretsEpingles({ EPINGLES_STUDIO_HMAC_SECRET: "court", VIDEOS_STUDIO_HMAC_SECRET: V }),
    ).toBeNull();
  });

  it("ne lit jamais la clé des vidéos quand une clé valide existe", () => {
    expect(secretsEpingles({ GUIDES_RESEAU_HMAC_SECRET: S, VIDEOS_STUDIO_HMAC_SECRET: V })).toEqual(
      { courant: S, precedent: null },
    );
  });

  it("préfère la clé propre, puis se replie sur celle des oppositions du réseau", () => {
    expect(
      secretsEpingles({
        EPINGLES_STUDIO_HMAC_SECRET: "e".repeat(32),
        GUIDES_RESEAU_HMAC_SECRET: S,
      }),
    ).toEqual({ courant: "e".repeat(32), precedent: null });
    expect(secretsEpingles({ GUIDES_RESEAU_HMAC_SECRET: S })).toEqual({
      courant: S,
      precedent: null,
    });
  });

  it("aucune clé → null", () => {
    expect(secretsEpingles({})).toBeNull();
  });
});
