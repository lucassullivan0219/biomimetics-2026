/* Term explanations for the "?" buttons. Each entry: t = title, b = body (HTML, our own text), s = sources.
   Tags in the text follow the project's Claim Ledger: REF = published source, SIM = our simulation,
   AI possible / likely = our assumption. Code paths link to the public GitHub repository. */
const UIUC = '<a href="https://m-selig.ae.illinois.edu/props/volume-2/propDB-volume-2.html">UIUC Propeller Data Site, Vol. 2</a>';
const QB = '<a href="https://docs.qblade.org/src/theory/aerodynamics/secondary_effects/himmelskamp.html">QBlade 文件：Himmelskamp／Snel 失速延遲</a>';
const RP = '<a href="https://ntrs.nasa.gov/citations/19890016302">Brooks, Pope &amp; Marcolini 1989, NASA RP-1218</a>';
const LI = '<a href="https://www.acoustics.asn.au/conference_proceedings/AAS2018/papers/p22.pdf">Li et al. 2018, Acoustics 2018 paper 22</a>';
const HANSEN = '<a href="https://people.eng.unimelb.edu.au/imarusic/proceedings/17/329_Paper.pdf">Hansen, Kelso &amp; Dally 2010, 17th AFMC paper 329</a>';
const CAND = '<a href="https://doi.org/10.1016/j.apacoust.2025.111045">Candeloro, Ragni &amp; Pagliaroli 2026, Applied Acoustics 242</a>';
const NAR = '<a href="https://doi.org/10.1177/1475472X241306316">Narayanan, Singh, Kant &amp; Narayanmurthy 2024, Int. J. Aeroacoustics（2024 線上先行版）</a>';
const NF = '<a href="https://github.com/peterdsharpe/NeuralFoil">NeuralFoil（Sharpe，GitHub）</a>';

export const GLOSSARY = {
  bemt: { t: 'BEMT 葉素動量理論', b: `
<p>把一片槳葉沿半徑切成很多小段（葉素），每一段當成一小塊 2D 翼型：知道它看到的相對風速 W 和攻角 α，就能從翼型的升力係數 C<sub>l</sub>、阻力係數 C<sub>d</sub> 算出這一段的推力 dT 與扭矩 dQ。另一方面，整個槳盤把空氣往下推，空氣的動量變化也等於推力。兩邊相等就能解出每一段被誘導出的軸向速度 u 與旋轉速度 w。</p>
<p>本頁的寫法只有一個未知數：入流角 φ。殘差 R(φ) = Ωr (sin φ − k) / (cos φ + k′) − V = 0，其中 k = σ′C<sub>n</sub> / (4F sin φ)、k′ = σ′C<sub>t</sub> / (4F sin φ)、σ′ = Bc / (2πr)，C<sub>n</sub>、C<sub>t</sub> 是 C<sub>l</sub>、C<sub>d</sub> 投影到軸向與切向的分量，F 是 Prandtl 損失。這個形式在懸停（V = 0）也不會發散。</p>
<p>瀏覽器裡跑的是 <a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/bemt.py" target="_blank" rel="noopener"><code>sim/bemt.py</code></a> 的 JavaScript 移植版，216 組比對最大誤差 0.12%〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/test_lab_bemt.mjs" target="_blank" rel="noopener"><code>sim/test_lab_bemt.mjs</code></a>，2026-12-08〕。</p>
<p><b>沒有算到的東西</b>：槳葉變形、非定常流、槳葉之間的干擾、3D 流動（例如瘤突後方的渦流）。所以仿生構造只能透過「改翼型曲線」進來，見各設計的說明。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/bemt.py" target="_blank" rel="noopener">sim/bemt.py</a>（docstring 列出所有簡化）'] },

  preset: { t: 'BEMT 版本：目前模型／原始／自訂', b: `
<p><b>原始</b>：只用 NeuralFoil 算出的 2D 翼型曲線（n<sub>crit</sub> 3），不加任何修正。對 UIUC 實測，懸停推力低 13.5%、懸停功率低 27.8%〔SIM：本專案模擬〕。</p>
<p><b>目前模型</b>：原始＋Snel 失速延遲（只改升力）＋阻力修正 ΔC<sub>d</sub> 0.0325。懸停推力差 −1.7%、風洞功率三個轉速都在 ±1.2% 內；但懸停功率仍低 12.5%，中段進速比推力仍低 5–8%〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/validate_da4002.py" target="_blank" rel="noopener"><code>sim/validate_da4002.py</code></a> --ncrit 3 --dcd 0.0325 --snel〕。這是專案採用的版本。</p>
<p><b>自訂</b>：你動了左側任何一個開關就會變成自訂。噪音也在瀏覽器裡用同一套模型（Amiet 尾緣噪音＋Gutin 旋轉音）即時重算，所以自訂時噪音數字會跟著變。</p>
<p>比較仿生槳時看的是「相對基準的差」，兩個版本都算過，結論方向一致才算數〔AI likely：絕對值誤差大於設計間的差〕。</p>`,
    s: [UIUC] },

  ncrit: { t: 'n<sub>crit</sub>（轉捩敏感度）', b: `
<p>e<sup>N</sup> 轉捩法的門檻：邊界層裡的擾動放大到 e<sup>n<sub>crit</sub></sup> 倍時，就判定由層流轉為紊流。數字越小越早轉捩。XFOIL 的預設 9 代表很安靜的風洞；有粗糙表面或紊流來流時常用 3–5。</p>
<p>本槳的雷諾數只有 3×10³–2.3×10⁴。用 9 的話，翼型被算成大面積層流分離（Re 1×10⁴、α 4° 時 C<sub>l</sub> 0.22、C<sub>d</sub> 0.059），推力少一半〔SIM：本專案模擬〕。旋轉槳加上 3D 列印的粗糙表面會較早轉捩，所以採用 3〔AI likely〕。</p>
<p>只有 3 和 9 兩組翼型表事先算好，所以只能二選一。</p>`,
    s: [NF] },

  dcd: { t: '阻力修正 ΔC<sub>d</sub>', b: `
<p>每一段的阻力係數都加上同一個常數：C<sub>d</sub> = C<sub>d,NeuralFoil</sub> + ΔC<sub>d</sub>。代表模型沒算到的阻力：列印表面粗糙、低雷諾數翼型預測偏低、槳轂阻力等。</p>
<p>0.0325 是只用 UIUC 5039 RPM 風洞的功率係數擬合出來的，再拿其他轉速與懸停資料檢查〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/calibrate_dcd.py" target="_blank" rel="noopener"><code>sim/calibrate_dcd.py</code></a><code> --snel</code>〕。這是一個校正參數，不是物理量。</p>`,
    s: [] },

  snel: { t: '失速延遲（Snel）', b: `
<p>旋轉中的槳葉，靠近槳轂的地方受離心力與科氏力影響，邊界層較晚分離，升力比 2D 風洞量到的大（Himmelskamp 效應）。Snel 修正只改升力：</p>
<p>C<sub>l,3D</sub> = C<sub>l,2D</sub> + f · (dC<sub>l</sub>/dα · (α − α₀) − C<sub>l,2D</sub>)，f = 3.1 · λ²/(1+λ²) · g · (c/r)²，λ = Ωr/V 是當地速度比（懸停時 λ²/(1+λ²) = 1）</p>
<p>其中 c/r 是弦長除以半徑（越靠槳根越大），g 在 0–30° 為 1。本頁把 f 的上限設為 1，並假設 dC<sub>l</sub>/dα = 2π〔AI possible：文件沒定義〕。</p>
<p>注意：Snel 是為細長的風機葉片推導的，用在寬葉小槳可能修正過頭；推力對上可能是誤差互相抵消〔AI possible：本專案的假設〕。</p>`,
    s: [QB + '（引 Snel, Houwink &amp; Piers 1993，原始報告未讀）'] },

  prandtl: { t: '葉尖／葉根損失（Prandtl）', b: `
<p>槳葉數有限，葉尖和槳根附近的空氣會繞過去，那裡的實際推力比「無限多片葉」的動量理論小。Prandtl 用一個係數 F（0–1）修正：</p>
<p>F = (2/π) arccos(e<sup>−f<sub>tip</sub></sup>) · (2/π) arccos(e<sup>−f<sub>hub</sub></sup>)，f<sub>tip</sub> = B(R − r) / (2r sin φ)，f<sub>hub</sub> = B(r − r<sub>hub</sub>) / (2r sin φ)</p>
<p>B 是葉片數（原槳 2；左欄設計可改 3、4）。關掉它，葉尖推力會明顯偏高，在「展向推力分布」圖上看得到。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/bemt.py" target="_blank" rel="noopener">sim/bemt.py</a> _prandtl()'] },

  stations: { t: '葉片分段數', b: `
<p>BEMT 把半徑從 r/R 0.15 到 1.0 切成幾段。段數多，數值積分較準但較慢。40 段是 Python 版本的設定，瀏覽器的比對也是用這個段數。改成 10–20 段時，鋸齒、瘤突這種只在部分展長上的設計，邊界會被粗糙地取樣。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/export_lab_data.py" target="_blank" rel="noopener">sim/export_lab_data.py</a>'] },

  noise: { t: '噪音模型', b: `
<p>兩個模型都從 BEMT 的解出發：每一段葉素的相對風速、攻角、雷諾數，加上翼型邊界層，估算「寬頻自身噪音」，再加 Gutin 旋轉音、在 1/3 八度頻帶加總，最後做 A 加權。</p>
<p><b>Amiet</b>（主模型）：用 Amiet 1976 尾緣散射理論，壁面壓力頻譜用 Rozenberg 2012，邊界層由 NeuralFoil 給。壁壓的形狀因子 H 上限設為 2.6：這個小槳的吸力面在 NeuralFoil 裡常是分離狀態（H 3–11），不設上限時壁面摩擦趨近 0，尾緣聲源跟著消失，變成「分離越嚴重越安靜」，噪音對轉速的冪次也會變成約 11.6（物理上應約 5）。設上限後冪次 4.9〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise_amiet_valid.py" target="_blank" rel="noopener"><code>sim/noise_amiet_valid.py</code></a>，2026-12-10〕。實際上整個槳的紊流側都會碰到這個上限，所以主模型等於用固定的 H 2.6 估壁壓，這是簡化〔AI likely〕。對 Li 2018 的螺旋槳量測：5000–7000 RPM 平均誤差 −0.1 dB、rms 0.6 dB；3000–4000 RPM 低估 3–6 dB〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise_amiet_valid.py" target="_blank" rel="noopener"><code>sim/noise_amiet_valid.py</code></a>〕。</p>
<p><b>BPM</b>（第二條模型，用來交叉比對）：NASA RP-1218 的半經驗式（尾緣紊流邊界層、鈍尾緣、葉尖渦），邊界層改用和 Amiet 同一套 NeuralFoil 結果。同一組比對 rms 0.7 dB、轉速冪次 5.1。常數取自 OpenFAST 的開源實作〔REF：noise.py docstring〕。</p>
<p><b>在瀏覽器裡即時算</b>：這一頁把 <code>sim/noise.py</code> 移植成 JavaScript（<code>js/noise.js</code>），每次調參數都用同一個 BEMT 解重算，任何轉速、來流 V、Δβ 和左欄任何自由設計都有數字。和 Python 版在 504 個案例上比過：總噪音最大差 0.08 dB(A)、各頻帶最大差 0.22 dB〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/test_lab_bemt.mjs" target="_blank" rel="noopener"><code>sim/test_lab_bemt.mjs</code></a>〕。</p>
<p><b>只看相對差值</b>：不同模型的絕對音量可以差 15 dB 以上，所以本頁所有結論都是「同推力下和基準槳相差幾 dB」，不是絕對音量〔AI likely〕。低雷諾數時的層流渦流脫落單音（LBL-VS）可能是另一個噪音來源，也可能是鋸齒額外的好處；模型算不準，要靠實測確認〔AI possible〕。</p>
<p><b>限制</b>：只有懸停或軸向飛行；沒有都卜勒效應；自由場；頻帶非相干相加。Amiet 用的尾緣邊界層表（NeuralFoil）固定在 n<sub>crit</sub> 3；左邊改成 9 時，BEMT 會換，但噪音的邊界層不換〔AI likely：差異小於模型本身的誤差〕。</p>`,
    s: [RP, LI, 'Amiet 1976；Roger &amp; Moreau 2005（未讀原文，依 Rottmayer 2023 重寫：AI likely）'] },

  tu: { t: '進氣紊流 u′（敏感度分析）', b: `
<p>本頁主要模型只算「葉片自己的邊界層」在尾緣發出的聲音，也就是假設吸進來的空氣是乾淨的。如果進氣本身就亂（房間氣流、旁邊的槳、自己的尾流繞回來），亂流打到<b>前緣</b>會多出另一種寬頻噪音：前緣紊流交互作用噪音。文獻說瘤突能降噪，多半指的是這一種。</p>
<p><b>怎麼描述紊流</b>：用兩個數字。u′＝環境速度擾動的均方根（m/s），整個槳用同一個值；Λ＝紊流渦旋的平均大小（積分長度尺度）。頻譜假設是均向紊流的 von Kármán 形式〔REF：<a href="https://arxiv.org/abs/1706.04509" target="_blank" rel="noopener">Lyu &amp; Azarpeyvand 2017</a> 式 3.1–3.2〕。房間裡的進氣紊流來自環境，不會因為葉尖轉得快而變大，所以用固定的 u′，不用「紊流強度 × 每段葉素的風速」〔AI likely〕。</p>
<p><b>模型</b>：每段葉素各用 Amiet 1975 前緣理論算一次，再加總所有葉片與方位角。瘤突（波浪前緣）的降噪用 Chaitanya 等 2017 在最佳波長量到的上限 10 log<sub>10</sub>(f h/U)+10 dB（h＝瘤突振幅的一半），波長比 4 倍橫向紊流尺度短時，再扣掉相鄰波谷聲源同相疊加的損失；降噪量最多算到 12 dB〔REF：<a href="https://doi.org/10.1017/jfm.2017.141" target="_blank" rel="noopener">Chaitanya et al. 2017, JFM 818</a> 第 4.1–4.2 節；上限 12 dB 是本專案為了不外插太遠而設：AI possible〕。把平板風洞結果套到旋轉小槳是我們的簡化〔AI possible：葉片很小、轉速低，超出實驗範圍〕。</p>
<p><b>核對</b>：同一套公式算 Narayanan 等 2015 的平板案例（Tu 2.5%、Λ 6 mm、60 m/s、正上方 1.2 m），峰值與干涉凹谷的頻率對得上，位準比論文圖 4 的 Amiet 曲線低 3–4 dB〔SIM：noise.py amiet_le_band_p2，2026-12-10〕。稽核結論：同一座風洞的 Chaitanya 等 2017 回報的紊流尺度是 Λ 7.5 mm（不是 6 mm）；改用 7.5 mm，峰值附近（800–1000 Hz）升 1.8–2.2 dB、500 Hz 升 3.0 dB，可解釋大部分差距〔SIM：noise.py amiet_le_band_p2，Λ 6 → 7.5 mm，2026-12-10〕；其餘是公式少了二階背散射項，影響 ≤1 dB〔MINE：2026-12-10 稽核〕。</p>
<p><b>結果</b>（同推力、45°、1 m、Λ 5 mm）〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/le_noise_study.py" target="_blank" rel="noopener"><code>sim/le_noise_study.py</code></a>，2026-12-10〕：</p>
<ul><li>2 葉基準槳乾淨進氣 27.7 dB(A)。前緣噪音單獨在 u′ 0.03／0.05／0.1／0.2／0.3 m/s 時約 21／25／31／37／41 dB(A)：u′ 到 0.1 m/s 左右，前緣噪音就變成主要聲源。</li>
<li>V2 的瘤突只在葉根、半振幅約 0.12 mm：在任何 u′ 下效果都是 0.00 dB。葉根風速低，前緣噪音本來就小；瘤突波長（約 1.1 mm）也比紊流尺度小很多，相鄰聲源會同相疊加。</li>
<li>瘤突改成全葉展：A2 λ7.5 和 A4 λ15 反而大聲 0.4–0.8 dB（瘤突翼型推力較低，要轉快才同推力）。</li>
<li>V2 相對 2 葉基準：乾淨進氣 −3.8 dB；u′ 0.05 m/s −2.8 dB；0.1 m/s −2.1 dB；0.3 m/s −1.5 dB。進氣越亂，尾緣鋸齒的好處越被前緣噪音蓋掉。</li></ul>
<p><b>限制</b>：懸停小槳實際吸進多少紊流，這個專案沒有量測，也沒找到資料，所以這裡只當敏感度分析，不改本頁的主要數字（預設 0）。</p>`,
    s: ['Amiet 1975, J. Sound Vib. 41, 407–420（原文未讀；公式依標準寫法：AI likely）',
        '<a href="https://doi.org/10.1063/1.4907798" target="_blank" rel="noopener">Narayanan et al. 2015, Phys. Fluids 27, 025109</a>',
        '<a href="https://doi.org/10.1017/jfm.2017.141" target="_blank" rel="noopener">Chaitanya et al. 2017, JFM 818, 435–464</a>',
        '<a href="https://arxiv.org/abs/1706.04509" target="_blank" rel="noopener">Lyu &amp; Azarpeyvand 2017, arXiv:1706.04509</a>',
        '程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise.py" target="_blank" rel="noopener">sim/noise.py</a>（amiet_le_band_p2、le_reduction_db）、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/le_noise_study.py" target="_blank" rel="noopener">sim/le_noise_study.py</a>'] },
  obs: { t: '麥克風位置（1 m）', b: `
<p>噪音是在離槳中心 1 m 的一個點算的。<b>槳盤面</b>：和槳葉在同一平面；<b>45°</b>：往下 45°；<b>正下方</b>：在轉軸上、出風那一側。尾緣噪音與旋轉音的指向性不同，所以不同位置的差值不一樣。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise.py" target="_blank" rel="noopener">sim/noise.py</a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/export_lab_data.py" target="_blank" rel="noopener">sim/export_lab_data.py</a>'] },

  mode: { t: '比較方式：同轉速／同推力', b: `
<p><b>同轉速</b>：兩支槳都轉同樣的 RPM，看推力、功率、噪音差多少。仿生構造若讓推力變小，噪音也會跟著變小，這種「省下來的噪音」不算真的改善。</p>
<p><b>同推力</b>：把仿生槳的轉速調高或調低（二分法，2500–9000 RPM），直到推力等於基準槳，再比功率和噪音。這才是「掛在同一台無人機上」的公平比較，成功標準 2 用的就是它。</p>`,
    s: [] },

  rpm: { t: '轉速', b: `<p>每分鐘轉數。角速度 Ω = 2π·RPM/60。5000 RPM 時葉尖速度 Ω·R ≈ 33 m/s（R = 63.5 mm）。滑桿範圍 3000–8000 RPM。</p>`, s: [] },

  vel: { t: '軸向來流 V', b: `
<p>沿轉軸吹向槳盤的風速，相當於無人機垂直爬升（或在風洞裡）。V = 0 就是懸停。進速比 J = V / (nD)，n 是每秒轉數、D 是直徑。V > 0 時表格改顯示推進效率 η，不顯示 FM。</p>
<p>V > 0 時噪音仍即時計算，但噪音模型只用懸停資料驗證過（Li 2018，5000–7000 RPM），所以有來流時的噪音數字只當參考。</p>`, s: [UIUC + '（風洞資料就是這種來流）'] },

  db: { t: '額外槳距偏移 Δβ', b: `
<p>使用者另外加的角度，原槳和設計都加；設計本身的槳距（例如 V2 內建 +2°）已經算在設計裡，Δβ 是疊在上面的。做法：把每一段的扭轉角 β 都加上同一個角度，相當於把整片葉子繞四分之一弦線轉一下。正值攻角變大、推力變大。用來看設計對「操作點偏移」是否敏感。噪音會跟著 Δβ 即時重算。</p>`, s: [] },

  thrust: { t: '推力 T', b: `<p>所有葉素的推力沿半徑積分：T = ∫ (dT/dr) dr，dT/dr 已含葉片數 B。單位牛頓（N）。0.1 N 約等於 10 公克重。</p>`, s: [] },
  power: { t: '功率 P', b: `<p>軸功率 P = Ω·Q，Q 是所有葉素扭矩的總和。是馬達必須提供的機械功率，單位瓦（W）。</p>`, s: [] },
  fm: { t: 'FM 懸停效率（Figure of Merit）', b: `
<p>FM = 理想功率 / 實際功率 = T<sup>3/2</sup> / (P √(2ρA))，ρ 是空氣密度、A 是槳盤面積。理想的動量理論槳 FM = 1；小型無人機槳大約 0.4–0.6。只在懸停有意義，所以 V > 0 時改看效率 η。</p>
<p>目前模型的懸停功率低估約 12.5%，所以 FM 的絕對值偏高；看差值就好〔SIM：本專案模擬〕。</p>`, s: [] },
  eta: { t: '推進效率 η', b: `<p>η = T·V / P：有用的推進功率除以軸功率。只在 V > 0 時有意義。</p>`, s: [] },
  dba: { t: 'dB(A)', b: `
<p>聲壓位準 L = 20 log₁₀(p<sub>rms</sub> / 20 µPa)，先依 IEC 61672 的 A 加權曲線修正每個頻帶（壓低人耳不敏感的低頻與極高頻），再把頻帶能量相加。差 3 dB 約是能量一半；差 10 dB 聽起來大約一半響。本槳在 1 m 處只有 20–30 dB(A)，因為是很小的槳、而且沒有算馬達噪音。</p>`, s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise.py" target="_blank" rel="noopener">sim/noise.py</a> a_weight()'] },
  third: { t: '1/3 八度頻帶', b: `<p>把頻率每「三分之一個八度」（頻率比 2<sup>1/3</sup>）分成一格，中心頻率 100 Hz 到 20 kHz 共 24 格。每根長條是該頻帶 A 加權後的聲壓位準；灰色是基準槳。<b>負的 dB(A)</b> 不是錯誤：只是那一格非常安靜（低於 0 dB 參考值，A 加權又把低頻壓得更低）。縱軸範圍固定，切換尾緣厚度或設計時不會跟著縮放，方便直接比高低。鋸齒主要壓低的是高頻尾緣噪音。</p>`, s: [] },
  dtdr: { t: '展向推力分布 dT/dr', b: `<p>每一公尺半徑貢獻多少推力（N/m），橫軸是 r/R（離轉軸的距離 ÷ 半徑；0 = 轉軸、1 = 葉尖）。曲線已經把所有葉片加在一起，曲線下面積 = 總推力。白色虛線是原槳。大部分推力來自 r/R 0.6–0.95；葉尖因 Prandtl 損失降為零。仿生構造只在它涵蓋的展長上改變曲線，所以從這張圖可以看出效果出現在哪裡。</p>`, s: [] },
  criteria: { t: '成功標準', b: `
<p>專案為仿生槳訂的兩個門檻：</p>
<p><b>標準 1</b>：同轉速下，推力比基準少不到 5%（不能為了安靜而犧牲太多推力）。</p>
<p><b>標準 2</b>：同推力下，噪音比基準低 2 dB(A) 以上（2 dB 大約是能量少 37%）。</p>
<p><b>標準 2′</b>：設計的尾緣有加厚（列印用，0.4／1.0／1.5 mm）時，另外拿同樣厚度、2 葉、沒有鋸齒的原槳來比，把「加厚尾緣本身的噪音」和仿生構造的效果分開（見「對同厚度基準槳 ΔdB」）。</p>
<p>兩個都過才算成功。本頁的「原槳」就是基準槳 DA4002。</p>`, s: [] },
  flow: { t: '氣流粒子怎麼算的', b: `
<p>粒子不是 CFD 結果。用的是致動盤（actuator disk）的平滑速度場，速度大小取自每一段 BEMT 解出的誘導速度 u<sub>a</sub>、u<sub>t</sub>：</p>
<p>軸向 v(z) = V + u<sub>a</sub>(1 + z/√(z² + R²))，遠方尾流達到 V + 2u<sub>a</sub>；流管半徑依連續方程式收縮；旋轉速度只在槳盤下游出現，並保持角動量。</p>
<p><b>淡色無人機</b>：鏡頭跟著槳轉，所以葉片在畫面裡不動；淡色半透明的四軸無人機（機身、機臂、馬達座、這顆槳外圍的護圈和支架、另外三個槳盤的圓圈）往反方向轉，看起來就是「槳在轉、無人機不動」；近看時護圈和支架一直在畫面裡。它的外形和尺寸只是示意，沒有來源（相鄰馬達間距畫成 1.15 倍槳直徑，護圈半徑 1.1 倍槳半徑）。無人機和氣流粒子用同一個慢動作時鐘：5000 RPM 時約 1:230，轉速是 4 倍時畫面只快 2 倍（開根號）。所以沒有旋轉的空氣看起來就跟著無人機靜止，只有槳帶出的旋流會繞著轉；轉速高的槳轉得比較快，但不會快到看不清楚。真實轉速是每秒 50–130 圈，畫不出來；目前的慢動作倍率顯示在畫面下方。</p>
<p>畫面在<b>跟著葉片轉的座標系</b>裡：葉片不動，空氣以 Ωr − u<sub>t</sub> 的切向速度從前緣流向尾緣，越靠葉尖越快，所以越亮。預設放慢 80 倍；拉近時會再放慢（左下提示會顯示目前的倍數），讓葉面附近的粒子看得清楚。</p>
<p><b>和煙線對照的關係</b>：這些粒子只在「整顆旋翼」視角出現。「煙線對照」是另一個近看視角，用的是同一個 BEMT 解（各段的相對風速 W 和攻角 α）和同一個慢動作倍數，但葉面附近的煙怎麼走是依論文畫的示意，不是計算〔AI possible：顯示方式〕。</p>
<p><b>算出來的部分</b>：瘤突後方的成對渦流、鋸齒尾緣的渦流、溝槽裡的近壁流動是 3D 細節，BEMT 沒有算；仿生設計對整體氣流的影響只透過誘導速度（推力分布不同）出現〔AI likely〕。</p>`, s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/scene.js" target="_blank" rel="noopener">js/scene.js</a>'] },
  vortex: { t: '煙線對照（示意、非模擬）', b: `
<p>這一層<b>不是計算結果</b>。BEMT 只算每一段葉片的平均力，算不出葉面附近的渦。這裡學風洞的「煙線」：在前緣前方固定的位置連續放煙，煙順著氣流走，所以一條煙線就是同一個出口放出的煙。左格是原槳、右格是本設計（手機畫面太窄時改成上格原槳、下格本設計），<b>同一個鏡頭、同一處放煙</b>，只要比較左右兩格哪裡不一樣。鏡頭在吸力面上方、稍微偏向槳根，前緣在左、尾緣在右。每一個元素都對應 Source Table 的一列，那一列附有論文原頁截圖（「看論文截圖」按鈕）。</p>
<p><b>兩格都有的部分</b></p>
<ul>
<li>白煙貼著葉面走，吸力面前段比較快，從局部攻角 α（BEMT 算的）的方向流進來。</li>
<li>直尾緣後面，整排煙線一起上下捲：尾緣的相干渦（整排同步形成的旋渦）沿展向均勻分布（Avallone 2018 p.20）。</li>
<li>橘色圈是尾緣發出的聲波。圈的大小跟著噪音模型的 dB 差（兩格亮度相同）：10^(ΔdB/20)。基準那一格固定為 1。兩格的噪音 dB(A) 數字寫在各自的左上角。設計用 0.4 mm 加厚尾緣時，模型可能算出比原槳更吵，圈就比較大。</li>
</ul>
<p><b>瘤突</b>（Hansen 2016，水槽 PIV，Re 2230，α 5° 與 10°）</p>
<ul>
<li>凸處＝瘤突頂端，凹處＝兩個瘤突之間的低處。每個波長放 4 條煙：凸處後方 1 條（白）、凹處正後方 1 條（紅）、凹處兩側各 1 條（粉、青）。左右兩格同一處放同一種顏色。</li>
<li>粉、青煙被一對反向旋轉的流向渦捲起來，兩個渦核在凹處兩側約 0.3λ，凹處中線往上（upwash）。渦越往尾緣越強，渦核越往後越高（x/c 0.4 約 0.15λ，尾緣約 0.4λ，由 Table 3 和 Eq. 3.1 換算〔AI likely〕）。</li>
<li>紅煙在右格從 x/c 0.2 起變慢、抬高、散成一團團（不再連成線）：凹處後方比凸處後方早很多分離（p.25）。凸處後方的白煙一路貼著葉面。分離帶的寬度只到凹處兩側約 0.2λ，取 α 10° 的 Fig. 21 形狀。</li>
<li>使用限制：論文的 A/c 是 0.114，約為我們 CAD 的 4 倍，這裡只按 λ 縮放，渦可能畫得偏強〔AI likely〕。只適用於失速前；深失速時 LSB 成群出現，只剩一對渦（Pérez-Torró 2017）。同在 α 10°，Hansen 2016 的 CFD 是 C<sub>L</sub> 0.154 → 0.172、C<sub>D</sub> 0.155 → 0.168，作者認為阻力增加來自流向渦。Hansen 2010：低 Re 時失速前沒有增益，只有失速後有。</li>
</ul>
<p><b>鋸齒</b>（Avallone 2016、2018；NACA 0018，Re 1.6–2.8×10⁵，邊界層已轉成紊流）</p>
<ul>
<li>尾跡的上下捲動變小，而且每顆齒不同步：鋸齒減弱了上下兩面氣流在尾緣的交互作用（Avallone 2018 p.20）。捲動幅度（直尾緣 0.11c、鋸齒 0.035c）和各齒的相位差是顯示選擇〔AI possible〕。</li>
<li>綠色：吸力面的煙從齒縫往下滲到壓力面那一側（Avallone 2016）。</li>
<li>齒根附近的氣流變慢。沿著齒邊的小流向渦（Avallone 2016）只讓煙線輕微扭動，不另外上色。</li>
<li>聲波圈從齒根發出：論文說噪音主要來自齒根，齒尖可忽略。</li>
</ul>
<p><b>溝槽</b>（Choi 1993；紊流 DNS）</p>
<ul>
<li>黃色是貼著葉面的近壁煙線，從溝槽起點前一點開始放。光滑壁面上，近壁的條紋會左右飄、偶爾被往上拋（紊流邊界層，這裡假設從溝槽那段開始是紊流）。</li>
<li>在溝槽上，煙停在溝裡排直，左右飄和上拋都變小：溝槽上方的擾動和雷諾應力事件減少（Choi 1993 摘要）。對旋翼的意思是表面摩擦阻力變小。</li>
<li>使用限制：我們的小槳弦長 Re 約 10⁴，邊界層大多是層流，溝槽可能根本沒有作用〔AI likely〕。</li>
</ul>
<p><b>同一個半徑有多種構造時</b>：各自的規則疊在一起畫；溝槽在鋸齒範圍內只到齒根。論文沒有量過三者疊在一起的流場〔AI possible〕。</p>
<p><b>沒有來源、只為了好讀的部分</b>：煙的速度、捲的圈數、分離區抖動的樣子、溝槽煙線飄動的幅度、聲波圈的發出週期和大小比例、各種顏色。</p>`, ev: 'TSR',
    s: ['Hansen, Rostamzadeh, Kelso & Dally 2016, JFM 788: 730–766（Fig. 2, 5, 9, 21, 23, 27–28；Table 2, 3；p.4, 13, 19, 20, 25, 33）',
        'Hansen, Kelso & Dally 2010, 17th AFMC（結論：低 Re 下失速前沒有增益）',
        'Pérez-Torró & Kim 2017, JFM（作者接受稿；深失速時 LSB 成群出現）',
        'Avallone, Pröbsting & Ragni 2016, Phys. Fluids 28: 117101（Fig. 6, 7, 16；p.11）',
        'Avallone, van der Velden, Ragni & Casalino 2018, JFM 848: 560–591（Fig. 10, 14, 15, 17；p.16, 20）',
        'Choi, Moin & Kim 1993, JFM 255: 503–539（摘要；Fig. 6, 25, 26）',
        '程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/smoke.js" target="_blank" rel="noopener">js/smoke.js</a>'] },
  shade: { t: '葉面上色：推力差／扭矩差', b: `
<p>把「目前選的設計」減去「基準槳」在同一個半徑位置的 BEMT 結果，畫在葉面上：</p>
<p>值 = (dT<sub>設計</sub>(r) − dT<sub>基準</sub>(r)) / max dT<sub>基準</sub>，扭矩差同理用 dQ。紫色 = 比基準多、橘紅 = 比基準少、灰 = 沒差。色階上限會自動取 1、2、5、10、20、50、100% 中剛好蓋住最大差值的那一格，左下角會寫出目前的上限。</p>
<p>比較條件和下方表格一樣：選「同推力」時，設計槳是調過轉速之後的結果。</p>
<p><b>讀法</b>：只有仿生構造涵蓋的那段展長會變色，例如鋸齒在 r/R 0.30–0.95，瘤突從槳根開始。扭矩差主要來自阻力，所以溝槽、加厚尾緣的效果在扭矩差上比較看得到。這是 2D 翼型修正換算出來的「每一段平均效果」，不是葉面上真實的局部壓力分布〔AI likely：BEMT 沒有弦向資訊〕。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/app.js" target="_blank" rel="noopener">js/app.js</a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/scene.js" target="_blank" rel="noopener">js/scene.js</a>'] },
  da4002: { t: '原槳（基準）DA4002 5×3.75', b: `
<p>UIUC 自己設計並 3D 列印的 5 吋雙葉槳：直徑 127 mm、名義螺距 3.75 吋、近似矩形槳葉 c/R ≈ 0.18、整支 SDA1075 翼型（12% 厚）。選它是因為 UIUC 公開了幾何與懸停、風洞實測，可以拿來驗證模型。幾何（r/R、c/R、β）直接用 UIUC 的量測表。</p>`,
    s: [UIUC] },
  sda1075: { t: 'SDA1075 翼型', b: `<p>Selig 為低雷諾數小槳設計的翼型，12% 厚。座標取自 AIAA 2014-2151 Table 4（<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/data/sda1075.dat" target="_blank" rel="noopener"><code>sim/data/sda1075.dat</code></a>，61 點）。翼型的 C<sub>l</sub>、C<sub>d</sub> 由 NeuralFoil（以 XFOIL 結果訓練的神經網路）在攻角 × 雷諾數格點上算好再內插。</p>`, s: [NF] },

  tub: { t: '鯨魚瘤突（前緣正弦波）', b: `
<p>座頭鯨胸鰭前緣有一排凸起。做在槳葉上，就是讓前緣沿展向成正弦波：A 是波峰到波谷的高度、λ 是波長（皆以弦長 c 為單位；CAD 換成 mm 時取槳葉中段弦長 0.178R）。後緣不動。</p>
<p><b>如何進入 BEMT</b>：把 Hansen 2010 在 NACA 0021、Re 1.2×10⁵ 量到的「有／無瘤突」升力比與阻力比，依「距離失速多遠」對應到 SDA1075 的翼型曲線上〔AI possible：本專案的假設〕。</p>
<p><b>要注意</b>：本槳的雷諾數比來源低 5–40 倍；原論文本身也說，低雷諾數時瘤突除了失速後之外沒有明顯好處〔REF：Hansen 2010〕。三種設定 A2 λ7.5、A4 λ15、A4 λ7.5 是論文 Table 1 的值。</p>`,
    s: [HANSEN, '程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/tubercles.py" target="_blank" rel="noopener">sim/tubercles.py</a>'] },
  ser: { t: '貓頭鷹鋸齒（尾緣鋸齒）', b: `
<p>貓頭鷹飛羽後緣有細梳狀結構，可以打散尾緣的渦流、降低寬頻噪音。這裡做成切進弦長的鋸齒。</p>
<p><b>L18</b>：Li 2018 的 UAV 螺旋槳，齒深 0.10c、齒距 0.20c，r/R 0.30–0.95 共 18 齒。<b>STE1、STE2</b>：Candeloro 2026 的 APC 9×4.7 量測，本頁只依同一規則畫出外形，<b>沒有 CAD</b>。</p>
<p><b>如何進入 BEMT</b>：把來源量到的整支槳推力、功率變化，全部放到有鋸齒的那段展長上，換算成 C<sub>l</sub>、C<sub>d</sub> 的倍率〔AI possible：本專案的假設〕。噪音則在尾緣噪音上乘 Lyu 2016 的鋸齒降噪比。</p>
<p><b>尾緣厚度</b>：原翼型尾緣只有 0.13 mm，印不出來。加厚到 0.4 / 1.0 / 1.5 mm 時用 NeuralFoil 重算翼型；加厚的鈍尾緣會產生渦流脫落噪音，可能把鋸齒的好處吃掉（例如 L18 0.4 mm 同推力比薄尾緣基準 +3.7 dB）〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/product_v2_study.py" target="_blank" rel="noopener"><code>sim/product_v2_study.py</code></a>，2026-12-10〕。鋸齒會讓鈍尾緣噪音變大還是變小，沒有找到可以定錨的資料，所以結果區另外列三個情境（−10／0／+2.5 dB）當範圍〔AI possible〕。所以用 Amiet 模型時，結果區會另外列出「對同厚度基準槳」的差，把加厚尾緣本身的噪音分開。</p>`,
    s: [LI, CAND, '程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/serrations.py" target="_blank" rel="noopener">sim/serrations.py</a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise.py" target="_blank" rel="noopener">sim/noise.py</a>'] },
  rib: { t: '鯊魚溝槽（riblets）', b: `
<p>鯊魚皮的盾鱗形成順流向的細溝。溝距合適時（以壁面單位 s⁺ ≈ 15）能把<b>紊流</b>摩擦阻力降低約 5–8%；溝太寬反而增加阻力〔REF：Walsh &amp; Lindemann 1984，經 García-Mayoral &amp; Jiménez 2009 引述〕。</p>
<p><b>如何進入 BEMT</b>：ΔC<sub>d</sub> = −DR(s⁺) × 紊流摩擦阻力，紊流摩擦由 NeuralFoil 邊界層估算；升力不變。層流區不給效果。CAD 版本只在吸力面 r/R 0.45–0.95、x/c 0.40–0.85 開溝〔AI possible：本專案的假設〕。</p>
<p><b>要注意</b>：本槳雷諾數只有 2.7×10³–2.3×10⁴，吸力面大多是層流或分離，所以效果幾乎為 0。另外用紊流平板摩擦係數估算，300 µm 的溝在 r/R 0.42 以外 s⁺ 約 20–54，r/R 0.66 以外超過 30，屬於會增加阻力的範圍〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/riblets.py" target="_blank" rel="noopener"><code>sim/riblets.py</code></a>，2026-12-10〕。所以溝槽在這個尺寸是「縮小到 5 吋低雷諾數就不成立」的發現，加上外形示範，不是有效的降噪構造〔AI likely〕。畫面上的溝槽是用線表示位置，深度 0.15 mm 沒有畫出來。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/riblets.py" target="_blank" rel="noopener">sim/riblets.py</a>', 'Sareen et al. 2014, J. Sol. Energy Eng. 136(2)'] },
  combo3: { t: '設計（左欄）', b: `
<p>左欄是一個可以自由組合的設計：葉片數 B（2／3／4）、設計槳距（−2° 到 +4°）、槳轂整流罩（平頂／翠鳥鼻錐，只是外形），加上三種仿生構造，每種都能開關、換設定，並用雙滑桿設定 r/R 範圍（0.15–0.99）。</p>
<p><b>名稱跟著參數走</b>：畫面上的名稱是由目前的參數組出來的，例如「3 葉 +2° · 瘤突 A2 λ7.5（r/R 0.15–0.35）＋STE1 鋸齒（r/R 0.35–0.93）· 薄尾緣」。只有在參數完全沒改時，才叫「原槳 DA4002」或「V2 最終設計」。網址會記下設定（<code>#d=…</code>），可以分享。</p>
<p><b>從哪裡開始</b>：按「重設為原槳」清掉所有構造；或在右邊的全組合排行點一列，把那一組載入左欄再調。剛打開一種構造時，範圍和排行裡的同一種構造一樣（瘤突根部 r/R 0.15–0.35、鋸齒用文獻的範圍、溝槽 r/R 0.45–0.95），所以排行能找到目前的設計；滑桿一動就不在預算組合內了。</p>
<p>重疊處怎麼算，見「疊加規則」。鋸齒的 C<sub>l</sub>、C<sub>d</sub> 修正係數一律用文獻那片葉片的鋸齒範圍來換算（L18 是 r/R 0.30–0.95），不跟著滑桿縮放；不然範圍拉得很短時，係數會被放大到不合理〔AI possible：本專案的選擇〕。V2 用它自己的 CAD 範圍，所以從 V2 一動滑桿，數字會有一點跳動。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/design.js" target="_blank" rel="noopener">js/design.js</a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/cad/da4002_prop.py" target="_blank" rel="noopener">cad/da4002_prop.py</a>'] },
  rank: { t: '全組合排行', b: `
<p>每一組都用本頁同一套模型（BEMT＋Amiet 尾緣噪音＋旋轉單音），把轉速調到和 2 葉原槳在 5000 RPM 時推力相同，再比 45° 下方 1 m 的噪音。範圍：葉片數 2／3／4、槳距 0～+4°、瘤突（無、根部、三種設定全展長）、鋸齒（無、L18、STE1、STE2）、尾緣（薄、0.4 mm）、溝槽（無、s 300 µm），加上 V2 的兩個版本，共 902 組〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/sweep_lab_combos.mjs" target="_blank" rel="noopener"><code>sim/sweep_lab_combos.mjs</code></a>，2026-12-10〕。</p>
<ul>
<li><b>比較</b>：對薄尾緣原槳、對同厚度原槳（尾緣一樣厚、沒有仿生構造的 2 葉原槳）、仿生淨效果（同葉數、同槳距、同尾緣、沒有仿生構造）、同推力功率。</li>
<li><b>情境</b>：噪音模型 Amiet／BPM、BEMT 目前模型／原始模型（ΔC<sub>d</sub> 0、沒有失速延遲）、進氣紊流 u′ 0.05–0.3 m/s（紊流尺度固定 5 mm，前緣紊流噪音也算進原槳和對照組）、鈍尾緣三情境（只影響 0.4 mm 有鋸齒的列：樂觀＝最低、保守＝最高）。左欄的噪音模型、u′ 和 BEMT 版本改了，排行會跟著換；在排行裡換，左欄也會跟著換。</li>
<li><b>⚠</b>＝同推力轉速低於噪音模型驗證過的 5000–7000 RPM，實際降幅可能較小。</li>
</ul>
<p>仿生構造的效果來自文獻數據，疊在一起時假設互不影響。全部是模擬，還沒有實測。槳距只掃到 +4°（本頁上限），越大越安靜的趨勢還沒停，但大槳距讓葉片更接近失速、轉速更低，模型越不可靠。鯊魚溝槽在模型裡幾乎不影響噪音（小於 0.01 dB），所以常見兩列數字一樣。</p>`, s: [] },
  fusion: { t: '疊加規則（同一半徑有多種構造）', b: `
<p>同一段葉素同時有瘤突、鋸齒、溝槽時，BEMT 這樣算：</p>
<p>C<sub>l</sub> = k<sub>l</sub> · C<sub>l</sub><sup>瘤突（加厚尾緣翼型）</sup>，C<sub>d</sub> = k<sub>d</sub> · (C<sub>d</sub><sup>瘤突（加厚尾緣翼型）</sup> + ΔC<sub>d</sub>) + f · ΔC<sub>d</sub><sup>溝槽</sup></p>
<ul>
<li>鋸齒尾緣有加厚（0.4／1.0／1.5 mm）時，瘤突的翼型修正套在加厚尾緣的翼型上（先換翼型，再套瘤突）；薄尾緣時套在原本的 SDA1075 上。</li>
<li>k<sub>l</sub>、k<sub>d</sub> 是鋸齒的升力／阻力係數。失速延遲（Snel）在這之後才加上。</li>
<li>f 是溝槽還剩多少（不是溝距 s）：鋸齒切掉尾緣，溝槽只能留在齒根前面，所以按 CAD 溝槽帶 x/c 0.40–0.85 剩下的比例縮小。L18 齒長 0.10c，溝槽帶完全保留；STE1、STE2 的齒比較長，會切掉一部分。</li>
</ul>
<p><b>這是假設</b>：三種效果互相獨立，直接相乘／相加，沒有算交互作用〔AI possible〕。找到的文獻裡，只有 Narayanan 2024 在同一片葉的同一段同時做前緣波浪和尾緣鋸齒，而且只量噪音：</p>
<ul>
<li>約 3–10 kHz 比只有前緣再多降約 1–2 dB〔REF：Narayanan 2024 摘要、Fig. 7〕。</li>
<li>低頻（1 kHz 以下）疊加反而比只有前緣大聲，所以效果不是單純相加〔REF：Narayanan 2024 p. 9、Fig. 7〕。</li>
<li>沒有「只有尾緣」的對照組，也沒量升力、阻力，所以不能拿來定 BEMT 的係數〔REF：Narayanan 2024 p. 3〕。</li>
</ul>
<p>噪音模型同樣是各自算：鋸齒段用鋸齒的散射比例，加厚尾緣用鈍尾緣噪音；瘤突和溝槽在噪音模型裡沒有直接的項，只透過 BEMT 解（攻角、速度）影響噪音〔AI likely〕。</p>`,
    s: [NAR, '程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/design.js" target="_blank" rel="noopener">js/design.js</a> stationSpec()'], ev: 'F' },
  tubset: { t: '瘤突設定 A/c、λ/c', b: `<p>A2 λ7.5 表示波高 A = 0.03c（論文標為 2 mm／70 mm 弦長換算）與波長 λ = 0.11c，依 Hansen 2010 Table 1 的組合：A2 λ7.5 → A/c 0.03、λ/c 0.11；A4 λ15 → 0.06、0.21；A4 λ7.5 → 0.06、0.11。CAD 換成 mm 時，c 取槳葉中段弦長 0.178R。</p>`, s: [HANSEN, '程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/tubercles.py" target="_blank" rel="noopener">sim/tubercles.py</a> SETTINGS'] },
  blades: { t: '葉片數 B', b: `
<p>槳上有幾片葉子。本頁的原槳 DA4002 是 2 葉；左欄的設計可以改成 3 或 4 葉，葉片在槳轂上平均分布（間隔 360°/B），每片葉子的外形一樣。</p>
<p><b>進入 BEMT 的地方</b>：實度 σ = Bc/(2πr) 和 Prandtl 葉尖／葉根損失都用實際的 B；總推力、扭矩乘上 B。葉片之間的干擾只透過動量理論出現，沒有另外算〔AI likely：BEMT 的標準簡化〕。鋸齒、瘤突的翼型修正沿用 2 葉的對應方式，沒有依葉片數的資料〔AI possible〕。</p>
<p><b>進入噪音的地方</b>：寬頻尾緣噪音是 B 片葉子非相干相加，所以同轉速時葉片越多越吵；Gutin 旋轉音在葉片通過頻率 BPF = B × RPM / 60 及其倍頻。<b>同推力</b>時，葉片多、轉速可以降低，葉尖速度變小；尾緣噪音大約隨速度的 5 次方變化，所以可能整體變安靜。</p>
<p>文獻（看論文截圖）：同推力下葉片數從 2 增加，FM 先升後平、總噪音下降；但 BPF 往高頻移，總尾緣長度變長〔REF：Li 2024、Candeloro 2022〕。「多葉片＋低轉速＋鋸齒補高頻」是本專案把這幾點組起來的推論，沒有論文直接量過這個組合〔AI possible〕。</p>`, ev: 'B',
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/bemt.py" target="_blank" rel="noopener"><code>sim/bemt.py</code></a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/bemt.js" target="_blank" rel="noopener"><code>js/bemt.js</code></a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/product_v2_study.py" target="_blank" rel="noopener"><code>sim/product_v2_study.py</code></a>'] },
  dbd: { t: '設計槳距（設計本身多轉的角度）', b: `
<p>屬於設計本身的槳距偏移：每一段的扭轉角都加上同一個角度（整片葉子繞四分之一弦線轉一下），畫面上的葉片外形也會跟著轉。範圍 −2° 到 +4°。</p>
<p>和左側全域的「槳距角偏移 Δβ」相加：BEMT 用 β + Δβ + 設計槳距。Δβ 同時加在基準槳和設計上（看操作點偏移）；設計槳距只加在設計上（設計的一部分）。V2 最終設計取 +2°：配合 3 葉，在同推力時讓轉速更低〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/product_v2_study.py" target="_blank" rel="noopener"><code>sim/product_v2_study.py</code></a>〕。</p>`, s: [] },
  spinner: { t: '槳轂整流罩：平頂／翠鳥鼻錐', b: `
<p><b>平頂</b>：一般的圓柱槳轂（畫面上的灰色圓柱，示意外形）。</p>
<p><b>翠鳥鼻錐</b>：仿翠鳥喙的細長、平滑鼻錐，底部直徑等於槳轂、高約 14 mm、尖端圓滑。用意是讓來流平順地繞過槳轂。</p>
<p><b>只是外形概念</b>：BEMT 從 r/R 0.15 開始算，槳轂附近的流動在模型之外；噪音模型也沒有槳轂的項。所以切換這個選項，推力、功率、噪音的數字<b>完全不變</b>，只有 3D 外形會變〔AI possible：鼻錐對小槳性能的影響沒有計算，也沒有量測〕。</p>`, s: [] },
  audio: { t: '聲音（聽覺化示意）', b: `
<p>依 Amiet＋Gutin 模擬頻譜即時合成的聽覺化示意，不是實測錄音。</p>
<p>做法：每一個 1/3 八度頻帶用一段循環白噪音經過帶通濾波器（Q 4.32），音量照模擬的未加權頻帶聲壓；Gutin 旋轉音的前 5 個諧波（BPF 的倍頻）用正弦波發聲。基準槳的總聲壓固定播在約 −18 dBFS，其他設計照它和基準的 dB 差放大或縮小，所以「小 3 dB」聽起來真的小 3 dB。切換時有 50 ms 的漸變，避免爆音。</p>
<p>按一下依序切換：關 → 原槳 → 本設計。按鈕上的數字是本設計和原槳的 A 加權差（和表格同一個比較方式）。第一次按之前瀏覽器不會出聲（自動播放限制）。</p>
<p><b>限制</b>：聽到的音色只是頻譜的粗略重建（相位、時間變化、都卜勒效應、馬達噪音都沒有）；喇叭和耳機的頻率響應也會改變聽感。實際的小槳在 1 m 處只有 20–30 dB(A)，這裡為了聽得到而整體放大〔AI likely〕。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/audio.js" target="_blank" rel="noopener"><code>js/audio.js</code></a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/noise.js" target="_blank" rel="noopener"><code>js/noise.js</code></a>'] },
  bpf: { t: 'BPF 葉片通過頻率', b: `<p>BPF = B × RPM / 60（Hz）：每秒有幾片葉子經過同一個位置。Gutin 旋轉音就在 BPF 和它的整數倍。同推力時葉片多、轉速低，但 BPF 不一定變低（例如 2 葉 5000 RPM 是 167 Hz，3 葉約 4300 RPM 是 216 Hz）〔SIM：本頁即時計算〕。</p>`, s: [] },
  product: { t: 'V2 最終設計', b: `
<p><b>定義（固定，不為了達標而調）</b>：3 葉、每段扭轉角 +2°、前緣瘤突 A2 λ7.5 在 r/R 0.15–0.35、STE1 尾緣鋸齒在 r/R 0.35–0.95、吸力面溝槽 s 300 µm 在 r/R 0.45–0.95、翠鳥鼻錐（只是外形）。尾緣有兩版：<b>薄尾緣</b>（量產，例如射出成型）和 <b>0.4 mm</b>（SLA 列印才印得出來）。想法是：葉片多、槳距大 → 同推力時轉速低 → 葉尖速度低 → 尾緣噪音與旋轉音都變小。</p>
<p><b>模擬結果</b>（目前模型、1 m、往下 45°、A 加權、同推力 = 2 葉基準在 5000 RPM 的推力）〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/product_v2_study.py" target="_blank" rel="noopener"><code>sim/product_v2_study.py</code></a>，2026-12-10〕：</p>
<ul>
<li>V2 薄尾緣：約 4310 RPM，比薄尾緣 2 葉基準 −3.84 dB(A)（第二條模型 BPM：−3.13 dB）。</li>
<li>拆開看：3 葉 +2° 不加仿生構造是 −2.05 dB；仿生構造（主要是尾緣鋸齒）再多 −1.79 dB。兩者大約各佔一半。</li>
<li>V2 0.4 mm（SLA 列印）：約 4230 RPM，比<b>同厚度</b>（0.4 mm）的 2 葉基準 −2.88 dB(A)。比<b>薄尾緣</b>基準是 +0.12 dB，但鋸齒對鈍尾緣噪音的影響不確定，三個情境（−10／0／+2.5 dB）給出 −3.78／+0.12／+1.91 dB 的範圍，必須用列印件實測定錨。</li>
<li>功率：同推力時 V2 薄尾緣比 2 葉基準 −0.7%（目前模型）到 +4.2%（原始模型）。</li>
</ul>
<p><b>要注意</b>：V2 的轉速約 4200–4300 RPM，低於噪音模型驗證過的範圍（Li 2018，5000–7000 RPM）；在 3000–4000 RPM 時模型低估 3–6 dB，所以這個降噪幅度可能偏樂觀〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise_amiet_valid.py" target="_blank" rel="noopener"><code>sim/noise_amiet_valid.py</code></a>；AI likely：低轉速時的低估會讓轉速較低的 V2 看起來較安靜〕。旋轉音（Gutin）只算穩態負載：從 2 葉換成 3 葉時這部分會掉很多，但實測只少約 10 dB，所以不拿它當結論；這裡寬頻噪音佔大部分，總結果幾乎不受影響〔REF：Li et al. 2024, Phys. Fluids 36:027142；AI likely〕。鋸齒、瘤突的翼型修正沿用 2 葉的對應方式；鋸齒算到 CAD 最後一個完整齒 r/R 0.9252〔AI possible〕。翠鳥鼻錐沒有進入任何計算。</p>
<p>在全組合排行中，V2 薄尾緣在 601 組薄尾緣設計裡排第 85、仿生淨效果在 902 組裡排第 17：V2 不是模擬裡最安靜的組合，最安靜的是 4 葉 +4° 加 STE2 鋸齒（−5.30 dB）〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/sweep_lab_combos.mjs" target="_blank" rel="noopener"><code>sim/sweep_lab_combos.mjs</code></a>，2026-12-10〕。在左欄改任何一項（尾緣在薄／0.4 mm 之間切換除外）就變成自由設計，可以從 V2 出發改葉片數、槳距、構造範圍。</p>`, ev: 'BSTR',
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/product_v2_study.py" target="_blank" rel="noopener"><code>sim/product_v2_study.py</code></a>（docstring 列出所有假設）', '<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise_amiet_valid.py" target="_blank" rel="noopener"><code>sim/noise_amiet_valid.py</code></a>'] },
  samete: { t: '對同厚度基準槳 ΔdB', b: `
<p>鋸齒要 3D 列印，尾緣必須加厚（0.4／1.0／1.5 mm）。加厚的鈍尾緣會產生渦流脫落噪音，和有沒有仿生構造無關。只拿它和<b>薄尾緣</b>的基準槳比，會把「列印加厚」的噪音算到仿生設計頭上：例如 L18 0.4 mm 同推力比薄尾緣基準 +3.7 dB(A)，對同厚度基準只有 −0.05 dB，差別幾乎全是加厚尾緣造成的〔SIM：sim/product_v2_study.py，2026-12-10〕。</p>
<p>所以用 Amiet 噪音模型、而且設計有加厚尾緣時，結果區會多算一行：拿同一個加厚翼型（同樣的厚度、只加厚設計本身有鋸齒的那段葉展）做成 <b>2 葉、槳距 0、沒有任何仿生構造</b>的基準槳，也調到同推力，再比噪音。這一行只看仿生構造（和葉片數、槳距）本身的差別〔SIM：本頁即時計算，作法同 <a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/product_v2_study.py" target="_blank" rel="noopener"><code>sim/product_v2_study.py</code></a> 的 2B_base_0.4mm〕。</p>
<p>兩行都要看：同厚度那行說「構造有沒有用」，薄尾緣那行說「做出來的東西和原本的槳比，實際上有沒有比較安靜」。</p>`, s: [] },
  featnet: { t: '仿生淨效果', b: `
<p>同推力下，拿<b>同樣葉片數、同樣槳距、同樣尾緣厚度</b>但完全沒有瘤突、鋸齒、溝槽的槳來比。這一行只回答「仿生構造本身值多少 dB」，把「加葉片、加槳距讓轉速變低」的好處分開。</p>
<p>例：V2 薄尾緣對 2 葉基準 −3.84 dB，其中 3 葉 +2° 本身 −2.05 dB，仿生淨效果 −1.79 dB（主要來自尾緣鋸齒）〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/product_v2_study.py" target="_blank" rel="noopener"><code>sim/product_v2_study.py</code></a>，2026-12-10〕。</p>`, s: [] },
  bluntrange: { t: '鈍尾緣三情境', b: `
<p>3D 列印只能把尾緣做到 0.4 mm。鈍尾緣會發出渦流脫落噪音，但有鋸齒的鈍尾緣會變大聲還是變小聲，沒有找到可以定錨的實驗數據。所以在有鋸齒的葉素上，把鈍尾緣噪音分別 −10 dB、不變、+2.5 dB 各算一次，當成範圍〔AI possible：情境值是本專案假設〕。</p>
<p>V2 0.4 mm 對薄尾緣 2 葉基準：−3.78／+0.12／+1.91 dB(A)。範圍跨過 0，所以列印版到底有沒有比原槳安靜，只能靠實測（噪音計＋光學轉速計，同推力比較）〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/product_v2_study.py" target="_blank" rel="noopener"><code>sim/product_v2_study.py</code></a>，2026-12-10〕。</p>`, s: [] },
  ribs: { t: '溝槽間距 s', b: `<p>相鄰兩條溝的距離。效果取決於 s⁺ = s·u<sub>τ</sub>/ν（以摩擦速度與黏度無因次化），平板紊流最佳約 15。用紊流平板摩擦係數估算，CAD 的 s 0.30 mm（深 0.15 mm）在外側葉展 s⁺ 約 20–54，超過最佳值；而且這個槳的吸力面大多不是紊流，所以模型裡效果接近 0〔SIM：sim/riblets.py，2026-12-10〕。只有 300 µm 有 CAD，其他間距只在模型裡算〔SIM：sim/riblet_compare.py〕。</p>`, s: [] },
  rkcmp: { t: '排行的比較對象', b: `
<p>每一組設計都先把轉速調到和 <b>2 葉原槳在 5000 RPM</b> 一樣的推力（同推力），再算麥克風在槳下方 45°、1 m 處的噪音 dB(A)〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/sweep_lab_combos.mjs" target="_blank" rel="noopener"><code>sim/sweep_lab_combos.mjs</code></a>〕。數字是「這組設計減掉比較對象」，負數＝比較安靜。</p>
<ul>
<li><b>對薄尾緣原槳</b>：比 2 葉、0°、薄尾緣、沒有任何仿生構造的原槳。回答「做出來的東西和原本的槳比，有沒有比較安靜」。</li>
<li><b>對同厚度原槳</b>：比 2 葉、0°、同樣尾緣厚度（例如 0.4 mm）、沒有仿生構造的槳。把「為了列印加厚尾緣」多出來的噪音扣掉。薄尾緣設計這一欄和上一欄相同。</li>
<li><b>仿生淨效果</b>：比同葉數、同槳距、同尾緣、但沒有瘤突、鋸齒、溝槽的槳。只回答「仿生構造本身值多少 dB」，不含加葉片、加槳距讓轉速變低的好處。</li>
<li><b>同推力功率</b>：同推力下的軸功率差（%），負數＝省電。</li>
</ul>
<p>全部是模擬，只看設計之間的相對差值，不是可以直接拿去對實測的絕對值。</p>`, s: [] },
  rkscen: { t: '排行的情境：噪音模型與 BEMT 版本', b: `
<p><b>Amiet</b>：本專案的主要噪音模型（尾緣噪音理論＋壁壓頻譜＋NeuralFoil 邊界層）。<b>BPM</b>：第二條模型，用來對照；兩條模型排名接近，結論才比較可信。</p>
<p><b>目前 BEMT</b>：專案採用的氣動模型（加失速延遲與阻力修正，對 UIUC 實測校正過）。<b>原始 BEMT</b>：不加任何修正，用來看修正會不會改變排名。</p>
<p>不是每種組合都有算：BPM 只算了乾淨進氣、目前 BEMT；進氣紊流只用目前 BEMT；原始 BEMT 沒有算仿生淨效果。沒有算的組合，排行會直接說明。</p>
<p>這裡的噪音模型、紊流 u′ 和 BEMT 版本會和左欄同步：在這裡切換，左欄的設定也會跟著變，中間的結果和排行就用同一個情境。</p>`, s: [] },
  te: { t: '尾緣厚度：薄／0.4／1.0／1.5 mm', b: `
<p><b>薄尾緣</b>：原槳翼型本來的尾緣（約 0.13 mm），量產射出成型做得到。<b>0.4 mm</b>：要用 3D 列印做出鋸齒時，尾緣加厚到 0.4 mm 才印得出來（列印版）；左欄另外可以選 1.0／1.5 mm（較好印、但更吵），排行只算了薄和 0.4 mm〔SIM：CAD 模型 <a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/cad/da4002_prop.py" target="_blank" rel="noopener"><code>cad/da4002_prop.py</code></a>〕。</p>
<p>加厚的鈍尾緣會額外發出渦流脫落噪音，這和有沒有仿生構造無關。所以加厚的設計要同時看「對薄尾緣原槳」和「對同厚度原槳」兩欄，也要看鈍尾緣三情境的範圍。</p>
<p>尾緣厚度只在有鋸齒的那段葉展加厚；沒有鋸齒的設計都是薄尾緣。</p>`, s: [] },
  valid: { t: '噪音模型的驗證範圍（5000–7000 RPM）', b: `
<p>噪音模型只在 5000–7000 RPM 對照過論文實測（Li 等 2018 的小型旋翼）〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise_amiet_valid.py" target="_blank" rel="noopener"><code>sim/noise_amiet_valid.py</code></a>〕。很多設計（加葉片、加槳距）同推力時轉速會降到 5000 RPM 以下，這時模型可能<b>低估</b>噪音，實際降幅可能比表上小〔AI likely：低轉速時邊界層變厚、層流比例變高，模型沒有涵蓋〕。</p>
<p>排行裡轉速低於 5000 的列標 ⚠；勾選「只看 ≥ 5000 RPM」就只留在驗證範圍內的設計。用原始 BEMT 時，轉速也改用原始 BEMT 算出的同推力轉速。</p>`, s: [LI] },
  rr: { t: 'r/R：構造放在葉片哪一段', b: `
<p>r/R＝離旋轉軸的距離 ÷ 槳半徑（63.5 mm）。0 是轉軸中心，1 是葉尖；槳轂大約到 0.11，所以最小只能從 0.15 開始。</p>
<p>兩個滑桿分別是起點和終點。瘤突可以拉到 1.00（整片葉展）；鋸齒和溝槽最多到 0.99。</p>
<p>鋸齒的起訖點如果和文獻設定的範圍只差捨入誤差（例如 STE2 的 0.425 顯示成 0.43），會自動對回文獻值，這樣 CAD 的最後一個完整齒不會跳動，排行也找得到同一組設計。</p>`, s: [] },
  rkname: { t: '排行的設計名稱怎麼讀', b: `
<p>第一行：<b>葉片數、設計槳距</b>（相對原槳多轉幾度）和<b>尾緣厚度</b>。</p>
<p>下面的小標籤：每一種仿生構造一個，寫設定和 r/R 範圍（欄位窄時一個標籤一行）。篩選的「瘤突 根部」＝只在葉根 r/R 0.15–0.35；「全展長」＝整片葉展，有 3 種波形。例如「STE1 鋸齒 0.78–0.95」＝STE1 形狀的尾緣鋸齒，從 r/R 0.78 到 0.95；「瘤突 A2 λ7.5 0.15–0.35」＝Hansen 2010 的 A2 λ7.5 瘤突（波高 0.03c、波長 0.11c），只在葉根段。沒有標籤＝沒有仿生構造。</p>
<p>V2 最終設計是紫色那一列。點任何一列，左欄和中間畫面就會換成那組設計（同推力比較）。</p>`, s: [] },
  colorkey: { t: '煙線顏色說明', b: `
<p>顏色只表示<b>煙從哪裡放出來</b>，不代表速度或壓力。下面只列出目前這個設計畫面裡會出現的顏色；左格（原槳）和右格（本設計）在同一個位置、同一個時間放煙。最下面「煙線是怎麼畫的」是所有構造的完整說明，目前畫面沒有的顏色不會出現。</p>
<p><b>下方 1/3 的截面帶</b>（設計在近看的那一段有瘤突或鋸齒時才有）：同一批煙點換一個方向看，灰線是葉片的輪廓，點的顏色和上面相同。「截面：從尾緣往前看」＝站在葉片後方往前看，看得到瘤突凹處後方成對的渦把煙捲起來；「側面：沿葉展看」＝順著葉片長度方向看，左邊是前緣、右邊是尾跡，看得到煙有沒有離開葉面、鋸齒後方的煙怎麼擺動。這兩張圖和上面一樣是依論文畫的示意。</p>`, s: [] },
  reset: { t: '重設為原槳', b: `
<p>一鍵清掉左欄的設計：回到 2 葉、設計槳距 0°、平頂槳轂、薄尾緣、沒有任何仿生構造的 DA4002 原槳。操作條件（轉速、紊流、麥克風位置等）不會被重設。</p>
<p>只剩原槳時畫面只有一格；左欄改任何設定，就會變回左格＝原槳、右格＝本設計的對照。</p>`, s: [] },
};
