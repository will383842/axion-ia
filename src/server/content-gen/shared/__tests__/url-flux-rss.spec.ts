import { describe, expect, it } from "vitest";
import { estUrlFluxRssPublique, motifRefusUrlFluxRss } from "../url-flux-rss";

describe("url-flux-rss", () => {
  it.each(["https://exemple.fr/flux.xml", "http://blog.exemple.com/rss"])("accepte %s", (u) =>
    expect(estUrlFluxRssPublique(u)).toBe(true),
  );

  it.each([
    "ftp://exemple.fr/flux.xml",
    "file:///etc/passwd",
    "http://127.0.0.1/rss",
    "http://localhost:3000/rss",
    "http://10.0.0.5/rss",
    "http://192.168.1.2/rss",
    "http://172.16.0.1/rss",
    "http://169.254.169.254/latest",
    "http://[::1]/rss",
    "http://[::ffff:127.0.0.1]/rss",
    "http://intranet/rss",
    "http://localhost./rss",
    "http://intranet./rss",
    "http://0x7f.1/rss",
    "http://2130706433/rss",
    "http://[::127.0.0.1]/rss",
    "http://[64:ff9b::7f00:1]/rss",
    "http://[ff02::1]/rss",
    "http://[fe80::1]/rss",
    "https://user:mdp@exemple.fr/rss",
    "pas une adresse",
  ])("refuse %s", (u) => expect(motifRefusUrlFluxRss(u)).not.toBeNull());
});
