// Mesures ciblées sur D1, D5, D10, D11, D12, D13, D16 et passage à 320/360 px. node sondes.cjs <adresses.json>
const { chromium } = require("playwright");
const A = JSON.parse(require("node:fs").readFileSync(process.argv[2], "utf8"));
const B = "http://localhost:3000",
  ME = "/fr/portail/mon-espace",
  C = A.cookies;
(async () => {
  const nav = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium",
    args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"],
  });
  const ouvrir = async (chemin, cookie, width) => {
    const c = await nav.newContext({
      viewport: { width, height: 900 },
      locale: "fr-FR",
      reducedMotion: "reduce",
    });
    if (cookie) await c.addCookies([{ name: "portail_session", value: cookie, url: B }]);
    const p = await c.newPage();
    await p.goto(B + chemin, { waitUntil: "load" });
    await p.waitForTimeout(400);
    return p;
  };
  const deb = (p) =>
    p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const pages = [
    ["accueil", ME, C.riche],
    ["accueil 1 à faire", ME, C.chaud],
    ["formations", ME + "/formations", C.riche],
    ["documents", ME + "/documents", C.riche],
    ["supports", ME + "/supports", C.riche],
    ["compte", ME + "/mon-compte", C.riche],
    ["émargement", A.emarger.ouvert],
    ["devis", A.signer.ouvert],
    ["devis à formules", A.signer.formules],
    ["enquête", A.enquete.ouvert],
    ["présence", A.presence.ouvert],
  ];
  await Promise.all(
    pages.map(async ([n, u, c]) => {
      const p = await ouvrir(u, c, 1440);
      const r = [];
      for (const w of [
        320, 360, 390, 640, 768, 900, 1023, 1024, 1100, 1200, 1280, 1366, 1440, 1600, 1920,
      ]) {
        await p.setViewportSize({ width: w, height: 900 });
        await p.waitForTimeout(120);
        r.push(`${w}:${await deb(p)}`);
      }
      // Nom long : le pire cas de D1.
      let long = "";
      if (c) {
        await p.evaluate(() => {
          const e = document.querySelector(".hd-nom");
          if (e) e.textContent = "Marie-Antoinette de La Rochefoucauld-Montmorency";
        });
        for (const w of [390, 1024, 1200, 1440]) {
          await p.setViewportSize({ width: w, height: 900 });
          await p.waitForTimeout(120);
          long += ` ${w}:${await deb(p)}`;
        }
      }
      console.log("largeurs", n, r.join(" "), long && "| nom long" + long);
    }),
  );
  const ecarts = (p) =>
    p.evaluate(() => {
      const k = [...document.querySelectorAll("#contenu .card, #contenu .etat")]
        .map((e) => e.getBoundingClientRect())
        .sort((a, b) => a.top - b.top);
      return k.slice(1).map((r, i) => Math.round(r.top - k[i].bottom));
    });
  for (const [n, u] of [
    ["compte", ME + "/mon-compte"],
    ["accueil", ME],
  ])
    console.log("D10 écart entre cartes 390", n, await ecarts(await ouvrir(u, C.riche, 390)));
  const dec = (p) =>
    p.evaluate(() =>
      [...document.querySelectorAll(".pic")]
        .map((e) => {
          const a = e.getBoundingClientRect(),
            b = e.querySelector("svg").getBoundingClientRect();
          return [
            Math.round((b.x + b.width / 2 - a.x - a.width / 2) * 10) / 10,
            Math.round((b.y + b.height / 2 - a.y - a.height / 2) * 10) / 10,
          ].join("/");
        })
        .filter((x, i, t) => t.indexOf(x) === i),
    );
  for (const w of [390, 1440])
    for (const s of ["formations", "supports"])
      console.log(
        "D13 décalage icône x/y",
        s,
        w,
        await dec(await ouvrir(`${ME}/${s}`, C.riche, w)),
      );
  const s = await ouvrir(ME + "/supports", C.riche, 390);
  console.log(
    "D12",
    await s.evaluate(() => {
      const e = document.querySelector(".item span.m"),
        r = e.getBoundingClientRect();
      return `${Math.round(r.width)} px, ${Math.round(r.height / parseFloat(getComputedStyle(e).lineHeight))} lignes`;
    }),
  );
  const lignes = (p) =>
    p.evaluate(() =>
      [...document.querySelectorAll(".feuille th, .feuille td:not(:first-child), .feuille dd")].map(
        (e) => {
          const g = document.createRange();
          g.selectNodeContents(e);
          return `${e.innerText.trim()} : ${new Set([...g.getClientRects()].map((r) => Math.round(r.top))).size} l.`;
        },
      ),
    );
  console.log("D11", await lignes(await ouvrir(A.signer.ouvert, null, 1440)));
  const f = await ouvrir(ME + "/formations", C.riche, 1440);
  console.log(
    "D5",
    await f.evaluate(() =>
      [...document.querySelectorAll("li.card")].map((e) => e.innerText.replace(/\s+/g, " ")),
    ),
  );
  const d = await ouvrir(ME, C.deux1440 && C.positionnement, 1440);
  console.log(
    "D16 menu",
    await d.evaluate(() => {
      const e = document.querySelector(".nav-d .ni"),
        q = e.querySelector(".pastille");
      const g = document.createRange();
      g.selectNodeContents(e.firstChild);
      return `${e.innerText} | écart ${q.getBoundingClientRect().left - g.getBoundingClientRect().right} px`;
    }),
  );
  const et = await ouvrir(ME, C.chaud, 390);
  console.log(
    "étoile",
    await et.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((x) => x.innerText.includes("★"));
      return [
        getComputedStyle(b).color,
        b.getBoundingClientRect().width,
        b.getBoundingClientRect().height,
        b.outerHTML.slice(0, 300),
      ];
    }),
  );
  await nav.close();
})();
