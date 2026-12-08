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
<p><b>目前模型</b>：原始＋Snel 失速延遲（只改升力）＋阻力修正 ΔC<sub>d</sub> 0.0325。懸停推力差 −1.7%、風洞功率三個轉速都在 ±1.2% 內；但懸停功率仍低 12.5%，中段進速比推力仍低 5–8%〔SIM：同一張卡〕。這是專案採用的版本。</p>
<p><b>自訂</b>：你動了左側任何一個開關就會變成自訂。噪音表是用「目前模型」預先算好的，所以自訂時噪音數字不會跟著變。</p>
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
<p>B 是葉片數（2）。關掉它，葉尖推力會明顯偏高，在「展向推力分布」圖上看得到。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/bemt.py" target="_blank" rel="noopener">sim/bemt.py</a> _prandtl()'] },

  stations: { t: '葉片分段數', b: `
<p>BEMT 把半徑從 r/R 0.15 到 1.0 切成幾段。段數多，數值積分較準但較慢。40 段是 Python 版本的設定，瀏覽器的比對也是用這個段數。改成 10–20 段時，鋸齒、瘤突這種只在部分展長上的設計，邊界會被粗糙地取樣。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/export_lab_data.py" target="_blank" rel="noopener">sim/export_lab_data.py</a>'] },

  noise: { t: '噪音模型', b: `
<p>兩個模型都從 BEMT 的解出發：每一段葉素的相對風速、攻角、雷諾數，加上翼型邊界層，估算「寬頻自身噪音」，再加 Gutin 旋轉音、在 1/3 八度頻帶加總，最後做 A 加權。</p>
<p><b>Amiet</b>（主模型）：用 Amiet 1976 尾緣散射理論，壁面壓力頻譜用 Rozenberg 2012，邊界層由 NeuralFoil 給。對 Li 2018 的螺旋槳量測：5000–7000 RPM 平均誤差 −0.1 dB、rms 0.6 dB；3000–4000 RPM 低估 3–6 dB〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise_amiet_valid.py" target="_blank" rel="noopener"><code>sim/noise_amiet_valid.py</code></a>〕。</p>
<p><b>BPM</b>：NASA RP-1218 的半經驗式（尾緣紊流邊界層、層流渦流脫落、鈍尾緣、葉尖渦）。同一組比對 rms 1.2 dB。常數取自 OpenFAST 的開源實作〔REF：noise.py docstring〕。</p>
<p><b>在瀏覽器裡即時算</b>：這一頁把 <code>sim/noise.py</code> 移植成 JavaScript（<code>js/noise.js</code>），每次調參數都用同一個 BEMT 解重算，任何轉速、來流 V、Δβ 和自訂的三合一都有數字。和 Python 版在 504 個案例上比過：總噪音最大差 0.08 dB(A)、各頻帶最大差 0.22 dB〔SIM：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/test_lab_bemt.mjs" target="_blank" rel="noopener"><code>sim/test_lab_bemt.mjs</code></a>〕。</p>
<p><b>限制</b>：只有懸停或軸向飛行；沒有都卜勒效應；自由場；頻帶非相干相加。Amiet 用的尾緣邊界層表（NeuralFoil）固定在 n<sub>crit</sub> 3；左邊改成 9 時，BEMT 會換，但噪音的邊界層不換〔AI likely：差異小於模型本身的誤差〕。</p>`,
    s: [RP, LI, 'Amiet 1976；Roger &amp; Moreau 2005（未讀原文，依 Rottmayer 2023 重寫：AI likely）'] },

  obs: { t: '麥克風位置（1 m）', b: `
<p>噪音是在離槳中心 1 m 的一個點算的。<b>槳盤面</b>：和槳葉在同一平面；<b>45°</b>：往下 45°；<b>正下方</b>：在轉軸上、出風那一側。尾緣噪音與旋轉音的指向性不同，所以不同位置的差值不一樣。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise.py" target="_blank" rel="noopener">sim/noise.py</a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/export_lab_data.py" target="_blank" rel="noopener">sim/export_lab_data.py</a>'] },

  mode: { t: '比較方式：同轉速／同推力', b: `
<p><b>同轉速</b>：兩支槳都轉同樣的 RPM，看推力、功率、噪音差多少。仿生構造若讓推力變小，噪音也會跟著變小，這種「省下來的噪音」不算真的改善。</p>
<p><b>同推力</b>：把仿生槳的轉速調高或調低（二分法，2500–9000 RPM），直到推力等於基準槳，再比功率和噪音。這才是「掛在同一台無人機上」的公平比較，成功標準 2 用的就是它。</p>`,
    s: [] },

  rpm: { t: '轉速', b: `<p>每分鐘轉數。角速度 Ω = 2π·RPM/60。5000 RPM 時葉尖速度 Ω·R ≈ 33 m/s（R = 63.5 mm）。滑桿範圍 3000–8000 RPM，和噪音表一致。</p>`, s: [] },

  vel: { t: '軸向來流 V', b: `
<p>沿轉軸吹向槳盤的風速，相當於無人機垂直爬升（或在風洞裡）。V = 0 就是懸停。進速比 J = V / (nD)，n 是每秒轉數、D 是直徑。V > 0 時表格改顯示推進效率 η，不顯示 FM。</p>
<p>噪音表只算了懸停，所以 V > 0 時噪音顯示「—」。</p>`, s: [UIUC + '（風洞資料就是這種來流）'] },

  db: { t: '槳距角偏移 Δβ', b: `
<p>把每一段的扭轉角 β 都加上同一個角度，相當於把整片葉子繞四分之一弦線轉一下。正值攻角變大、推力變大。用來看設計對「操作點偏移」是否敏感。噪音表只算了 Δβ = 0。</p>`, s: [] },

  thrust: { t: '推力 T', b: `<p>所有葉素的 dT 沿半徑積分、乘以葉片數：T = B ∫ dT。單位牛頓（N）。0.1 N 約等於 10 公克重。</p>`, s: [] },
  power: { t: '功率 P', b: `<p>軸功率 P = Ω·Q，Q 是所有葉素扭矩的總和。是馬達必須提供的機械功率，單位瓦（W）。</p>`, s: [] },
  fm: { t: 'FM 懸停效率（Figure of Merit）', b: `
<p>FM = 理想功率 / 實際功率 = T<sup>3/2</sup> / (P √(2ρA))，ρ 是空氣密度、A 是槳盤面積。理想的動量理論槳 FM = 1；小型無人機槳大約 0.4–0.6。只在懸停有意義，所以 V > 0 時改看效率 η。</p>
<p>目前模型的懸停功率低估約 12.5%，所以 FM 的絕對值偏高；看差值就好〔SIM：本專案模擬〕。</p>`, s: [] },
  eta: { t: '推進效率 η', b: `<p>η = T·V / P：有用的推進功率除以軸功率。只在 V > 0 時有意義。</p>`, s: [] },
  dba: { t: 'dB(A)', b: `
<p>聲壓位準 L = 20 log₁₀(p<sub>rms</sub> / 20 µPa)，先依 IEC 61672 的 A 加權曲線修正每個頻帶（壓低人耳不敏感的低頻與極高頻），再把頻帶能量相加。差 3 dB 約是能量一半；差 10 dB 聽起來大約一半響。本槳在 1 m 處只有 20–30 dB(A)，因為是很小的槳、而且沒有算馬達噪音。</p>`, s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise.py" target="_blank" rel="noopener">sim/noise.py</a> a_weight()'] },
  third: { t: '1/3 八度頻帶', b: `<p>把頻率每「三分之一個八度」（頻率比 2<sup>1/3</sup>）分成一格，中心頻率 100 Hz 到 20 kHz 共 24 格。每根長條是該頻帶 A 加權後的聲壓位準；灰色是基準槳。鋸齒主要壓低的是高頻尾緣噪音。</p>`, s: [] },
  dtdr: { t: '展向推力分布 dT/dr', b: `<p>每一公尺半徑貢獻多少推力（N/m），橫軸是 r/R（0 = 轉軸、1 = 葉尖）。曲線下面積 × 葉片數 = 總推力。大部分推力來自 r/R 0.6–0.95；葉尖因 Prandtl 損失降為零。仿生構造只在它涵蓋的展長上改變曲線，所以從這張圖可以看出效果出現在哪裡。</p>`, s: [] },
  criteria: { t: '成功標準', b: `
<p>專案為仿生槳訂的兩個門檻：</p>
<p><b>標準 1</b>：同轉速下，推力比基準少不到 5%（不能為了安靜而犧牲太多推力）。</p>
<p><b>標準 2</b>：同推力下，噪音比基準低 2 dB(A) 以上（2 dB 大約是能量少 37%）。</p>
<p>兩個都過才算成功。</p>`, s: [] },
  flow: { t: '氣流粒子怎麼算的', b: `
<p>粒子不是 CFD 結果。用的是致動盤（actuator disk）的平滑速度場，速度大小取自每一段 BEMT 解出的誘導速度 u<sub>a</sub>、u<sub>t</sub>：</p>
<p>軸向 v(z) = V + u<sub>a</sub>(1 + z/√(z² + R²))，遠方尾流達到 V + 2u<sub>a</sub>；流管半徑依連續方程式收縮；旋轉速度只在槳盤下游出現，並保持角動量。</p>
<p>畫面在<b>跟著葉片轉的座標系</b>裡：葉片不動，空氣以 Ωr − u<sub>t</sub> 的切向速度從前緣流向尾緣，越靠葉尖越快，所以越亮。預設放慢 80 倍；拉近時會再放慢（左下提示會顯示目前的倍數），讓葉面附近的粒子看得清楚。</p>
<p><b>和渦流示意的融合</b>：打開「渦流示意」時，一部分白色粒子從兩片葉片的前緣出發。進到仿生構造的範圍就被染成該構造的顏色、繞著示意的渦轉，離開葉片後約 1.5 秒淡回白色，再回到一般氣流。這段繞渦的路徑是示意，不是計算〔AI possible：顯示方式〕。</p>
<p><b>算出來的部分</b>：瘤突後方的成對渦流、鋸齒尾緣的渦流、溝槽裡的近壁流動是 3D 細節，BEMT 沒有算；仿生設計對整體氣流的影響只透過誘導速度（推力分布不同）出現〔AI likely〕。</p>`, s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/scene.js" target="_blank" rel="noopener">js/scene.js</a>'] },
  vortex: { t: '渦流示意（示意、非模擬）', b: `
<p>這一層<b>不是計算結果</b>。BEMT 只算每一段葉片的平均力，算不出葉面附近的渦。這裡把論文全文看到的流場，照固定規則畫到我們的槳葉上。每一個元素都對應 Source Table 的一列，那一列附有論文原頁截圖。</p>
<p><b>瘤突</b>（Hansen 2016，水槽 PIV，Re 2230，α 5° 與 10°）</p>
<ul>
<li>每個波長有一對反向旋轉的流向渦，兩個渦核分別在凹處（trough）兩側約 0.3λ。</li>
<li>旋轉方向讓凹處中線的氣流往上（upwash）。</li>
<li>環量沿弦向一路增加，到尾緣最大，所以渦越往後越亮。</li>
<li>渦核越往後越高：x/c 0.4 時離壁面約 0.15λ，到尾緣約 0.4λ。這個高度是用 Table 3 和 Eq. 3.1 換算出來的；渦的粗細是從 Fig. 5 讀出來的。兩者都是推算〔AI likely〕。</li>
<li>凹處後方約 x/c 0.2 開始分離，分離區往後變寬，一直到峰後方的分界線。形狀取 α 10° 的 Fig. 21。</li>
<li>局部攻角越大，渦越亮、轉得越快。</li>
</ul>
<p>使用限制：</p>
<ul>
<li>論文提到渦會隨振幅 A 變大，但論文用的 A/c 是 0.114，大約是我們 CAD 的 4 倍。這裡只按 λ 縮放，所以渦可能畫得偏大〔AI likely〕。</li>
<li>只適用於失速前。深失速（α 20°）時，LSB 會成群出現，只剩一對渦（Pérez-Torró 2017）。</li>
<li>同樣在 α 10°，Hansen 2016 的 CFD 結果是：C<sub>L</sub> 0.154 → 0.172，C<sub>D</sub> 0.155 → 0.168。作者認為阻力增加是流向渦造成的。</li>
<li>純層流 CFD 解不出這些渦，要用轉捩模型才行。</li>
<li>Hansen 2010 的結論是：低 Re 時失速前沒有增益，只有失速後有。</li>
</ul>
<p><b>鋸齒</b>（Avallone 2016、2018；NACA 0018，Re 1.6–2.8×10⁵，邊界層已轉成紊流）</p>
<ul>
<li>每條齒邊各有一個流向渦，渦核在吸力面，越靠近齒尖越貼近表面。同一顆齒上的兩個渦旋轉方向相反。</li>
<li>旋轉方向的畫法：渦核下方的近壁流朝外，配合這些渦在齒根造成的向外流動。論文沒有直接寫旋轉方向，這是推論〔AI possible〕。</li>
<li>齒縫間的平均流從吸力面往下滲，齒縫裡的渦約以 0.7 U 往下游走。邊緣渦較慢，但論文沒有數值，這裡畫成 0.5 U。U 是該段葉片的相對風速 W（BEMT 算的），和白色氣流粒子用同一個時鐘，一起放慢。</li>
<li>齒面近壁流：根部向外，約半長處向內。</li>
<li>橘點是表面壓力擾動：齒根最強，往齒尖減半，整個齒面都畫。論文說噪音主要來自齒根，齒尖的貢獻可以忽略。</li>
<li><b>渦的直徑沒有任何來源，所以畫成灰色。</b></li>
</ul>
<p><b>溝槽</b>（Choi 1993、Endrikat 2021；紊流 DNS）</p>
<ul>
<li>小溝槽上方的近壁流向渦停在溝尖上方，不會進溝。</li>
<li>溝尖的壁面剪應力最高，谷底最低。</li>
<li>90° 的 V 溝不會出現展向的 K-H 滾渦，所以沒有畫。</li>
<li>渦的直徑約 30 wall units，中心約在 20 wall units。依 s⁺ ≈ 15（約 0.27–0.30 mm）換算，畫成直徑 2s、中心離溝尖 1.3s〔AI likely：換算〕。其他間距也套同一比例，只是示意。</li>
<li>這個機制只在紊流邊界層成立。我們的小槳弦長 Re 約 10⁴，邊界層大多是層流，溝槽可能根本沒有作用〔AI likely〕。</li>
</ul>
<p><b>沒有來源、只為了好看的部分</b>：除了 0.7 U 以外的動畫速度（瘤突渦、溝槽渦、邊緣渦 0.5 U）、橘點的閃動、粒子的淡入淡出、溝槽渦的長度和疏密。兩片葉片畫一樣的渦。</p>
<p><b>同一個半徑有多種構造時</b>（自訂三合一）：各自的渦照各自的規則疊在一起畫；溝槽在鋸齒範圍內只畫到齒根。論文沒有量過三者疊在一起的流場〔AI possible〕。</p>`, ev: 'TSR',
    s: ['Hansen, Rostamzadeh, Kelso & Dally 2016, JFM 788: 730–766（Fig. 2, 5, 9, 21, 23, 27–28；Table 2, 3；p.4, 13, 19, 20, 25, 33）',
        'Hansen, Kelso & Dally 2010, 17th AFMC（結論：低 Re 下失速前沒有增益）',
        'Hasheminejad, Mitsudharmadi & Winoto 2014, 19th AFMC（Fig. 3–4）',
        'Rostamzadeh, Kelso, Dally & Hansen 2012, 18th AFMC（Fig. 3，升力線理論）',
        'Pérez-Torró & Kim 2017, JFM（作者接受稿；深失速時 LSB 成群出現）',
        'Avallone, Pröbsting & Ragni 2016, Phys. Fluids 28: 117101（Fig. 6, 7, 16；p.11）',
        'Avallone, van der Velden, Ragni & Casalino 2018, JFM 848: 560–591（Fig. 10, 14, 15, 17；p.16, 20）',
        'Choi, Moin & Kim 1993, JFM 255: 503–539（Fig. 6, 25, 26；p.15, 26, 34）',
        'Endrikat, Modesti, García-Mayoral, Hutchins & Chung 2021, JFM（作者接受稿；Fig. 6, 11；90° 溝沒有 K-H 滾渦）',
        '程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/vortex.js" target="_blank" rel="noopener">js/vortex.js</a>'] },
  shade: { t: '葉面上色：推力差／扭矩差', b: `
<p>把「目前選的設計」減去「基準槳」在同一個半徑位置的 BEMT 結果，畫在葉面上：</p>
<p>值 = (dT<sub>設計</sub>(r) − dT<sub>基準</sub>(r)) / max dT<sub>基準</sub>，扭矩差同理用 dQ。紫色 = 比基準多、橘紅 = 比基準少、灰 = 沒差。色階上限會自動取 1、2、5、10、20、50、100% 中剛好蓋住最大差值的那一格，左下角會寫出目前的上限。</p>
<p>比較條件和下方表格一樣：選「同推力」時，設計槳是調過轉速之後的結果。</p>
<p><b>讀法</b>：只有仿生構造涵蓋的那段展長會變色，例如鋸齒在 r/R 0.30–0.95，瘤突從槳根開始。扭矩差主要來自阻力，所以溝槽、加厚尾緣的效果在扭矩差上比較看得到。這是 2D 翼型修正換算出來的「每一段平均效果」，不是葉面上真實的局部壓力分布〔AI likely：BEMT 沒有弦向資訊〕。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/app.js" target="_blank" rel="noopener">js/app.js</a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/site/rotor-lab/js/scene.js" target="_blank" rel="noopener">js/scene.js</a>'] },
  da4002: { t: '基準槳 DA4002 5×3.75', b: `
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
<p><b>尾緣厚度</b>：原翼型尾緣只有 0.13 mm，印不出來。加厚到 0.4 / 1.0 / 1.5 mm 時用 NeuralFoil 重算翼型；加厚的鈍尾緣會產生渦流脫落噪音，可能把鋸齒的好處吃掉（例如 L18 0.4 mm 同推力 +7.9 dB）〔SIM：本專案模擬〕。</p>`,
    s: [LI, CAND, '程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/serrations.py" target="_blank" rel="noopener">sim/serrations.py</a>、<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/noise.py" target="_blank" rel="noopener">sim/noise.py</a>'] },
  rib: { t: '鯊魚溝槽（riblets）', b: `
<p>鯊魚皮的盾鱗形成順流向的細溝。溝距合適時（以壁面單位 s⁺ ≈ 15）能把<b>紊流</b>摩擦阻力降低約 5–8%；溝太寬反而增加阻力〔REF：Walsh &amp; Lindemann 1984，經 García-Mayoral &amp; Jiménez 2009 引述〕。</p>
<p><b>如何進入 BEMT</b>：ΔC<sub>d</sub> = −DR(s⁺) × 紊流摩擦阻力，紊流摩擦由 NeuralFoil 邊界層估算；升力不變。層流區不給效果。CAD 版本只在吸力面 r/R 0.45–0.95、x/c 0.40–0.85 開溝〔AI possible：本專案的假設〕。</p>
<p><b>要注意</b>：本槳雷諾數很低，大部分弦長是層流，所以效果很小。畫面上的溝槽是用線表示位置，深度 0.15 mm 沒有畫出來。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/sim/riblets.py" target="_blank" rel="noopener">sim/riblets.py</a>', 'Sareen et al. 2014, J. Sol. Energy Eng. 136(2)'] },
  combo: { t: '組合（瘤突＋鋸齒）', b: `<p>槳根段（r/R 0.15 到 r<sub>t</sub>）做瘤突、外段做尾緣鋸齒，在最後一個波長內讓瘤突漸變為零。想法是：槳根攻角大、容易失速，用瘤突；外段速度高、噪音主要來自這裡，用鋸齒。r<sub>t</sub> 可選 0.25–0.55〔AI possible：本專案的假設〕。</p>`,
    s: [] },
  combo3: { t: '三合一（可調）', b: `
<p><b>CAD 版</b>：印出來的版本。瘤突 A2 λ7.5 到 r/R 0.35、L18 鋸齒 r/R 0.35–0.95（尾緣加厚 0.4 mm 才印得出來）、吸力面溝槽 s 0.30 mm / h 0.15 mm、r/R 0.45–0.95，每片 105 條溝（依 CAD 的切法數）。</p>
<p><b>全疊加</b>：三種構造在同一個半徑重疊：瘤突整段 r/R 0.15–0.99、L18 鋸齒 0.30–0.95、溝槽 0.45–0.95。</p>
<p><b>自訂</b>：每種構造可以開關、換設定，並用雙滑桿設定 r/R 範圍（0.15–0.99）。動任何一個就變成自訂，網址會記下設定（<code>#triple=…</code>），可以分享。</p>
<p>重疊處怎麼算，見「疊加規則」。自訂時，鋸齒的 C<sub>l</sub>、C<sub>d</sub> 修正係數一律用文獻那片葉片的鋸齒範圍來換算（L18 是 r/R 0.30–0.95），不跟著滑桿縮放；不然範圍拉得很短時，係數會被放大到不合理〔AI possible：本專案的選擇〕。CAD 版用它自己的範圍 0.35–0.95，所以從 CAD 版一動滑桿，數字會有一點跳動。</p>`,
    s: ['程式：<a href="https://github.com/lucassullivan0219/biomimetics-2026/blob/main/cad/da4002_prop.py" target="_blank" rel="noopener">cad/da4002_prop.py</a> patterned_blade()'] },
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
  ribs: { t: '溝槽間距 s', b: `<p>相鄰兩條溝的距離。效果取決於 s⁺ = s·u<sub>τ</sub>/ν（以摩擦速度與黏度無因次化），最佳約 15。前飛時在 r/R 0.75 附近，s 約 0.27 mm 時 s⁺ ≈ 15；CAD 取 0.30 mm、深 0.15 mm（h/s 0.5）。只有 300 µm 有 CAD，其他間距只在模型裡算〔SIM：sim/riblet_compare.py〕。</p>`, s: [] },
};
