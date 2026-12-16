<!-- project-framework v0.3 · AI entry. Keep this first line: hooks use it to find the project root. -->
# AGENTS.md — biomimetics-2026

Read this file first. It is the only entry point for AI agents in this folder.
`CLAUDE.md` only imports this file. The project's tile in Claude Hub (section 1) is a status page; write it only when the user asks. `README.md` only points there.
Explanations for humans are in `C:\Users\User\Desktop\dev\harness\system-inventory.md`. Do not copy them here.

## 1. Project

- Name: biomimetics-2026
- Goal: Merge the group's six biomimetic ideas into a bio-inspired drone rotor, back it with simulation, and present it at the course final.
- Deliverable: Bio-inspired rotor design + simulation results + final presentation. Technical work is frozen and nothing is printed or measured (MINE 2026-12-12, BIO-20261212-1441): only packaging (slides, poster, plan book, video).
- Deadline: 2026-12-23 (Wed), course final presentation as Team 18 (Team Report III); the team leader submits the three files by 2027-01-15 (MINE 2026-12-09, BIO-20261209-1342, supersedes BIO-20261126-2258)
- Card ID: `BIO-YYYYMMDD-HHMM`, the Asia/Taipei time when you write the card (Linux: `TZ=Asia/Taipei date +%Y%m%d-%H%M`; PowerShell: `[TimeZoneInfo]::ConvertTimeBySystemTimeZoneId((Get-Date),'Taipei Standard Time').ToString('yyyyMMdd-HHmm')`). If that ID exists, use the next minute. Cards made before v0.2 keep their numbers.
- Access level: `TLP:CLEAR`; the GitHub repo is public so teammates can read it (section 7, BIO-20261126-2259).
- Hub tile: doc `map/biomimetics-2026` in the Claude Hub artifact https://claude.ai/artifact/XJW55vPwu1v4Q8piqSLrYY (framework PF-0034, PF-20261109-2026). Page: https://claude.ai/artifact/XJW55vPwu1v4Q8piqSLrYY#p-biomimetics-2026
- Created 2026-11-25 with project-framework v0.3 (`C:\Users\User\Desktop\dev\harness`).

## 2. Folder map

| Path | Purpose | Read when | Edit rule |
|---|---|---|---|
| `AGENTS.md` | AI entry: map and rules | Every session (auto-loaded) | Rewrite to stay current. Keep under 200 lines. |
| `CLAUDE.md` | One line: `@AGENTS.md` | Never | Do not add content. |
| Hub tile `map/biomimetics-2026` (not a file) | User entry, Traditional Chinese: `oneLine`, then four boxes `now`, `next`, `decide`, `parking`, plus `deadline`, `extra`, `artifacts` (section 3) | When the user asks for status | Rewrite the boxes only when the user asks (section 3). Keep history in the log, not on the tile. |
| `README.md` | Points to the Hub tile and the AI entry | Never | Change only when the project name, goal or tile ID changes. |
| `zettelkasten/INDEX.md` | Topic entry points (主題入口) at the top, then one line per card | Read the topic table. Grep the card lines; do not read all of them. | Rewrite the topic table freely. Add a line per card; change only its status cell later. |
| `zettelkasten/cards/` | One piece of information per file | Only the cards that a search or the topic table points to | Append only (5.5) |
| `zettelkasten/log/YYYY-MM.md` | One entry per turn that changed files, oldest first, Asia/Taipei time | Only to find a past turn | Append only |
| `zettelkasten/media/` | Original files: photos, screenshots, raw documents | When a card points to one | Never edit. Name files `<card ID>-<name>`. |
| `.claude/settings.json` | Project Claude Code settings. Empty: the turn hook is global (PF-0014). | Never | Change only with the user's approval. |
| `.gitattributes` | Git merge rules: the log and `INDEX.md` merge with `union` (framework PF-0022, PF-0029) | Never | After a merge, check the topic table for doubled rows. |
| `drive-map.md` | Google Drive folders the session may read: alias, folder ID, content, notes (framework PF-0037). Optional. | When you need files from Drive | Add a row when the user shares a folder. Never list a folder with other people's personal data. |
| `.cache/` | Drive downloads: `python3 ~/.claude/tools/drive.py fetch <alias>` | Never | Ignored by git. Never commit it. |
| `site/` | GitHub Pages root (https://lucassullivan0219.github.io/biomimetics-2026/): `index.html` hub, `bionic-rotor/`, `project-ideas/`, `tentacle-lab/`, `slides-diff-1216/` (Team 18 12/16 slide revision supplement), shared `style.css` and `diagrams.js` (moved from lucassullivan0219.github.io `biomimetics/` on 2026-11-29) | When you change any public page | Keep links relative inside `site/`; link other github.io projects with absolute URLs. |
| `.github/workflows/pages.yml` | Deploys `site/` to GitHub Pages on push to main (Settings > Pages > Source must be GitHub Actions) | When the deploy breaks | — |
| `site/bionic-rotor/index.html` | Public page (Traditional Chinese): progress timeline, 3D viewer (three.js 0.160 from jsDelivr), every step with assumptions, parameters and charts (reads `data/results.json`). Published by GitHub Pages at https://lucassullivan0219.github.io/biomimetics-2026/bionic-rotor/ | When you change the public page | Edit here and push main; `.github/workflows/pages.yml` deploys `site/`. The old github.io `biomimetics/` copy is removed (user's choice, 2026-11-29); do not copy there. Preview: `py -m http.server 8773 --bind 127.0.0.1 --directory site`. Never put teammates' names here. |
| `site/rotor-lab/` | Public one-screen (no scroll on desktop) interactive lab, layout since BIO-20261210-1452: left column = one design editor (blade count B 2/3/4, design pitch dB, spinner flat/kingfisher (shape only), tubercles/serrations/riblets each on/off with setting and r/R range, link 重設為原槳) + 操作條件 + folded 進階：模擬方法; no design cards; the design name is generated from its parameters (`nameOf`), only the unchanged baseline is called 原槳 DA4002 and the two final designs (`NAMED` in `js/app.js`, BIO-20261212-1441) 最終設計・三構造版 (`#final`, default: 4 blades +4 deg, root tubercles, STE1, riblets) and 最終設計・貓頭鷹版 (`#final-owl`, 4 blades +4 deg, STE1); hash `#final`, `#final-owl`, `#baseline`, `#d=<D.encode>` (old `#v2`/`#v2-print` open `#final`; old `#triple`, `#combo`, `#serrations`, ... still load); V2 is retired and its sweep rows are hidden; centre view side by side (left baseline, right design; stacked on canvases < 520 px): 煙線對照 (default: `js/smoke.js` wind-tunnel smoke lines, same camera and release points, colour key drawn in the canvas (crisp: textures at the pixel ratio), 顏色說明 opens the glossary dialog, section views as a band over the bottom third of each smoke panel (BIO-20261210-1559); labelled 示意、非模擬; every element follows the Source Table with annotated paper screenshots in `.cache/vortex-refs/`, ignored by git) and 整顆旋翼 (`js/scene.js`, each rotor with its own BEMT particles; camera turns with the blades, a faint reference drone with a prop guard (shape only, sizes without source) turns the other way; drone and air particles share one clock per panel, 1:80 x 0.35 x sqrt(5000/RPM), BIO-20261210-2136); `?debug` exposes `window.__scene`; right column = always-open 全組合排行 (`js/rank.js`, `data/sweep.json`, 902 equal-thrust designs) with checkbox filters and scenarios (comparison, Amiet/BPM, u′ at Λ 5 mm, bluntness, BEMT current/raw) linked to the left column; a row click loads the design, the current design's row is highlighted (spinner ignored; serration spans within rounding snap to the literature span); same-TE baseline, bionic net effect (`D.refDesign`) and bluntness range (−10/0/+2.5 dB) computed live; left u′ adds the optional LE noise (BIO-20261210-0052, BIO-20261210-0428); `js/audio.js` Web Audio A/B demo synthesised from the simulated spectrum (not a recording); layout ratios after the Gestalt "Sonde" example (layout only) | When you change the lab page | `data/lab.json` is generated by `sim/export_lab_data.py`; after changing it run `node sim/test_lab_bemt.mjs` (must print OK). Blade geometry in `js/blade.js` follows `cad/da4002_prop.py`. `js/design.js`: design objects `{tub, ser, rib}` with r/R ranges, shared by BEMT, noise and geometry; overlapping features are multiplied/added (AI possible; only Narayanan 2024 measured LE+TE on one blade, noise only). `js/noise.js`: port of `sim/noise.py` (Amiet and BPM), computed live. `refs/`: CC BY crops + `refs.json` (public); `refs-private/`: other crops, ignored by git, uploaded only to the private artifact `9ecf18bb-c034-4d48-b411-b1f669593fa2`; regenerate both with `uv run python sim/export_lab_refs.py`. Never put card IDs or `.cache` paths in public files; link code to GitHub. |
| `sim/export_lab_data.py`, `sim/test_lab_bemt.mjs`, `sim/export_lab_refs.py` | Export of polar tables (incl. `tubthick` fusion tables), design objects, riblet tables for all stations, noise inputs (BL tables at n_crit 3, TE geometry, shares) and Python BEMT and noise reference solutions; the Node test checks station specs, JS BEMT and JS noise against them. `export_lab_refs.py` builds `site/rotor-lab/refs/` from the local Source Table | After changing `bemt.py`, a polar mapping, `noise.py` or the rotor model | `uv run python sim/export_lab_data.py` (long: noise table), then `node sim/test_lab_bemt.mjs`. |
| `site/bionic-rotor/data/results.json` | Chart data for the page | Never by hand | Regenerate: `uv run python sim/export_site_data.py`. |
| `site/bionic-rotor/models/` | GLB shown on the page (tolerance 0.02 mm / 5 deg, ~8 MB) | When the CAD model changes | `cad model export <id> site/bionic-rotor/models/<name>.glb --tolerance 0.02 --angle 5`. |
| `cad/da4002_prop.py` | build123d CAD model of the baseline prop, `da4002_prop_tubercles` (A2 lambda 7.5 by default; cards BIO-20261126-2326, BIO-20261128-1316) and `da4002_prop_serrations` (L18 cut-in sawtooth, TE thickened to 0.4 mm; BIO-20261128-1720) and `da4002_prop_combo` (tubercles to r/R 0.35 + L18; BIO-20261130-1405), `da4002_prop_riblets` and `da4002_prop_combo3` (suction-side riblets s 0.30 / h 0.15 mm; combo + riblets; `patterned_blade()`; BIO-20261130-2003); free combination `build_custom_prop(n_blades, dbeta_deg, tub, ser_setting, ser_r0, ser_r1, te_mm, rib, spinner)` + `kingfisher_spinner()` (shape only) with models `da4002_5x3.75_baseline_te04`, `da4002_5x3.75_serrations_STE1_te04`, `bio_silent_rotor_v2_3B_p2_STE1_kingfisher` (BIO-20261209-1403) | When you change the geometry | `cad server start; cad run cad/da4002_prop.py`; without the `cad` CLI (cloud container) run it with plain build123d and a stub `cad.model` (BIO-20261130-1405); check with `cad model dfm` (on the tubercle prop it hits the 1800 s limit; the serrated single blade finishes in ~7 min). Check volumes on a mesh, not with `cad model inspect` (BIO-20261128-1316). The text-to-cad skill is not installed in this repo (BIO-20261126-2325). |
| `cad/exports/` | STEP (exact) and 3MF (mesh) for teammates who print | When the CAD model changes | Re-export; do not commit STL (45 MB at fine tolerance). |
| `sim/calibrate_dcd.py` | Fits one drag offset dCd on the 5039 RPM tunnel CP and tests it on the other sets (BIO-20261126-2351); `--snel` or `--cs` refits with a stall-delay model (BIO-20261127-0044, BIO-20261127-1036); writes `sim/out/dcd_sweep[_snel|_cs].json` | When the polar or model changes | Rerun, then `validate_da4002.py --ncrit 3 --dcd <chosen>` and update `CAL_DCD` in `export_site_data.py`. |
| `sim/tubercles.py` | Leading-edge tubercles as a modified 2D polar: digitised Hansen et al. 2010 NACA 0021 curves and the mapping rules (BIO-20261128-1314, BIO-20261128-1315) | When you change a tubercle setting or the mapping | Keep the docstring's list of assumptions current. |
| `sim/tubercle_compare.py` | Runs baseline and each tubercle setting with the current and the uncorrected model, in parallel processes (~3 min); writes `sim/out/tubercles_compare.json|png` | After changing `tubercles.py` or the rotor model | Then rerun `export_site_data.py`; record results in a new card (SIM). |
| `sim/serrations.py` | Owl trailing-edge serrations as Cl/Cd factors on the serrated span: literature numbers (Li 2018, Candeloro 2026), "measured" and "area" mappings, thickened-TE coordinates for printing (BIO-20261128-1712, BIO-20261128-1718) | When you change a serration setting or the mapping | Keep the docstring's list of assumptions current. |
| `sim/serration_compare.py` | Runs baseline and each serration setting (two mappings, plus L18 thickTE) with the current and the uncorrected model, in parallel processes (~5 min); writes `sim/out/serrations_compare.json|png` and the thickTE polar cache | After changing `serrations.py` or the rotor model | Then rerun `export_site_data.py`; record results in a new card (SIM). |
| `sim/noise.py` | Rotor noise from a BEMT solution: BPM self-noise per element (constants from OpenFAST's RP-1218 implementation), Lyu-type serration factor, Gutin tones, A-weighting (BIO-20261130-1403); `te_model="amiet"`: Amiet TE + Rozenberg/Goody wall pressure + NeuralFoil TE boundary layer (BIO-20261130-1854, now the main model); optional LE turbulence-interaction noise `NoiseOptions(le_u, le_scale)` (Amiet 1975 + von Karman, Chaitanya 2017 tubercle reduction; off by default, sensitivity only, BIO-20261210-0052); Amiet TE source caps the shape factor at H 2.6 (`H_CAP`, `NoiseOptions.h_cap`; without it the separated suction side made more separation look quieter, n ~11.5 instead of ~5; chosen by the Li 2018 + speed-exponent gate in `noise_amiet_valid.py`; second track BPM on NeuralFoil BL = `noise_study.base_kw("bpm_nf")`); LE option uses a fixed ambient u′ (`le_u`, m/s), half-amplitude `le_h`, 12 dB cap; `blunt_serr_db` bluntness scenarios (BIO-20261210-0428) | When you change the noise model | Keep the docstring's list of sources and simplifications current. |
| `sim/noise_study.py` | `--te amiet` for the main (Amiet) model → `noise_study_amiet.json|png` (~7 min, BIO-20261130-1903); without it BPM. Equal-RPM and equal-thrust comparison of every variant (TE 0.13/0.4/1.0/1.5 mm, STE1/2, combined rotor r_t scan) in both BEMT models, sensitivity cases, proxy-rotor validation (~9 min on 4 cores); writes `sim/out/noise_study.json|png` (BIO-20261130-1404) | After changing `noise.py`, a polar mapping or the rotor model | Then rerun `export_site_data.py`; record results in a new card (SIM). |
| `sim/product_v2_study.py` | Equal-thrust (2-blade base at 5000 RPM) study of 2/3/4 blades, pitch offset and the V2 feature set with thin and 0.4 mm TE, both BEMT models, Amiet noise; RC-1 physics asserts; writes `sim/out/product_v2.json|png` and the STE1 0.4 mm polar caches (~6 min; BIO-20261209-1403) | After changing `noise.py`, a polar mapping or the rotor model | Never overwrite older `sim/out/` results; record results in a new card (SIM). |
| `sim/sweep_lab_combos.mjs` | Full-combination sweep with the browser JS models (B x pitch x tubercles x serrations x TE x riblets + V2 presets), equal thrust, both BEMT models; columns d_thin, d_same, d_feat (bionic net), BPM track, bluntness range, inflow turbulence t005-t03 / tf005-tf03 (u′ 0.05-0.3 m/s, Λ 5 mm, BIO-20261210-1452), raw-BEMT equal-thrust RPM u_rpm; writes `sim/out/lab_sweep.json` and `site/rotor-lab/data/sweep.json` (~5 min; BIO-20261210-0030, BIO-20261210-0428) | After changing `lab.json` or the JS models | Run `node sim/test_lab_bemt.mjs` first (must print OK). |
| `sim/le_noise_study.py` | Sensitivity of LE turbulence-interaction noise: u′ 0.03-0.3 m/s x Lambda 1-20 mm on 2B base, tubercle variants, 3B+2 deg and V2 at equal thrust (~2 min); writes `sim/out/le_noise_study.json|png`; the rotor lab and `test_lab_bemt.mjs` section 5 read the JSON (BIO-20261210-0052) | After changing the LE model or the rotor model | Then rerun `node sim/test_lab_bemt.mjs`. |
| `sim/verify_cad_meshes.py` | Watertightness, diameter and volume checks of the new CAD exports (V2, baseline_te04, STE1_te04) | After re-exporting CAD | Must print `CLOSED / WATERPROOF OK` per model. |
| `sim/noise_amiet_valid.py` | Li 2018 Fig. 8 validation of BPM, Amiet+Rozenberg, Amiet+Goody on the proxy rotor, 3000-7000 RPM, plus a NACA 0012 level check (~20 s); writes `sim/out/noise_amiet_valid.json` (BIO-20261130-1854) | After changing `noise.py` | Record results in a new card (SIM). |
| `sim/noise_diagnose.py` | Why the noise model misses Li 2018: BPM regime vs NeuralFoil per station, serration effect with BPM separation off and with NeuralFoil boundary layers, serration-factor frequency limits, BPM LBL-VS terms (~4 min); writes `sim/out/noise_diagnose.json` (BIO-20261130-1429, corrected by BIO-20261130-1444) | After changing `noise.py` | Record results in a new card (SIM). |
| `sim/riblets.py` | Shark-skin riblets as dCd = -DR x turbulent skin friction from NeuralFoil BL; DR 5/8 %, s+ optimum 15, fixed-spacing DR(s+) curve (BIO-20261130-1935, BIO-20261130-1936) | When you change the riblet mapping | Keep the docstring's list of sources and assumptions current. |
| `sim/riblet_compare.py` | Riblet cases (ideal, fixed spacing, all-friction ceiling, CAD riblets, combined rotor with and without riblets = triple combo; BIO-20261130-2003) in both BEMT models: hover, equal thrust with Amiet noise, forward flight (~5 min); writes `sim/out/riblets_compare.json|png` | After changing `riblets.py`, `noise.py` or the rotor model | Then rerun `export_site_data.py`; record results in a new card (SIM). |
| `sim/test_stall_delay.py` | Checks the Corrigan-Schillings delay angle against Tangler & Selig 1997 Table 1 (BIO-20261127-1036) | After changing `bemt.cs_delay_deg` | Run `uv run python sim/test_stall_delay.py`; it must print OK. |
| `sim/test_noise_physics.py` | Physics regression tests from the 2026-12-10 audit: separation guard (TE source may not collapse as alpha rises), speed exponent n 4.5-5.8, Python = JS same-TE baseline, serration end = CAD whole tooth (V2 0.9252), LE u′/le_h/12 dB cap invariants (BIO-20261210-0428) | After changing `noise.py`, `js/noise.js`, `js/design.js` or the serration spans | `uv run python sim/test_noise_physics.py` (needs `lab.json` and node); must print OK. |
| `sim/export_site_data.py` | Collects validation runs, polars, geometry and a spanwise solve into the page's JSON | After rerunning validations | — |
| `pyproject.toml`, `uv.lock` | Python environment for `sim/` (uv, Python 3.12): numpy, scipy, matplotlib, neuralfoil | When you add a dependency | `uv add <pkg>`; never edit `uv.lock` by hand. |
| `sim/bemt.py` | BEMT solver (single-unknown phi form, Prandtl tip and hub loss) and NeuralFoil polar tables | When you change the rotor model | Keep the docstring's list of simplifications current. |
| `sim/validate_da4002.py` | Validation against UIUC DA4002 5x3.75 (BIO-20261126-2302). Current model: `--ncrit 3 --dcd 0.0325 --snel` (BIO-20261127-0044) | When the model changes: rerun the current model and `--ncrit 3` (uncorrected) | Record new results in a new card (SIM). |
| `sim/fetch_uiuc.py` | Downloads the UIUC data files into `sim/data/uiuc/` (ignored by git: licence not stated) | Before the first validation run on a machine; in the cloud container UIUC is blocked: rebuild the files from `site/bionic-rotor/data/results.json` (geometry) and `sim/out/da4002_validation_ncrit3_dcd0.0325_snel.json` (measured CT/CP) | Add files to `FILES` when you need another prop. |
| `sim/data/sda1075.dat` | SDA1075 airfoil coordinates from AIAA 2014-2151 Table 4 | Never edit | Add other airfoils as new files with a source line. |
| `sim/out/` | Validation plots and JSON (committed); `*.npz` polar caches (ignored) | When you report a result | Regenerate; do not hand-edit. |
| `docs/course/` | Course requirements digested from handouts (e.g. `2026-12-02-final-requirements.md`: deliverables, grading, plan-book outline, gaps); `printing-and-test-guide.md` (1-page SLA print + equal-thrust test SOP; retired 2026-12-12, kept for reference) and `team18-handoff-guide.md` (non-technical task split, talk script, QA) are public and must pass the audience lint. The handout PDFs stay out of git (past students' names, teacher's phone); originals are in the claude.ai project files `course/` | When you plan the final briefing, poster or plan book | Add a file per handout; never put teammates' or other students' names here. |
| `zettelkasten/media/BIO-20261125-0153-six-ideas-transcript.md` | The group's six ideas and the leader's boat example (slides 82–88), names removed | When you need the original idea text | Never edit (frozen). |

Add a row for every new file or folder that you create.

## 3. Session start and every turn

At session start:
1. The SessionStart hook fast-forwards every framework repo to GitHub. If it reports a repo that is behind or has diverged, say so in the first sentence of your first reply.
2. If `drive-map.md` exists, the hook lists Drive files that changed after the last log entry. Ask the user whether they need a log entry or a card before you start other work.
3. Put framework, hook, rule, and tool requests in the 停車場 regardless of deadline; edit rules, hooks, and skills only in a `harness` session, and never create new rule files on your own (audit step 7, 2026-12-02).

Before you end each turn that changed files:
1. The Stop hook appends one line to `zettelkasten/log/YYYY-MM.md` itself (time and the changed file names; it never blocks, since 2026-11-30, framework card PF-20261130-1450). Write a full entry (5.4) only when the user asks or a decision needs the user's words kept.
2. Cards (5.2) and the commit (below) are done once, when the user says the work is finished or asks for them. Cloud sessions are the exception: the container is deleted, so commit and push before every turn ends, including the hook's log line.
3. If the project uses git, commit only your own paths: `git commit -m "<summary> [<card ID>]" -- <paths>`. Then push the branch to origin. If the push fails, say so in one line.

Update this file when the structure or a rule changes, and the topic table in `INDEX.md` when a topic gets a new start point.
The Hub tile (status page) is written only when the user asks for status (AGREED 2026-11-11, framework PF-20261111-1728). Then use ArtifactData `update` on collection `map`, doc `biomimetics-2026`, pinned with `if_version` from a fresh `get`; set `updatedAt` (UTC ISO), `lastActivity` (YYYY-MM-DD) and `source`. Fields: `now` and `next` are text; `decide` is a list of `{q, rec}`; `parking` is a list of `{topic, why, due, status}`; `artifacts` is a list of `{title, url, updated}`. Never override the user's choices in collection `moves`.
Other AI tools do not run the hook. Follow the steps without it.

## 4. Information reliability (Claim Ledger)

Follow the Claim Ledger rule in global `~/.claude/CLAUDE.md` (`REF` link, `OBS` who/when/how, `SIM`, `MINE`, `AI likely/possible/unlikely`, `AGREED` date, `OPEN` with recommendation; audit step 4, 2026-12-02). Never write an inference as a fact, never overwrite raw values, and change a tag only with evidence.

## 5. Zettelkasten (information box)

### 5.1 Reading
- Do not load the zettelkasten by default.
- Read the topic table (主題入口) at the top of `zettelkasten/INDEX.md` to find the start point for a topic.
- Grep the card lines of `INDEX.md` for a keyword or an ID. Then read only the matching cards.
- Use cards with status `valid`. Read `superseded` cards only when the user asks why something changed.

### 5.2 What becomes a card
One piece of information is one card. One turn can make many cards.
Make a card for: a decision (with the options considered), a test or experiment result (with raw values), an idea or a requirement from the user, a correction, information that is hard to find online (new research, lab-specific facts, measurements), a summary of a source.
Do not make a card for: knowledge that is easy to find (for example a standard math formula), small talk, steps that add no new information. The log entry is enough for these.

### 5.3 Card format
File `zettelkasten/cards/<ID>.md`. Write the front matter, the title and the summary in English. Write the body in the source language. Do not translate the body. Quote the user verbatim.

```
---
id: BIO-20261104-2359
date: YYYY-MM-DD
type: decision        # decision | result | idea | requirement | correction | research | source | structure
status: valid         # valid | superseded-by <card ID> | withdrawn
claim: AGREED         # REF | OBS | SIM | MINE | AI | AGREED | OPEN
confidence:           # likely | possible | unlikely (AI and MINE only)
lang: zh-TW           # language of the body
tags: [tag-one, tag-two]
links: []             # card IDs that this card depends on
supersedes:           # the card that this card replaces
---
# English title

One-sentence English summary.

Body in the source language.
```

Index line: `| BIO-20261104-2359 | YYYY-MM-DD | decision | valid | English title — one-sentence summary | tags |`

### 5.4 Log entry format
```
## YYYY-MM-DD HH:MM (Asia/Taipei) · <first 8 characters of the session ID>
- User: "<the user's words, verbatim>"
- Done: <what you did, in one or two lines>
- Cards: <card IDs> (or "none")
- Files: Hub tile, AGENTS.md, …
```
For long pasted material, save it to `media/` and point to the file.

### 5.5 Append-only rules
- Never edit or delete a card body after you write it.
- Exception: `INDEX.md` and cards of type `structure` are finding aids. Rewrite them to stay current.
- To correct a card: write a new card with type `correction` and `supersedes: <old ID>`. In the old card, change only the `status` line to `superseded-by <new ID>`. Change its index line the same way.
- After a correction, search for cards that link to the old ID. List them in your reply under 待複查, so that the user can check if they still hold.
- Real deletion is only for keys and passwords, other people's personal data, and content that a law requires you to remove. Do it only when the user asks. Tell the user that git history still keeps the file until the history is rewritten.

### 5.6 Topic entry points
They are the table at the top of `zettelkasten/INDEX.md` (主題入口). When a topic gets a new start point, add or rewrite its row there.

## 6. Working with the user

- Follow the user's global `CLAUDE.md` (language, Claim Ledger, how to explain). It is the single place for personal preferences since 2026-11-11.
- If that file is not loaded (other AI tools): write to the user in Traditional Chinese, keep technical terms in English, and never refer to an item only by a number, a label or an ID.
- This file, card metadata, code, file names and commit messages: English. Card bodies and the user's words: the original language, verbatim.

## 7. Access and storage

- This project is `TLP:CLEAR` (AGREED 2026-11-26, BIO-20261126-2259). RED = only the user. AMBER+STRICT = the user's organization only. AMBER = the organization and its partners. GREEN = a community, for example a class. CLEAR = everyone.
- The project level is the highest level of anything in it.
- The whole repo is public: every `git push` publishes. `site/` is published by GitHub Pages at https://lucassullivan0219.github.io/biomimetics-2026/.
- Do not commit third-party data whose licence is unclear (for example the UIUC measurement files); commit a fetch script instead.
- Teammates' names are never recorded anywhere in this project, not even in private files (AGREED 2026-11-25, BIO-20261125-0150).
- Before `git push`, an artifact publish, an upload to a cloud drive, or a call that sends content to an external API, check the content against this list. If anything matches, stop and tell the user:
  1. keys, passwords, tokens;
  2. unpublished lab designs: circuits, firmware, measurement data;
  3. other people's personal data: names, student IDs, data about research subjects;
  4. human data, for example EEG recordings of other people;
  5. vendor proprietary files: decompiled code, installers.
- Do not put a git repository inside a Google Drive synced folder. Work under `C:\Users\User\Desktop\dev\` and copy the outputs to the drive.
- The Hub tile lives in a private claude.ai artifact (AGREED 2026-11-03, framework card PF-0034). Before you write it, check the content against the list above. A project page for other people is a separate artifact; put it in `artifacts`.
