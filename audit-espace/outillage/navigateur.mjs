// Navigateur tenu par UN utilisateur d'essai (bac à sable local). Usage : node navigateur.mjs <port> <tel|pc> <adresse de départ> <dossier>
// Commandes (POST /, JSON) : voir · toucher {texte|x,y} · ecrire {champ,texte} · choisir {champ,valeur} · defiler {de} · retour · depart · mission {nom}
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const [port, format, depart, dossier] = process.argv.slice(2);
const tel = format === "tel";
const nav = await chromium.launch({
  executablePath: "/opt/pw-browsers/chromium",
  args: ["--no-sandbox"],
});
const ctx = await nav.newContext({
  viewport: tel ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  isMobile: tel,
  hasTouch: tel,
  locale: "fr-FR",
  timezoneId: "Europe/Paris",
  acceptDownloads: true,
});
await ctx.addInitScript(() =>
  document.addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style");
    s.textContent = "nextjs-portal{display:none!important}";
    document.head.append(s);
  }),
);
// Téléphone : le partage du système existe en vrai, pas ici. On le simule, et l'avis dit ce qui serait parti.
if (tel)
  await ctx.addInitScript(() => {
    const d = (o) =>
      console.log(
        "PARTAGE " +
          [o.title, o.text, o.url, (o.files ?? []).map((f) => f.name).join()]
            .filter(Boolean)
            .join(" | "),
      );
    Object.defineProperty(navigator, "share", { configurable: true, value: async (o) => d(o) });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
  });
// Rien ne sort du bac à sable.
await ctx.route(
  (u) => !["localhost", "127.0.0.1"].includes(u.hostname),
  (r) => r.abort(),
);
let p = await ctx.newPage();
let touchers = 0,
  debut = Date.now(),
  n = 0,
  avis = [];
const suivre = (q) => {
  q.on("dialog", (d) => {
    avis.push(`question du navigateur : « ${d.message()} » (acceptée)`);
    d.accept();
  });
  q.on(
    "console",
    (m) =>
      m.text().startsWith("PARTAGE ") &&
      avis.push(`la feuille de partage du téléphone s'est ouverte avec : ${m.text().slice(8)}`),
  );
  q.on("download", (d) => avis.push(`fichier téléchargé : ${d.suggestedFilename()}`));
};
suivre(p);
ctx.on("page", (q) => {
  avis.push("un nouvel onglet s'est ouvert, vous êtes dessus");
  suivre(q);
  p = q;
  q.on("close", () => (p = ctx.pages()[0]));
});
const calme = async () => {
  await p.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  await p.waitForTimeout(200);
};
// Le champ au libellé EXACT d'abord, et celui qui est à l'écran.
const champDe = async (champ) => {
  for (const exact of [true, false]) {
    const l = p.getByLabel(champ, { exact }).filter({ visible: true });
    const n = await l.count();
    for (let i = 0; i < n; i++) {
      const b = await l.nth(i).boundingBox();
      if (b && b.y >= 0 && b.y < p.viewportSize().height) return l.nth(i);
    }
    if (n) return l.first();
  }
  return p.getByLabel(champ).first();
};
const A = {
  async joindre({ fichier }) {
    touchers++;
    const l = p.locator('input[type="file"]');
    for (let i = (await l.count()) - 1; i >= 0; i--)
      if (
        await l
          .nth(i)
          .evaluate((e) => !!e.closest("form,main,dialog,[popover]")?.getClientRects().length)
      )
        return l.nth(i).setInputFiles(fichier);
  },
  async voir() {},
  async mission({ nom }) {
    touchers = 0;
    debut = Date.now();
    avis.push(`mission « ${nom} » commencée`);
  },
  async depart() {
    await p.goto(depart, { timeout: 60000 });
    const r = p.getByRole("button", { name: /refuser/i }).first();
    if (await r.isVisible().catch(() => false)) await r.click();
  },
  async toucher({ texte, x, y }) {
    touchers++;
    if (x != null) return p.mouse.click(x, y);
    let l = p.getByText(texte, { exact: false }).filter({ visible: true });
    const r = p
      .locator("a,button,summary,label")
      .filter({ hasText: texte })
      .filter({ visible: true });
    if (await r.count()) l = r;
    if (!(await l.count())) l = p.getByLabel(texte).filter({ visible: true });
    await l.first().click({ timeout: 5000 });
  },
  async ecrire({ champ, texte }) {
    touchers++;
    await (await champDe(champ)).fill(texte, { timeout: 5000 });
  },
  async choisir({ champ, valeur }) {
    touchers++;
    await (await champDe(champ)).selectOption({ label: valeur }, { timeout: 5000 });
  },
  async defiler({ de = 600 }) {
    await p.mouse.move(200, 400);
    await p.evaluate((d) => {
      const b = document.querySelector("dialog[open]") ?? window;
      b.scrollBy(0, d);
    }, de);
  },
  async retour() {
    touchers++;
    if (ctx.pages().length > 1) await p.close();
    else await p.goBack();
  },
};
createServer((req, res) => {
  let b = "";
  req.on("data", (d) => (b += d));
  req.on("end", async () => {
    let o = {};
    try {
      const c = JSON.parse(b || "{}");
      await (A[c.action] ?? A.voir)(c);
      await calme();
    } catch (e) {
      o.probleme = e.message.split("\n")[0];
    }
    try {
      const f = join(dossier, `ecran-${String(++n).padStart(3, "0")}.png`);
      await p.screenshot({ path: f, timeout: 15000 });
      o.ecran = f;
      o.position = await p.evaluate(
        () => `${Math.round(scrollY)} px sur ${document.documentElement.scrollHeight}`,
      );
    } catch (e) {
      o.probleme = (o.probleme ?? "") + e.message.split("\n")[0];
    }
    res.end(
      JSON.stringify({
        ...o,
        touchers,
        secondes: Math.round((Date.now() - debut) / 1000),
        ...(avis.length ? { avis } : {}),
      }) + "\n",
    );
    avis = [];
  });
}).listen(+port, "127.0.0.1", () => console.log("prêt"));
