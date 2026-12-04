"""Erzeugt die PNG-App-Icons (192/512) passend zu app/public/icon.svg."""
from PIL import Image, ImageDraw

from common import ROOT

OUT = ROOT.parent / "app" / "public"


def icon(size: int, maskable: bool = False):
    s = 4  # Supersampling
    S = size * s
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    k = S / 512
    if maskable:
        d.rectangle([0, 0, S, S], fill="#f28705")
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=112 * k, fill="#f28705")
    d.rounded_rectangle([56 * k, 56 * k, 456 * k, 456 * k], radius=72 * k, outline=(255, 244, 220, 140), width=int(10 * k))
    # Kapitale L mit Serifen (vereinfacht nach icon.svg)
    pts = [(176, 136), (248, 136), (248, 150), (228, 154), (222, 176), (222, 354), (290, 354), (330, 342), (352, 302),
           (364, 300), (358, 376), (176, 376), (176, 362), (196, 358), (202, 336), (202, 176), (196, 154), (176, 150)]
    d.polygon([(x * k, y * k) for x, y in pts], fill="#fffaf0")
    return img.resize((size, size), Image.LANCZOS)


icon(192).save(OUT / "icon-192.png")
icon(512).save(OUT / "icon-512.png")
icon(512, maskable=True).save(OUT / "icon-maskable-512.png")
print("ok")
