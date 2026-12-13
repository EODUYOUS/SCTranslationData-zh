import hashlib
import io
import json
import os
import urllib.request
from PIL import Image

BASE = "https://shinycolors.idolmaster-official.jp/assets/img"
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "portraits")
META_OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "meta", "assets-manifest.json")

UNITS = [
    ("unit_illumination_stars.webp", f"{BASE}/common/logo/logo_illuminationstars.png"),
    ("unit_lantica.webp", f"{BASE}/common/logo/logo_lantica.png"),
    ("unit_houkago_climax_girls.webp", f"{BASE}/common/logo/logo_hokagoclimaxgirls.png"),
    ("unit_alstroemeria.webp", f"{BASE}/common/logo/logo_alstroemeria.png"),
    ("unit_straylight.webp", f"{BASE}/common/logo/logo_straylight.png"),
    ("unit_noctchill.webp", f"{BASE}/common/logo/logo_noctchill.png"),
    ("unit_shhis.webp", f"{BASE}/common/logo/logo_shhis.png"),
    ("unit_cometik.webp", f"{BASE}/common/logo/logo_cometik.png"),
    ("unit_283.webp", f"{BASE}/common/header_logo.png"),
]

IDOLS = [
    ("idol_01_mano.webp", "illuminationstars", "mano"),
    ("idol_02_hiori.webp", "illuminationstars", "hiori"),
    ("idol_03_meguru.webp", "illuminationstars", "meguru"),
    ("idol_04_kogane.webp", "lantica", "kogane"),
    ("idol_05_mamimi.webp", "lantica", "mamimi"),
    ("idol_06_sakuya.webp", "lantica", "sakuya"),
    ("idol_07_yuika.webp", "lantica", "yuika"),
    ("idol_08_kiriko.webp", "lantica", "kiriko"),
    ("idol_09_kaho.webp", "hokagoclimaxgirls", "kaho"),
    ("idol_10_chiyoko.webp", "hokagoclimaxgirls", "chiyoko"),
    ("idol_11_juri.webp", "hokagoclimaxgirls", "juri"),
    ("idol_12_rinze.webp", "hokagoclimaxgirls", "rinze"),
    ("idol_13_natsuha.webp", "hokagoclimaxgirls", "natsuha"),
    ("idol_14_amana.webp", "alstroemeria", "amana"),
    ("idol_15_tenka.webp", "alstroemeria", "tenka"),
    ("idol_16_chiyuki.webp", "alstroemeria", "chiyuki"),
    ("idol_17_asahi.webp", "straylight", "asahi"),
    ("idol_18_fuyuko.webp", "straylight", "fuyuko"),
    ("idol_19_mei.webp", "straylight", "mei"),
    ("idol_20_toru.webp", "noctchill", "toru"),
    ("idol_21_madoka.webp", "noctchill", "madoka"),
    ("idol_22_koito.webp", "noctchill", "koito"),
    ("idol_23_hinana.webp", "noctchill", "hinana"),
    ("idol_24_nichika.webp", "shhis", "nichika"),
    ("idol_25_mikoto.webp", "shhis", "mikoto"),
    ("idol_26_luca.webp", "cometik", "luca"),
    ("idol_27_hana.webp", "cometik", "hana"),
    ("idol_28_haruki.webp", "cometik", "haruki"),
]

EXTRA_ICONS = [
    ("idol_91_hazuki.webp", "https://service.sc-viewer.top/custom/images/content/sub_characters/icon_circle_l/901.png"),
    ("idol_92_shacho.webp", "https://service.sc-viewer.top/custom/images/content/sub_characters/icon_circle_l/902.png"),
    ("idol_801_ruby.webp", "https://service.sc-viewer.top/custom/images/content/characters/icon_circle_l/801.png"),
    ("idol_802_kana.webp", "https://service.sc-viewer.top/custom/images/content/characters/icon_circle_l/802.png"),
    ("idol_803_memcho.webp", "https://service.sc-viewer.top/custom/images/content/characters/icon_circle_l/803.png"),
    ("idol_804_akane.webp", "https://service.sc-viewer.top/custom/images/content/characters/icon_circle_l/804.png"),
]


def fetch_to_webp(url: str, dest: str, max_size: tuple[int, int]) -> bool:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        raw = urllib.request.urlopen(req, timeout=20).read()
        im = Image.open(io.BytesIO(raw)).convert("RGBA")
        im.thumbnail(max_size, Image.Resampling.LANCZOS)
        im.save(dest, "WEBP", quality=88, method=6)
        return True
    except Exception as e:
        print(f"  [WARN] Failed {url}: {e}")
        return False


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    ok = 0
    for fname, url in UNITS:
        dest = os.path.join(OUT_DIR, fname)
        if fetch_to_webp(url, dest, (420, 180)):
            ok += 1
            print(f"  [OK] {fname}")

    for fname, unit_slug, idol_slug in IDOLS:
        dest = os.path.join(OUT_DIR, fname)
        # Try nav_thumb.png first (official crisp face/bust portrait), fallback to idol_main_1.png
        url = f"{BASE}/idol/{unit_slug}/{idol_slug}/nav_thumb.png"
        if fetch_to_webp(url, dest, (320, 320)):
            ok += 1
            print(f"  [OK] {fname}")
        else:
            alt = f"{BASE}/idol/{unit_slug}/{idol_slug}/idol_main_1.png"
            if fetch_to_webp(alt, dest, (320, 320)):
                ok += 1
                print(f"  [OK-ALT] {fname}")

    for fname, url in EXTRA_ICONS:
        dest = os.path.join(OUT_DIR, fname)
        if fetch_to_webp(url, dest, (320, 320)):
            ok += 1
            print(f"  [OK-EXTRA] {fname}")

    files = {}
    for fn in sorted(os.listdir(OUT_DIR)):
        if not fn.endswith(".webp"):
            continue
        p = os.path.join(OUT_DIR, fn)
        data = open(p, "rb").read()
        files[fn] = {
            "path": f"assets/portraits/{fn}",
            "sha256": hashlib.sha256(data).hexdigest()[:16],
            "bytes": len(data),
        }

    manifest = {
        "version": 1,
        "source": "https://shinycolors.idolmaster.jp/",
        "count": len(files),
        "files": files,
    }
    os.makedirs(os.path.dirname(META_OUT), exist_ok=True)
    with open(META_OUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"[fetch-official-assets] Done: {ok} fetched, {len(files)} total webp files.")


if __name__ == "__main__":
    main()
