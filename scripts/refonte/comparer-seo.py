#!/usr/bin/env python3
"""Compare le HTML servi de l'ancienne et de la nouvelle version d'une page (refonte 2027) : title, description,
canonique, hreflang, robots, H1, H2, liens sortants (internes, externes), JSON-LD (types, FAQ), mots de <main>.
Usage : comparer-seo.py ancien.html nouveau.html  >  tableau Markdown (avec la liste des liens perdus / gagnés).
Lecture seule, aucune dépendance hors bibliothèque standard."""
import html as H, json, re, sys

def lire(p): return open(p, encoding="utf8").read()
def txt(s): return re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", s))).strip()
def meta(h, attr, val):
    for m in re.finditer(r"<meta\b[^>]*>", h):
        t = m.group(0)
        if re.search(r'%s="%s"' % (attr, re.escape(val)), t):
            c = re.search(r'content="([^"]*)"', t)
            return H.unescape(c.group(1)) if c else ""
    return ""
def champs(h):
    main = re.search(r"<main\b.*?</main>", h, re.S)
    corps = main.group(0) if main else h
    corps_sans = re.sub(r"<script\b.*?</script>|<style\b.*?</style>|<svg\b.*?</svg>", " ", corps, flags=re.S)
    liens = {}
    for m in re.finditer(r'<a\b[^>]*?href="([^"]+)"[^>]*>(.*?)</a>', corps, re.S):
        href = H.unescape(m.group(1)).split("#")[0]
        if not href or href.startswith(("mailto:", "tel:", "javascript:")): continue
        liens.setdefault(href, txt(m.group(2))[:60])
    ld = []
    for m in re.finditer(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', h, re.S):
        try: d = json.loads(H.unescape(m.group(1)))
        except Exception: continue
        ld += d["@graph"] if isinstance(d, dict) and "@graph" in d else (d if isinstance(d, list) else [d])
    types = sorted({(n.get("@type") if isinstance(n.get("@type"), str) else "/".join(n.get("@type", []))) for n in ld if isinstance(n, dict)})
    faq = []
    for n in ld:
        if isinstance(n, dict) and n.get("@type") == "FAQPage":
            faq += [q.get("name", "") for q in n.get("mainEntity", [])]
    return {
        "title": txt((re.search(r"<title[^>]*>(.*?)</title>", h, re.S) or [0, ""])[1]),
        "description": meta(h, "name", "description"),
        "canonique": (re.search(r'<link rel="canonical" href="([^"]+)"', h) or [0, ""])[1],
        "hreflang": sorted(re.findall(r'hrefLang="([^"]+)"|hreflang="([^"]+)"', h) and [a or b for a, b in re.findall(r'hrefLang="([^"]+)"|hreflang="([^"]+)"', h)]),
        "robots": meta(h, "name", "robots"),
        "h1": [txt(x) for x in re.findall(r"<h1\b[^>]*>(.*?)</h1>", corps, re.S)],
        "h2": [txt(x) for x in re.findall(r"<h2\b[^>]*>(.*?)</h2>", corps, re.S)],
        "h3": len(re.findall(r"<h3\b", corps)),
        "liens": liens, "jsonld": types, "faq": faq,
        "mots": len(corps_sans.split()) if False else len(txt(corps_sans).split()),
        "og:title": meta(h, "property", "og:title"), "og:image": meta(h, "property", "og:image"),
    }
a, n = champs(lire(sys.argv[1])), champs(lire(sys.argv[2]))
def cel(v):
    if isinstance(v, list): return "<br>".join(str(x) for x in v) or "—"
    return str(v) or "—"
print("| Élément | Ancien | Nouveau | Même ? |\n|---|---|---|---|")
for k in ["title", "description", "canonique", "hreflang", "robots", "og:title", "og:image", "h1", "h3", "mots", "jsonld"]:
    print("| %s | %s | %s | %s |" % (k, cel(a[k]), cel(n[k]), "oui" if a[k] == n[k] else "**non**"))
print("| H2 (%d → %d) | %s | %s | %s |" % (len(a["h2"]), len(n["h2"]), cel(a["h2"]), cel(n["h2"]), "oui" if a["h2"] == n["h2"] else "**non**"))
print("| FAQ (%d → %d questions) | %s | %s | %s |" % (len(a["faq"]), len(n["faq"]), cel(a["faq"]), cel(n["faq"]), "oui" if a["faq"] == n["faq"] else "**non**"))
def norm(h): return re.sub(r"^/fr(?=/|$)", "", h.split("?")[0]) or "/"  # sans locale ni paramètres de suivi (?depuis=)
la, ln = {norm(k): v for k, v in a["liens"].items()}, {norm(k): v for k, v in n["liens"].items()}
print("\nLiens sortants de <main> : %d (ancien) → %d (nouveau)" % (len(la), len(ln)))
perdus = sorted(set(la) - set(ln)); gagnes = sorted(set(ln) - set(la))
unsplash = [x for x in perdus if "unsplash.com" in x]; perdus = [x for x in perdus if "unsplash.com" not in x]
if unsplash: print("\n(Crédits photo Unsplash de l'ancienne page : %d liens, les photos ne sont plus dans la nouvelle version.)" % len(unsplash))
print("\n**Perdus (%d)** :\n" % len(perdus)); [print("- `%s` (« %s »)" % (x, la[x])) for x in perdus]
print("\n**Gagnés (%d)** :\n" % len(gagnes)); [print("- `%s` (« %s »)" % (x, ln[x])) for x in gagnes]
