"""
Draws the booth stickers (party/boothArt.ts) to PNG files for gsix.online, using the game's own drawing code.
Start the game first (PORT=5173 pnpm dev), then:
  python3 scripts/export-profile-stickers.py <Gsixhub checkout> [http://localhost:5173]
"""
import base64, pathlib, sys
from playwright.sync_api import sync_playwright

out = pathlib.Path(sys.argv[1]) / "apps/hub/public/lok-assets/survivor616"
base = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:5173"
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    page.goto(base, wait_until="domcontentloaded")
    urls = page.evaluate(
        """async () => {
          const art = await import('/src/party/boothArt.ts');
          return art.STICKER_IDS.filter((id) => !art.TEXT_STICKERS.includes(id)).map((id) => {
            const c = document.createElement('canvas');
            c.width = c.height = 256;
            const ctx = c.getContext('2d');
            ctx.translate(128, 128);
            art.drawSticker(ctx, id, 200, '', 0);
            return [id, c.toDataURL('image/png')];
          });
        }"""
    )
    for sticker, url in urls:
        (out / f"{sticker}.png").write_bytes(base64.b64decode(url.split(",", 1)[1]))
    print(f"wrote {len(urls)} stickers to {out}")
    browser.close()
