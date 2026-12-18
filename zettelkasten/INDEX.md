# Zettelkasten index — biomimetics-2026

Rules for AI agents. Read the topic table first. Do not read all card lines: grep them for a keyword or an ID, then open only the matching cards. Use cards with status `valid`. Read `superseded` cards only when the user asks why something changed. Card format and append-only rules: `../AGENTS.md` section 5.

## 主題入口 (topic entry points)

Rewrite this table freely. One row per topic: the words people use for it, and the cards to open first.

| Keywords or situation | Start here |
|---|---|
| 目標、使用者要什麼 | BIO-20261125-0149 |
| 專案設定、隱私、發布、公開 | BIO-20261126-2259 |
| 方向：無人機仿生旋翼 | BIO-20261125-0151 |
| 前人研究、商業產品 | BIO-20261125-0152 |
| 組內六個構想原文 | BIO-20261125-0153 |
| 流體模擬方法、CFD、能不能跑 | BIO-20261125-0154, BIO-20261126-2300 |
| 規格、成功標準、基準槳、分工（grill） | BIO-20261125-0207 |
| 期末報告日期、截止 | BIO-20261209-1342 |
| 需求證據、噪音投訴、法規 | BIO-20261126-2301 |
| BEMT 模擬、目前採用的模型、升力修正、Snel、Corrigan–Schillings | BIO-20261127-0044, BIO-20261127-1036 |
| 基準槳驗證、DA4002、n_crit、阻力校正 | BIO-20261126-2351, BIO-20261126-2302 |
| 仿生特徵（瘤突、鋸齒）計畫、下一步 | BIO-20261128-1116 |
| 鯨魚瘤突：文獻參數、BEMT 結果、推力損失、CAD | BIO-20261128-1315, BIO-20261128-1314, BIO-20261128-1316 |
| 貓頭鷹尾緣鋸齒：文獻參數、BEMT 結果、推力損失、CAD、尾緣加厚、列印 | BIO-20261128-1718, BIO-20261128-1712, BIO-20261128-1720 |
| 3D 模型、CAD、列印、建模 skill、組合槳模型、V2 模型 | BIO-20261209-1510, BIO-20261126-2326, BIO-20261126-2325, BIO-20261130-1405 |
| 最終產品 V2（3 葉、同推力降噪）、葉片數文獻、全組合排行、仿生淨效果、鈍尾緣三情境 | BIO-20261210-0428, BIO-20261210-0045, BIO-20261209-1511 |
| 噪音預測、Amiet、壁壓頻譜、同推力比較、−2 dB 判定、誤差棒、報告寫法、分離假象修正（H 上限 2.6） | BIO-20261210-0428, BIO-20261130-1903, BIO-20261130-1854, BIO-20261130-1404, BIO-20261130-1403 |
| 噪音模型驗證、為什麼對不上 Li 2018、模擬假設與限制、其他模擬方法 | BIO-20261130-1854, BIO-20261130-1845, BIO-20261130-1444, BIO-20261130-1429, BIO-20261130-1404 |
| 組合槳（槳根瘤突＋外段鋸齒）、瘤突終止位置 | BIO-20261130-1404, BIO-20261130-1405 |
| 尾緣壁厚（0.4 / 1 / 1.5 mm）、鈍尾緣噪音、實測要公平比較 | BIO-20261130-1903, BIO-20261130-1404, BIO-20261128-1720 |
| 噪音模型文獻、Ning 2017、Lyu、Howe | BIO-20261130-1403, BIO-20261128-1712 |
| 進氣紊流 u′、前緣噪音、瘤突為何不降噪（敏感度） | BIO-20261210-0428, BIO-20261210-0036 |
| 鯊魚皮溝槽、riblet、s+、層流、摩擦阻力、溝槽列印 | BIO-20261130-1936, BIO-20261130-1935, BIO-20261130-2003 |
| 三合一槳（瘤突＋鋸齒＋溝槽）、溝槽 3D 模型 | BIO-20261130-2003, BIO-20261130-1405 |
| 互動實驗室 rotor-lab：版面、設計命名、左右對照、全組合排行的篩選與紊流情境 | BIO-20261210-1452, BIO-20261209-0217, BIO-20261209-0301 |
| 翠鳥 500 系新幹線、−70% / −30% 出處 | BIO-20261130-1937 |
| 交付物階段、技術凍結、不列印、V2 退場、三構造版／貓頭鷹版 | BIO-20261212-1441 |
| 期末繳交、營運計畫書、宣傳單張、評分、報告長度、課程講義 | BIO-20261203-1806, BIO-20261203-1805, BIO-20261203-1807 |

## Cards

| ID | Date | Type | Status | Title — summary | Tags |
|---|---|---|---|---|---|
| BIO-20261125-0149 | 2026-11-25 | requirement | valid | User's goals for the biomimetics course project — contribute, practice a prototype, focus on real need | goal, course, prototype |
| BIO-20261125-0150 | 2026-11-25 | decision | superseded-by BIO-20261126-2259 | Intake choices for biomimetics-2026 — private repo, TLP:RED, site/ to github.io, prefix BIO, names deleted | intake, project-setup, privacy |
| BIO-20261125-0151 | 2026-11-25 | decision | valid | Direction: bio-inspired drone rotor; printing handed to teammates — chosen over fan and boat | direction, drone-rotor, scope |
| BIO-20261125-0152 | 2026-11-25 | research | valid | Prior art: bio-inspired drone rotors — owl studied, humpback mixed, shark only on wings, no triple combo found | prior-art, drone-rotor |
| BIO-20261125-0153 | 2026-11-25 | source | valid | The group's six top-voted ideas plus the leader's boat example — transcript without names | six-ideas, source |
| BIO-20261125-0154 | 2026-11-25 | research | valid | Fluid simulation methods for rotors — BEMT to LBM, trade-offs, gaps to reality, what this hardware can run | cfd, simulation, aeroacoustics |
| BIO-20261125-0207 | 2026-11-25 | decision | valid | Grill round 1: all six recommendations accepted — simulation pipeline as prototype, -2 dB target, UIUC baseline | grill, scope, success-criteria |
| BIO-20261125-0301 | 2026-11-25 | decision | valid | Where each simulation runs, given the laptop's RTX 3060 — BEMT in cloud, FluidX3D on laptop, OpenFOAM on hold | hardware, simulation-plan, fluidx3d |
| BIO-20261126-2258 | 2026-11-26 | decision | superseded-by BIO-20261209-1342 | Final presentation date: 2026-12-16 — replaces tentative 2027-01-08 | deadline, schedule |
| BIO-20261126-2259 | 2026-11-26 | correction | valid | Repo stays public (TLP:CLEAR) so teammates can read it — names still never recorded | intake, privacy, visibility |
| BIO-20261126-2300 | 2026-11-26 | decision | valid | Simulation plan confirmed; BEMT runs on the lab desktop with NeuralFoil polars | hardware, simulation-plan, bemt, neuralfoil |
| BIO-20261126-2301 | 2026-11-26 | research | valid | Demand evidence: delivery-drone noise complaints, NASA annoyance study, EU C1/C2 sound limits | demand, noise, regulation |
| BIO-20261126-2302 | 2026-11-26 | result | valid | Baseline BEMT validation vs UIUC DA4002 5x3.75 — thrust ~5-7 % low in tunnel, power 14-28 % low; n_crit 3 adopted | bemt, validation, baseline, da4002 |
| BIO-20261126-2325 | 2026-11-26 | decision | valid | Modeling skill search: aero skills make no 3D geometry, so text-to-cad's cad skill was used — skill not installed in repo (classifier), cad 0.11.17 via uv | cad, skill, text-to-cad |
| BIO-20261126-2326 | 2026-11-26 | result | valid | 3D CAD model of the DA4002 5x3.75 baseline prop — dims and volume check out; FDM/SLA checks fail on the 0.12 mm trailing edge | cad, 3d-model, dfm, printing |
| BIO-20261126-2351 | 2026-11-26 | result | valid | Drag calibration dCd = 0.0325 — tunnel power within 2 % on held-out RPMs, but thrust 7-9 % low, efficiency now under-predicted, hover not fixed | bemt, calibration, drag |
| BIO-20261127-0044 | 2026-11-27 | result | valid | Snel stall delay plus dCd 0.0325 adopted — hover thrust -1.7 %, tunnel power within 1 %, mid-J thrust still 5-8 % low, static trend wrong | bemt, stall-delay, snel, calibration |
| BIO-20261127-1036 | 2026-11-27 | result | valid | Corrigan-Schillings stall delay slightly worse than Snel; neither fixes the static thrust trend — Snel + dCd stays | bemt, stall-delay, corrigan-schillings |
| BIO-20261128-1116 | 2026-11-28 | decision | valid | Bionic features: tubercles first as modified polars, literature parameters, continue in a new session | bionic-features, tubercles, plan |
| BIO-20261128-1314 | 2026-11-28 | research | valid | Leading-edge tubercle data at low Reynolds number — Hansen 2010 NACA 0021 curves digitised; three settings chosen | tubercles, literature, low-reynolds |
| BIO-20261128-1315 | 2026-11-28 | result | valid | Tubercle polars on the DA4002 — all three settings lose 6-23 % hover thrust; none meets the 5 % criterion | tubercles, bemt, thrust-loss |
| BIO-20261128-1316 | 2026-11-28 | result | valid | CAD model with A2 lambda 7.5 tubercles — dfm timed out; cad inspect overstates spline-loft volumes | cad, tubercles, dfm, volume |
| BIO-20261128-1712 | 2026-11-28 | research | valid | Trailing-edge serration data on small propellers at Re 2.5-4.4e4 — Li et al. 2018 and Candeloro et al. 2024/2026 read in full; settings L18, STE1, STE2 with thrust, power and dB | serrations, owl, trailing-edge, literature, low-reynolds, propeller, noise |
| BIO-20261128-1718 | 2026-11-28 | result | valid | Serration polars on the DA4002 — L18 and STE1 lose 3-5 % hover thrust and pass the 5 % criterion in both models; STE2 loses 12-20 % and fails; thickened TE +2 % (likely artefact) | serrations, owl, bemt, thrust-loss, success-criterion, da4002 |
| BIO-20261128-1720 | 2026-11-28 | result | valid | CAD model with L18 TE serrations and a 0.4 mm thickened TE — closed mesh 508.5 mm3 per blade; SLA dfm finished in 7 min and FAILED on the 1 mm unsupported-wall rule | cad, serrations, owl, 3d-model, dfm, printing, volume, trailing-edge |
| BIO-20261130-1403 | 2026-11-30 | research | valid | Noise-model literature — BPM constants from OpenFAST's open implementation (RP-1218 Sec. 5 unread), Lyu 2016 first half, Gutin Re 0.8R from TN 3018; Ning 2017 still unreachable | noise, bpm, serrations, gutin, literature, ning2017, howe, lyu |
| BIO-20261130-1404 | 2026-11-30 | result | valid | Noise prediction at equal thrust — no variant reaches -2 dB (best -0.3 to -0.8 dB(A)); model fails Li 2018 validation (about 1 dB vs 7.5 dB); TE >= 1 mm louder in plane; tubercles only to r/R 0.35 | noise, bpm, gutin, serrations, tubercles, equal-thrust, success-criterion, combined-rotor, trailing-edge, uncertainty, validation, da4002 |
| BIO-20261130-1405 | 2026-11-30 | result | valid | CAD model of the combined rotor (tubercles to r/R 0.35 + L18, TE 0.4 mm) — closed mesh, 505.4 mm3 per blade; plain build123d | cad, 3d-model, combined-rotor, tubercles, serrations, volume, printing |
| BIO-20261130-1406 | 2026-11-30 | decision | valid | Lucas accepted the whole recommended simulation and literature list — run both cases where a choice is unclear | plan, noise, equal-thrust, combined-rotor, uncertainty, trailing-edge, literature |
| BIO-20261130-1429 | 2026-11-30 | result | superseded-by BIO-20261130-1436 | Why the noise model misses Li 2018 — no low-Re laminar shedding source in BPM, BPM separated-flow BL 5-60x thicker than NeuralFoil, TE theory only -1 dB at St 2; with NeuralFoil BL serrations give -1.0 to -1.6 dB(A) | noise, bpm, validation, mismatch, serrations, low-reynolds, laminar, boundary-layer, assumptions, methods |
| BIO-20261130-1436 | 2026-11-30 | correction | superseded-by BIO-20261130-1444 | Li 2018 full text: St on chord and tangential speed, 7.5 dB is a narrowband peak, broadband high-frequency noise — comparison mismatch explains part of the gap; laminar-shedding cause downgraded to AI unlikely | noise, validation, mismatch, serrations, strouhal, li-2018, low-reynolds, laminar |
| BIO-20261130-1444 | 2026-11-30 | correction | valid | Li 2018 Fig. 8 read by eye — hover reduction is a broadband plateau; TE theory matches 5000-7000 RPM within 1-2 dB but misses 3-6 dB at 3000-4000 RPM, so a low-Re extra mechanism is possible | noise, validation, mismatch, serrations, strouhal, li-2018, low-reynolds, laminar, digitized |
| BIO-20261130-1845 | 2026-11-30 | structure | valid | Handoff note: noise model state and approved next step — conclusions, Li 2018 Fig. 8 targets, PR #3 state, open items for the Amiet + wall-pressure + NeuralFoil work | handoff, noise, amiet, wall-pressure, neuralfoil, li-2018, validation, next-step |
| BIO-20261130-1854 | 2026-11-30 | result | valid | Amiet TE + Rozenberg wall pressure + NeuralFoil BL matches Li 2018 Fig. 8 at 5000-7000 RPM — mean error -0.1 dB, rms 0.6 dB (BPM 1.2); still misses 3-6 dB at 3000-4000 RPM; Goody gives 12 dB less TE noise; TNO-Blake port dropped | noise, amiet, wall-pressure, rozenberg, goody, neuralfoil, boundary-layer, validation, li-2018, tno-blake |
| BIO-20261130-1903 | 2026-11-30 | result | valid | Amiet model equal-thrust results — no variant reaches -2 dB(A) at 45 deg (L18 -0.55, STE1 -1.36, STE1 axis -2.26); printed 0.4 mm TE bluntness dominates (+7.9 dB) but only -0.2 dB vs a baseline with the same TE | noise, amiet, equal-thrust, serrations, te-thickness, bluntness, combo, criterion, sensitivity, report |
| BIO-20261130-1935 | 2026-11-30 | research | valid | Shark-skin riblet literature for a small low-Re rotor — DR 5-8 % is turbulent only, optimum s+ ~15, no isolated rotor data; SLA groove limit 0.15 mm | riblets, shark-skin, literature, low-reynolds, laminar, transition, splus, printing, sla |
| BIO-20261130-1936 | 2026-11-30 | result | valid | Riblets on the DA4002 change hover power by under 0.02 % and noise by 0.00 dB(A) — turbulent friction is 0-0.6 % of section Cd; even an unphysical all-friction -8 % gives -1 % power | riblets, shark-skin, bemt, noise, amiet, equal-thrust, splus, criterion, negative-result |
| BIO-20261130-1937 | 2026-11-30 | correction | valid | Kingfisher 500-series numbers checked — "-30 % air resistance, -15 % power" traces to Nakatsu's 2006 interview; "-70 % micro-pressure wave" has no source found | kingfisher, shinkansen, 500-series, source-check, six-ideas, report |
| BIO-20261130-2003 | 2026-11-30 | result | valid | Riblet prop and triple-combination prop (tubercles + serrations + riblets) built in CAD and simulated — riblets add at most 0.04 % thrust/power and -0.005 dB(A) to the combined rotor | cad, 3d-model, riblets, shark-skin, combined-rotor, triple, tubercles, serrations, bemt, noise, printing |
| BIO-20261203-1805 | 2026-12-03 | source | valid | Course handout 2026-12-02: business plan, poster and final briefing requirements — 80-page handout summary; original kept out of git (names, phone) | course, final, business-plan, handout, grading, presentation, dm, schedule |
| BIO-20261203-1806 | 2026-12-03 | requirement | valid | Final deliverables: 15+5 min briefing, poster, 20-page plan book due 2027-01-15 — sent by the team leader via LINE; 12/16 is the slot for teams 7-13 | course, final, deadline, deliverables, business-plan, dm, presentation, format |
| BIO-20261203-1807 | 2026-12-03 | idea | valid | Gaps between the course's final requirements and this project — business items, poster and plan book missing; Lucas owns technical sections | course, final, gap-analysis, business-plan, todo, report |
| BIO-20261209-0217 | 2026-12-09 | decision | valid | Rotor lab: features fused at one radius, adjustable triple, live JS noise, evidence screenshots by licence — overlap multiplied/added (AI possible, Narayanan 2024 noise only); only CC BY crops public | rotor-lab, fusion, triple, noise, evidence, licence, site |
| BIO-20261209-0301 | 2026-12-09 | result | valid | Rotor lab smoke-line compare view passes the 12-frame blind test; card lag fixed — fresh readers understood all three structures and the triple in rounds 3-4; cards 47.2 → 2.2 ms per frame | rotor-lab, smoke, flow-visualisation, blind-test, performance, site |
| BIO-20261209-1332 | 2026-12-09 | requirement | valid | Bionic-rotor public page restructured for the final presentation audience — progress log and BPM folded, internal voice removed, core results table on first screen; lint and blind read pass | site, bionic-rotor, audience |
| BIO-20261209-1342 | 2026-12-09 | correction | valid | Team 18; final presentation moves to 2026-12-23, files due 2027-01-15 — supersedes the 12-16 date | deadline, schedule, team-number |
| BIO-20261209-1403 | 2026-12-09 | result | superseded-by BIO-20261210-0428 | Product V2 (3 blades, +2 deg) meets -2 dB(A) at equal thrust in the model; gain comes from blade count and pitch — -6.88 vs thin base, -2.95 vs 0.4 mm base | product-v2, blade-count, noise, amiet, equal-thrust |
| BIO-20261209-1510 | 2026-12-09 | result | valid | CAD for V2 and two 0.4 mm-TE baselines exported and watertight; known thin spots at tip and root — all meshes closed, V2 125.81 mm, 3295 mm3, root 0.33 mm below hub | cad, product-v2, printing, watertight, dfm |
| BIO-20261209-1511 | 2026-12-09 | source | valid | Blade-count evidence (section B): Li 2024, Candeloro 2022, Zawodny 2016 read in full, with annotated crops — no paper measured 2/3/4 blades on a 5-inch prop at equal thrust | blade-count, evidence, rotor-lab, refs |
| BIO-20261210-0030 | 2026-12-10 | result | superseded-by BIO-20261210-0428 | Full-combination sweep (902 designs): blade count and pitch dominate; bionic features add at most ~0.6 dB; V2 ranks 201/601 among thin-TE designs — 4 blades +4 deg is quietest (−10.7 dB(A)) | sweep, blade-count, pitch, tubercles, equal-thrust, noise, product-v2 |
| BIO-20261210-0045 | 2026-12-10 | decision | superseded-by BIO-20261212-1441 | Keep V2 as the final product and state its sweep ranking openly — rank 201/601 explained on the page, guide and lab | product-v2, decision, sweep |
| BIO-20261210-0036 | 2026-12-10 | source | valid | Leading-edge serration (tubercle) noise literature: Narayanan 2015 read in full; reduction needs inflow turbulence and f > U/4h — 9/7 dB in 2.5 % grid turbulence, Λ 6 mm; V2 tubercles f0 about 7-24 kHz | tubercles, leading-edge-serrations, turbulence, interaction-noise |
| BIO-20261210-0052 | 2026-12-10 | result | superseded-by BIO-20261210-0428 | LE turbulence-interaction noise sensitivity — Amiet 1975 + von Karman (Tu 0.5-5 %, Lambda 1-20 mm) + Chaitanya 2017 tubercle reduction, off by default: at Tu >= 0.5 % LE noise is 9-12 dB above the clean total, V2 root tubercles 0.00-0.01 dB, 3B+2 deg benefit shrinks from 6.6 to 2.4-3.6 dB | noise, leading-edge, turbulence, tubercles, sensitivity |
| BIO-20261210-0428 | 2026-12-10 | correction | valid | Noise-model audit fix: Amiet H cap 2.6 removes the separation artifact — V2 thin −3.84 dB(A) (was −6.88), half from bionic features (−1.79), V2 0.4 mm bluntness range −3.8…+1.9, sweep rank 85/601, LE u′ in m/s | noise, amiet, product-v2, sweep, correction |
| BIO-20261210-1452 | 2026-12-10 | decision | valid | Rotor lab redesign: generated design names, no card strip, left editor, always-open ranking with scenarios, side-by-side views — ranking adds u′ 0.05–0.3 m/s columns; rounded serration spans snap back so ranking and page agree | rotor-lab, layout, naming, ranking, turbulence |
| BIO-20261210-1530 | 2026-12-10 | correction | valid | Rotor lab fixes after the redesign: one blade.js module, side-by-side for any non-baseline design, spinner-aware baseline, raw-BEMT RPM in the ranking — slider sync, condition notice, glossary wording; no sweep rerun | rotor-lab, ranking, bugfix, raw-bemt |
| BIO-20261210-1559 | 2026-12-10 | decision | valid | Rotor lab readability: crisp canvas text, colour key as a dialog, section band in the bottom third, two-line ranking names, visible "?" everywhere, faint reference drone — drone turns at 0.5 rad/s x sqrt(RPM/5000), sizes without source | rotor-lab, readability, glossary, ranking, reference-drone |
| BIO-20261210-2136 | 2026-12-10 | decision | valid | Rotor lab: one slow-motion clock for drone and air, prop guard for the close view — drone and particles share a per-panel clock (1:80 x 0.35 x sqrt(5000/RPM)); sketched prop guard keeps the drone visible close up | rotor-lab, visualisation, reference-drone |
| BIO-20261212-1441 | 2026-12-12 | decision | valid | Technical work frozen; no printing; owl, humpback and shark must all appear; V2 retired — two 4-blade +4 deg presets (three-feature −5.04, owl −5.05 dB(A)) replace V2 on the site | deliverables, scope, freeze, printing, product-v2 |
| BIO-20261218-2122 | 2026-12-18 | decision | valid | Team 18 deck redo on 12/18 — minimal edits on the 12/15 deck, three new pages, 1216 supplement page taken down | deliverable, slides, team18, takedown |
| BIO-20261219-0148 | 2026-12-19 | decision | superseded-by BIO-20261219-0238 | Team 18 deck final 1219 — kingfisher removed incl. p.9 picture, four-blade rotor pictures, cards split, Antigravity review cross-checked | deliverable, slides, team18, kingfisher, review |
| BIO-20261219-0238 | 2026-12-19 | correction | valid | Team 18 deck final 1219 (corrected) — serration thrust loss is 21 %/4.5 % for the whole rotor (not the reduced-area 12 %/2.5 %), late p.9 and GIF fixes recorded, second Antigravity review applied | deliverables, slides, team18, kingfisher, review, serrations, thrust |
