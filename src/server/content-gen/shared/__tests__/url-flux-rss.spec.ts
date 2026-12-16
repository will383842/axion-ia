import { describe, expect, it } from "vitest";
import { estUrlFluxRssAcceptable } from "../url-flux-rss";

describe("estUrlFluxRssAcceptable", () => {
  it("accepte un flux public en http ou https", () => {
    expect(estUrlFluxRssAcceptable("https://exemple.test/feed.xml")).toBe(true);
    expect(estUrlFluxRssAcceptable("http://www.kdnuggets.com/feed")).toBe(true);
  });
  it("refuse un autre protocole et une adresse illisible", () => {
    expect(estUrlFluxRssAcceptable("ftp://exemple.test/feed")).toBe(false);
    expect(estUrlFluxRssAcceptable("file:///etc/passwd")).toBe(false);
    expect(estUrlFluxRssAcceptable("pas-une-url")).toBe(false);
  });
  it("refuse boucle locale, réseaux privés et noms internes", () => {
    for (const u of [
      "http://127.0.0.1:6381/",
      "http://localhost/feed",
      "http://10.0.0.5/feed",
      "http://172.20.1.1/feed",
      "http://192.168.1.10/feed",
      "http://169.254.169.254/latest/meta-data",
      "http://[::1]/feed",
      "http://nas.local/feed",
    ]) {
      expect(estUrlFluxRssAcceptable(u), u).toBe(false);
    }
    expect(estUrlFluxRssAcceptable("http://172.32.0.1/feed")).toBe(true);
  });
});
