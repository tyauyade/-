const API = ""; // 例: "https://your-api.example.com" (空なら保存機能は無効)
let ctx, srcNode, buffers = {};
const $ = id => document.getElementById(id);
const ids = ["hsGain","hsFreq","hsQ","tinGain","tinFreq","noise","echoMix","echoTime","echoFb","master"];

function buildGraph() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  // 高周波: 2kHz以上を持ち上げ/下げするハイシェルフ + 中心周波数を指定できるピーキング
  const shelf = ctx.createBiquadFilter(); shelf.type = "highshelf"; shelf.frequency.value = 2000;
  const peak = ctx.createBiquadFilter(); peak.type = "peaking";
  // 入力ミックス
  const mix = ctx.createGain();
  // エコー
  const delay = ctx.createDelay(1.0), fb = ctx.createGain(), wet = ctx.createGain(), dry = ctx.createGain();
  // 耳鳴り
  const osc = ctx.createOscillator(); osc.type = "sine"; const tinG = ctx.createGain(); osc.start();
  // ホワイトノイズ
  const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true; ns.start();
  const noiseG = ctx.createGain();
  // 出力(保護用リミッター)
  const master = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12; limiter.ratio.value = 20;

  shelf.connect(peak); peak.connect(mix);
  osc.connect(tinG); tinG.connect(mix);
  ns.connect(noiseG); noiseG.connect(mix);
  mix.connect(dry); mix.connect(delay);
  delay.connect(fb); fb.connect(delay); delay.connect(wet);
  dry.connect(master); wet.connect(master);
  master.connect(limiter); limiter.connect(ctx.destination);

  ctx.nodes = {shelf, peak, osc, tinG, noiseG, delay, fb, wet, dry, master, mix};
  update();
}

function update() {
  if (!ctx) return;
  const n = ctx.nodes, v = id => +$(id).value, t = ctx.currentTime;
  const bypass = $("bypass").checked;
  n.shelf.gain.setTargetAtTime(bypass ? 0 : v("hsGain") / 2, t, .02);
  n.peak.frequency.setTargetAtTime(v("hsFreq"), t, .02);
  n.peak.Q.setTargetAtTime(v("hsQ"), t, .02);
  n.peak.gain.setTargetAtTime(bypass ? 0 : v("hsGain"), t, .02);
  n.osc.frequency.setTargetAtTime(v("tinFreq"), t, .02);
  n.tinG.gain.setTargetAtTime(bypass ? 0 : (v("tinGain") / 100) ** 2 * 0.3, t, .05);
  n.noiseG.gain.setTargetAtTime(bypass ? 0 : (v("noise") / 100) ** 2 * 0.3, t, .05);
  n.delay.delayTime.setTargetAtTime(v("echoTime"), t, .05);
  n.fb.gain.setTargetAtTime(v("echoFb") / 100, t, .05);
  const mixv = bypass ? 0 : v("echoMix") / 100;
  n.wet.gain.setTargetAtTime(mixv, t, .05);
  n.dry.gain.setTargetAtTime(1, t, .05);
  n.master.gain.setTargetAtTime((v("master") / 100) ** 2, t, .05);
}

ids.forEach(id => $(id).addEventListener("input", () => { $(id + "V").value = $(id).value; update(); }));
ids.forEach(id => $(id + "V").value = $(id).value);
$("bypass").addEventListener("change", update);

async function load(url) {
  if (!buffers[url]) {
    const res = await fetch(url);
    buffers[url] = await ctx.decodeAudioData(await res.arrayBuffer());
  }
  return buffers[url];
}

$("play").onclick = async () => {
  if (!ctx) buildGraph();
  await ctx.resume();
  if (srcNode) try { srcNode.stop(); } catch {}
  srcNode = ctx.createBufferSource();
  srcNode.buffer = await load($("src").value);
  srcNode.loop = true;
  srcNode.connect(ctx.nodes.shelf);
  srcNode.start();
};
$("stop").onclick = () => { if (srcNode) { srcNode.stop(); srcNode = null; } };

// ---- プリセット保存(MySQL API) ----
const getParams = () => Object.fromEntries(ids.map(i => [i, +$(i).value]));
async function refreshList() {
  if (!API) return;
  const list = await (await fetch(API + "/presets")).json();
  $("presetList").innerHTML = list.map(p => `<option value="${p.id}">${p.name}</option>`).join("");
}
$("save").onclick = async () => {
  if (!API) return alert("API未設定です");
  await fetch(API + "/presets", {method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify({name: $("presetName").value, params: getParams()})});
  refreshList();
};
$("load").onclick = async () => {
  const p = await (await fetch(API + "/presets/" + $("presetList").value)).json();
  Object.entries(p.params).forEach(([k, val]) => { $(k).value = val; $(k + "V").value = val; });
  update();
};
refreshList();