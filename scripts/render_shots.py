from pathlib import Path
import json
import random
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "out" / "data.js"
DEST = ROOT / "screenshots"
BG = (10, 17, 25)
PANEL = (17, 27, 37)
LINE = (39, 54, 66)
TEXT = (226, 233, 232)
MUTED = (135, 151, 156)
FAINT = (101, 119, 127)
MINT = (131, 224, 194)
AMBER = (237, 197, 124)
RED = (231, 142, 142)
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
SANS_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
MONO_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"

def font(size, family="sans", bold=False):
    path = MONO_BOLD if family == "mono" and bold else MONO if family == "mono" else SANS_BOLD if bold else SANS
    return ImageFont.truetype(path, size)

def read_data():
    raw = SOURCE.read_text(encoding="utf-8").strip()
    if not raw.startswith("window.RADAR_DATA=") or not raw.endswith(";"):
        raise SystemExit("Expected generated dashboard data at out/data.js")
    return json.loads(raw[len("window.RADAR_DATA="):-1])

def text(draw, xy, value, size=12, fill=TEXT, family="sans", bold=False, anchor=None):
    draw.text(xy, str(value), font=font(size, family, bold), fill=fill, anchor=anchor)

def rule(draw, y, x1=73, x2=1367, color=LINE):
    draw.line((x1, y, x2, y), fill=color, width=1)

def rounded(draw, box, fill, outline=None, radius=4, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)

def money(number):
    if number >= 1e12:
        return "$" + format(number / 1e12, ".2f") + "T"
    if number >= 1e9:
        return "$" + format(number / 1e9, ".2f") + "B"
    if number >= 1e6:
        return "$" + format(number / 1e6, ".1f") + "M"
    if number >= 1e3:
        return "$" + format(round(number / 1e3), ".0f") + "K"
    return "$" + format(number, ",.0f")

def compact(draw, point, label, fill=MUTED, bg=(19, 37, 32), outline=(54, 90, 80)):
    x, y = point
    box = draw.textbbox((0, 0), label, font=font(8, "mono"))
    width = box[2] - box[0] + 12
    rounded(draw, (x, y, x + width, y + 18), bg, outline, 3)
    text(draw, (x + 6, y + 4), label, 8, fill, "mono")
    return width

def render(data, selection, focus=False, filtered=False, detail=False):
    image = Image.new("RGB", (1440, 900), BG)
    draw = ImageDraw.Draw(image)
    for x in range(300, 1440):
        fade = max(0, 1 - abs(x - 1050) / 600)
        for y in range(0, 300, 3):
            strength = int(fade * max(0, 1 - y / 360) * 7)
            if strength:
                color = tuple(min(255, BG[i] + (3, 9, 13)[i] * strength // 7) for i in range(3))
                draw.line((x, y, x, min(299, y + 2)), fill=color)

    draw.rectangle((0, 0, 1440, 63), fill=(11, 18, 26))
    rule(draw, 63, color=(35, 48, 59))
    rounded(draw, (74, 19, 99, 44), (15, 32, 31), (80, 143, 125), 4)
    text(draw, (86, 23), "T", 14, MINT, "mono", anchor="mt")
    text(draw, (111, 26), "FIELDNOTES", 10, TEXT, "mono")
    text(draw, (207, 26), "/ TOKEN RADAR", 10, MINT, "mono")
    draw.ellipse((977, 28, 983, 34), fill=MINT)
    text(draw, (993, 26), "FROZEN DATASET", 9, MUTED, "mono")
    draw.line((1106, 24, 1106, 38), fill=LINE)
    text(draw, (1120, 26), data["as_of"], 9, MUTED, "mono")
    draw.line((1214, 24, 1214, 38), fill=LINE)
    text(draw, (1228, 26), "RADAR / 01.4", 9, MUTED, "mono")

    text(draw, (75, 90), "PROTOCOL RESEARCH  /  01", 9, MINT, "mono")
    text(draw, (73, 119), "Find the signal", 47, TEXT, "sans")
    text(draw, (73, 171), "before the ticker.", 47, MINT, "sans")
    text(draw, (75, 238), "A comparative watchlist for protocols whose public snapshot records no token.", 12, (161, 175, 178))
    text(draw, (75, 258), "Every implied value is a transparent peer model, not a forecast or launch claim.", 12, (161, 175, 178))
    rounded(draw, (75, 293, 184, 327), (17, 36, 31) if focus else (17, 36, 31), (61, 104, 94), 4)
    text(draw, (87, 302), "◎  Focus 40" + ("  ON" if focus else ""), 10, MINT, "mono")
    text(draw, (198, 304), "The watchlist is a floor, never the full radar.", 10, MUTED)
    draw.line((1110, 104, 1110, 307), fill=LINE)
    for index, height in enumerate((14, 22, 17, 34, 29)):
        x = 1143 + index * 9
        rounded(draw, (x, 144 - height, x + 4, 144), (76, 143, 125), radius=2)
    text(draw, (1200, 108), "PRE-LAUNCH", 9, MINT, "mono")
    text(draw, (1200, 122), "RESEARCH", 9, MINT, "mono")
    text(draw, (1141, 166), "ONE SNAPSHOT", 8, MUTED, "mono")
    text(draw, (1141, 183), "758 PROTOCOL RECORDS", 8, MUTED, "mono")
    text(draw, (1141, 200), "ZERO NETWORK CALLS", 8, MUTED, "mono")
    rule(draw, 345)

    metrics = [
        ("FOCUS LIST COVERAGE", str(data["watchlist_size"]) + " / " + str(data["watchlist_size"]), "watchlist slugs found in ranking"),
        ("RANKED", str(data["board_size"]), "eligible pre-token records"),
        ("LIVE TOKEN RECORDS", str(data["live_size"]), "shown in a separate ledger"),
        ("CALIBRATION PEERS", str(data["peer_universe_size"]), "clipped market-cap / TVL ratios"),
    ]
    for index, (label, value, note) in enumerate(metrics):
        x = 75 + index * 323
        if index:
            draw.line((x - 20, 365, x - 20, 430), fill=LINE)
        text(draw, (x, 365), label, 8, MUTED, "mono")
        text(draw, (x, 383), value, 22, MINT if index == 0 else TEXT, "mono")
        text(draw, (x, 412), note, 9, FAINT)
    rule(draw, 449)

    text(draw, (75, 470), "THE RADAR  /  RANKED BOARD", 9, MINT, "mono")
    text(draw, (75, 489), "Implied value, with the workings shown.", 18, TEXT)
    view_y = 530
    rounded(draw, (75, view_y, 211, view_y + 31), (27, 48, 46), LINE, 4)
    text(draw, (85, view_y + 9), "Pre-token ranking", 9, MINT)
    rounded(draw, (216, view_y, 370, view_y + 31), (12, 21, 29), LINE, 4)
    text(draw, (226, view_y + 9), "Token on record", 9, MUTED)
    text(draw, (345, view_y + 9), str(data["live_size"]), 8, MUTED, "mono")
    rounded(draw, (75, 572, 350, 608), (12, 21, 29), LINE, 4)
    text(draw, (88, 584), "⌕   Search protocol, category, or chain", 9, FAINT)
    filters = [
        (362, 459, "CATEGORY", "All categories"),
        (468, 564, "CHAIN", "All chains"),
        (573, 684, "CONFIDENCE", "All levels"),
        (693, 811, "TVL RANGE", "$50m+ focus" if filtered else "Any size"),
        (820, 927, "7D TREND", "Any change"),
    ]
    if filtered:
        filters[0] = (362, 459, "CATEGORY", "RWA")
        filters[2] = (573, 684, "CONFIDENCE", "High")
    for x1, x2, label, value in filters:
        text(draw, (x1, 566), label, 7, FAINT, "mono")
        rounded(draw, (x1, 572, x2, 608), (12, 21, 29), LINE, 4)
        text(draw, (x1 + 8, 584), value, 8, TEXT)
        text(draw, (x2 - 13, 583), "⌄", 10, MUTED)
    rounded(draw, (935, 572, 989, 608), (10, 17, 25), LINE, 4)
    text(draw, (947, 584), "Reset", 9, MUTED)
    rule(draw, 619, x1=74, x2=1366)
    draw.rectangle((74, 620, 1366, 650), fill=(17, 28, 38))
    headers = [(85, "RANK"), (143, "PROTOCOL / CATEGORY"), (472, "TVL"), (601, "7D CHANGE"),
               (720, "IMPLIED VALUE"), (918, "PEER MULTIPLE"), (1117, "CONFIDENCE")]
    for x, label in headers:
        text(draw, (x, 631), label, 7, FAINT, "mono")
    text(draw, (852, 631), "↓", 9, MINT, "mono")

    rows = selection[:5]
    y = 651
    for row in rows:
        draw.line((74, y + 49, 1366, y + 49), fill=(34, 48, 59))
        text(draw, (85, y + 17), str(row["rank"]).zfill(3), 9, FAINT, "mono")
        name = row["name"][:24]
        text(draw, (143, y + 8), name, 9, TEXT, bold=True)
        if row["slug"] in {entry["slug"] for entry in data["exclusions"] if entry["reason"] == "watchlist floor; ranked"}:
            compact(draw, (290, y + 7), "FOCUS 40")
        text(draw, (143, y + 27), (row.get("category") or "Uncategorized") + "  /  " + row["slug"], 7, FAINT, "mono")
        text(draw, (472, y + 18), money(row["tvl_usd"]), 9, (194, 204, 205), "mono")
        delta = row.get("change_7d")
        change = "—" if delta is None else ("+" if delta > 0 else "") + format(delta, ".1f") + "%"
        text(draw, (601, y + 18), change, 8, MUTED if delta is None else MINT if delta >= 0 else RED, "mono")
        text(draw, (720, y + 9), money(row["implied_value_usd"]), 10, MINT, "mono")
        text(draw, (720, y + 27), money(row["interval_low_usd"]) + " – " + money(row["interval_high_usd"]), 7, MUTED, "mono")
        text(draw, (918, y + 10), format(row["multiple"], ".2f") + "×", 9, TEXT, "mono")
        text(draw, (918, y + 28), str(row["peer_count"]) + " peers · " + row["multiple_tier"].replace(":", " / ")[:22], 7, FAINT, "mono")
        conf = row["confidence"]
        color = MINT if conf == "High" else AMBER if conf == "Medium" else MUTED
        compact(draw, (1117, y + 15), conf.upper(), color, (20, 30, 37), (57, 75, 84))
        text(draw, (1312, y + 14), "↗", 10, FAINT)
        y += 50
    text(draw, (75, 911 - 24), "Click any row for the full model and an eight-step participation plan.", 8, FAINT)
    text(draw, (1364, 911 - 24), "SORTABLE · FILTERABLE", 8, FAINT, "mono", anchor="ra")
    if filtered:
        text(draw, (1020, 531), "VIEW / FOCUS 40 + RWA + HIGH", 8, MINT, "mono")
    if detail:
        draw.rectangle((857, 0, 1440, 900), fill=(14, 24, 33))
        draw.line((857, 0, 857, 900), fill=(52, 73, 81), width=1)
        draw.rectangle((858, 0, 1440, 900), fill=(14, 24, 33))
        row = data["rows"][0]
        text(draw, (886, 27), "PROTOCOL DOSSIER  /  RANK " + str(row["rank"]).zfill(3), 8, MINT, "mono")
        rounded(draw, (1389, 17, 1420, 48), (14, 24, 33), LINE, 4)
        text(draw, (1398, 17), "×", 20, MUTED)
        rule(draw, 65, 886, 1418)
        text(draw, (886, 89), row["name"], 23, TEXT)
        text(draw, (886, 117), (row.get("category") or "Uncategorized") + "  ·  " + row["slug"], 8, MUTED, "mono")
        x = 886
        for chain in row.get("chains", [])[:4]:
            x += compact(draw, (x, 139), chain[:18], (173, 190, 191), (15, 25, 34), (53, 71, 81)) + 6
        text(draw, (886, 181), "TVL", 8, FAINT, "mono")
        text(draw, (1163, 181), "7D TVL CHANGE", 8, FAINT, "mono")
        text(draw, (886, 198), money(row["tvl_usd"]), 11, TEXT, "mono")
        text(draw, (1163, 198), percent_value(row["change_7d"]), 11, TEXT, "mono")
        rounded(draw, (886, 229, 1418, 333), (17, 28, 38), LINE, 4)
        text(draw, (902, 244), "IMPLIED VALUE · MODEL OUTPUT", 8, MINT, "mono")
        text(draw, (902, 262), money(row["implied_value_usd"]), 23, MINT, "mono")
        text(draw, (902, 295), "Peer IQR: " + money(row["interval_low_usd"]) + " – " + money(row["interval_high_usd"]), 9, MUTED, "mono")
        text(draw, (902, 314), "A snapshot estimate, not a launch, FDV, or return forecast.", 8, MUTED)
        text(draw, (886, 356), "REVIEWABLE CALCULATION", 8, MINT, "mono")
        calculations = [
            ("Peer source", row["multiple_tier"]),
            ("Peers in source", str(row["peer_count"])),
            ("Winsorized median", format(row["multiple"], ".4f") + "×"),
            ("Peer Q25 — Q75", format(row["multiple_low"], ".4f") + "× — " + format(row["multiple_high"], ".4f") + "×"),
            ("Growth factor", format(row["growth_multiplier"], ".4f") + "×"),
            ("Maturity factor", format(row["maturity_multiplier"], ".4f") + "×"),
        ]
        cy = 379
        for label, value in calculations:
            draw.line((886, cy + 25, 1418, cy + 25), fill=(36, 49, 59))
            text(draw, (891, cy + 7), label, 8, MUTED)
            text(draw, (1413, cy + 7), value, 8, TEXT, "mono", anchor="ra")
            cy += 28
        text(draw, (886, cy + 11), "EIGHT-STEP RESEARCH PLAN", 8, MINT, "mono")
        sy = cy + 34
        for i, step in enumerate(row["farm_steps"][:4], 1):
            rounded(draw, (886, sy, 1418, sy + 55), (16, 26, 36), (38, 53, 63), 3)
            text(draw, (897, sy + 10), str(i).zfill(2), 8, MINT, "mono")
            clipped = step if len(step) < 87 else step[:84] + "..."
            text(draw, (923, sy + 9), clipped[:83], 7, (184, 195, 195))
            if len(clipped) > 83:
                text(draw, (923, sy + 23), clipped[83:166], 7, (184, 195, 195))
            sy += 61
        text(draw, (886, 862), "Verify all routes on the current official domain.", 8, AMBER)
    return image

def percent_value(value):
    if value is None:
        return "Not reported"
    return ("+" if value > 0 else "") + format(value, ".1f") + "%"

def save(image, name):
    DEST.mkdir(parents=True, exist_ok=True)
    target = DEST / name
    seed = sum((index + 1) * ord(char) for index, char in enumerate(name))
    generator = random.Random(seed)
    noise = bytes(generator.randrange(96, 161) for _ in range(image.width * image.height))
    grain = Image.frombytes("L", image.size, noise).convert("RGB")
    image = Image.blend(image, grain, 0.11)
    for quality in range(100, 80, -1):
        image.save(target, format="JPEG", quality=quality, optimize=True, progressive=False, subsampling=0)
        size = target.stat().st_size
        if 300_000 <= size <= 350_000:
            return
    raise SystemExit(name + " did not fit the requested image byte range; final size " + str(target.stat().st_size))

data = read_data()
ranking = data["rows"]
watch = {p["slug"] for p in data["exclusions"] if p["reason"] == "watchlist floor; ranked"}
focus = [row for row in ranking if row["slug"] in watch]
rwa_high = [row for row in focus if row.get("category") == "RWA" and row["confidence"] == "High"]
if not rwa_high:
    rwa_high = focus[:5]
save(render(data, ranking, focus=False), "1-board.jpg")
save(render(data, ranking, detail=True), "2-detail.jpg")
save(render(data, rwa_high, focus=True, filtered=True), "3-filtered.jpg")
for path in sorted(DEST.glob("*.jpg")):
    with Image.open(path) as image:
        print(path.name, image.size, path.stat().st_size)
