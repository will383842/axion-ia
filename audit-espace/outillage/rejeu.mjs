// Rejeu des trois défauts graves avec de vrais clics.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const C = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { ENTREPRISES } = await import("./entreprises.json.mjs");
const dir = process.argv[3];
const nav = await chromium.launch({
  executablePath: "/opt/pw-browsers/chromium",
  args: ["--no-sandbox"],
});
const B = "http://localhost:3000";
for (const [nom, w, h] of [
  ["pc", 1440, 900],
  ["tel", 390, 844],
]) {
  const tel = nom === "tel";
  const ctx = await nav.newContext({
    viewport: { width: w, height: h },
    isMobile: tel,
    hasTouch: tel,
    locale: "fr-FR",
  });
  const p = await ctx.newPage();
  const calme = async () => {
    await p.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(1200);
  };
  const toucher = async (l) => {
    const e = l.filter({ visible: true }).first();
    await (tel ? e.tap() : e.click());
    await calme();
  };
  const champ = async () =>
    p.evaluate(() => {
      const c = document.querySelector('main [name="adresseRue"]');
      if (!c) return { champ: "absent" };
      const r = c.getBoundingClientRect();
      const t = [...document.querySelectorAll("main h2, main h3")]
        .filter((e) => {
          const b = e.getBoundingClientRect();
          return b.height && b.top >= 0 && b.top < innerHeight;
        })
        .map((e) => e.innerText);
      return {
        champRempliOuVisible: r.width > 0 && r.height > 0,
        hautDuChamp: Math.round(r.top),
        ecran: innerHeight,
        titresALEcran: t.slice(0, 3),
        denomination: document.querySelector('main [name="denomination"]')?.value,
      };
    });
  const etape = async (id, f) => {
    try {
      console.log(nom, id, JSON.stringify(await f()));
    } catch (e) {
      console.log(nom, id, "ÉCHEC", e.message.split("\n")[0]);
    }
    await p.screenshot({ path: `${dir}/${id}-${nom}.png` });
  };
  await etape("G1-trouver", async () => {
    await p.goto(B + C.actif.lien + "/entreprises/trouver");
    await calme();
    await toucher(
      p
        .locator("main li")
        .filter({ has: p.getByText("Disponible", { exact: true }) })
        .getByRole("button", { name: /Voir la fiche/ }),
    );
    await toucher(
      p
        .locator("main")
        .getByRole("button", { name: /Déclarer/ })
        .or(p.locator("main").getByRole("link", { name: /Déclarer cette/ })),
    );
    return { url: p.url().split("/").slice(8).join("/"), ...(await champ()) };
  });
  await etape("G1-verifier", async () => {
    await ctx.clearCookies();
    await p.goto(B + C.actif.lien + "/entreprises");
    await calme();
    await toucher(p.locator("main summary", { hasText: "Vérifier une entreprise" }));
    await p
      .locator('main [name="siret"]')
      .filter({ visible: true })
      .last()
      .fill(ENTREPRISES[55].siret);
    await toucher(p.getByRole("button", { name: "Vérifier", exact: true }));
    await p.waitForTimeout(2500);
    await toucher(
      p
        .locator("main")
        .getByRole("button", { name: /Déclarer cette/ })
        .or(p.locator("main").getByRole("link", { name: /Déclarer cette/ })),
    );
    return { url: p.url().split("/").slice(8).join("/"), ...(await champ()) };
  });
  await etape("G2-accueil", async () => {
    await p.goto(B + C.actif.lien);
    await calme();
    return p.evaluate(() => {
      // Plus grand vide vertical entre les blocs de l'accueil.
      const r = [...document.querySelectorAll("main section, main div.sb-bloc")]
        .map((e) => e.getBoundingClientRect())
        .filter((b) => b.height > 0)
        .map((b) => [b.top + scrollY, b.bottom + scrollY])
        .sort((a, b) => a[0] - b[0]);
      let bas = r[0][1],
        vide = 0;
      for (const [t, b] of r) {
        vide = Math.max(vide, t - bas);
        bas = Math.max(bas, b);
      }
      return { plusGrandVidePx: Math.round(vide) };
    });
  });
  await etape("G3-non-ouverte", async () => {
    await p.goto(B + C.ancien.lien + "/entreprises/trouver");
    await calme();
    const texte = (await p.locator("main").innerText()).slice(0, 120);
    await toucher(p.getByRole("link", { name: /Retour à l'accueil/ }));
    return { texte, apresClic: await p.locator("h1").first().innerText() };
  });
  await etape("G3-mauvais-lien", async () => {
    await p.goto(B + C.ancien.lien.slice(0, -6) + "AAAAAA/entreprises/trouver");
    await calme();
    return (await p.locator("body").innerText()).slice(0, 120);
  });
  await etape("G1-reglement-clic", async () => {
    await p.goto(B + C.actif.lien + "/challenge");
    await calme();
    await toucher(p.locator('main a[href*="/challenge/reglement/"]'));
    return p.url().split("/").slice(8).join("/");
  });
  await ctx.close();
}
await nav.close();
