// WPS签到 Loon版（作者KEMO，待真机确认）v20261226e
// 三项全做：1福利中心打卡免费领会员(连续7天) 2天天抽奖免费3次 3任务中心签到领奖励(周末1天会员)。不用百度API Key/验证码。
// 接口与加密口径参考公开脚本 MaYIHEI/paperclip app/wps（2026-12-25版）核对后适配；捕获保持开静默续新，弹窗单独开关只弹一行，结果进22:00签到汇总（第13个）。
var KEMO_WPS = (function () {
  var s = { popup: true, retry: 3, precheck: 30, exchangeDays: 1, lottery: true, lotteryTimes: 3, mode: "" };
  if (typeof $argument === "object" && $argument) {
    var o = $argument;
    if (o.popup !== undefined) s.popup = o.popup !== false && o.popup !== "false";
    if (o.retry !== undefined) s.retry = Math.max(0, Math.min(5, parseInt(o.retry, 10) || 0));
    if (o.precheck !== undefined) s.precheck = parseInt(o.precheck, 10) || 30;
    if (o.exchangeDays !== undefined) s.exchangeDays = Math.max(0, Math.min(30, parseInt(o.exchangeDays, 10) || 0));
    if (o.lottery !== undefined) s.lottery = o.lottery !== false && o.lottery !== "false";
    if (o.lotteryTimes !== undefined) s.lotteryTimes = Math.max(0, Math.min(10, parseInt(o.lotteryTimes, 10) || 0));
    if (o.mode) s.mode = String(o.mode);
  }
  var raw = (typeof $argument === "string") ? $argument : "";
  raw.split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) { var k = kv.slice(0, i), v = kv.slice(i + 1); if (k === "mode") s.mode = v; if (k === "precheck") s.precheck = parseInt(v, 10) || 30; if (k === "exchangeDays") s.exchangeDays = Math.max(0, Math.min(30, parseInt(v, 10) || 0)); } });
  return s;
})();

var UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WpsiOS/26.6.1";
var curSid = "";
var $ = {
  get: function (req, cb) { $httpClient.get(req, cb); },
  post: function (req, cb) { $httpClient.post(req, cb); },
  log: function (t) { console.log("[WPS] " + t); }
};
function store(k) { try { return $persistentStore.read(k); } catch (e) { return null; } }
function save(k, v) { try { $persistentStore.write(v, k); } catch (e) {} }
function todayStr() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
function kemoRecord(ok, reward, msg) {
  try {
    var key = "kemo_signin_results_v1", all = {};
    try { all = JSON.parse(store(key) || "{}"); } catch (e) {}
    var ds = todayStr(); if (!all[ds]) all[ds] = {};
    all[ds]["WPS"] = { ok: !!ok, reward: reward || "", total: "", msg: String(msg || "").slice(0, 160), expired: /登录过期|未登录|请登录|登录失效/.test(String(msg || "")) };
    save(key, JSON.stringify(all));
  } catch (e) {}
}
function notify(title, body) { if (KEMO_WPS.popup) { try { $notification.post(title, "", body || ""); } catch (e) {} } }

// ===== 捕获：打开WPS进活动页（任务中心/福利中心）自动抓 wps_sid，静默续新 =====
function handleCapture() {
  var cookie = "";
  try { cookie = ($request.headers["Cookie"] || $request.headers["cookie"] || ""); } catch (e) {}
  var m = cookie.match(/(?:^|;\s*)wps_sids?=([^;]+)/);
  if (!m) { $done({}); return; }
  var sid = m[1];
  var old = store("kemo_wps_sid") || "";
  save("kemo_wps_sid", sid);
  save("kemo_last_capture_WPS", String(Date.now()));
  var lastPop = parseInt(store("kemo_capture_popup_WPS") || "0", 10) || 0;
  if (old !== sid && Date.now() - lastPop > 5000) {
    save("kemo_capture_popup_WPS", String(Date.now()));
    notify("WPS ✅已捕获", old ? "登录已续新" : "");
  }
  $done({});
}

// ===== 立即检查登录 =====
function handleCheck() {
  var last = parseInt(store("kemo_last_capture_WPS") || "0", 10) || 0;
  var has = !!(store("kemo_wps_sid") || "");
  var res = "";
  try { var all = JSON.parse(store("kemo_signin_results_v1") || "{}"); var r = (all[todayStr()] || {})["WPS"]; if (r) res = r.ok ? "今天已签到" : ("今天没成功：" + (r.msg || "")); } catch (e) {}
  var when = last ? new Date(last).toLocaleString() : "还没抓到";
  var msg = (has ? "✅ 已有登录" : "⚠️ 还没抓到登录") + "\n最近抓取：" + when + (res ? "\n" + res : "") + "\n兑换天数设置：" + KEMO_WPS.exchangeDays + (KEMO_WPS.exchangeDays > 0 ? "（打卡领会员开）" : "（打卡领会员关）");
  try { $notification.post("WPS 检查登录", "", msg); } catch (e) {}
  console.log(msg);
  $done({});
}

// ===== 签到主流程 =====
var ISLOGIN = "https://account.wps.cn/api/v3/islogin";
var ENC_KEY = "https://personal-bus.wps.cn/sign_in/v1/encrypt/key";
var DAY_INFO = "https://personal-bus.wps.cn/sign_in/v1/day_info";
var SIGN_IN = "https://personal-bus.wps.cn/sign_in/v1/sign_in";
var COMPONENT = "https://personal-act.wps.cn/activity-rubik/activity/component_action";
var PAGE_INFO = "https://personal-act.wps.cn/activity-rubik/activity/page_info";
var FLZX = { activity_number: "HD2025031721339450", page_number: "YM2025060910400185" };
var FRAGMENT = { component_number: "ZJ2025061815352884", component_node_id: "FN1769668388sb3w", type: 42 };
var LOTTERY = { component_number: "ZJ2025092916519174", component_node_id: "FN1779447163CApn", type: 45, session_id: 3002 };

async function loginUid() {
  var r = await httpReq("GET", ISLOGIN);
  var j = safeJson(r.body);
  if (j && j.result === "ok" && j.userid) return String(j.userid);
  throw new Error("登录过期，打开WPS进活动页续新");
}

async function taskSignIn(uid, results) {
  var di = await httpReq("GET", DAY_INFO);
  var info = ((safeJson(di.body) || {}).data || {}).info || {};
  if (info.has_sign) { results.push("✅ 任务签到:已签到"); return true; }
  var ek = await httpReq("GET", ENC_KEY);
  var pub = (safeJson(ek.body) || {}).data;
  if (!pub) throw new Error("公钥获取失败");
  var aesKey = genAesKey();
  var plain = JSON.stringify({ user_id: Number(uid), platform: 32 });
  var extra = aesEncrypt(plain, aesKey, aesKey.substr(0, 16));
  var token = rsaEncryptB64(aesKey, pub);
  var body = JSON.stringify({ encrypt: true, extra: extra, pay_origin: "ios_ucs_rwzx sign", channel: "" });
  var r = await httpReq("POST", SIGN_IN, { body: body, token: token });
  var j = safeJson(r.body);
  if (j && j.result === "ok") {
    var names = (((j.data || {}).rewards) || []).map(function (x) { return x.reward_name; }).filter(Boolean);
    results.push("✅ 任务签到:成功" + (names.length ? " " + names.join("/") : ""));
    return true;
  }
  var st = classify(j && (j.ext_msg || j.msg), "已签到");
  results.push(st.e + " 任务签到:" + st.t);
  return st.e === "✅";
}

async function taskFragment(results) {
  // 打卡领会员：兑换天数>0才跑；取不到序列状态绝不盲签，避免清零连续天数
  var filter = encodeURIComponent(JSON.stringify({ cs_from: "", mk_key: "", position: "ios_flzx_grzxsdjg3001" }));
  var r0 = await httpReq("GET", PAGE_INFO + "?activity_number=" + FLZX.activity_number + "&page_number=" + FLZX.page_number + "&filter_params=" + filter);
  var j0 = safeJson(r0.body);
  var list = (j0 && j0.result === "ok" && Array.isArray(j0.data)) ? j0.data : [];
  var node = null;
  list.forEach(function (c) { if (c && c.number === FRAGMENT.component_number && c.component_node_id === FRAGMENT.component_node_id) node = c; });
  if (!node) { results.push("⚠️ 福利打卡:未取到状态跳过(防清零)"); return false; }
  var fc = node.fragment_collect || {};
  var seriesId = fc.sign_series_id || "";
  var records = fc.sign_records || [];
  var today = beijingDate();
  var rec = records.filter(function (x) { return x && x.sign_date === today; })[0];
  var signedDays = records.filter(function(x){return x && x.sign_status==="signed";}).length;
  if (rec && rec.sign_status === "signed") { results.push("✅ 福利打卡:今日已打卡(已坚持"+signedDays+"天)"); return true; }
  var signIn = async function (sid, isNew) {
    var reqObj = {
      component_uniq_number: { activity_number: FLZX.activity_number, page_number: FLZX.page_number, component_number: FRAGMENT.component_number, component_node_id: FRAGMENT.component_node_id },
      component_type: FRAGMENT.type, component_action: "fragment_collect.sign_in",
      fragment_collect: { sign_date: today, series_id: sid, is_new_sign_series: isNew }
    };
    var r = await httpReq("POST", COMPONENT, { body: JSON.stringify(reqObj) });
    return { r: r, j: safeJson(r.body) };
  };
  var isNew = !seriesId;
  var out = await signIn(seriesId, isNew);
  if (!isNew && /not in se/i.test(out.r.body || "")) { isNew = true; out = await signIn("", true); }
  var j = out.j;
  if (j && j.result === "ok") {
    var inner = ((j.data || {}).fragment_collect) || {};
    if (inner.success === true) { results.push("✅ 福利打卡:成功(已坚持"+(signedDays+1)+"天)"); return true; }
    var st1 = classify(inner.reason || j.msg, "已打卡");
    results.push(st1.e + " 福利打卡:" + st1.t); return st1.e === "✅";
  }
  var st2 = classify(j && (j.msg || j.ext_msg), "已打卡");
  results.push(st2.e + " 福利打卡:" + st2.t); return st2.e === "✅";
}

async function taskLottery(results) {
  var filter = encodeURIComponent(JSON.stringify({ cs_from: "", mk_key: "", position: "ios_flzx_grzxsdjg3001" }));
  var r0 = await httpReq("GET", PAGE_INFO + "?activity_number=" + FLZX.activity_number + "&page_number=" + FLZX.page_number + "&filter_params=" + filter);
  var j0 = safeJson(r0.body);
  var list = (j0 && j0.result === "ok" && Array.isArray(j0.data)) ? j0.data : [];
  var node = null;
  list.forEach(function(c){ if(c && c.number===LOTTERY.component_number && c.component_node_id===LOTTERY.component_node_id) node=c; });
  if (!node) { results.push("⚠️ 天天抽奖:未取到状态跳过"); return false; }
  var lv = node.lottery_v2 || {}; var sessions = lv.lottery_list || [];
  var sess = sessions.filter(function(x){return x && x.session_status==="IN_PROGRESS";})[0] || sessions[0];
  var sessionId = (sess && sess.session_id) || LOTTERY.session_id;
  var times = (sess && sess.times) || 0;
  if (times < 1) { results.push("✅ 天天抽奖:今日暂无免费次数(10点后刷新,补签再抽)"); return true; }
  var want = Math.min(times, KEMO_WPS.lotteryTimes);
  var prizes = [], done = 0;
  for (var i=0;i<want;i++) {
    var reqObj={component_uniq_number:{activity_number:FLZX.activity_number,page_number:FLZX.page_number,component_number:LOTTERY.component_number,component_node_id:LOTTERY.component_node_id},component_type:LOTTERY.type,component_action:"lottery_v2.exec",lottery_v2:{session_id:sessionId}};
    var r=await httpReq("POST",COMPONENT,{body:JSON.stringify(reqObj)}); var j=safeJson(r.body);
    var inner=((j||{}).data||{}).lottery_v2||{};
    if (j && j.result==="ok" && inner.success===true) { done++; prizes.push(inner.reward_name||"奖品"); }
    else {
      var reason=inner.send_msg||inner.reason||(inner.error_code===10005?"次数用完":"")||(j&&(j.msg||j.ext_msg))||"";
      var st=classify(reason,"已抽完");
      if (st.e==="✅") break;
      results.push(st.e+" 天天抽奖:抽了"+done+"/"+want+"次 "+st.t); return false;
    }
    if (i+1<want) await sleep(1500);
  }
  results.push("✅ 天天抽奖:"+done+"次 "+prizes.join("/"));
  return true;
}

async function runOnce() {
  curSid = store("kemo_wps_sid") || "";
  if (!curSid) throw new Error("未抓取登录，打开WPS进活动页一次");
  // 健康检查：久未续新提醒一次（不拦签到，sid通常长期有效）
  var lastCap = parseInt(store("kemo_last_capture_WPS") || "0", 10) || 0;
  if (lastCap && Date.now() - lastCap > 168 * 3600 * 1000 && store("kemo_health_WPS") !== todayStr()) {
    save("kemo_health_WPS", todayStr());
    notify("⚠️ WPS 7天没打开", "不影响签到，顺手打开一次WPS进活动页更稳");
  }
  var uid = await loginUid();
  var results = [];
  var okSign = await taskSignIn(uid, results);
  var okFrag = true;
  if (KEMO_WPS.exchangeDays > 0) {
    try { okFrag = await taskFragment(results); }
    catch (e) { results.push("❌ 福利打卡:" + String(e && e.message || e).slice(0, 40)); okFrag = false; }
  } else results.push("ℹ️ 福利打卡:兑换天数0已关");
  var okLot = true;
  if (KEMO_WPS.lottery && KEMO_WPS.lotteryTimes > 0) {
    try { okLot = await taskLottery(results); }
    catch (e) { results.push("❌ 天天抽奖:" + String(e && e.message || e).slice(0, 40)); okLot = false; }
  } else results.push("ℹ️ 天天抽奖:已关");
  return { ok: okSign && okFrag && okLot, results: results };
}

(async function main() {
  if (typeof $request !== "undefined" && $request && $request.url) { handleCapture(); return; }
  if (KEMO_WPS.mode === "check") { handleCheck(); return; }
  var lastErr = null;
  for (var attempt = 0; attempt <= KEMO_WPS.retry; attempt++) {
    try {
      var out = await runOnce();
      var reward = out.results.join("；").slice(0, 160);
      kemoRecord(out.ok, reward, out.ok ? "" : out.results.filter(function (x) { return /^[⚠️❌]/.test(x); }).join("；"));
      notify(out.ok ? "✅ WPS签到完成" : "⚠️ WPS有没完成", out.results.join("\n"));
      $done({}); return;
    } catch (e) {
      lastErr = e;
      $.log("第" + (attempt + 1) + "次失败: " + (e && e.message || e));
      if (/过期|未抓取/.test(String(e && e.message || e))) break; // 登录问题不重试
      if (attempt < KEMO_WPS.retry) await sleep(3000);
    }
  }
  var msg = String(lastErr && lastErr.message || lastErr || "没成功");
  kemoRecord(false, "", msg);
  notify("❌ WPS签到失败", msg);
  $done({});
})();
function httpReq(method, url, { body, token } = {}) {
    const sid = curSid;
    const headers = {
        "User-Agent": UA,
        "Cookie": `wps_sid=${sid}; wps_sids=${sid}`,
        "Origin": "https://personal-act.wps.cn",
        "Referer": "https://personal-act.wps.cn/",
    };
    if (body) headers["Content-Type"] = "application/json";
    if (token) headers["token"] = token;
    return new Promise((resolve, reject) => {
        const req = { url, headers, body };
        const cb = (err, resp, data) => {
            if (err) return reject(err);
            resolve({ status: (resp && (resp.status || resp.statusCode)) || 0, body: data || "" });
        };
        method === "POST" ? $.post(req, cb) : $.get(req, cb);
    });
}

function safeJson(s) {
    try { return JSON.parse(s); } catch (e) { return null; }
}

// 把服务端各种提示归类成清晰、正确的状态文案。
// 返回 { e: 标记, t: 文案 };doneLabel = 本任务「已完成」的说法(已签到/已打卡/已申领/已领取/已完成)。
// ✅ = 已做过 / 已达上限(都属正常完结);⚠️ = 没领到(已领完/没资格/其它异常,需留意)。
function classify(msg, doneLabel) {
    const m = String(msg || "");
    if (!m) return { e: "⚠️", t: "未成功" };
    if (/已签|has sign/i.test(m)) return { e: "✅", t: "已签到" };
    if (/Duplicate entry|已领取|已申领|已参与|已参加|已报名|已完成|重复|repeat|already/i.test(m)) return { e: "✅", t: doneLabel || "已完成" };
    if (/无.*次数|没有.*次数|次数.*(用完|不足|为0)|达到?.*上限|已达.*上限|超(出|过).*次数|reach limit|out of limit|上限/i.test(m)) return { e: "✅", t: "已达上限" };
    if (/售罄|领完|抢完|发完|抢光|领光|out of stock|库存(不足)?|no stock|sold out|stock/i.test(m)) return { e: "⚠️", t: "已领完" };
    if (/资格|不满足|未满足|不符合|无权限|没有权限|没有资格|not (match|qualified)|不在.*(范围|名单)|未达条件/i.test(m)) return { e: "⚠️", t: "没资格" };
    // 其它服务端原文,原样写清楚(截短)
    return { e: "⚠️", t: m.length > 30 ? m.slice(0, 30) + "…" : m };
}

// 北京时间 YYYY-MM-DD(青龙服务器可能是 UTC,固定 +8)
function beijingDate() {
    const d = new Date(Date.now() + 8 * 3600 * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 在 [min,max] 秒区间取随机毫秒
function jitter([min, max]) {
    return Math.floor((min + Math.random() * (max - min)) * 1000);
}

// aesKey: 22 位随机 base36 + 10 位 unix 秒(共 32 字符)
function genAesKey() {
    const cs = "0123456789abcdefghijklmnopqrstuvwxyz";
    let s = "";
    for (let i = 0; i < 22; i++) s += cs[Math.floor(Math.random() * 36)];
    return s + Math.floor(Date.now() / 1000);
}

// ============ 纯 JS 加密工具(AES-CBC-Pkcs7 + RSA PKCS#1 v1.5,BigInt 实现)============

function modpow(base, exp, mod) {
    let result = 1n;
    base %= mod;
    while (exp > 0n) {
        if (exp & 1n) result = (result * base) % mod;
        exp >>= 1n;
        base = (base * base) % mod;
    }
    return result;
}

// RSA 公钥加密:pemB64 = encrypt/key 返回的 data(base64 的 PKCS#1 PEM)→ 解出 n,e → PKCS#1 v1.5 type2 → base64 密文
function rsaEncryptB64(msg, pemB64) {
    const pem = bytesUtf8(b64dec(pemB64));
    const der = b64dec(pem.replace(/-----[^-]+-----/g, "").replace(/\s/g, ""));
    let p = 0;
    p++; // SEQUENCE tag
    let sl = der[p++];
    if (sl & 0x80) p += sl & 0x7f; // 跳过长度字节
    const readInt = () => {
        p++; // INTEGER tag
        let l = der[p++];
        if (l & 0x80) {
            let nb = l & 0x7f;
            l = 0;
            for (let i = 0; i < nb; i++) l = (l << 8) | der[p++];
        }
        let v = 0n;
        for (let i = 0; i < l; i++) v = (v << 8n) | BigInt(der[p++]);
        return v;
    };
    const n = readInt(), e = readInt();
    let k = 0, nn = n;
    while (nn > 0n) { k++; nn >>= 8n; } // 模数字节数(RSA-512 = 64)

    const m = utf8Bytes(msg);
    const psLen = k - 3 - m.length;
    if (psLen < 8) throw new Error("RSA 明文过长");
    const block = [0x00, 0x02];
    for (let i = 0; i < psLen; i++) block.push(1 + Math.floor(Math.random() * 255)); // 非零随机填充
    block.push(0x00);
    for (const b of m) block.push(b);

    let mm = 0n;
    for (const b of block) mm = (mm << 8n) | BigInt(b);
    let hex = modpow(mm, e, n).toString(16);
    while (hex.length < k * 2) hex = "0" + hex;
    const cb = [];
    for (let i = 0; i < hex.length; i += 2) cb.push(parseInt(hex.substr(i, 2), 16));
    return b64enc(cb);
}

const _SB = [], _ISB = [];
(function () {
    const p = [], l = [];
    let x = 1;
    for (let i = 0; i < 256; i++) {
        p[i] = x;
        x ^= (x << 1) ^ (x & 0x80 ? 0x11b : 0);
        p[i] &= 0xff;
    }
    for (let i = 0; i < 255; i++) l[p[i]] = i;
    let si = 0;
    for (let i = 0; i < 256; i++) {
        let xx = si ? p[255 - l[si]] : 0;
        let t = xx;
        for (let r = 0; r < 4; r++) {
            t = ((t << 1) | (t >>> 7)) & 0xff;
            xx ^= t;
        }
        xx = (xx ^ 0x63) & 0xff;
        _SB[si] = xx;
        _ISB[xx] = si;
        si = si ? p[(l[si] + 1) % 255] : 1;
    }
})();
const _RCON = [1, 2, 4, 8, 16, 32, 64, 128, 27, 54];
function _xt(a) { return ((a << 1) ^ (a & 0x80 ? 0x11b : 0)) & 0xff; }
function _mul(a, b) {
    let r = 0;
    for (; b; b >>= 1) {
        if (b & 1) r ^= a;
        a = _xt(a);
    }
    return r;
}
function _keyExp(key) {
    const Nk = key.length / 4, Nr = Nk + 6, w = [];
    for (let i = 0; i < Nk; i++) w[i] = [key[4 * i], key[4 * i + 1], key[4 * i + 2], key[4 * i + 3]];
    for (let i = Nk; i < 4 * (Nr + 1); i++) {
        let t = w[i - 1].slice();
        if (i % Nk === 0) {
            t.push(t.shift());
            t = t.map((b) => _SB[b]);
            t[0] ^= _RCON[i / Nk - 1];
        } else if (Nk > 6 && i % Nk === 4) {
            t = t.map((b) => _SB[b]);
        }
        w[i] = w[i - Nk].map((b, j) => b ^ t[j]);
    }
    return { w, Nr };
}
function _enc(inp, ks) {
    let s = [[], [], [], []];
    for (let i = 0; i < 16; i++) s[i % 4][i >> 2] = inp[i];
    const ar = (k) => {
        for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) s[r][c] ^= k[c][r];
    };
    ar(ks.w.slice(0, 4));
    for (let rd = 1; rd < ks.Nr; rd++) {
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r][c] = _SB[s[r][c]];
        for (let r = 1; r < 4; r++) {
            const row = s[r].slice();
            for (let c = 0; c < 4; c++) s[r][c] = row[(c + r) % 4];
        }
        for (let c = 0; c < 4; c++) {
            const a = [s[0][c], s[1][c], s[2][c], s[3][c]];
            s[0][c] = _mul(a[0], 2) ^ _mul(a[1], 3) ^ a[2] ^ a[3];
            s[1][c] = a[0] ^ _mul(a[1], 2) ^ _mul(a[2], 3) ^ a[3];
            s[2][c] = a[0] ^ a[1] ^ _mul(a[2], 2) ^ _mul(a[3], 3);
            s[3][c] = _mul(a[0], 3) ^ a[1] ^ a[2] ^ _mul(a[3], 2);
        }
        ar(ks.w.slice(4 * rd, 4 * rd + 4));
    }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r][c] = _SB[s[r][c]];
    for (let r = 1; r < 4; r++) {
        const row = s[r].slice();
        for (let c = 0; c < 4; c++) s[r][c] = row[(c + r) % 4];
    }
    ar(ks.w.slice(4 * ks.Nr, 4 * ks.Nr + 4));
    const out = [];
    for (let i = 0; i < 16; i++) out[i] = s[i % 4][i >> 2];
    return out;
}
function utf8Bytes(str) {
    const out = [];
    for (const ch of unescape(encodeURIComponent(str))) out.push(ch.charCodeAt(0));
    return out;
}
function bytesUtf8(b) {
    let s = "";
    for (const x of b) s += String.fromCharCode(x);
    return decodeURIComponent(escape(s));
}
const _B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64enc(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i], b1 = bytes[i + 1], b2 = bytes[i + 2];
        s += _B64[b0 >> 2] + _B64[((b0 & 3) << 4) | (b1 >> 4)];
        s += i + 1 < bytes.length ? _B64[((b1 & 15) << 2) | (b2 >> 6)] : "=";
        s += i + 2 < bytes.length ? _B64[b2 & 63] : "=";
    }
    return s;
}
function b64dec(str) {
    const out = [];
    let buf = 0, bits = 0;
    for (const c of str) {
        if (c === "=") break;
        const v = _B64.indexOf(c);
        if (v < 0) continue;
        buf = (buf << 6) | v;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            out.push((buf >> bits) & 0xff);
        }
    }
    return out;
}
// AES-256-CBC + Pkcs7,key/iv 为 UTF8 字符串,输出 base64
function aesEncrypt(plain, keyStr, ivStr) {
    const ks = _keyExp(utf8Bytes(keyStr));
    const data = utf8Bytes(plain);
    const pad = 16 - (data.length % 16);
    for (let i = 0; i < pad; i++) data.push(pad);
    let prev = utf8Bytes(ivStr);
    const out = [];
    for (let i = 0; i < data.length; i += 16) {
        const blk = data.slice(i, i + 16).map((b, j) => b ^ prev[j]);
        prev = _enc(blk, ks);
        out.push(...prev);
    }
    return b64enc(out);
}

// ============ 纯 JS 哈希(MD5 + SHA-256 + HMAC-SHA256,小程序打卡签名用;均与 node:crypto 对拍一致)============

function md5Hex(str) {
    const rol = (n, c) => (n << c) | (n >>> (32 - c));
    const s = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
    const K = [];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    const m = utf8Bytes(str);
    const origLen = m.length;
    m.push(0x80);
    while (m.length % 64 !== 56) m.push(0);
    const bitLen = origLen * 8;
    for (let i = 0; i < 8; i++) m.push(Math.floor(bitLen / Math.pow(2, 8 * i)) & 0xff);
    for (let off = 0; off < m.length; off += 64) {
        const M = [];
        for (let i = 0; i < 16; i++)
            M[i] = (m[off + i * 4]) | (m[off + i * 4 + 1] << 8) | (m[off + i * 4 + 2] << 16) | (m[off + i * 4 + 3] << 24);
        let A = a0, B = b0, C = c0, D = d0;
        for (let i = 0; i < 64; i++) {
            let F, g;
            if (i < 16) { F = (B & C) | (~B & D); g = i; }
            else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
            else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
            else { F = C ^ (B | ~D); g = (7 * i) % 16; }
            F = (F + A + K[i] + M[g]) >>> 0;
            A = D; D = C; C = B;
            B = (B + rol(F, s[i])) >>> 0;
        }
        a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    const hexLE = (n) => { let h = ""; for (let i = 0; i < 4; i++) h += ((n >>> (i * 8)) & 0xff).toString(16).padStart(2, "0"); return h; };
    return hexLE(a0) + hexLE(b0) + hexLE(c0) + hexLE(d0);
}

function sha256Bytes(bytes) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const m = bytes.slice();
    const origLen = m.length;
    m.push(0x80);
    while (m.length % 64 !== 56) m.push(0);
    const bitLen = origLen * 8;
    for (let i = 7; i >= 0; i--) m.push(Math.floor(bitLen / Math.pow(2, 8 * i)) & 0xff);
    const rotr = (n, c) => (n >>> c) | (n << (32 - c));
    for (let off = 0; off < m.length; off += 64) {
        const w = [];
        for (let i = 0; i < 16; i++)
            w[i] = ((m[off + i * 4] << 24) | (m[off + i * 4 + 1] << 16) | (m[off + i * 4 + 2] << 8) | (m[off + i * 4 + 3])) >>> 0;
        for (let i = 16; i < 64; i++) {
            const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
            const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }
        let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
        for (let i = 0; i < 64; i++) {
            const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
            const ch = ((e & f) ^ (~e & g)) >>> 0;
            const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
            const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
            const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
            const t2 = (S0 + maj) >>> 0;
            hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
        }
        h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
        h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    const out = [];
    for (const x of h) out.push((x >>> 24) & 0xff, (x >>> 16) & 0xff, (x >>> 8) & 0xff, x & 0xff);
    return out;
}

const bytesToHex = (b) => b.map((x) => x.toString(16).padStart(2, "0")).join("");

// HMAC-SHA256:key/msg 为 UTF8 字符串,输出 hex(crypto-js HmacSHA256(msg,key).toString() 同口径)
function hmacSha256Hex(msgStr, keyStr) {
    let key = utf8Bytes(keyStr);
    if (key.length > 64) key = sha256Bytes(key);
    while (key.length < 64) key.push(0);
    const o = [], i = [];
    for (let j = 0; j < 64; j++) { o.push(key[j] ^ 0x5c); i.push(key[j] ^ 0x36); }
    const inner = sha256Bytes(i.concat(utf8Bytes(msgStr)));
    return bytesToHex(sha256Bytes(o.concat(inner)));
}

// 保留当天带奖励的旧记录(状态、奖励文字、时间),合并本次拿到的资产、过期时间等;本次没有的沿用旧值
