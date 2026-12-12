"""Give the tools in errors/ the description and sharing tags that search engines and social sites read, and list them in
errors-sitemap.xml. They are built in the Error_correction repository and copied in whole, so run this after every copy:
python tools/errors_meta.py"""
import glob, html, os, re
D = {"": "Nine browser tools that show how radio finds and fixes errors, from a repeated callsign to FT8.",
     "consensus-explorer": "Rebuild one message from several noisy copies, by voting on each letter.",
     "parity-checksum": "See what a parity bit and a checksum catch, and what slips past them.",
     "crc-explorer": "Damage a message and see whether a CRC notices, and exactly what it can miss.",
     "hamming-playground": "Flip a bit and watch a Hamming code find it and put it right.",
     "reed-solomon": "Why two points fix a line, and how that repairs a burst of damage.",
     "soft-decision": "What you throw away when you round a weak signal to a one or a nought.",
     "shannon-simulator": "The limit on how much gets through noise, and how close real codes come.",
     "energy-per-bit": "What minus 21 dB really means for FT8, worked out per bit.",
     "ft8-explorer": "Follow one FT8 message from text to tones and back, through every check it makes."}
urls = []
for p in ["errors/index.html"] + sorted(glob.glob("errors/*/index.html")):
    k = os.path.dirname(p).replace("\\", "/").partition("/")[2]
    if k == "site" or k not in D: raise SystemExit("no description for " + p) if k != "site" else None
    t = open(p, encoding="utf8", newline="").read(); t = re.sub(r"<!-- meta -->.*?<!-- /meta -->\r?\n?", "", t, flags=re.S)
    title = re.search(r"<title>(.*?)</title>", t, re.S).group(1).strip(); u = "https://g0lft.org/errors/" + (k + "/" if k else ""); urls.append(u); d = html.escape(D[k])
    m = f'''<!-- meta --><meta name="description" content="{d}"><link rel="canonical" href="{u}"><meta property="og:title" content="{title}"><meta property="og:description" content="{d}"><meta property="og:image" content="https://g0lft.org/images/share.jpg"><meta property="og:url" content="{u}"><meta name="twitter:card" content="summary_large_image"><!-- /meta -->\n'''
    t = t.replace("</title>", "</title>\n" + m.rstrip("\n"), 1); open(p, "w", encoding="utf8", newline="").write(t)
open("errors-sitemap.xml", "w", encoding="utf8", newline="\n").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>{u}</loc></url>\n" for u in urls) + "</urlset>\n")
print(len(urls), "pages")
