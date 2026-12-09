"""Evidence screenshots for the rotor-lab page (site/rotor-lab/refs/refs.json and the crops).

Reads the local Source Table (.cache/vortex-refs/SOURCE-TABLE.md, ignored by git) and the annotated paper crops
next to it. Only crops of papers with an open licence (CC BY or US-government public domain) are copied to site/rotor-lab/refs/ (public).
All other crops go to site/rotor-lab/refs-private/ (ignored by git): they are uploaded only to the private
claude.ai artifact; the public page shows a grey box with the figure number and the DOI instead.

Run: uv run python sim/export_lab_refs.py
"""
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / ".cache" / "vortex-refs"
PUB = ROOT / "site" / "rotor-lab" / "refs"
PRIV = ROOT / "site" / "rotor-lab" / "refs-private"

# open = may be copied to the public page; lic = what the page shows
PAPERS = {
    "hansen2016": dict(short="Hansen et al. 2016", cite="Hansen, Rostamzadeh, Kelso & Dally 2016, J. Fluid Mech. 788: 730–766",
                       doi="10.1017/jfm.2015.611", lic="© Cambridge University Press", open=False),
    "hansen2010": dict(short="Hansen et al. 2010", cite="Hansen, Kelso & Dally 2010, 17th Australasian Fluid Mechanics Conference, paper 329",
                       url="https://people.eng.unimelb.edu.au/imarusic/proceedings/17/329_Paper.pdf",
                       lic="授權未標示", open=False),
    "hasheminejad2014": dict(short="Hasheminejad et al. 2014", cite="Hasheminejad, Mitsudharmadi & Winoto 2014, 19th Australasian Fluid Mechanics Conference",
                             lic="授權未標示", open=False),
    "rostamzadeh2012": dict(short="Rostamzadeh et al. 2012", cite="Rostamzadeh, Kelso, Dally & Hansen 2012, 18th Australasian Fluid Mechanics Conference",
                            lic="授權未標示", open=False),
    "pereztorro2017": dict(short="Pérez-Torró & Kim 2017", cite="Pérez-Torró & Kim 2017, J. Fluid Mech.（作者接受稿）", lic="授權未標示", open=False),
    "avallone2016": dict(short="Avallone et al. 2016", cite="Avallone, Pröbsting & Ragni 2016, Phys. Fluids 28: 117101",
                         doi="10.1063/1.4966633", lic="© AIP Publishing", open=False),
    "avallone2018": dict(short="Avallone et al. 2018", cite="Avallone, van der Velden, Ragni & Casalino 2018, J. Fluid Mech. 848: 560–591",
                         doi="10.1017/jfm.2018.377", lic="CC BY 4.0", open=True),
    "choi1993": dict(short="Choi, Moin & Kim 1993", cite="Choi, Moin & Kim 1993, J. Fluid Mech. 255: 503–539",
                     doi="10.1017/S0022112093002575", lic="© Cambridge University Press", open=False),
    "endrikat2021": dict(short="Endrikat et al. 2021", cite="Endrikat, Modesti, García-Mayoral, Hutchins & Chung 2021, J. Fluid Mech.（作者接受稿）",
                         lic="授權未標示", open=False),
    "narayanan2024": dict(short="Narayanan et al. 2024", cite="Narayanan, Singh, Kant & Narayanmurthy 2024, Int. J. Aeroacoustics（2024 線上先行版，Vol. 0(0) 1–14）",
                          doi="10.1177/1475472X241306316", lic="© The Author(s)，SAGE", open=False),
    "li2024": dict(short="Li et al. 2024", cite="Li, Yang, Li, Arcondoulis, Noack & Liu 2024, Phys. Fluids 36(2): 027142（作者接受稿）",
                   doi="10.1063/5.0190338", lic="CC BY（Bristol 研究庫作者接受稿；正式版 © AIP Publishing）", open=True),
    "candeloro2022": dict(short="Candeloro et al. 2022", cite="Candeloro, Ragni & Pagliaroli 2022, Fluids 7(8): 279（回顧文章）",
                          doi="10.3390/fluids7080279", lic="CC BY 4.0", open=True),
    "zawodny2016": dict(short="Zawodny et al. 2016", cite="Zawodny, Boyd & Burley 2016, AHS 72nd Annual Forum（NASA NTRS 20160009054）",
                        url="https://ntrs.nasa.gov/citations/20160009054", lic="美國政府著作（NASA 公眾領域）", open=True),
}
SECTIONS = {"T": "瘤突", "S": "鋸齒尾緣", "R": "鯊魚皮溝槽", "F": "疊加（同一半徑有多種構造）", "B": "多葉片低轉速構型"}
STATUS = {"✅": "畫", "⚠️": "畫，加註", "⬜": "灰色：無來源", "❌": "不畫"}
SCRUB = [(re.compile(r"subagent ?的推算"), "本專案的推算"), (re.compile(r"`[^`]*\.png`"), ""),
         (re.compile(r"\.cache/[^ ）)]*"), ""), (re.compile(r"（AGREED [^）]*）"), ""), (re.compile(r"(?<=[一-鿿]) (?=本專案)"), "")]


def loc_label(loc):
    m = re.fullmatch(r"(fig|p|table)(\d+)", loc)
    if not m:
        return loc
    return {"fig": "Fig. ", "p": "p. ", "table": "Table "}[m[1]] + m[2]


def clean(t):
    t = re.sub(r"!\[\]\([^)]*\)", "", t)
    for rx, rep in SCRUB:
        t = rx.sub(rep, t)
    return re.sub(r"\s+", " ", t).strip(" ，、;；")


def parse_rows(md):
    rows, sec = [], None
    for line in md.splitlines():
        if line.startswith("## "):
            sec = next((k for k, v in SECTIONS.items() if line[3:].startswith(v[:2])), sec)
        if not line.startswith("| ") or line.startswith("| #") or line.startswith("| 列") or line.startswith("|---"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        rid = cells[0]
        if not re.fullmatch(r"[TSRFB]\d+b?", rid):
            continue
        files = re.findall(r"!\[\]\(([^)]+)\)", line) + re.findall(r"`([A-Z0-9]+_[a-z0-9]+_[a-z0-9]+)`", line)
        files = [f if f.endswith(".png") else f + "_crop.png" for f in files]
        if rid.startswith("F"):  # fusion rows: [row, content, screenshots, used on page]
            row = dict(id=rid, sec="F", text=clean(cells[1]), status="", note=clean(cells[3]))
        else:  # [row, element, status, evidence, screenshots]
            st = next((v for k, v in STATUS.items() if cells[2].startswith(k)), clean(cells[2]))
            if "文字" in cells[2]:
                st = "文字註記"
            row = dict(id=rid, sec=rid[0], text=clean(cells[1]), status=st, note=clean(cells[3]))
        row["files"] = list(dict.fromkeys(files))
        rows.append(row)
    return rows


def main():
    md = (SRC / "SOURCE-TABLE.md").read_text(encoding="utf-8")
    rows = parse_rows(md)
    PUB.mkdir(parents=True, exist_ok=True)
    PRIV.mkdir(parents=True, exist_ok=True)
    for d in (PUB, PRIV):
        for f in d.glob("*.png"):
            f.unlink()
    figs, n_pub, n_priv, missing = {}, 0, 0, []
    for r in rows:
        out = []
        for f in r["files"]:
            m = re.match(r"[A-Z0-9]+_([a-z]+\d{4})_([a-z]+\d+)_(crop|page)\.png$", f)
            src = SRC / f
            if not m or not src.exists():
                missing.append(f)
                continue
            paper, loc = m[1], m[2]
            p = PAPERS[paper]
            if f not in figs:
                shutil.copy2(src, (PUB if p["open"] else PRIV) / f)
                n_pub += p["open"]
                n_priv += not p["open"]
                figs[f] = 1
            out.append(dict(f=f, paper=paper, loc=loc_label(loc), pub=p["open"]))
        r["files"] = out
    data = dict(
        note="論文原頁截圖：紅框是圖、黃色是原句、上方紅條是本專案加的列號。只有開放授權（CC BY 或美國政府公眾領域）的截圖放在公開網頁；"
             "其他截圖只放在私人頁面，公開頁顯示灰框、圖號與 DOI。",
        sections=SECTIONS, papers=PAPERS, rows=rows)
    (PUB / "refs.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"rows {len(rows)}, public crops {n_pub}, private crops {n_priv}, missing {missing}")


if __name__ == "__main__":
    main()
