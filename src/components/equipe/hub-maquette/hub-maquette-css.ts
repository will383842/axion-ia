/**
 * Feuille du hub fidèle à la maquette validée (gabarit/final/maquette-hub.html, 08/12/2026), cadrée sous `.hubm`.
 * Les couleurs sont des jetons de globals.css (aucun hex). GÉNÉRÉ depuis hub-maquette.css par
 * `pnpm exec tsx scripts/equipe/generer-css-hub.ts` : ne pas modifier à la main.
 */
export const CSS_HUB = `.hubm {
  --bg: var(--color-bg);
  --paper: var(--color-paper);
  --sand: var(--color-sand);
  --peach: var(--color-terracotta-soft);
  --terra: var(--color-terracotta);
  --terra-d: var(--color-terracotta-deep);
  --terra-l: var(--color-warning);
  --coral: var(--color-terracotta-on-mocha);
  --ochre: var(--color-ochre);
  --ochre-d: var(--color-ochre-deep);
  --ochre-s: var(--color-ochre-soft);
  --mocha: var(--color-mocha);
  --ink: var(--color-ink);
  --fg: var(--color-fg);
  --fg2: var(--color-fg-soft);
  --ivory: var(--color-mocha-fg);
  --sans:
    "Manrope", ui-sans-serif, system-ui, -apple-system, "Segoe UI Variable Display", "Segoe UI",
    Roboto, "Helvetica Neue", Arial, sans-serif;

  --vedette: linear-gradient(
    135deg,
    var(--color-terracotta-deep),
    var(--color-terracotta) 60%,
    var(--color-warning)
  );
  --soleil: radial-gradient(
    circle at 35% 35%,
    var(--color-hm-peche-chaude) 0%,
    var(--color-terracotta-on-mocha) 38%,
    var(--color-terracotta) 72%
  );
  --r: 24px;
  --r2: 20px;
  --gut: 16px;
  --gap: 12px;
  --sec: clamp(1.75rem, 0.75rem + 5.5vw, 6.25rem);
  --pad: clamp(1rem, 0.65rem + 2vw, 2.75rem);
  color-scheme: light;
}
@media (min-width: 768px) {
  .hubm {
    --r: 28px;
    --gut: 32px;
    --gap: 16px;
  }
}
@media (min-width: 1100px) {
  .hubm {
    --gut: 48px;
    --gap: 20px;
  }
}
.hubm *,
.hubm *::before,
.hubm *::after {
  box-sizing: border-box;
}
.hubm {
  margin: 0;
  background: var(--bg);
  color: var(--fg);
  font-family: var(--font-sans);
  font-size: clamp(1rem, 0.94rem + 0.25vw, 1.1875rem);
  line-height: 1.5;
  overflow-x: clip;
}
.hubm img,
.hubm svg {
  display: block;
  max-width: 100%;
}
.hubm p {
  margin: 0;
  text-wrap: pretty;
}
.hubm a {
  color: var(--terra-d);
  text-underline-offset: 3px;
}
.hubm :focus-visible {
  outline: 3px solid var(--mocha);
  outline-offset: 3px;
  border-radius: 6px;
}
.hubm .terra :focus-visible,
.hubm .vedette :focus-visible,
.hubm .mocha :focus-visible,
.hubm .affiche :focus-visible,
.hubm .bande :focus-visible,
.hubm .barre :focus-visible {
  outline-color: var(--ivory);
}
.hubm h1,
.hubm h2,
.hubm h3,
.hubm h4 {
  margin: 0;
}
.hubm h2 {
  font-size: clamp(1.85rem, 1rem + 4vw, 4.5rem);
  font-weight: 800;
  letter-spacing: -0.035em;
  line-height: 1;
  text-wrap: balance;
  overflow-wrap: break-word;
  hyphens: manual;
}
.hubm h3 {
  font-size: clamp(1.25rem, 1rem + 1vw, 1.75rem);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.15;
  text-wrap: balance;
  hyphens: manual;
}
.hubm h4 {
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.25;
  hyphens: manual;
}
.hubm em {
  font-style: normal;
  font-weight: inherit;
  color: var(--coral);
}
.hubm .accent {
  font-family: var(--font-serif);
  font-style: italic;
  font-weight: 400;
  font-variation-settings:
    "opsz" 144,
    "SOFT" 100;
  letter-spacing: -0.01em;
  color: var(--terra);
}
.hubm .affiche .accent,
.hubm .srv .accent {
  color: var(--coral);
}
.hubm .vedette .accent {
  color: var(--color-paper);
}
.hubm .nb {
  white-space: nowrap;
}
.hubm .sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
.hubm .w {
  max-width: calc(1320px + 2 * var(--gut));
  margin-inline: auto;
  padding-inline: var(--gut);
}
.hubm .g {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--gap);
}
@media (min-width: 768px) {
  .hubm .g {
    grid-template-columns: repeat(8, minmax(0, 1fr));
  }
}
@media (min-width: 1100px) {
  .hubm .g {
    grid-template-columns: repeat(12, minmax(0, 1fr));
  }
}
.hubm .t {
  grid-column: span var(--m, 4);
  min-width: 0;
}
@media (min-width: 768px) {
  .hubm .t {
    grid-column: span var(--t, 8);
  }
}
@media (min-width: 1100px) {
  .hubm .t {
    grid-column: span var(--d, 12);
  }
}
.hubm .tile {
  position: relative;
  border-radius: var(--r);
  padding: var(--pad);
  isolation: isolate;
}
.hubm .sec {
  margin-top: var(--sec);
}
.hubm .c-peach {
  background: var(--peach);
  color: var(--fg);
}
.hubm .c-white {
  background: var(--paper);
  color: var(--fg);
}
.hubm .c-sand {
  background: var(--sand);
  color: var(--fg);
}
.hubm .c-ochre {
  background: var(--ochre-s);
  color: var(--fg);
}
.hubm .terra {
  background: var(--terra);
  color: var(--color-paper);
}
.hubm .terra a {
  color: var(--color-paper);
}
.hubm .mocha,
.hubm .c-nuit {
  background: var(--mocha);
  color: var(--ivory);
}
.hubm .vedette {
  background: var(--vedette);
  color: var(--color-paper);
}
.hubm .vedette a {
  color: var(--color-paper);
}
.hubm .soft {
  box-shadow:
    0 1px 2px rgba(42, 37, 32, 0.06),
    0 14px 30px -18px rgba(42, 37, 32, 0.28);
}
.hubm .chapeau {
  font-size: clamp(1.125rem, 1rem + 0.5vw, 1.375rem);
  line-height: 1.5;
  max-width: 46ch;
}
.hubm .lead {
  margin-top: 1rem;
}
.hubm .btns {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.hubm .btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  min-height: 56px;
  padding: 0.85rem 1.75rem;
  border-radius: 999px;
  font-weight: 700;
  font-size: 1.0625rem;
  line-height: 1.2;
  text-decoration: none;
  text-align: center;
  border: 2px solid transparent;
  transition: background-color 0.2s;
}
.hubm .btn svg {
  width: 20px;
  height: 20px;
  flex: none;
  transition: translate 0.2s;
}
.hubm .btn:hover svg {
  translate: 4px 0;
}
.hubm .btn-p {
  background: var(--terra);
  color: var(--color-paper);
}
.hubm .btn-p:hover {
  background: var(--terra-d);
}
.hubm .btn-s {
  border-color: var(--fg);
  color: var(--fg);
}
.hubm .btn-s:hover {
  background: var(--fg);
  color: var(--bg);
}
.hubm .dk .btn-p {
  background: var(--ivory);
  color: var(--terra-d);
}
.hubm .dk .btn-p:hover {
  background: var(--color-paper);
}
.hubm .dk .btn-s {
  border-color: var(--color-paper);
  color: var(--color-paper);
}
.hubm .dk .btn-s:hover {
  background: var(--color-paper);
  color: var(--terra-d);
}
@media (max-width: 599px) {
  .hubm .btns .btn {
    width: 100%;
  }
}
.hubm .note {
  font-size: 1rem;
  line-height: 1.5;
  max-width: 54ch;
}
.hubm .note.fine {
  font-size: 0.9375rem;
}
.hubm .ariane ol {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  font-size: 0.9375rem;
  color: var(--fg);
}
.hubm .ariane li {
  display: flex;
  align-items: center;
}
.hubm .ariane li + li::before {
  content: "";
  width: 6px;
  height: 6px;
  border-top: 2px solid var(--fg2);
  border-right: 2px solid var(--fg2);
  rotate: 45deg;
  margin-inline: 10px 12px;
}
.hubm .ariane a {
  color: var(--fg2);
  text-decoration: none;
  padding-block: 12px;
  display: inline-block;
  min-height: 44px;
}
.hubm .ariane a:hover {
  text-decoration: underline;
}
.hubm {
  --braise: var(--color-pep-braise);
  --safran: var(--color-pep-safran);
  --fr: var(--color-pep-framboise);
  --fr-vif: var(--color-pep-framboise-vif);
  --fr-doux: var(--color-pep-framboise-soft);
  --ma: var(--color-pep-mandarine-deep);
  --ma-vif: var(--color-hm-orange-vif);
  --ma-doux: var(--color-pep-mandarine-soft);
  --r-spec: var(--color-role-specialiste);
  --r-dev: var(--color-role-developpement);
  --r-rel: var(--color-role-relation);
  --r-part: var(--color-mocha);
  --sec2: clamp(2.5rem, 2rem + 5.5vw, 7rem);
}
.hubm .accent {
  font-weight: 500;
}
.hubm .sou {
  position: relative;
  isolation: isolate;
  padding-bottom: 0.14em;
}
.hubm .sou::after {
  content: "";
  position: absolute;
  z-index: -1;
  left: 0;
  right: 0;
  bottom: 0;
  height: var(--sou-h, 0.3em);
  background: var(--color-pep-braise);
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 14' preserveAspectRatio='none'%3E%3Cpath d='M3 9C25 2 40 13 62 7S100 3 120 8s48 5 77-3' fill='none' stroke='black' stroke-width='5' stroke-linecap='round'/%3E%3C/svg%3E")
    no-repeat 0 100%/100% 100%;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 14' preserveAspectRatio='none'%3E%3Cpath d='M3 9C25 2 40 13 62 7S100 3 120 8s48 5 77-3' fill='none' stroke='black' stroke-width='5' stroke-linecap='round'/%3E%3C/svg%3E")
    no-repeat 0 100%/100% 100%;
}
.hubm .mk {
  width: 26px;
  height: 26px;
  flex: none;
  fill: currentColor;
}
.hubm .ico {
  width: 28px;
  height: 28px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.hubm .sil {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  fill: var(--sil, var(--color-mocha));
}
.hubm .ar {
  position: relative;
  overflow: hidden;
  border-radius: 999px 999px 28px 28px;
  aspect-ratio: 4/5;
}
.hubm .ar-f {
  background: linear-gradient(
    170deg,
    var(--color-hm-rose-pale) 0%,
    var(--color-pep-framboise-vif) 100%
  );
}
.hubm .ar-m {
  background: linear-gradient(
    170deg,
    var(--color-hm-orange-pale) 0%,
    var(--color-hm-orange-vif) 100%
  );
}
.hubm .ar-t {
  background: linear-gradient(170deg, var(--color-hm-brique-pale) 0%, var(--color-warning) 100%);
}
.hubm .ar-s {
  background: linear-gradient(170deg, var(--color-hm-jaune-pale) 0%, var(--color-pep-safran) 100%);
}
.hubm .c-rel {
  color: var(--r-rel);
}
.hubm .c-spec {
  color: var(--r-spec);
}
.hubm .c-dev {
  color: var(--r-dev);
}
.hubm .c-part {
  color: var(--r-part);
}
.hubm .rl {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-weight: 700;
  font-size: 0.9375rem;
  line-height: 1.2;
  background: var(--color-paper);
  color: var(--fg);
  border-radius: 999px;
  padding: 0.28rem 0.85rem 0.28rem 0.4rem;
  width: fit-content;
}
.hubm .rl .mk {
  width: 22px;
  height: 22px;
}
.hubm .hero {
  position: relative;
  overflow: clip;
  isolation: isolate;
  background: var(--bg);
  --hb: clamp(2.5rem, 5vw, 5rem);
}
.hubm .hero::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -2;
  background:
    radial-gradient(800px 480px at 10% 0, rgba(255, 176, 0, 0.16), transparent 62%),
    radial-gradient(600px 420px at 0 105%, rgba(255, 79, 123, 0.1), transparent 62%);
}
.hubm .hero {
  padding-bottom: var(--hb);
}
.hubm .hg {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.75rem;
  padding-top: 0.75rem;
}
.hubm .htxt {
  min-width: 0;
}
.hubm .hero h1 {
  font-weight: 800;
  letter-spacing: -0.055em;
  line-height: 0.96;
  font-size: clamp(3rem, 0.6rem + 14.5vw, 6.5rem);
  overflow-wrap: break-word;
  hyphens: manual;
}
.hubm .hero h1 .l {
  display: block;
}
.hubm .hero h1 .accent {
  letter-spacing: -0.03em;
  font-size: 1.02em;
}
.hubm .sous {
  margin-top: 1.1rem;
  font-size: clamp(1.3rem, 1rem + 1.4vw, 2rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.12;
  max-width: 20ch;
  text-wrap: balance;
}
.hubm .reponse {
  margin-top: 1.25rem;
  max-width: 52ch;
  font-size: clamp(1.0625rem, 1rem + 0.3vw, 1.25rem);
  line-height: 1.5;
}
.hubm .hero .btns {
  margin-top: 1.5rem;
}
.hubm .hero .maj {
  margin-top: 1.1rem;
}
.hubm .hvis {
  position: relative;
  min-width: 0;
  border-radius: 32px;
  background: linear-gradient(
    160deg,
    var(--color-terracotta-deep),
    var(--color-terracotta) 55%,
    var(--color-warning)
  );
  padding: 1.25rem 1rem 1.5rem;
  overflow: hidden;
}
.hubm .mosa {
  position: relative;
  width: 100%;
  max-width: 520px;
  aspect-ratio: 1/1;
  margin: 0 auto;
}
.hubm .mosa > * {
  position: absolute;
}
.hubm .soleil2 {
  left: 26%;
  top: 6%;
  width: 70%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle at 38% 36%,
    var(--color-pep-jaune-clair) 0%,
    var(--color-pep-safran) 22%,
    var(--color-pep-braise) 58%,
    rgba(255, 90, 31, 0) 72%
  );
}
.hubm .mosa .ar {
  border: 5px solid var(--ivory);
  box-shadow: 0 26px 40px -22px rgba(30, 6, 0, 0.75);
}
.hubm .a1 {
  left: 3%;
  top: 20%;
  width: 45%;
  height: 64%;
  rotate: -3deg;
  aspect-ratio: auto;
}
.hubm .a2 {
  left: 42%;
  top: 2%;
  width: 34%;
  height: 46%;
  rotate: 4deg;
  aspect-ratio: auto;
}
.hubm .a3 {
  left: 63%;
  top: 34%;
  width: 34%;
  height: 46%;
  rotate: -2deg;
  aspect-ratio: auto;
}
.hubm .a4 {
  left: 21%;
  top: 68%;
  width: 27%;
  height: 27%;
  border-radius: 50%;
  aspect-ratio: auto;
}
.hubm .mosa .a4 {
  border-radius: 50%;
}
.hubm .fm {
  width: 11%;
  height: 11%;
  color: var(--color-paper);
  rotate: 12deg;
}
.hubm .fm svg {
  width: 100%;
  height: 100%;
  fill: currentColor;
  filter: drop-shadow(0 4px 6px rgba(30, 6, 0, 0.4));
}
.hubm .fm1 {
  left: 0;
  top: 6%;
  color: var(--r-spec);
}
.hubm .fm2 {
  left: 84%;
  top: 14%;
  color: var(--r-dev);
  rotate: -10deg;
}
.hubm .fm3 {
  left: 49%;
  top: 54%;
  color: var(--r-rel);
  width: 9%;
  height: 9%;
}
.hubm .fm4 {
  left: 88%;
  top: 84%;
  color: var(--r-part);
  rotate: 6deg;
}
.hubm .stk {
  left: 60%;
  top: 70%;
  width: 34%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--safran);
  color: var(--ink);
  rotate: -11deg;
  display: grid;
  place-content: center;
  text-align: center;
  line-height: 1.05;
  font-weight: 800;
  box-shadow:
    0 16px 26px -14px rgba(30, 6, 0, 0.8),
    inset 0 0 0 4px var(--safran),
    inset 0 0 0 6px rgba(20, 16, 14, 0.55);
  margin: 0;
  font-size: clamp(0.6875rem, 2.4vw, 0.95rem);
  padding: 0.4rem;
}
.hubm .stk b {
  display: block;
  font-size: 2.9em;
  letter-spacing: -0.05em;
  line-height: 0.9;
}
@media (min-width: 900px) {
  .hubm .hg {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: 2rem;
    align-items: center;
    padding-top: 1.25rem;
  }
  .hubm .hero {
    --ext: max(var(--gut), calc((100vw - var(--cw, 1320px)) / 2 + var(--gut)));
  }
  .hubm .hvis {
    background: none;
    padding: 0;
    overflow: visible;
    border-radius: 0;
    align-self: stretch;
    display: grid;
    align-items: center;
  }
  .hubm .hvis::before {
    content: "";
    position: absolute;
    z-index: -1;
    top: -400px;
    bottom: calc(-1 * var(--hb));
    left: 14%;
    right: calc(-1 * var(--ext));
    background: linear-gradient(
      160deg,
      var(--color-terracotta-deep),
      var(--color-terracotta) 55%,
      var(--color-warning)
    );
    border-bottom-left-radius: 56px;
  }
  .hubm .mosa {
    max-width: none;
    margin: 0;
  }
  .hubm .hero h1 {
    font-size: min(8.4vw, 7.25rem);
  }
}
@media (min-width: 1500px) {
  .hubm .hero h1 {
    font-size: 7.5rem;
  }
}
.hubm .carte-sec {
  background: var(--ink);
  color: var(--ivory);
  padding-block: var(--sec2) 0;
  position: relative;
  overflow: clip;
  isolation: isolate;
}
.hubm .carte-sec::before {
  content: "";
  position: absolute;
  z-index: -1;
  left: -10%;
  top: -10%;
  width: 60%;
  aspect-ratio: 1;
  background: radial-gradient(circle, rgba(255, 90, 31, 0.22), transparent 65%);
}
.hubm .carte-sec::after {
  content: "";
  position: absolute;
  z-index: -1;
  right: -12%;
  bottom: 8%;
  width: 55%;
  aspect-ratio: 1;
  background: radial-gradient(circle, rgba(176, 23, 74, 0.28), transparent 65%);
}
.hubm .carte-sec .accent {
  color: var(--safran);
}
.hubm .carte-sec h2 {
  max-width: 14ch;
}
.hubm .ch {
  display: grid;
  gap: 1rem;
  margin-bottom: 1.5rem;
}
.hubm .ch p {
  max-width: 46ch;
  font-size: clamp(1.0625rem, 1rem + 0.35vw, 1.3rem);
  line-height: 1.45;
}
@media (min-width: 900px) {
  .hubm .ch {
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    align-items: end;
    margin-bottom: 2rem;
  }
}
.hubm .cg {
  display: grid;
  gap: 1.5rem;
  align-items: start;
}
.hubm .cw {
  position: relative;
  min-width: 0;
}
.hubm .carte {
  position: relative;
  aspect-ratio: 1000/962;
  border-radius: 36px;
  background:
    radial-gradient(rgba(247, 243, 234, 0.17) 1.4px, transparent 1.6px) 0 0/22px 22px,
    radial-gradient(70% 60% at 62% 45%, var(--color-hm-carte-haut), var(--color-hm-carte-bas));
  border: 1px solid rgba(247, 243, 234, 0.14);
  max-width: 900px;
}
.hubm .carte > svg.fr {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.hubm .fr-p {
  fill: url(#hm-fd);
  stroke: var(--color-paper);
  stroke-width: 2;
  stroke-linejoin: round;
  filter: drop-shadow(0 22px 22px rgba(0, 0, 0, 0.5));
}
.hubm .pt {
  position: absolute;
  width: 0;
  height: 0;
  transition: opacity 0.3s;
}
.hubm .dot {
  position: absolute;
  left: -22px;
  top: -22px;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  text-decoration: none;
}
.hubm .dot .mk {
  position: relative;
  width: 26px;
  height: 26px;
  filter: drop-shadow(0 2px 3px rgba(40, 20, 0, 0.45));
  transition: scale 0.2s;
}
.hubm .dot::before {
  content: "";
  position: absolute;
  inset: 9px;
  border-radius: 50%;
  border: 2px solid currentColor;
  opacity: 0;
  animation: onde 3.6s ease-out infinite;
  animation-delay: calc(var(--i, 0) * 0.41s);
  pointer-events: none;
}
@keyframes hm-onde {
  0% {
    transform: scale(0.7);
    opacity: 0.6;
  }
  70%,
  100% {
    transform: scale(2.3);
    opacity: 0;
  }
}
.hubm .pt:hover .mk,
.hubm .dot:focus-visible .mk,
.hubm .pt.actif .mk {
  scale: 1.3;
}
.hubm .dot:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: -2px;
  background: rgba(255, 255, 255, 0.8);
}
.hubm .carte-sec .dot:focus-visible {
  outline-color: var(--ivory);
}
.hubm .pt:hover,
.hubm .pt:focus-within {
  z-index: 30;
}
.hubm .pt.actif .dot::after {
  content: "";
  position: absolute;
  inset: 5px;
  border-radius: 50%;
  border: 3px solid var(--braise);
  pointer-events: none;
}
.hubm .fiche {
  position: absolute;
  top: 0;
  width: 300px;
  background: var(--ivory);
  color: var(--fg);
  border-radius: 26px;
  padding: 16px 18px 14px;
  box-shadow: 0 28px 50px -18px rgba(0, 0, 0, 0.8);
  opacity: 0;
  visibility: hidden;
  translate: 0 -44%;
  transition:
    opacity 0.18s,
    visibility 0s 0.18s;
  z-index: 30;
}
.hubm .pt.h .fiche {
  translate: 0 -18%;
}
.hubm .pt.b .fiche {
  translate: 0 -74%;
}
.hubm .pt.g .fiche {
  right: 0;
  margin-right: 22px;
}
.hubm .pt.d .fiche {
  left: 0;
  margin-left: 22px;
}
.hubm .fiche::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  width: 34px;
}
.hubm .pt.g .fiche::before {
  right: -34px;
}
.hubm .pt.d .fiche::before {
  left: -34px;
}
.hubm .pt:hover .fiche,
.hubm .pt:focus-within .fiche,
.hubm .pt.actif .fiche {
  opacity: 1;
  visibility: visible;
  transition:
    opacity 0.18s,
    visibility 0s;
}
.hubm .fi-h {
  display: flex;
  gap: 12px;
  align-items: center;
}
.hubm .ph {
  position: relative;
  flex: none;
  width: 60px;
  height: 60px;
  border-radius: 50%;
  overflow: hidden;
  box-shadow: 0 0 0 3px var(--color-paper);
}
.hubm .fi-n {
  font-size: 1.375rem;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.1;
}
.hubm .fi-v {
  font-size: 0.9375rem;
  color: var(--fg2);
  display: block;
  margin-top: 0.15rem;
}
.hubm .fiche .rl {
  margin-top: 0.75rem;
  background: var(--peach);
}
.hubm .fiche .ligne {
  margin-top: 0.6rem;
  font-size: 0.9375rem;
  line-height: 1.4;
}
.hubm .fiche .voir {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  margin-top: 0.35rem;
  font-weight: 800;
  color: var(--acc);
  text-decoration: underline;
  text-decoration-thickness: 2px;
  font-size: 0.9375rem;
}
.hubm .fiche.f {
  --acc: var(--fr);
}
.hubm .fiche.m {
  --acc: var(--ma);
}
.hubm .fiche.f .ph {
  background: linear-gradient(170deg, var(--color-hm-rose-pale), var(--color-pep-framboise-vif));
}
.hubm .fiche.m .ph {
  background: linear-gradient(170deg, var(--color-hm-orange-pale), var(--color-hm-orange-vif));
}
.hubm .etat {
  position: absolute;
  top: -14px;
  left: 18px;
  background: var(--safran);
  color: var(--ink);
  font-size: 0.8125rem;
  font-weight: 800;
  border-radius: 999px;
  padding: 0.12rem 0.7rem;
}
.hubm .bulle2 {
  display: none;
}
.hubm .reu svg path {
  fill: url(#hm-fd);
  stroke: var(--color-paper);
  stroke-width: 2;
  stroke-linejoin: round;
}
.hubm .tip {
  display: none;
}
.hubm .leg {
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(247, 243, 234, 0.16);
  border-radius: 28px;
  padding: 1.25rem;
}
.hubm .leg h3 {
  font-size: 1.25rem;
  color: var(--ivory);
}
.hubm .leg ul {
  list-style: none;
  margin: 1rem 0 0;
  padding: 0;
  display: grid;
  gap: 10px;
}
.hubm .leg li {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  background: rgba(247, 243, 234, 0.08);
  border-radius: 20px;
  padding: 0.55rem 0.9rem 0.55rem 0.7rem;
  min-height: 56px;
}
.hubm .leg .mk {
  width: 34px;
  height: 34px;
  color: var(--rc);
}
.hubm .leg .lb {
  flex: 1;
  font-weight: 700;
  font-size: 1.0625rem;
  line-height: 1.2;
}
.hubm .leg .nb2 {
  font-weight: 800;
  font-size: 1.75rem;
  letter-spacing: -0.04em;
  color: var(--safran);
}
.hubm .leg .r-spec {
  --rc: var(--r-spec);
}
.hubm .leg .r-dev {
  --rc: var(--r-dev);
}
.hubm .leg .r-rel {
  --rc: var(--r-rel);
}
.hubm .leg .r-part {
  --rc: var(--r-part);
}
.hubm .regle {
  margin-top: 1rem;
  font-size: 0.9375rem;
  line-height: 1.5;
  color: var(--color-hm-ivoire-doux);
  max-width: 44ch;
}
.hubm .cluster-note {
  margin-top: 0.6rem;
  font-size: 0.9375rem;
  color: var(--color-hm-ivoire-doux);
}
.hubm .fiche-demo {
  display: none;
}
@media (max-width: 599px) {
  .hubm .carte {
    border-radius: 28px;
  }
  .hubm .dot .mk {
    width: 22px;
    height: 22px;
  }
  .hubm .pt.g .fiche,
  .hubm .pt.d .fiche {
    position: fixed;
    left: 8px;
    right: 8px;
    top: auto;
    bottom: 8px;
    margin: 0;
    width: auto;
    translate: none;
  }
  .hubm .pt.h .fiche,
  .hubm .pt.b .fiche {
    translate: none;
  }
  .hubm .fiche::before {
    display: none;
  }
  .hubm .pt.actif .fiche {
    opacity: 0;
    visibility: hidden;
  }
  .hubm .pt.actif:hover .fiche,
  .hubm .pt.actif:focus-within .fiche {
    opacity: 1;
    visibility: visible;
  }
  .hubm .fiche-demo {
    display: block;
    position: relative;
    margin-top: 1.75rem;
  }
  .hubm .fiche-demo .fiche {
    position: relative;
    width: auto;
    opacity: 1;
    visibility: visible;
    translate: none;
    margin: 0;
    right: auto;
    left: auto;
  }
  .hubm .cluster,
  .hubm .pt.ly,
  .hubm .lyl {
    display: none;
  }
  .hubm .bulle2 {
    display: grid;
    position: absolute;
    left: 63.89%;
    top: 53.3%;
    width: 44px;
    height: 44px;
    translate: -50% -50%;
    place-items: center;
    border-radius: 50%;
    background: var(--ink);
    color: var(--color-paper);
    font-weight: 800;
    font-size: 1.1rem;
    border: 3px solid var(--ivory);
    text-decoration: none;
    box-shadow:
      0 0 0 2px var(--ink),
      0 6px 12px -4px rgba(0, 0, 0, 0.6);
  }
  .hubm .tip {
    display: block;
    margin-top: 0.9rem;
    font-size: 0.9375rem;
    color: var(--color-hm-ivoire-doux);
  }
}
.hubm .liste {
  padding-block: clamp(3rem, 5vw, 5rem) var(--sec2);
}
.hubm .liste h3 {
  font-size: clamp(1.5rem, 1.1rem + 1.6vw, 2.25rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  color: var(--ivory);
}
.hubm .liste > .w > p {
  margin-top: 0.5rem;
  max-width: 56ch;
  color: var(--color-hm-ivoire-doux);
}
.hubm .rc {
  background: var(--color-hm-carte-region);
  border-radius: 24px;
  padding: 1.1rem 1.25rem 1rem;
  border: 1px solid rgba(247, 243, 234, 0.1);
}
.hubm .rc h4 {
  font-size: 1.0625rem;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: var(--safran);
  line-height: 1.25;
}
.hubm .rc ul {
  list-style: none;
  margin: 0.4rem 0 0;
  padding: 0;
}
.hubm .rc li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.1rem 0.5rem;
  scroll-margin-top: 1.5rem;
  border-radius: 16px;
  padding: 0.05rem 0.4rem;
  margin-inline: -0.4rem;
}
.hubm .rc li:target {
  background: rgba(255, 176, 0, 0.18);
}
.hubm .rc .v {
  font-weight: 700;
  color: var(--ivory);
}
.hubm .rc a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 0.35rem;
  color: var(--color-hm-corail-clair);
  font-weight: 700;
  text-underline-offset: 4px;
}
.hubm .rc a:hover {
  color: var(--color-paper);
}
.hubm .pers {
  padding-block: var(--sec2) clamp(3rem, 5vw, 5rem);
  background: var(--bg);
}
.hubm .pers > .w > h2 {
  max-width: 16ch;
}
.hubm .pers > .w > p {
  margin-top: 1rem;
  max-width: 56ch;
  font-size: clamp(1.0625rem, 1rem + 0.35vw, 1.25rem);
}
.hubm .role-t {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin-top: clamp(2rem, 4vw, 3.25rem);
  font-size: clamp(1.5rem, 1.1rem + 1.6vw, 2.25rem);
  font-weight: 800;
  letter-spacing: -0.03em;
}
.hubm .role-t .mk {
  width: 40px;
  height: 40px;
}
.hubm .role-t small {
  font-size: 1rem;
  font-weight: 700;
  color: var(--fg2);
  letter-spacing: 0;
  background: var(--sand);
  border-radius: 999px;
  padding: 0.1rem 0.7rem;
}
.hubm .pgrid {
  list-style: none;
  margin: 1.25rem 0 0;
  padding: 0;
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}
@media (min-width: 600px) {
  .hubm .pgrid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 900px) {
  .hubm .pgrid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (min-width: 1200px) {
  .hubm .pgrid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.hubm .pc {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.45rem;
  border-radius: 32px;
  padding: 1.25rem 1.25rem 1.1rem;
  isolation: isolate;
  overflow: hidden;
  height: 100%;
}
.hubm .pc.f {
  --acc: var(--fr);
  --vif: var(--fr-vif);
  background: var(--fr-doux);
  box-shadow: inset 0 0 0 2px rgba(176, 23, 74, 0.22);
}
.hubm .pc.m {
  --acc: var(--ma);
  --vif: var(--ma-vif);
  background: var(--ma-doux);
  box-shadow: inset 0 0 0 2px rgba(179, 66, 0, 0.22);
}
.hubm .pc::before {
  content: "";
  position: absolute;
  z-index: -1;
  right: -22%;
  top: -8%;
  width: 78%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--vif);
  opacity: 0.28;
}
.hubm .pc .ar {
  width: 72%;
  align-self: center;
  margin-bottom: 0.6rem;
  box-shadow: 0 22px 30px -20px rgba(60, 10, 10, 0.6);
  border: 4px solid var(--color-paper);
}
.hubm .pc .etq {
  position: absolute;
  top: 1rem;
  left: 1rem;
  background: var(--acc);
  color: var(--color-paper);
  font-size: 0.8125rem;
  font-weight: 800;
  border-radius: 999px;
  padding: 0.1rem 0.65rem;
}
.hubm .pc .pn {
  font-size: clamp(2rem, 1.6rem + 1.2vw, 2.6rem);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1;
}
.hubm .pc .ville {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-weight: 600;
  color: var(--fg);
}
.hubm .pc .ville svg {
  width: 18px;
  height: 18px;
  color: var(--acc);
}
.hubm .pc .phr {
  font-size: 1.0625rem;
  line-height: 1.4;
  max-width: 30ch;
}
.hubm .pc .voir {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 44px;
  margin-top: auto;
  padding-top: 0.3rem;
  font-weight: 800;
  color: var(--acc);
  text-decoration: underline;
  text-decoration-thickness: 3px;
  text-underline-offset: 5px;
}
.hubm .pc .voir::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
}
.hubm .pc .voir svg {
  width: 20px;
  height: 20px;
  transition: translate 0.2s;
}
.hubm .pc:hover .voir svg {
  translate: 5px 0;
}
.hubm .pc:has(.voir:focus-visible) {
  outline: 3px solid var(--mocha);
  outline-offset: 3px;
}
.hubm .pc .voir:focus-visible {
  outline: none;
}
@media (prefers-reduced-motion: no-preference) {
  .hubm .pc {
    transition:
      translate 0.25s ease,
      box-shadow 0.25s;
  }
  .hubm .pc:hover {
    translate: 0 -8px;
  }
}
.hubm .dir {
  overflow-x: clip;
  background: var(--terra);
  color: var(--color-paper);
  margin-top: clamp(5rem, 9vw, 8rem);
  position: relative;
  padding-bottom: var(--sec2);
}
.hubm .dirg {
  display: grid;
  gap: 2rem;
}
.hubm .dir-vis {
  position: relative;
  margin-top: -4.5rem;
  width: min(84%, 360px);
  justify-self: center;
}
.hubm .dir-vis .sun {
  position: absolute;
  z-index: 0;
  right: -34%;
  top: 12%;
  width: 88%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle at 38% 36%,
    var(--color-pep-jaune-clair) 0%,
    var(--color-pep-safran) 24%,
    var(--color-pep-braise) 62%,
    rgba(255, 90, 31, 0) 74%
  );
}
.hubm .dir-vis .portrait {
  position: relative;
  z-index: 1;
  border-radius: 999px 999px 36px 36px;
  overflow: hidden;
  border: 6px solid var(--ivory);
  box-shadow: 0 36px 50px -26px rgba(30, 6, 0, 0.8);
  aspect-ratio: 4/5;
  background: var(--sand);
}
.hubm .dir-vis img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 20%;
}
.hubm .dir-vis .stk2 {
  position: absolute;
  z-index: 2;
  left: -8%;
  bottom: 6%;
  background: var(--ink);
  color: var(--ivory);
  font-weight: 800;
  font-size: 0.9375rem;
  rotate: -8deg;
  border-radius: 999px;
  padding: 0.5rem 1.1rem;
  box-shadow: 0 12px 18px -10px rgba(0, 0, 0, 0.6);
  border: 2px solid var(--safran);
}
.hubm .dir-txt {
  min-width: 0;
  padding-top: 0.5rem;
}
.hubm .dir h2 {
  color: var(--color-paper);
}
.hubm .dir .accent {
  color: var(--color-pep-jaune-clair);
}
.hubm .dir .nom {
  margin-top: 1.25rem;
  font-size: clamp(2rem, 1.4rem + 2.4vw, 3.25rem);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1;
}
.hubm .dir .fonc {
  margin-top: 0.35rem;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--color-hm-peche-claire);
}
.hubm .dir .l1 {
  margin-top: 1.25rem;
  font-size: clamp(1.25rem, 1.05rem + 0.9vw, 1.75rem);
  line-height: 1.3;
  font-weight: 700;
  letter-spacing: -0.02em;
  max-width: 32ch;
}
.hubm .dir .l2 {
  margin-top: 0.85rem;
  font-size: clamp(1.0625rem, 1rem + 0.3vw, 1.25rem);
  line-height: 1.5;
  max-width: 52ch;
}
.hubm .dir .btns {
  margin-top: 1.75rem;
}
.hubm .dir .btn svg.ico {
  width: 22px;
  height: 22px;
}
.hubm .dir .btn-p {
  background: var(--ivory);
  color: var(--terra-d);
}
.hubm .dir .btn-p:hover {
  background: var(--color-paper);
}
.hubm .dir .btn-s {
  border-color: var(--color-paper);
  color: var(--color-paper);
}
.hubm .dir .btn-s:hover {
  background: var(--color-paper);
  color: var(--terra-d);
}
@media (min-width: 900px) {
  .hubm .dirg {
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    gap: clamp(2rem, 5vw, 5rem);
    align-items: start;
  }
  .hubm .dir-vis {
    width: 100%;
    max-width: 440px;
    margin-top: -6rem;
    justify-self: start;
  }
  .hubm .dir {
    padding-top: clamp(2rem, 3vw, 3rem);
  }
}
.hubm .fait {
  padding-block: var(--sec2) 0;
  background: var(--bg);
}
.hubm .fait > .w > h2 {
  max-width: 14ch;
}
.hubm .tg {
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}
@media (min-width: 900px) {
  .hubm .tg {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  }
  .hubm .tg .tv {
    grid-row: span 3;
  }
}
.hubm .tv {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  border-radius: 36px;
  color: var(--color-paper);
  background: linear-gradient(
    135deg,
    var(--color-terracotta-deep) 0%,
    var(--color-terracotta) 52%,
    var(--color-hm-braise-vive) 100%
  );
  padding: clamp(1.5rem, 1rem + 2.5vw, 3rem);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
  min-height: 340px;
}
.hubm .tv .sun {
  position: absolute;
  z-index: -1;
  right: -18%;
  bottom: -24%;
  width: 70%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle at 40% 38%,
    var(--color-pep-jaune-clair) 0%,
    var(--color-pep-safran) 26%,
    var(--color-pep-braise) 60%,
    rgba(255, 90, 31, 0) 74%
  );
  opacity: 0.95;
}
.hubm .tv .ico-b {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: var(--ivory);
  color: var(--terra-d);
  display: grid;
  place-items: center;
}
.hubm .tv .ico-b .ico {
  width: 42px;
  height: 42px;
}
.hubm .tv .vd {
  background: var(--safran);
  color: var(--ink);
  font-weight: 800;
  font-size: 0.9375rem;
  border-radius: 999px;
  padding: 0.2rem 0.85rem;
  rotate: -3deg;
}
.hubm .tv h3 {
  font-size: clamp(2.4rem, 1.5rem + 4vw, 4.75rem);
  font-weight: 800;
  letter-spacing: -0.05em;
  line-height: 0.95;
}
.hubm .tv p {
  font-size: clamp(1.15rem, 1rem + 0.7vw, 1.5rem);
  line-height: 1.35;
  max-width: 26ch;
  font-weight: 600;
}
.hubm .tv .btn {
  margin-top: auto;
  background: var(--ivory);
  color: var(--terra-d);
}
.hubm .tv .btn:hover {
  background: var(--color-paper);
}
.hubm .tl {
  position: relative;
  border-radius: 32px;
  padding: 1.25rem 1.4rem;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.25rem 1rem;
  align-items: start;
  isolation: isolate;
}
.hubm .tl .ib {
  grid-row: span 3;
  width: 60px;
  height: 60px;
  border-radius: 20px;
  display: grid;
  place-items: center;
  background: var(--tc);
  color: var(--color-paper);
}
.hubm .tl .ib .ico {
  width: 32px;
  height: 32px;
}
.hubm .tl h3 {
  font-size: 1.625rem;
  letter-spacing: -0.03em;
}
.hubm .tl p {
  font-size: 1.0625rem;
  line-height: 1.4;
  max-width: 34ch;
}
.hubm .tl a {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 44px;
  font-weight: 800;
  color: var(--tt);
  text-decoration: underline;
  text-decoration-thickness: 3px;
  text-underline-offset: 5px;
}
.hubm .tl a svg {
  width: 20px;
  height: 20px;
}
.hubm .tl a::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
}
.hubm .tl:has(a:focus-visible) {
  outline: 3px solid var(--mocha);
  outline-offset: 3px;
}
.hubm .tl a:focus-visible {
  outline: none;
}
.hubm .tl-1 {
  background: var(--peach);
  --tc: var(--terra);
  --tt: var(--terra-d);
}
.hubm .tl-2 {
  background: var(--ma-doux);
  --tc: var(--r-dev);
  --tt: var(--color-hm-vert-lien);
}
.hubm .tl-3 {
  background: var(--fr-doux);
  --tc: var(--fr);
  --tt: var(--fr);
}
@media (prefers-reduced-motion: no-preference) {
  .hubm .tl,
  .hubm .tv {
    transition: translate 0.25s;
  }
  .hubm .tl:hover,
  .hubm .tv:hover {
    translate: 0 -5px;
  }
}
.hubm .meth {
  margin-top: var(--sec2);
  background: var(--mocha);
  color: var(--ivory);
  padding-block: clamp(2.5rem, 5vw, 5rem);
  overflow: clip;
}
.hubm .meth p {
  margin: 0;
  font-weight: 800;
  letter-spacing: -0.055em;
  line-height: 0.95;
  font-size: clamp(2.9rem, 1rem + 10vw, 9rem);
  display: flex;
  flex-direction: column;
  gap: 0.05em;
}
.hubm .meth .mt {
  display: inline-block;
  width: fit-content;
}
.hubm .meth .m1 {
  color: var(--ivory);
}
.hubm .meth .m2 {
  color: var(--safran);
  margin-left: 0.4em;
}
.hubm .meth .m3 {
  color: var(--coral);
  margin-left: 0.8em;
}
@media (min-width: 1000px) {
  .hubm .meth p {
    flex-direction: row;
    flex-wrap: wrap;
    gap: 0 0.35em;
    align-items: baseline;
  }
  .hubm .meth .m2,
  .hubm .meth .m3 {
    margin-left: 0;
  }
}
.hubm .meth .sou {
  --sou-h: 0.12em;
  padding-bottom: 0.1em;
}
.hubm .rej-sec {
  padding-block: var(--sec2);
  overflow: clip;
  background: var(--bg);
}
.hubm .rej {
  position: relative;
  rotate: -2deg;
  background: var(--safran);
  color: var(--ink);
  border-radius: 40px;
  padding: clamp(1.5rem, 1rem + 3vw, 4rem);
  box-shadow: 0 30px 50px -30px rgba(120, 60, 0, 0.55);
  display: grid;
  gap: 1.25rem;
  max-width: 1180px;
  margin-inline: auto;
}
.hubm .rej h2 {
  font-size: clamp(2.2rem, 1.3rem + 4.5vw, 5rem);
}
.hubm .rej .accent {
  color: var(--terra-d);
}
.hubm .rej p {
  font-size: clamp(1.15rem, 1rem + 0.6vw, 1.5rem);
  line-height: 1.4;
  font-weight: 600;
  max-width: 46ch;
}
.hubm .rej .btn {
  background: var(--ink);
  color: var(--color-paper);
  width: fit-content;
}
.hubm .rej .btn:hover {
  background: var(--terra-d);
}
.hubm .rej .stk3 {
  position: absolute;
  right: clamp(-0.5rem, -1vw, 0rem);
  top: -2.2rem;
  width: clamp(104px, 18vw, 150px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--fr);
  color: var(--color-paper);
  display: grid;
  place-items: center;
  text-align: center;
  font-weight: 800;
  font-size: clamp(0.8125rem, 1.2vw, 1rem);
  line-height: 1.15;
  rotate: 12deg;
  padding: 0.6rem;
  border: 3px solid var(--ivory);
  box-shadow: 0 14px 22px -12px rgba(60, 0, 20, 0.6);
}
@media (max-width: 599px) {
  .hubm .rej {
    rotate: -1.5deg;
  }
  .hubm .rej .stk3 {
    top: -2.6rem;
    right: 0.4rem;
  }
  .hubm .rej .btn {
    width: 100%;
  }
}
.hubm .faq-sec {
  padding-block: 0 var(--sec2);
  background: var(--bg);
}
.hubm .faqg {
  display: grid;
  gap: 1.5rem;
}
@media (min-width: 1000px) {
  .hubm .faqg {
    grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
    gap: var(--gap);
  }
  .hubm .faq-h {
    position: sticky;
    top: 2rem;
    align-self: start;
  }
}
.hubm .faq-h h2 {
  font-size: clamp(2.2rem, 1.3rem + 3.6vw, 4.25rem);
}
.hubm .faq {
  display: grid;
  gap: 12px;
}
.hubm .faq details {
  background: var(--color-paper);
  border-radius: 26px;
  padding: 0 clamp(1.1rem, 1rem + 1vw, 1.75rem);
  box-shadow:
    0 1px 2px rgba(42, 37, 32, 0.06),
    0 12px 24px -18px rgba(42, 37, 32, 0.35);
}
.hubm .faq details[open] {
  background: var(--peach);
}
.hubm .faq summary {
  list-style: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 60px;
  padding: 1rem 0;
  font-weight: 800;
  font-size: clamp(1.0625rem, 1rem + 0.4vw, 1.3rem);
  letter-spacing: -0.015em;
  line-height: 1.25;
}
.hubm .faq summary::-webkit-details-marker {
  display: none;
}
.hubm .faq summary::after {
  content: "";
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--terra)
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='M12 6v12M6 12h12'/%3E%3C/svg%3E")
    center/20px no-repeat;
  transition: rotate 0.25s;
}
.hubm .faq details[open] summary::after {
  rotate: 45deg;
}
.hubm .faq details p {
  padding: 0 0 1.25rem;
  max-width: 62ch;
  font-size: 1.0625rem;
  line-height: 1.5;
}
.hubm .faq details p a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 700;
}
.hubm .transp {
  background: var(--bg);
  padding-block: 0 2.5rem;
}
.hubm .transp p {
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--fg2);
  max-width: 80ch;
  background: var(--sand);
  border-radius: 20px;
  padding: 0.9rem 1.2rem;
}
@media (prefers-reduced-motion: reduce) {
  .hubm *,
  .hubm *::before,
  .hubm *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
.hubm .hero h1 .sou {
  --sou-h: 0.2em;
  padding-bottom: 0.1em;
}
.hubm .rl.c-spec .mk,
.hubm .rl.c-dev .mk,
.hubm .rl.c-rel .mk,
.hubm .rl.c-part .mk {
  color: inherit;
}
.hubm .rl.c-spec {
  color: var(--r-spec);
}
.hubm .rl.c-dev {
  color: var(--r-dev);
}
.hubm .rl.c-rel {
  color: var(--r-rel);
}
.hubm .rl.c-part {
  color: var(--r-part);
}
.hubm .rl > span {
  color: var(--fg) !important;
}
.hubm .pc .ar {
  margin-top: 1.6rem;
}
.hubm .fiche .rl {
  margin-top: 0.75rem;
}
.hubm .cg {
  display: grid;
  gap: 1.5rem;
  align-items: start;
}
.hubm .carte {
  width: 100%;
}
.hubm .reu {
  width: max(23%, 100px);
}
.hubm .rc .n {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
}
.hubm .pas {
  margin-top: 1rem;
  border-radius: 28px;
  padding: 1.25rem;
  background: linear-gradient(150deg, var(--color-terracotta), var(--color-hm-braise-vive));
  color: var(--color-paper);
  position: relative;
  overflow: hidden;
  isolation: isolate;
}
.hubm .pas::after {
  content: "";
  position: absolute;
  z-index: -1;
  right: -30px;
  top: -30px;
  width: 120px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    var(--color-pep-jaune-clair),
    var(--color-pep-safran) 40%,
    rgba(255, 90, 31, 0) 70%
  );
}
.hubm .pas p {
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.01em;
}
.hubm .pas .btn {
  margin-top: 0.9rem;
  background: var(--ivory);
  color: var(--terra-d);
  width: 100%;
}
@media (min-width: 1280px) {
  .hubm .cg {
    grid-template-columns: minmax(0, 900px) minmax(260px, 1fr);
    gap: clamp(1.5rem, 3vw, 3rem);
  }
}
.hubm .fiche {
  width: 270px;
}
.hubm .tv .sun {
  right: -24%;
  bottom: -34%;
  width: 58%;
}
@media (min-width: 1000px) {
  .hubm .meth p {
    font-size: min(6vw, 7.5rem);
  }
}
.hubm .fiche::before {
  display: none !important;
}
.hubm h1,
.hubm h2,
.hubm h3,
.hubm h4,
.hubm .btn,
.hubm .sous,
.hubm .reponse,
.hubm summary,
.hubm .pas p,
.hubm .stk3,
.hubm .tv p,
.hubm .tl p {
  text-wrap: balance;
}
.hubm {
  --sz: 24px;
}
@media (min-width: 768px) {
  .hubm {
    --sz: 32px;
  }
}
@media (min-width: 1600px) {
  .hubm {
    --cw: 1520px;
  }
  .hubm .w {
    max-width: calc(1520px + 2 * var(--gut));
  }
}
.hubm .sou {
  --sou-h: 0.22em;
  padding-bottom: 0.3em;
}
.hubm .hero h1 .sou {
  --sou-h: 0.2em;
  padding-bottom: 0.32em;
}
.hubm .hero h1 .l:first-child {
  margin-bottom: 0.06em;
}
.hubm .achat {
  list-style: none;
  margin: 1.5rem 0 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.hubm .achat a {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 48px;
  padding: 0 1.1rem 0 0.85rem;
  border-radius: 999px;
  background: var(--peach);
  color: var(--terra-d);
  font-weight: 800;
  font-size: 1rem;
  text-decoration: none;
  transition:
    background-color 0.2s,
    color 0.2s;
}
.hubm .achat a:hover {
  background: var(--terra);
  color: var(--color-paper);
}
.hubm .achat .ico {
  width: 22px;
  height: 22px;
}
@media (min-width: 768px) {
  .hubm .hero .btns {
    flex-wrap: nowrap;
  }
  .hubm .hero .btns .btn {
    flex: 1 1 auto;
    padding-inline: 1.25rem;
  }
}
.hubm .flt {
  border: 0;
  margin: 0 0 1.25rem;
  padding: 0;
  min-width: 0;
  position: relative;
}
.hubm .flt legend {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
.hubm .flt-in {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  margin-inline: calc(-1 * var(--gut));
  padding: 4px var(--gut) 8px;
  scrollbar-width: none;
}
.hubm .flt-in::-webkit-scrollbar {
  display: none;
}
.hubm .flt::after {
  content: "";
  position: absolute;
  right: calc(-1 * var(--gut));
  top: 0;
  bottom: 8px;
  width: 56px;
  background: linear-gradient(90deg, transparent, var(--ink));
  pointer-events: none;
}
@media (min-width: 600px) {
  .hubm .flt-in {
    flex-wrap: wrap;
    overflow: visible;
    margin-inline: 0;
    padding-inline: 0;
  }
  .hubm .flt::after {
    display: none;
  }
}
.hubm .flt input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  margin: 0;
}
.hubm .flt label {
  flex: none;
  scroll-snap-align: start;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 48px;
  padding: 0.4rem 1.05rem;
  border-radius: 999px;
  border: 2px solid rgba(247, 243, 234, 0.4);
  color: var(--ivory);
  font-weight: 700;
  font-size: 1rem;
  cursor: pointer;
  transition:
    background-color 0.2s,
    color 0.2s;
}
.hubm .flt label .mk {
  width: 22px;
  height: 22px;
  color: var(--rc, var(--color-paper));
}
.hubm .flt label:hover {
  border-color: var(--ivory);
}
.hubm .flt input:focus-visible + label {
  outline: 3px solid var(--safran);
  outline-offset: 3px;
}
.hubm .flt .r-spec {
  --rc: var(--r-spec);
}
.hubm .flt .r-dev {
  --rc: var(--r-dev);
}
.hubm .flt .r-rel {
  --rc: var(--r-rel);
}
.hubm .flt .r-part {
  --rc: var(--r-part);
}
.hubm .flt input:checked + label {
  border-color: var(--ivory);
  color: var(--color-paper);
}
.hubm .flt input:checked + label .mk {
  color: var(--ivory);
}
.hubm .flt input[data-f="tous"]:checked + label {
  background: var(--ivory);
  color: var(--ink);
}
.hubm .flt input[data-f="spec"]:checked + label {
  background: var(--r-spec);
}
.hubm .flt input[data-f="dev"]:checked + label {
  background: var(--r-dev);
}
.hubm .flt input[data-f="rel"]:checked + label {
  background: var(--r-rel);
}
.hubm .flt input[data-f="part"]:checked + label {
  background: var(--r-part);
}
.hubm .cmap {
  position: relative;
  max-width: 900px;
  min-width: 0;
}
.hubm .carte {
  max-width: none;
}
@media (min-width: 1280px) {
  .hubm .cg {
    grid-template-columns: minmax(0, 2.2fr) minmax(18rem, 1fr);
  }
  .hubm .cmap {
    max-width: none;
  }
}
.hubm .dot .mk {
  width: var(--sz);
  height: var(--sz);
}
.hubm .dot {
  background: radial-gradient(
    circle,
    color-mix(in srgb, currentColor 40%, transparent) 0,
    transparent 66%
  );
}
.hubm .dot::before {
  inset: calc(22px - var(--sz) / 2);
  animation-duration: 4.8s;
}
.hubm .pt.actif .dot::after {
  inset: calc(22px - var(--sz) / 2 - 4px);
}
.hubm .pt {
  z-index: 1;
}
.hubm .vl {
  display: none;
}
@media (min-width: 600px) {
  .hubm .vl {
    display: block;
    position: absolute;
    left: calc(var(--sz) / 2 + 6px);
    top: -10px;
    white-space: nowrap;
    background: rgba(20, 16, 14, 0.88);
    color: var(--ivory);
    font-weight: 800;
    font-size: 0.8125rem;
    line-height: 1.1;
    padding: 3px 8px;
    border-radius: 999px;
    pointer-events: none;
  }
  .hubm .lyl {
    position: absolute;
    left: 63.89%;
    top: 53.3%;
    width: 0;
    height: 0;
    z-index: 1;
  }
  .hubm .lyl .vl {
    left: auto;
    right: 36px;
    top: -10px;
  }
}
.hubm .lyl {
  display: none;
}
@media (min-width: 600px) {
  .hubm .lyl {
    display: block;
  }
}
.hubm .cluster {
  position: absolute;
  z-index: 0;
  left: 63.89%;
  top: 53.3%;
  translate: -50% -50%;
  width: calc(var(--sz) + 16px);
  height: calc(5.41% + var(--sz) + 16px);
  border-radius: 999px;
  background: var(--ink);
  border: 2px solid var(--ivory);
  box-shadow: 0 10px 18px -6px rgba(0, 0, 0, 0.6);
  pointer-events: none;
}
.hubm .cluster b {
  position: absolute;
  right: -13px;
  top: -13px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--safran);
  color: var(--ink);
  font-size: 0.875rem;
  line-height: 1;
  display: grid;
  place-items: center;
  border: 2px solid var(--ivory);
}
.hubm .carte-sec:not(:has([data-f="tous"]:checked)) .cluster b {
  display: none;
}
.hubm .fiche {
  width: clamp(215px, 38vw, 250px);
  pointer-events: none;
}
.hubm .pt:hover .fiche,
.hubm .pt:focus-within .fiche,
.hubm .pt.actif .fiche {
  pointer-events: auto;
}
.hubm .carte:has(.pt:hover, .pt:focus-within) .pt.actif:not(:hover):not(:focus-within) .fiche {
  display: none;
}
.hubm .cw:has(.pt:hover, .pt:focus-within) .fiche-demo {
  display: none;
}
.hubm .carte-sec:has([data-f="spec"]:checked) .pt:not([data-role="spec"]),
.hubm .carte-sec:has([data-f="dev"]:checked) .pt:not([data-role="dev"]),
.hubm .carte-sec:has([data-f="rel"]:checked) .pt:not([data-role="rel"]),
.hubm .carte-sec:has([data-f="part"]:checked) .pt:not([data-role="part"]),
.hubm .carte-sec:has([data-f="spec"]:checked) .cluster,
.hubm .carte-sec:has([data-f="spec"]:checked) .lyl,
.hubm .carte-sec:has([data-f="part"]:checked) .cluster,
.hubm .carte-sec:has([data-f="part"]:checked) .lyl {
  opacity: 0.18;
}
.hubm .carte-sec:has([data-f="spec"]:checked) .pt:not([data-role="spec"]) .fiche,
.hubm .carte-sec:has([data-f="dev"]:checked) .pt:not([data-role="dev"]) .fiche,
.hubm .carte-sec:has([data-f="rel"]:checked) .pt:not([data-role="rel"]) .fiche,
.hubm .carte-sec:has([data-f="part"]:checked) .pt:not([data-role="part"]) .fiche,
.hubm .carte-sec:has([data-f="dev"]:checked) .fiche-demo,
.hubm .carte-sec:has([data-f="rel"]:checked) .fiche-demo,
.hubm .carte-sec:has([data-f="part"]:checked) .fiche-demo {
  display: none;
}
.hubm .carte-sec:has([data-f="spec"]:checked) .leg li:not(.r-spec),
.hubm .carte-sec:has([data-f="dev"]:checked) .leg li:not(.r-dev),
.hubm .carte-sec:has([data-f="rel"]:checked) .leg li:not(.r-rel),
.hubm .carte-sec:has([data-f="part"]:checked) .leg li:not(.r-part) {
  opacity: 0.25;
}
.hubm .leg li {
  transition: opacity 0.25s;
}
.hubm .reu {
  position: absolute;
  left: 2%;
  bottom: 2.5%;
  width: max(23%, 104px);
  aspect-ratio: 1.15;
  border-radius: 24px;
  border: 2px dashed rgba(247, 243, 234, 0.45);
  background: rgba(247, 243, 234, 0.07);
}
.hubm .reu svg {
  position: absolute;
  inset: 14% 14% 26%;
  width: 72%;
  height: 60%;
}
.hubm .reu .nom {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 6%;
  text-align: center;
  font-weight: 800;
  font-size: 0.8125rem;
}
.hubm .reu .pt {
  left: 58%;
  top: 42%;
}
@media (max-width: 599px) {
  .hubm .reu {
    position: relative;
    left: auto;
    bottom: auto;
    width: 100%;
    aspect-ratio: auto;
    height: 68px;
    margin-top: 10px;
    display: flex;
    align-items: center;
    gap: 0.8rem;
    padding: 0 1rem;
    border-radius: 20px;
  }
  .hubm .reu svg {
    position: static;
    inset: auto;
    width: 60px;
    height: 46px;
    flex: none;
  }
  .hubm .reu .nom {
    position: static;
    text-align: left;
    font-size: 0.9375rem;
    flex: 1;
  }
  .hubm .reu .pt {
    position: relative;
    left: auto;
    top: auto;
    margin-right: 22px;
    flex: none;
  }
  .hubm .pt .etat {
    display: none;
  }
}
.hubm .rg {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
@media (min-width: 1280px) {
  .hubm .rg {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px;
  }
}
.hubm .rs {
  margin: 0.35rem 0 0.2rem;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.875rem;
  color: var(--color-hm-ivoire-doux);
}
.hubm .rs .mk {
  width: 18px;
  height: 18px;
}
.hubm .rs .sh {
  display: inline-flex;
  gap: 3px;
}
.hubm .rc a {
  min-width: 44px;
  justify-content: center;
  padding-inline: 0.6rem;
}
@media (max-width: 599px) {
  .hubm .rc {
    padding: 0.8rem 0.75rem 0.6rem;
    border-radius: 20px;
  }
  .hubm .rc h4 {
    font-size: 0.9375rem;
  }
  .hubm .rc li {
    margin-inline: 0;
    padding-inline: 0;
    font-size: 0.9375rem;
  }
  .hubm .rc a {
    padding-inline: 0.45rem;
  }
  .hubm .liste h3 {
    font-size: 1.4rem;
  }
}
.hubm .pgrid {
  grid-template-columns: minmax(0, 1fr);
}
.hubm .pgrid > li {
  container-type: inline-size;
  min-width: 0;
}
@media (min-width: 600px) {
  .hubm .pgrid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .hubm .pgrid > li:last-child:nth-child(odd) {
    grid-column: 1/-1;
  }
}
@media (min-width: 1200px) {
  .hubm .pgrid {
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  }
  .hubm .pgrid > li:last-child:nth-child(odd) {
    grid-column: auto;
  }
}
.hubm .pc .ar {
  width: min(72%, 240px);
}
@media (max-width: 599px) {
  .hubm .pgrid {
    gap: 10px;
    margin-top: 0.9rem;
  }
  .hubm .pc {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr);
    column-gap: 0.9rem;
    row-gap: 0.1rem;
    align-items: start;
    align-content: start;
    padding: 0.85rem;
    border-radius: 26px;
  }
  .hubm .pc .etq {
    display: none;
  }
  .hubm .pc .ar {
    grid-row: 1 / span 6;
    width: 88px;
    margin: 0;
    border-width: 3px;
    border-radius: 999px 999px 18px 18px;
    align-self: center;
  }
  .hubm .pc > *:not(.ar):not(.etq) {
    grid-column: 2;
  }
  .hubm .pc .pn {
    font-size: 1.6rem;
  }
  .hubm .pc .phr {
    font-size: 0.9375rem;
    max-width: none;
    line-height: 1.35;
  }
  .hubm .pc .voir {
    margin-top: 0;
  }
  .hubm .role-t {
    margin-top: 1.5rem;
    font-size: 1.4rem;
  }
  .hubm .role-t .mk {
    width: 30px;
    height: 30px;
  }
}
@container (min-width:28rem) {
  .hubm .pc {
    display: grid;
    grid-template-columns: minmax(150px, 210px) minmax(0, 1fr);
    column-gap: 1.75rem;
    row-gap: 0.3rem;
    align-items: start;
    align-content: center;
    padding: 1.5rem;
  }
  .hubm .pc .ar {
    grid-row: 1 / span 6;
    width: 100%;
    margin: 0;
    align-self: center;
  }
  .hubm .pc > *:not(.ar):not(.etq) {
    grid-column: 2;
  }
  .hubm .pc .phr {
    max-width: 34ch;
  }
  .hubm .pc .voir {
    margin-top: 0.2rem;
  }
}
@media (min-width: 800px) {
  .hubm .pied-cols {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.hubm .carte-sec h2 {
  line-height: 1.12;
}
.hubm .fiche {
  width: clamp(200px, 38vw, 214px);
  padding: 12px 14px 6px;
}
.hubm .ph {
  width: 50px;
  height: 50px;
}
.hubm .fi-n {
  font-size: 1.25rem;
}
.hubm .fiche .rl {
  margin-top: 0.55rem;
}
.hubm .fiche .ligne {
  margin-top: 0.45rem;
  font-size: 0.875rem;
  line-height: 1.35;
}
.hubm .fiche .voir {
  margin-top: 0.1rem;
  font-size: 0.875rem;
}
.hubm .pt.actif .fiche {
  translate: 0 -3%;
}
.hubm .vl.vl-l {
  left: auto;
  right: calc(var(--sz) / 2 + 6px);
}
@media (max-width: 599px) {
  .hubm .fiche {
    width: auto;
  }
  .hubm .pt.actif .fiche {
    translate: none;
  }
}
.hubm .carte-sec h2 {
  line-height: 1.18;
}
.hubm .carte-sec .sou {
  padding-bottom: 0.42em;
}
.hubm .flt-in {
  scroll-padding-inline: var(--gut);
}
.hubm .carte-sec h2 {
  line-height: 1.15;
}
.hubm .carte-sec .sou {
  padding-bottom: 0.1em;
  --sou-h: 0.16em;
}
@media (max-width: 599px) {
  .hubm {
    --sec2: 2.25rem;
  }
  .hubm .leg {
    padding: 1rem;
  }
  .hubm .leg ul {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin-top: 0.75rem;
  }
  .hubm .leg li {
    min-height: 48px;
    padding: 0.4rem 0.6rem;
    gap: 0.5rem;
  }
  .hubm .leg .mk {
    width: 26px;
    height: 26px;
  }
  .hubm .leg .lb {
    font-size: 0.875rem;
    line-height: 1.15;
  }
  .hubm .leg .nb2 {
    font-size: 1.4rem;
  }
  .hubm .regle,
  .hubm .cluster-note {
    font-size: 0.875rem;
  }
  .hubm .pas {
    padding: 1rem;
  }
  .hubm .pas p {
    font-size: 1rem;
  }
  .hubm .pc .voir svg {
    display: none;
  }
  .hubm .pc .voir {
    font-size: 0.9375rem;
    text-decoration-thickness: 2px;
  }
  .hubm .pc .pn {
    font-size: 1.45rem;
    grid-row: 1;
  }
  .hubm .pc .ville {
    grid-row: 1;
    justify-self: end;
    align-self: end;
    font-size: 0.875rem;
  }
  .hubm .pc .ville svg {
    width: 15px;
    height: 15px;
  }
  .hubm .pc .rn {
    display: none;
  }
  .hubm .pc .rl {
    font-size: 0.875rem;
    margin-top: 0.1rem;
  }
  .hubm .pc {
    row-gap: 0.1rem;
    padding: 0.75rem;
  }
  .hubm .pc .phr {
    font-size: 0.875rem;
  }
  .hubm .pers > .w > p {
    font-size: 1rem;
  }
  .hubm .hvis {
    padding: 0.75rem 0.5rem 1rem;
  }
  .hubm .mosa {
    max-width: 300px;
  }
  .hubm .tv {
    min-height: 0;
    padding: 1.25rem;
    gap: 0.6rem;
  }
  .hubm .tv .ico-b {
    width: 56px;
    height: 56px;
  }
  .hubm .tv .ico-b .ico {
    width: 30px;
    height: 30px;
  }
  .hubm .tv h3 {
    font-size: 2.4rem;
  }
  .hubm .tl {
    padding: 1rem;
  }
  .hubm .dir-vis {
    width: min(62%, 260px);
    margin-top: -3rem;
  }
  .hubm .meth {
    padding-block: 1.75rem;
  }
  .hubm .pied-cols {
    gap: 0.5rem 1rem;
    padding-block: 1rem;
  }
  .hubm .pied-cols ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
  }
  .hubm .pied-cols nav:first-child {
    grid-column: 1/-1;
  }
  .hubm .pied-top {
    padding-bottom: 1.25rem;
  }
  .hubm .transp {
    padding-bottom: 1.25rem;
  }
  .hubm .faq summary {
    min-height: 56px;
    padding: 0.7rem 0;
  }
  .hubm .ch {
    margin-bottom: 1rem;
  }
  .hubm .tip {
    margin-top: 0.6rem;
  }
}
.hubm .hero h1 .sou {
  padding-bottom: 0.3em;
  --sou-h: 0.16em;
}
.hubm .hero h1 .l:first-child {
  margin-bottom: 0.34em;
}
@media (max-width: 599px) {
  .hubm .pas,
  .hubm .cluster-note {
    display: none;
  }
  .hubm .hero .reponse {
    font-size: 1rem;
    margin-top: 0.9rem;
  }
  .hubm .hero .btns {
    margin-top: 1.1rem;
  }
  .hubm .achat {
    margin-top: 1rem;
  }
  .hubm .mosa {
    max-width: 270px;
  }
  .hubm .hg {
    gap: 1.25rem;
  }
  .hubm .pied-marque p {
    display: none;
  }
  .hubm .rc li {
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
  }
  .hubm .rc li > span[aria-hidden] {
    display: none;
  }
  .hubm .rc .v {
    font-size: 0.8125rem;
    color: var(--color-hm-sable-clair);
    line-height: 1.1;
    margin-top: 0.35rem;
  }
  .hubm .rc ul {
    margin-top: 0.1rem;
  }
  .hubm .rc a {
    margin-top: -6px;
  }
  .hubm .tl p {
    font-size: 1rem;
  }
  .hubm .rej-sec {
    padding-block: 1.75rem;
  }
  .hubm .dir-txt .l1 {
    font-size: 1.2rem;
  }
}
@container (min-width:28rem) {
  .hubm .pc .etq {
    left: auto;
    right: 1rem;
    top: 1rem;
  }
}
.hubm .nb {
  white-space: nowrap;
}
.hubm .sous {
  max-width: 30ch;
  font-size: clamp(1.2rem, 1rem + 1vw, 1.7rem);
  line-height: 1.2;
}
.hubm .hero h1 .sou {
  padding-bottom: 0.12em;
  --sou-h: 0.15em;
}
.hubm .hero h1 .l:first-child {
  margin-bottom: 0.14em;
}
@media (max-width: 399px) {
  .hubm .achat-top {
    display: flex;
    margin: 1rem 0 0;
  }
  .hubm .achat-bas {
    display: none;
  }
}
.hubm .pgrid {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}
@media (min-width: 600px) {
  .hubm .pgrid {
    grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
  }
}
.hubm .pgrid > .role-t {
  grid-column: 1/-1;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
}
.hubm .pgrid > .role-t:first-child {
  margin-top: 1.25rem;
}
.hubm .pc .etq {
  position: static;
  background: var(--acc);
  color: var(--color-paper);
  font-size: 0.8125rem;
  font-weight: 800;
  border-radius: 999px;
  padding: 0.12rem 0.65rem;
  white-space: nowrap;
}
.hubm .pc .meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}
.hubm .pc .voir {
  white-space: nowrap;
}
.hubm .pc .voir svg {
  display: inline-block;
}
.hubm .pc-call {
  display: none;
}
@media (min-width: 600px) {
  .hubm .pc-call {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 1rem;
    grid-column: span 2;
    border-radius: 32px;
    padding: 1.75rem;
    background: linear-gradient(
      135deg,
      var(--color-terracotta-deep),
      var(--color-terracotta) 55%,
      var(--color-hm-braise-vive)
    );
    color: var(--color-paper);
    position: relative;
    overflow: hidden;
    isolation: isolate;
  }
  .hubm .pc-call::after {
    content: "";
    position: absolute;
    z-index: -1;
    right: -40px;
    bottom: -60px;
    width: 200px;
    aspect-ratio: 1;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      var(--color-pep-jaune-clair),
      var(--color-pep-safran) 35%,
      rgba(255, 90, 31, 0) 70%
    );
  }
  .hubm .pc-call .ct {
    font-size: clamp(1.6rem, 1.2rem + 1.4vw, 2.4rem);
    font-weight: 800;
    letter-spacing: -0.035em;
    line-height: 1.05;
    max-width: 16ch;
  }
  .hubm .pc-call .btn {
    background: var(--ivory);
    color: var(--terra-d);
    width: fit-content;
  }
}
@media (max-width: 599px) {
  .hubm .pc .meta .etq {
    display: none;
  }
  .hubm .pc .meta {
    display: block;
  }
}
.hubm .vl {
  display: block;
  position: absolute;
  left: calc(var(--sz) / 2 + 3px);
  top: -8px;
  white-space: nowrap;
  background: rgba(20, 16, 14, 0.88);
  color: var(--ivory);
  font-weight: 800;
  font-size: 0.6875rem;
  line-height: 1.1;
  padding: 1px 5px;
  border-radius: 999px;
  pointer-events: none;
}
.hubm .lyl {
  display: block;
  position: absolute;
  left: 63.89%;
  top: 53.3%;
  width: 0;
  height: 0;
  z-index: 1;
}
.hubm .lyl .vl {
  left: auto;
  right: 28px;
  top: -8px;
}
.hubm .vl.vl-l {
  left: auto;
  right: calc(var(--sz) / 2 + 3px);
}
.hubm .vl.vl-b {
  left: -8px;
  top: calc(var(--sz) / 2 + 1px);
}
.hubm .vl.vl-t {
  left: -8px;
  top: auto;
  bottom: calc(var(--sz) / 2 + 3px);
}
@media (min-width: 600px) {
  .hubm .vl {
    left: calc(var(--sz) / 2 + 6px);
    top: -10px;
    font-size: 0.8125rem;
    padding: 3px 8px;
  }
  .hubm .lyl .vl {
    right: calc(var(--sz) / 2 + 14px);
    top: -10px;
  }
  .hubm .vl.vl-l {
    left: auto;
    right: calc(var(--sz) / 2 + 6px);
  }
  .hubm .vl.vl-b {
    left: -8px;
    top: calc(var(--sz) / 2 + 2px);
  }
  .hubm .vl.vl-t {
    left: -8px;
    top: auto;
    bottom: calc(var(--sz) / 2 + 4px);
  }
  .hubm .pt.dn .fiche {
    top: 22px;
    translate: 0 0;
    margin: 0;
  }
  .hubm .pt.dn.d .fiche {
    left: -22px;
    right: auto;
  }
  .hubm .pt.dn.g .fiche {
    right: -22px;
    left: auto;
  }
  .hubm .pt.up .fiche {
    top: auto;
    bottom: 22px;
    translate: 0 0;
    margin: 0;
  }
  .hubm .pt.up.g .fiche {
    right: -22px;
    left: auto;
  }
}
.hubm .carte-sec:not(:has([data-f="tous"]:checked)) :is(.cluster, .lyl, .bulle2) {
  display: none;
}
.hubm .carte-sec:has([data-f="spec"]:checked) .pt.ly:not([data-role="spec"]),
.hubm .carte-sec:has([data-f="dev"]:checked) .pt.ly:not([data-role="dev"]),
.hubm .carte-sec:has([data-f="rel"]:checked) .pt.ly:not([data-role="rel"]),
.hubm .carte-sec:has([data-f="part"]:checked) .pt.ly:not([data-role="part"]) {
  display: none;
}
.hubm .cw:has(.pt:not(.actif):hover, .pt:not(.actif):focus-within) .fiche-demo {
  display: none;
}
@media (max-width: 599px) {
  .hubm .carte-sec:has([data-f="dev"]:checked) .pt.ly[data-role="dev"],
  .hubm .carte-sec:has([data-f="rel"]:checked) .pt.ly[data-role="rel"] {
    display: block;
  }
  .hubm .pt.actif .fiche,
  .hubm .pt.actif:hover .fiche,
  .hubm .pt.actif:focus-within .fiche {
    display: none;
  }
  .hubm .tip {
    margin: 0 0 0.6rem;
  }
  .hubm .flt-in {
    -webkit-mask-image: linear-gradient(90deg, black calc(100% - 56px), transparent);
    mask-image: linear-gradient(90deg, black calc(100% - 56px), transparent);
  }
  .hubm .flt::after {
    display: none;
  }
}
@media (min-width: 1280px) {
  .hubm .leg {
    position: sticky;
    top: 1.5rem;
  }
}
.hubm .pas {
  display: block;
}
@media (max-width: 599px) {
  .hubm .pas {
    display: none;
  }
}
.hubm .rg {
  grid-template-columns: minmax(0, 1fr);
}
@media (min-width: 420px) {
  .hubm .rg {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 600px) {
  .hubm .rg {
    grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  }
}
@media (min-width: 1280px) {
  .hubm .rg {
    grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  }
}
.hubm .rc {
  transition: opacity 0.25s;
}
.hubm .carte-sec:has([data-f="spec"]:checked) .rc:not([data-roles~="spec"]),
.hubm .carte-sec:has([data-f="dev"]:checked) .rc:not([data-roles~="dev"]),
.hubm .carte-sec:has([data-f="rel"]:checked) .rc:not([data-roles~="rel"]),
.hubm .carte-sec:has([data-f="part"]:checked) .rc:not([data-roles~="part"]) {
  opacity: 0.35;
}
.hubm .rc a {
  padding-inline: 0;
  min-width: 44px;
  justify-content: center;
}
.hubm .rc .vd {
  white-space: nowrap;
}
.hubm .rc li {
  column-gap: 0.4rem;
}
.hubm .rs {
  flex-wrap: wrap;
}
.hubm .rs > span:last-child {
  white-space: nowrap;
}
@media (max-width: 599px) {
  .hubm .rc .vd [aria-hidden] {
    display: none;
  }
}
@media (max-width: 419px) {
  .hubm .leg ul {
    grid-template-columns: minmax(0, 1fr);
  }
  .hubm .leg li {
    padding-right: 1rem;
  }
  .hubm .leg .lb {
    font-size: 1rem;
  }
}
.hubm .leg .nb2 {
  margin-left: auto;
  padding-right: 0.2rem;
}
.hubm .etapes {
  display: none;
}
@media (min-width: 900px) {
  .hubm .rej {
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
    column-gap: 3rem;
    align-items: center;
  }
  .hubm .rej > * {
    grid-column: 1;
  }
  .hubm .rej > .stk3 {
    grid-column: auto;
  }
  .hubm .rej > .etapes {
    grid-column: 2;
    grid-row: 1 / span 3;
    display: grid;
    gap: 12px;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .hubm .etapes li {
    display: flex;
    align-items: center;
    gap: 1rem;
    background: rgba(255, 255, 255, 0.4);
    border-radius: 28px;
    padding: 1rem 1.25rem;
    font-weight: 800;
    font-size: 1.25rem;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }
  .hubm .etapes b {
    flex: none;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: var(--ink);
    color: var(--safran);
    display: grid;
    place-items: center;
    font-size: 1.6rem;
    letter-spacing: -0.04em;
  }
}
@media (max-width: 599px) {
  .hubm .pers > .w > p {
    display: none;
  }
  .hubm .liste > .w > p {
    display: none;
  }
}
.hubm .faqg {
  grid-template-columns: minmax(0, 1fr);
}
@media (min-width: 1000px) {
  .hubm .faqg {
    grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
  }
}
@media (max-width: 419px) {
  .hubm .rc {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 0.5rem;
    padding: 0.4rem 0.9rem 0.3rem;
  }
  .hubm .rc h4 {
    grid-column: 1;
    font-size: 1rem;
  }
  .hubm .rc .rs {
    grid-column: 2;
    margin: 0;
  }
  .hubm .rc ul {
    grid-column: 1/-1;
    margin: 0;
  }
  .hubm .rc li {
    flex-direction: row;
    align-items: center;
    flex-wrap: wrap;
    gap: 0 0.4rem;
  }
  .hubm .rc .vd [aria-hidden] {
    display: inline;
  }
  .hubm .rc .v {
    font-size: 0.9375rem;
    color: var(--ivory);
    margin: 0;
  }
  .hubm .rc a {
    margin-top: 0;
  }
  .hubm .rs .sh {
    gap: 2px;
  }
}
.hubm .faq {
  grid-template-columns: minmax(0, 1fr);
}
@media (max-width: 599px) {
  .hubm .ch p {
    display: none;
  }
  .hubm .ch {
    margin-bottom: 0.75rem;
  }
  .hubm .tv .vd {
    display: none;
  }
  .hubm .tl .ib {
    width: 48px;
    height: 48px;
    border-radius: 16px;
  }
  .hubm .pgrid {
    gap: 8px;
  }
  .hubm .pgrid > .role-t {
    margin-top: 1.1rem;
  }
  .hubm .pc {
    padding: 0.7rem;
  }
  .hubm .tg {
    gap: 10px;
  }
  .hubm .tl {
    padding: 0.85rem 1rem;
  }
  .hubm .tl a {
    min-height: 44px;
  }
  .hubm .hero h1 {
    font-size: clamp(2.9rem, 0.6rem + 14vw, 6.5rem);
  }
  .hubm .carte-sec {
    padding-top: 2rem;
  }
  .hubm .liste {
    padding-block: 1.5rem 2rem;
  }
  .hubm .rg {
    gap: 8px;
    margin-top: 1rem;
  }
  .hubm .rej {
    padding: 1.25rem;
  }
  .hubm .faq-sec {
    padding-bottom: 1.75rem;
  }
}
.hubm .rc .n {
  display: inline;
}
@media (min-width: 600px) {
  .hubm .pgrid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .hubm .pgrid > .role-t {
    grid-column: auto;
    margin: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-end;
    gap: 0.9rem;
    min-height: 14rem;
    padding: clamp(1.25rem, 2vw, 1.75rem);
    border-radius: var(--r);
    background: var(--ink);
    color: var(--ivory);
    position: relative;
    overflow: hidden;
    isolation: isolate;
  }
  .hubm .pgrid > .role-t:first-child {
    margin: 0;
  }
  .hubm .pgrid > .role-t > span {
    color: var(--ivory) !important;
    font-size: clamp(1.6rem, 1.1rem + 1.2vw, 2.25rem);
    line-height: 1.05;
    text-wrap: balance;
  }
  .hubm .pgrid > .role-t .mk {
    width: 64px;
    height: 64px;
  }
  .hubm .pgrid > .role-t small {
    position: absolute;
    top: clamp(1.25rem, 2vw, 1.75rem);
    right: clamp(1.25rem, 2vw, 1.75rem);
    background: var(--safran);
    color: var(--ink);
    font-size: 1.125rem;
    padding: 0.2rem 0.85rem;
  }
  .hubm .pgrid > .role-t::after {
    content: "";
    position: absolute;
    z-index: -1;
    right: -30%;
    bottom: -45%;
    width: 80%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 90, 31, 0.35), transparent 65%);
  }
  .hubm .pgrid > .pc-call {
    grid-column: 1/-1;
  }
}
@media (min-width: 1200px) {
  .hubm .pgrid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .hubm .pgrid > .pc-call {
    display: none;
  }
}
@media (min-width: 600px) {
  .hubm .pgrid > .role-t .mk {
    stroke: var(--ivory);
    stroke-width: 1.6px;
    stroke-linejoin: round;
    overflow: visible;
    filter: drop-shadow(0 0 18px rgba(255, 176, 0, 0.25));
  }
  .hubm .pgrid > .role-t.c-spec .mk {
    color: var(--r-spec);
  }
  .hubm .pgrid > .role-t.c-dev .mk {
    color: var(--r-dev);
  }
  .hubm .pgrid > .role-t.c-rel .mk {
    color: var(--r-rel);
  }
  .hubm .pgrid > .role-t.c-part .mk {
    color: var(--r-part);
  }
  .hubm .pgrid > .role-t.c-spec {
    background: linear-gradient(160deg, var(--color-hm-violet-sombre), var(--ink) 70%);
  }
  .hubm .pgrid > .role-t.c-dev {
    background: linear-gradient(160deg, var(--color-hm-vert-sombre), var(--ink) 70%);
  }
  .hubm .pgrid > .role-t.c-rel {
    background: linear-gradient(160deg, var(--color-hm-ocre-sombre), var(--ink) 70%);
  }
  .hubm .pgrid > .role-t.c-part {
    background: linear-gradient(160deg, var(--color-hm-mocha-tuile), var(--ink) 70%);
  }
}
.hubm .role-t h3 {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin: 0;
  font: inherit;
  letter-spacing: inherit;
}
.hubm .role-t h3 span {
  color: var(--fg);
}
.hubm .role-t .rd {
  display: none;
}
.hubm .pc-join {
  display: none;
}
@media (min-width: 600px) {
  .hubm .pgrid > .role-t {
    color: var(--color-paper);
    justify-content: space-between;
  }
  .hubm .pgrid > .role-t h3 {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.9rem;
  }
  .hubm .pgrid > .role-t h3 span {
    color: var(--color-paper) !important;
    font-size: clamp(1.6rem, 1.1rem + 1.2vw, 2.25rem);
    line-height: 1.05;
    text-wrap: balance;
  }
  .hubm .pgrid > .role-t .rd {
    display: block;
    font-size: 1.0625rem;
    line-height: 1.4;
    font-weight: 600;
    max-width: 22ch;
    color: var(--color-paper);
  }
  .hubm .pgrid > .role-t .mk {
    color: var(--ivory) !important;
    stroke: none;
    filter: none;
  }
  .hubm .pgrid > .role-t.c-spec {
    background: linear-gradient(
      160deg,
      var(--color-hm-violet-vif),
      var(--color-role-specialiste) 45%,
      var(--color-hm-violet-nuit)
    );
  }
  .hubm .pgrid > .role-t.c-dev {
    background: linear-gradient(
      160deg,
      var(--color-role-developpement),
      var(--color-hm-vert-profond) 45%,
      var(--color-hm-vert-nuit)
    );
  }
  .hubm .pgrid > .role-t.c-rel {
    background: linear-gradient(
      160deg,
      var(--color-hm-ocre-fonce),
      var(--color-hm-ocre-brun) 45%,
      var(--color-hm-ocre-nuit)
    );
  }
  .hubm .pgrid > .role-t.c-part {
    background: linear-gradient(
      160deg,
      var(--color-hm-mocha-clair),
      var(--color-mocha) 50%,
      var(--color-ink)
    );
  }
  .hubm .pgrid > .role-t small {
    position: static;
    align-self: flex-start;
    order: 0;
  }
  .hubm .pgrid > .role-t {
    flex-direction: column;
    justify-content: flex-start;
  }
  .hubm .pgrid > .role-t small {
    margin-top: auto;
  }
  .hubm .pgrid > .pc-call,
  .hubm .pgrid > .pc-join {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 1rem;
    grid-column: auto;
    border-radius: var(--r);
    padding: 1.75rem;
    position: relative;
    overflow: hidden;
    isolation: isolate;
  }
  .hubm .pgrid > .pc-call {
    background: linear-gradient(
      135deg,
      var(--color-terracotta-deep),
      var(--color-terracotta) 55%,
      var(--color-warning)
    );
    color: var(--color-paper);
  }
  .hubm .pgrid > .pc-join {
    background: var(--safran);
    color: var(--ink);
  }
  .hubm .pgrid > .pc-join .ct,
  .hubm .pgrid > .pc-call .ct {
    font-size: clamp(1.4rem, 1.1rem + 1vw, 2rem);
    font-weight: 800;
    letter-spacing: -0.035em;
    line-height: 1.08;
    max-width: 16ch;
    text-wrap: balance;
  }
  .hubm .pgrid > .pc-join .btn {
    background: var(--ink);
    color: var(--ivory);
    width: fit-content;
  }
  .hubm .pgrid > .pc-call .btn {
    background: var(--ivory);
    color: var(--terra-d);
    width: fit-content;
  }
}
@media (min-width: 1200px) {
  .hubm .pgrid > .role-t.c-rel {
    grid-row: span 2;
  }
  .hubm .pgrid > .pc-join {
    grid-column: span 2;
  }
  .hubm .pgrid > .pc-call {
    display: flex;
  }
}
@media (max-width: 479px) {
  .hubm .pt .vl,
  .hubm .ly-l {
    display: none;
  }
  .hubm .pt:hover .vl,
  .hubm .pt:focus-within .vl {
    display: block;
  }
}
@media (min-width: 1280px) {
  .hubm .leg {
    align-self: start;
  }
}

/* ===== Ajouts du code (hors maquette) : ce que la maquette fige à la main, ici calculé ===== */
.hubm .c-dir {
  color: var(--color-terracotta);
}
.hubm .leg .r-dir,
.hubm .flt .r-dir {
  --rc: var(--color-terracotta);
}
.hubm .flt input[data-f="dir"]:checked + label {
  background: var(--color-terracotta);
}
.hubm .carte-sec:has([data-f="dir"]:checked) .pt:not([data-role="dir"]),
.hubm .carte-sec:has([data-f="dir"]:checked) .rc:not([data-roles~="dir"]) {
  opacity: 0.18;
}
.hubm .carte-sec:has([data-f="dir"]:checked) .leg li:not(.r-dir) {
  opacity: 0.25;
}
@media (min-width: 600px) {
  .hubm .pgrid > .role-t.c-dir {
    background: linear-gradient(
      160deg,
      var(--color-terracotta),
      var(--color-terracotta-deep) 50%,
      var(--color-ink)
    );
  }
}
/* couronne d'un groupe de personnes (maquette : « cluster » placé à la main pour Lyon) */
.hubm .couronne {
  position: absolute;
  z-index: 0;
  translate: -50% -50%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--color-ink);
  border: 2px solid var(--color-mocha-fg);
  box-shadow: 0 10px 18px -6px rgba(0, 0, 0, 0.6);
  pointer-events: none;
}
.hubm .couronne b {
  position: absolute;
  right: -13px;
  top: -13px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--color-pep-safran);
  color: var(--color-ink);
  font-size: 0.875rem;
  line-height: 1;
  display: grid;
  place-items: center;
  border: 2px solid var(--color-mocha-fg);
}
.hubm .carte-sec:not(:has([data-f="tous"]:checked)) .couronne b {
  display: none;
}
.hubm .dot .plus {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--color-ink);
  color: var(--color-paper);
  font-weight: 800;
  font-size: 0.8125rem;
  display: grid;
  place-items: center;
  border: 3px solid var(--color-mocha-fg);
}
/* plusieurs territoires d'outre-mer : rangée sous la carte */
.hubm .reu-rang {
  position: absolute;
  left: 2%;
  bottom: 2.5%;
  display: flex;
  gap: 6px;
}
.hubm .reu-rang .reu {
  position: relative;
  left: auto;
  bottom: auto;
}
@media (max-width: 599px) {
  .hubm .reu-rang {
    position: static;
    display: block;
  }
}
.hubm .reu .pt.omr {
  left: 58%;
  top: 42%;
}
/* écran tactile : le premier appui ouvre la fiche (bouton radio caché), le lien « Voir la page » mène à la page */
.hubm .pt .tact,
.hubm .pt .tact-r {
  display: none;
}
@media (hover: none) {
  .hubm .pt .dot.souris,
  .hubm .pt .siege-dot.souris {
    display: none;
  }
  .hubm .pt .tact {
    display: grid;
    cursor: pointer;
  }
  .hubm .pt .tact-r {
    display: block;
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    margin: 0;
  }
  .hubm .pt:has(.tact-r:checked) {
    z-index: 30;
  }
  .hubm .pt:has(.tact-r:checked) .fiche {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
  .hubm .tact-r:focus-visible + .tact {
    outline: 3px solid var(--color-ink);
    outline-offset: -2px;
  }
}
.hubm .btn:focus-visible,
.hubm a:focus-visible {
  outline: 3px solid var(--color-mocha);
  outline-offset: 3px;
}
.hubm .rej .lien-carrieres {
  color: var(--color-ink);
  font-weight: 700;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
}
/* détail des trois temps sous le bandeau « Chiffrer, Essayer, Trancher. » */
.hubm .meth .meth-detail {
  margin: 1.25rem 0 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 0.75rem;
  max-width: 70ch;
  color: var(--color-hm-ivoire-doux);
  font-size: 1rem;
  line-height: 1.5;
  letter-spacing: normal;
  font-weight: 500;
}
.hubm .meth .meth-detail strong {
  color: var(--color-mocha-fg);
}
@media (min-width: 1000px) {
  .hubm .meth .meth-detail {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    max-width: none;
    gap: 2rem;
  }
}
.hubm .transp p + p {
  margin-top: 0.75rem;
  background: none;
  padding: 0 1.2rem;
  font-size: 0.8125rem;
}
.hubm .pgrid > .role-t a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: inherit;
  text-decoration-thickness: 2px;
  text-underline-offset: 5px;
}
.hubm .ar picture,
.hubm .ar img.photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.hubm .ar img.photo,
.hubm .ph img.photo,
.hubm .ar picture img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 20%;
}
.hubm .ph img.photo {
  position: absolute;
  inset: 0;
}
.hubm .btn.btn-s.btn-p-rev {
  border-color: var(--color-fg);
}

.hubm .meth .meth-intro {
  margin-top: 1.25rem;
  max-width: 70ch;
  color: var(--color-hm-ivoire-doux);
  font-size: 1.0625rem;
  line-height: 1.5;
  letter-spacing: normal;
  font-weight: 500;
}

/* la marque complète est plus longue que celle de la maquette : le titre du héros descend d'un cran pour tenir sur deux lignes */
@media (min-width: 900px) {
  .hubm .hero h1 {
    font-size: min(6.6vw, 5.75rem);
  }
}
@media (min-width: 1500px) {
  .hubm .hero h1 {
    font-size: 6rem;
  }
}
@media (max-width: 599px) {
  .hubm .hero h1 {
    font-size: clamp(2rem, 9.6vw, 4.5rem);
  }
}

/* fil d'Ariane du site (séparateur déjà posé par le composant) */
.hubm .ariane li + li::before {
  display: none;
}
.hubm .ariane {
  padding-top: 0.25rem;
}
.hubm .carte-sec h2 {
  max-width: 18ch;
}
/* encart d'outre-mer : largeur calculée par nombre de territoires (la maquette n'en a qu'un) */
.hubm .reu-rang {
  width: calc(var(--n, 1) * max(23%, 104px) + (var(--n, 1) - 1) * 6px);
}
.hubm .reu-rang .reu {
  flex: 1 1 0;
  width: auto;
  min-width: 0;
}
@media (max-width: 599px) {
  .hubm .reu-rang {
    width: auto;
  }
}

/* Échelle typographique décidée par Will le 08/12/2026 (F-HUB-FIDELE) : corps 18-20 px, interligne 1,6,
   H1 36-56, H2 26-36, H3 20-24, appui >= 15 px. Bloc placé en dernier : il l'emporte sur les tailles de la maquette d'origine. */
.hubm {
  font-size: clamp(1.125rem, 1.05rem + 0.3vw, 1.25rem);
  line-height: 1.6;
}
.hubm .hero h1,
.hubm .hero h1 .accent {
  font-size: clamp(2.25rem, 1.6rem + 2.6vw, 3.5rem);
  line-height: 1.05;
}
.hubm .hero h1 .accent {
  font-size: 1em;
}
.hubm h2,
.hubm .pers > .w > h2,
.hubm .carte-sec h2,
.hubm .dir h2,
.hubm .fait > .w > h2,
.hubm .rej h2,
.hubm .faq-h h2 {
  font-size: clamp(1.625rem, 1.3rem + 1.4vw, 2.25rem);
  line-height: 1.15;
}
.hubm h3 {
  font-size: clamp(1.25rem, 1.1rem + 0.5vw, 1.5rem);
  line-height: 1.25;
}
.hubm .sous {
  font-size: clamp(1.25rem, 1.1rem + 0.6vw, 1.5rem);
  line-height: 1.25;
  max-width: 28ch;
}
.hubm .reponse,
.hubm .ch p,
.hubm .pers > .w > p,
.hubm .tl p,
.hubm .faq details p,
.hubm .rej p,
.hubm .tv p {
  font-size: clamp(1.125rem, 1.05rem + 0.3vw, 1.25rem);
  line-height: 1.6;
  max-width: 68ch;
}
.hubm .transp p,
.hubm .tip {
  font-size: 0.9375rem;
}

/* Compléments de spécificité : ces règles de la maquette (même poids ou plus fort, y compris en petit écran)
   l'emportaient sur le bloc ci-dessus. Les chiffres-vedettes (.tv h3) restent à leur taille d'origine, voulus gros. */
.hubm .hero .reponse {
  font-size: clamp(1.125rem, 1.05rem + 0.3vw, 1.25rem);
}
.hubm .transp p + p {
  font-size: 0.9375rem;
}
.hubm .rc h4 {
  font-size: 0.9375rem;
}
.hubm .liste h3,
.hubm .tl h3 {
  font-size: clamp(1.25rem, 1.1rem + 0.5vw, 1.5rem);
  line-height: 1.25;
}
.hubm .dir .l2 {
  font-size: clamp(1.125rem, 1.05rem + 0.3vw, 1.25rem);
}
@media (max-width: 599px) {
  .hubm .hero .reponse {
    font-size: 1.125rem;
  }
  .hubm .rc h4 {
    font-size: 0.9375rem;
  }
  .hubm .liste h3 {
    font-size: 1.25rem;
  }
}

/* G10 · carte premium : relief doux du fond, encarts d'outre-mer alignés sous la carte (les cinq DROM toujours visibles) */
.hubm .carte {
  box-shadow:
    0 34px 64px -34px rgba(0, 0, 0, 0.7),
    inset 0 1px 0 rgba(247, 243, 234, 0.14),
    inset 0 -40px 80px -40px rgba(0, 0, 0, 0.45);
}
.hubm .fr-p {
  stroke-width: 1.6;
  filter: drop-shadow(0 14px 18px rgba(0, 0, 0, 0.42));
}
@media (max-width: 640px) {
  .hubm .fr-p {
    filter: none;
  }
}
.hubm .om {
  margin-top: 1rem;
}
.hubm .om-t {
  font-size: 0.9375rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-hm-ivoire-doux);
  margin-bottom: 0.6rem;
}
.hubm .om-g {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fit, minmax(6.25rem, 1fr));
}
.hubm .om .reu {
  position: relative;
  left: auto;
  bottom: auto;
  width: auto;
  min-width: 0;
  aspect-ratio: auto;
  height: auto;
  min-height: 9.5rem;
  margin: 0;
  padding: 0.7rem 0.5rem 0.6rem;
  display: grid;
  grid-template-rows: 3.6rem auto auto 1fr;
  justify-items: center;
  align-items: start;
  gap: 0.15rem;
  border: 1px solid rgba(247, 243, 234, 0.2);
  border-radius: 22px;
  background:
    radial-gradient(rgba(247, 243, 234, 0.14) 1.2px, transparent 1.4px) 0 0/16px 16px,
    radial-gradient(90% 80% at 50% 30%, var(--color-hm-carte-haut), var(--color-hm-carte-bas));
  box-shadow: 0 18px 30px -22px rgba(0, 0, 0, 0.8);
}
.hubm .om .reu svg {
  position: static;
  inset: auto;
  width: 100%;
  height: 3.6rem;
  flex: none;
  filter: drop-shadow(0 6px 6px rgba(0, 0, 0, 0.4));
}
.hubm .om .reu svg path {
  stroke-width: 1.4;
}
.hubm .om .reu .nom {
  position: static;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding-inline: 0.25rem;
  text-align: center;
  font-size: 0.9375rem;
  font-weight: 800;
  line-height: 1.15;
  color: var(--ivory);
  text-decoration: underline;
  text-decoration-color: rgba(247, 243, 234, 0.4);
  text-underline-offset: 3px;
}
.hubm .om .reu .nom:hover,
.hubm .om .reu .nom:focus-visible {
  text-decoration-color: var(--safran);
}
.hubm .om .reu .nom:focus-visible {
  outline: 3px solid var(--safran);
  outline-offset: 2px;
  border-radius: 8px;
}
.hubm .om-n {
  font-weight: 800;
  font-size: 1.125rem;
  line-height: 1;
  color: var(--safran);
}
.hubm .om-pts {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 2px;
  min-height: 44px;
}
.hubm .om .reu .pt.omr {
  position: relative;
  left: auto;
  top: auto;
  width: 44px;
  height: 44px;
  margin: 0;
  flex: none;
}
.hubm .om .reu .pt.omr .dot {
  left: 0;
  top: 0;
}
.hubm .om-col {
  margin-top: 0.7rem;
  font-size: 0.9375rem;
  line-height: 1.5;
  color: var(--color-hm-ivoire-doux);
}
.hubm .om-col a {
  color: inherit;
  text-underline-offset: 0.2em;
}
.hubm .om-col a:focus-visible {
  outline: 2px solid var(--ivory);
  outline-offset: 2px;
}
.hubm .om-c .pt.omr {
  position: relative;
  left: auto;
  top: auto;
  display: inline-block;
  vertical-align: middle;
  width: 44px;
  height: 44px;
  margin: 0 0.25rem;
}
.hubm .om-c .pt.omr .dot {
  left: 0;
  top: 0;
}
.hubm .om-col-pts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  text-align: center;
  overflow-wrap: anywhere;
}
.hubm .om-col-t {
  font-weight: 800;
  color: var(--ivory);
}
@media (max-width: 479px) {
  .hubm .om-g {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 600px) {
  .hubm .om-g {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}
@media (prefers-reduced-motion: reduce) {
  .hubm .dot::before,
  .hubm .dot::after {
    animation: none;
  }
  .hubm .dot .mk,
  .hubm .pt,
  .hubm .fiche {
    transition: none;
  }
}

/* Nouvel arrivant (contresigné depuis moins de 60 jours) : point framboise + ANNEAU, jamais la couleur seule.
   Sur fond sombre (carte, légende, liste) : framboise vif ; sur la petite fiche ivoire : framboise foncé. */
.hubm .nv-pt {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--color-pep-framboise-vif);
  box-shadow:
    0 0 0 2px var(--color-pep-framboise-soft),
    0 0 0 4px var(--color-pep-framboise-vif);
  pointer-events: none;
}
.hubm .nv-m {
  display: inline-block;
  flex: none;
  width: 11px;
  height: 11px;
  margin: 0 5px;
  border-radius: 50%;
  background: var(--color-pep-framboise-vif);
  box-shadow:
    0 0 0 2px var(--color-pep-framboise-soft),
    0 0 0 4px var(--color-pep-framboise-vif);
}
.hubm .leg li.nv-leg .nv-m {
  width: 16px;
  height: 16px;
  margin: 0 9px;
}
.hubm .fiche .nv-txt {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.6rem;
  font-size: 0.9375rem;
  font-weight: 800;
  color: var(--color-pep-framboise);
}
.hubm .fiche .nv-m {
  background: var(--color-pep-framboise);
  box-shadow:
    0 0 0 2px var(--color-pep-framboise-soft),
    0 0 0 4px var(--color-pep-framboise);
}
.hubm .rc .nv-l {
  display: inline-flex;
  align-items: center;
  margin-left: 0.5rem;
  font-size: 0.875rem;
  font-weight: 800;
  color: var(--color-pep-framboise-vif);
}

/* ===== Siège (Grenoble) et rôles ouverts : ajouts du code, jetons de la charte seulement ===== */
.hubm .pt.siege {
  z-index: 1;
}
.hubm .siege-halo {
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 2px dashed var(--color-terracotta);
  pointer-events: none;
}
.hubm .siege-vl {
  font-weight: 800;
}
.hubm .leg .r-siege {
  --rc: var(--color-terracotta);
}
.hubm .siege-m {
  position: relative;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex: none;
  color: var(--rc);
}
.hubm .siege-m .mk {
  width: 26px;
  height: 26px;
  color: var(--rc);
}
.hubm .siege-m::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px dashed var(--rc);
}
.hubm .siege-dot {
  position: absolute;
  left: -22px;
  top: -22px;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  text-decoration: none;
}
.hubm .siege-dot .mk {
  position: relative;
  width: 26px;
  height: 26px;
  filter: drop-shadow(0 2px 3px rgba(40, 20, 0, 0.45));
}
.hubm .siege-dot.tact {
  cursor: pointer;
}
.hubm .siege-dot:focus-visible {
  outline: 3px solid var(--color-paper);
  outline-offset: 3px;
}

/* Points plus petits (consigne CARTE-1) : marque 26 px à l'ordinateur, 22 px sous 480 px. */
.hubm .carte {
  --sz: 26px;
}
@media (max-width: 479px) {
  .hubm .carte {
    --sz: 22px;
  }
}
`;
