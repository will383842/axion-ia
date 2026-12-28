// La page web de secours de l'affiche à plusieurs niveaux (imprimable depuis le navigateur). PUR :
// le modèle pour seule entrée, chaque valeur échappée, aucun script.

import type { ModeleAffiche } from "../../challenge-affiche";
import { LIBELLES_AFFICHE as L } from "../../challenge-affiche-libelles";
import type { PaliersAffiche } from "../../challenge-affiche-paliers";
import { COULEURS as C, couperTitre, lier, teinteNiveau } from "./mise-en-forme";

const POLICES = "/documents/apporteurs/outils/polices";

const STYLE = `
@font-face { font-family: 'Fraunces'; src: url('${POLICES}/fraunces-latin-var-italic.woff2') format('woff2'); font-weight: 300 900; font-style: italic; }
@font-face { font-family: 'Manrope'; src: url('${POLICES}/manrope-latin-var.woff2') format('woff2'); font-weight: 200 800; }
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Manrope', system-ui, sans-serif; color: ${C.texte}; background: ${C.ivoire}; font-size: 10.5pt; line-height: 1.4; }
ul, ol { list-style: none; }
.aide { background: ${C.mocha}; color: ${C.ivoireChaud}; padding: 3mm 8mm; text-align: center; }
.page { width: 210mm; min-height: 297mm; margin: 0 auto; display: flex; flex-direction: column; }
.bande { display: flex; justify-content: space-between; align-items: center; gap: 6mm; padding: 4mm 13mm; background: ${C.mocha}; color: ${C.ivoireChaud}; font-weight: 700; }
.logo { height: 11mm; display: block; }
.hero { background: ${C.brique}; color: ${C.blanc}; padding: 6mm 13mm; }
h1 { font-weight: 800; font-size: 27pt; line-height: 1.08; letter-spacing: -.03em; margin: 1mm 0 3mm; }
h1 em { font-family: 'Fraunces', Georgia, serif; font-weight: 400; color: ${C.jaune}; }
h2 { font-weight: 800; font-size: 14pt; margin-bottom: 2mm; }
.niveau { display: flex; justify-content: space-between; align-items: center; gap: 4mm; border-radius: 4mm; padding: 2mm 6mm; margin-top: 2mm; font-weight: 700; font-size: 14pt; }
.niveau b { font-weight: 800; font-size: 26pt; white-space: nowrap; }
.niveau small { font-size: 11pt; margin-left: 1.5mm; }
.total { font-weight: 700; margin-top: 3.5mm; }
.corps { padding: 5mm 13mm; display: flex; flex-direction: column; gap: 4mm; }
.cond { list-style: disc; padding-left: 5mm; columns: 2; column-gap: 9mm; }
.cal { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 3mm; }
.cal li { background: ${C.blanc}; border: 1px solid ${C.sableProfond}; border-radius: 3mm; padding: 3mm; }
.cal b { display: block; color: ${C.brique}; font-weight: 800; line-height: 1.25; }
.note { font-size: 8.5pt; color: ${C.second}; }
.libre { background: ${C.peche}; border-left: 4px solid ${C.brique}; padding: 3mm 5mm; }
.libre b { display: block; font-weight: 800; }
.pied { margin-top: auto; font-size: 9pt; font-weight: 400; }
.droite { text-align: right; }
@media print { .aide { display: none; } }
@media screen and (max-width: 793px) {
  .page { width: 100%; min-height: 0; }
  .bande, .hero, .corps { padding-left: 4vw; padding-right: 4vw; }
  .bande, .niveau { flex-wrap: wrap; }
  .niveau b { white-space: normal; }
  .cond { columns: 1; }
  .cal { grid-auto-flow: row; }
  h1 { font-size: 20pt; overflow-wrap: anywhere; }
  .droite { text-align: left; }
}
`;

export function paliersHtml(
  m: ModeleAffiche & { paliers: PaliersAffiche },
  echapper: (s: string) => string,
): string {
  const e = (s: string) => echapper(lier(s));
  const p = m.paliers;
  const [a, mot, b] = couperTitre(p.titre);
  const niveaux = p.niveaux
    .map((n, i) => {
      const dernier = i === p.niveaux.length - 1;
      const teinte = teinteNiveau(i, p.niveaux.length);
      const style = dernier
        ? `background:${teinte.fond};color:${teinte.texte}`
        : `background:${C.blanc};color:${C.texte}`;
      return `<li class="niveau" style="${style}"><span>${e(n.depuis)}</span><span><b style="color:${dernier ? teinte.montant : C.brique}">${e(n.montant)}</b><small>${e(n.mention)}</small></span></li>`;
    })
    .join("");
  const conditions = p.conditions
    .map(
      (c, i) =>
        `<li>${c.map((x) => (x.gras ? `<b>${e(x.texte)}</b>` : e(x.texte))).join("")}${i === p.conditions.length - 1 ? "." : " ;"}</li>`,
    )
    .join("");
  const calendrier = p.calendrier.map((x) => `<li><b>${e(x.quand)}</b>${e(x.texte)}</li>`).join("");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${e(m.hero.titre)} — ${e(m.entete.maison)}</title>
<style>${STYLE}</style>
</head>
<body>
<p class="aide">${e(L.aideImpression)}</p>
<main class="page">
<header class="bande"><img class="logo" src="/images/axion-ia-logo-vectoriel-couleur.svg" alt="${e(m.entete.maison)}"><span>${e(m.entete.surtitre)}</span></header>
<section class="hero"><p><b>${e(p.periode)}</b></p>
<h1>${e(a)}${mot ? `<em>${e(mot)}</em>` : ""}${e(b)}</h1>
<ul>${niveaux}</ul>
<p class="total">${e(p.total)}${p.exemple ? ` ${e(p.exemple)}` : ""}</p>
</section>
<div class="corps">
<section><h2>${e(p.titreConditions)}</h2><ul class="cond">${conditions}</ul></section>
<section><h2>${e(L.calendrier)}</h2><ol class="cal">${calendrier}</ol>${p.note ? `<p class="note">${e(p.note)}</p>` : ""}</section>
<section class="libre"><b>${e(p.libre.titre)}</b>${e(p.libre.texte)}</section>
</div>
<footer class="bande pied"><div><b>${e(m.pied.titre)}</b><br>${e(m.pied.texte)}</div><div class="droite"><b>${e(L.question)}</b><br>${e(L.contact)}</div></footer>
</main>
</body>
</html>
`;
}
