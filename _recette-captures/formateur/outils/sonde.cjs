const {chromium}=require("playwright");const A=require(process.argv[2]);const B="http://localhost:3000";
(async()=>{const n=await chromium.launch({executablePath:"/opt/pw-browsers/chromium"});
const c=await n.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await c.route(u=>u.hostname!=="localhost",r=>r.abort());
await c.addCookies([{name:"formateur_session",value:A.cookie,url:B}]);const p=await c.newPage();
await p.goto(B+A.session.enCours);await p.waitForLoadState("networkidle");await p.locator("button",{hasText:"Faire signer"}).first().click();await p.waitForTimeout(800);
console.log("panneau signature haut/viewport",await p.evaluate(()=>{const e=[...document.querySelectorAll("*")].filter(x=>x.children.length===0&&/Passez l'appareil/.test(x.textContent)).pop();return [e.getBoundingClientRect().top,innerHeight]}));
await p.goto(B+A.reporter.visio);await p.waitForLoadState("networkidle");
console.log(await p.evaluate(()=>[...document.querySelectorAll(".jt-creneaux *")].filter(e=>e.scrollHeight>e.clientHeight+20&&/auto|scroll|hidden/.test(getComputedStyle(e).overflowY)).map(e=>[e.className.slice(0,160),getComputedStyle(e).overflowY,e.clientHeight,e.scrollHeight])));
console.log("creneau 1 top dans boite",await p.evaluate(()=>{const b=document.querySelector('.jt-creneaux a[href*="debut="]').getBoundingClientRect();const c=document.querySelector(".jt-creneaux").getBoundingClientRect();return [b.top,b.bottom,c.bottom]}));
await p.goto(B+A.annuler.visio);console.log("lien deplacer",await p.locator(".jt-autre a").getAttribute("href"));
await n.close()})()
