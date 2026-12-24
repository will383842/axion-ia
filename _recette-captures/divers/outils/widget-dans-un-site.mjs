import { chromium } from "playwright";
const b = await chromium.launch({
  executablePath: "/opt/pw-browsers/chromium",
  args: ["--no-sandbox"],
});
const p = await b.newPage({ viewport: { width: 900, height: 700 } });
await p.route("http://localhost:3000/hote-fictif", (r) =>
  r.fulfill({
    contentType: "text/html; charset=utf-8",
    body: '<h1>Site hôte fictif</h1><iframe src="http://localhost:3000/fr/carrieres/widget?theme=dark" width=600 height=560 style="border:0"></iframe>',
  }),
);
await p.goto("http://localhost:3000/hote-fictif");
await p.waitForTimeout(3500);
await p.screenshot({ path: process.argv[2] });
const f = p.frames()[1];
console.log(
  f?.url(),
  await f?.locator("button[data-consent]").count(),
  await f
    ?.locator('button[data-consent="declined"]')
    .isVisible()
    .catch((e) => e.message),
);
await b.close();
