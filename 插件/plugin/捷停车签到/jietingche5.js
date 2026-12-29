/**********************************************************
 * 捷停车 · 自动签到领停车币 (Loon)
 * 作者：KEMO
 * 版本: v1.2.0 (2026-12-27, 微信小程序停车币中心一键领取; 保留App登录兜底)
 *
 * v1.1 更新:
 * - 捕获开着时抓到新登录就弹窗,相同登录不重复弹;关掉捕获开关不抓不弹窗
 * - 每天多次自动检查:已签到就不再打扰;没签到自动重试(默认3次)
 * - 掉线检测:登录失效时每天只提醒一次,请打开 App 即可恢复
 * - 结果通知更详细:每项领了多少、今日合计、余额、任务进度
 * - 新增「点我测试」手动入口,可立即运行一次
 *
 * 说明: 看视频任务(T02,60币)有广告平台的服务端校验,不能
 * 靠接口直接跳过。插件有实验开关(默认关),打开后每天试一次
 * 并把服务器的真实回复写进通知。
 **********************************************************/

const STORE_KEY = "jtc_account_v1";
const STATE_KEY = "jtc_day_state_v1";
const SECRET = "Uvn76f3KgH9jlO9pCxZA12Swr5TeYQ8d"; // 网关签名密钥(公开脚本中使用的同一把)
const MBR = "https://mbr.jparking.cn";
const SYT = "https://sytgate.jslife.com.cn";
const DEFAULT_UA = "JTC/6.5.8 (iPhone; iOS 26.6; Scale/3.00)";
const DEFAULT_VER = "60508";

// ---------- 小工具 ----------
function log(s) { console.log("[捷停车] " + s); }
function notify(sub, body) { try { $notification.post("捷停车签到", sub, body); } catch (e) {} }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0, v = c === "x" ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  }).toUpperCase();
}
function nowTs() { return String(Date.now()); }
function todayStr() {
  const d = new Date();
  const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

// ---------- MD5 (RFC1321) ----------
function utf8Bytes(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) { bytes.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F)); }
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
      const cp = 0x10000 + ((c - 0xD800) << 10) + (str.charCodeAt(++i) - 0xDC00);
      bytes.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
    } else { bytes.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F)); }
  }
  return bytes;
}
function md5hex(input) {
  const S = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,
             5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
             4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,
             6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  const K = [];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
  const bytes = utf8Bytes(input);
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 0; i < 8; i++) bytes.push((bitLen / Math.pow(2, 8 * i)) & 0xFF);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  function add() { let s = 0; for (let i = 0; i < arguments.length; i++) s += arguments[i]; return s | 0; }
  function rotl(x, n) { return (x << n) | (x >>> (32 - n)); }
  for (let off = 0; off < bytes.length; off += 64) {
    const M = [];
    for (let j = 0; j < 16; j++) {
      M[j] = bytes[off + j * 4] | (bytes[off + j * 4 + 1] << 8) | (bytes[off + j * 4 + 2] << 16) | (bytes[off + j * 4 + 3] << 24);
    }
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16)      { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D;          g = (3 * i + 5) % 16; }
      else             { F = C ^ (B | ~D);       g = (7 * i) % 16; }
      const tmp = D;
      D = C; C = B;
      B = add(B, rotl(add(A, F, K[i], M[g]), S[i]));
      A = tmp;
    }
    a0 = add(a0, A); b0 = add(b0, B); c0 = add(c0, C); d0 = add(d0, D);
  }
  function wordHex(n) {
    let s = "";
    for (let i = 0; i < 4; i++) s += ((n >> (8 * i)) & 0xFF).toString(16).padStart(2, "0");
    return s;
  }
  return wordHex(a0) + wordHex(b0) + wordHex(c0) + wordHex(d0);
}

// ---------- 签名: 参数按 key 排序 k=v 用 & 连接,末尾 &+密钥,MD5 大写 ----------
function signParams(obj) {
  const keys = Object.keys(obj).filter(k => k !== "sign").sort();
  const str = keys.map(k => k + "=" + obj[k]).join("&") + "&" + SECRET;
  return md5hex(str).toUpperCase();
}
function signedBody(obj) {
  const o = {};
  Object.keys(obj).forEach(k => o[k] = obj[k]);
  o.sign = signParams(o);
  return o;
}

// ---------- 存储 ----------
function readJSON(key) { try { return JSON.parse($persistentStore.read(key) || "{}"); } catch (e) { return {}; } }
function loadAcc() { return readJSON(STORE_KEY); }
function saveAcc(acc) { $persistentStore.write(JSON.stringify(acc), STORE_KEY); }
function loadState() {
  const s = readJSON(STATE_KEY);
  if (s.date !== todayStr()) return { date: todayStr(), successNotified: false, failNotified: false, offlineNotified: false };
  return s;
}
function saveState(s) { $persistentStore.write(JSON.stringify(s), STATE_KEY); }
function userIdFromToken(token) {
  try {
    const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = p + "=".repeat((4 - p.length % 4) % 4);
    const json = JSON.parse(decodeURIComponent(escape(atob(pad))));
    return json.jti || "";
  } catch (e) { return ""; }
}

// ---------- HTTP ----------
function post(url, headers, bodyObj) {
  return new Promise((resolve, reject) => {
    $httpClient.post({ url: url, headers: headers, body: JSON.stringify(bodyObj) }, function (err, resp, data) {
      if (err) return reject(err);
      try { resolve(JSON.parse(data)); }
      catch (e) { reject("返回解析失败: " + String(data).slice(0, 120)); }
    });
  });
}
function mbrHeaders(acc) {
  return {
    "content-type": "application/json;charset=utf-8",
    "accept": "*/*",
    "accept-language": "zh-Hans-CN;q=1",
    "uc_id": acc.deviceId || "",
    "applicationversion": acc.appVer || DEFAULT_VER,
    "user-agent": acc.ua || DEFAULT_UA
  };
}
function mbrPost(acc, path, extra) {
  const base = {
    userId: acc.userId, signType: "MD5", applictionType: "APP",
    applictionVersion: acc.appVer || DEFAULT_VER, token: acc.token,
    timestamp: nowTs(), nonce: uuid()
  };
  const body = signedBody(Object.assign(base, extra || {}));
  return post(MBR + path, mbrHeaders(acc), body);
}

// ---------- 模式一:抓取登录信息(有变化才弹) ----------
function capture() {
  try{$persistentStore.write(String(Date.now()),"kemo_last_capture_捷停车");}catch(e){}
  var _popup=!(typeof $argument!=="undefined"&&String($argument).indexOf("popup=false")>-1);
  let acc = loadAcc();
  try {
    let body = {};
    try { body = JSON.parse($request.body || "{}"); } catch (e) { body = {}; }
    // 微信小程序登录接口的 token 在响应里: {obj:{token,userId,serviceId}}
    try {
      const rb = (typeof $response !== "undefined" && $response && $response.body) ? JSON.parse($response.body) : null;
      const c = rb && (rb.obj || rb.data || rb.result || rb);
      if (c && c.token) {
        body.token = c.token;
        if (c.userId) body.userId = c.userId;
        body.openId = c.serviceId || c.openId || c.openid || body.openId;
      }
    } catch (e) {}
    const headers = $request.headers || {};
    const ucId = headers["uc_id"] || headers["Uc_id"] || headers["UC_ID"];
    if (ucId) acc.deviceId = ucId;
    if (headers["user-agent"] || headers["User-Agent"]) acc.ua = headers["user-agent"] || headers["User-Agent"];
    if (body.deviceId) acc.deviceId = body.deviceId;
    const _prevToken = acc.token || "";
    const _openId = body.openId || body.serviceId || body.openid || "";
    const _isWx = !!_openId || /WX_XCX|servicewechat|jslife\.com\.cn\/wxhttp/i.test(JSON.stringify(body) + " " + ($request.url || "") + " " + (headers["Referer"] || headers["referer"] || ""));
    if (_isWx && body.token) {
      acc.wxToken = body.token;
      if (body.userId) acc.wxUserId = body.userId;
      if (_openId) acc.wxOpenId = _openId;
      acc.source = "wx";
    }
    if (body.token) acc.token = body.token;
    if (body.userId) acc.userId = body.userId;
    if (_openId) acc.openId = _openId;
    if (body.applictionVersion) acc.appVer = body.applictionVersion;
    if (!acc.userId && acc.token) acc.userId = userIdFromToken(acc.token);
    const firstTime = !acc.welcomed;
    const recapture = !!acc.needRecapture;
    const _oldToken = acc._prevToken || "";
    if (acc.token) {
      acc.needRecapture = false;
      acc.welcomed = true;
      saveAcc(acc);
      if (_popup && (firstTime || recapture || acc.token !== _prevToken)) {
        try{var _pk="kemo_capture_popup_捷停车";var _last=parseInt($persistentStore.read(_pk)||"0",10)||0;if(Date.now()-_last>5000){$persistentStore.write(String(Date.now()),_pk);$notification.post("捷停车 ✅已捕获","","");}}catch(e){}
      }
      if (firstTime) {
        log("登录信息首次保存成功");
      } else if (recapture) {
        log("掉线后重新保存成功");
      } else if (acc.token && acc.token !== _prevToken) {
        log("登录信息已更新");
      }
    }
  } catch (e) { log("抓取解析失败: " + e); }
  $done({});
}

// ---------- 参数 ----------
function getArgs() {
  let a = { browse: true, video: false, notify: true, retry: 3, manual: false };
  function applyObj(o) {
    const g = k => (typeof o[k] !== "undefined") ? o[k] : o[k.toUpperCase()];
    const asBool = v => (v === true || v === "true");
    if (typeof g("browse") !== "undefined") a.browse = asBool(g("browse"));
    if (typeof g("video") !== "undefined") a.video = asBool(g("video"));
    if (typeof g("notify") !== "undefined") a.notify = asBool(g("notify"));
    if (typeof g("manual") !== "undefined") a.manual = asBool(g("manual"));
    if (typeof g("retry") !== "undefined") { const n = parseInt(g("retry"), 10); if (!isNaN(n)) a.retry = Math.min(Math.max(n, 1), 5); }
  }
  try {
    let raw = (typeof $argument !== "undefined") ? $argument : null;
    if (typeof raw === "string") {
      const s = raw.trim();
      if (s.indexOf("=") > -1 && s.indexOf("{") !== 0) {
        const o = {};
        s.split("&").forEach(p => { const i = p.indexOf("="); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); });
        applyObj(o);
      } else { try { applyObj(JSON.parse(s)); } catch (e) {} }
    } else if (raw && !Array.isArray(raw)) applyObj(raw);
    else if (Array.isArray(raw)) {
      if (typeof raw[0] !== "undefined") a.browse = !!raw[0];
      if (typeof raw[1] !== "undefined") a.video = !!raw[1];
    }
  } catch (e) {}
  return a;
}

function isRiskErr(s){return /人机|账户异常|账号异常|验证码|captcha|风控|安全校验/i.test(String(s||""));}
// ---------- 模式二:每日签到(带重试与防漏签) ----------
async function runDaily() {
  const args = getArgs();
  const state = loadState();
  let acc = loadAcc();
  if (acc.wxToken && (acc.wxOpenId || acc.openId)) return runDailyWx(args, state, acc);

  function alertOffline(msg) {
    acc.needRecapture = true; saveAcc(acc);
    if (!state.offlineNotified || args.manual) {
      notify("可能掉线了 ⚠️", msg + "\n打开捷停车 App 停留几秒就会自动恢复，今天不会再重复提醒。");
      state.offlineNotified = true; saveState(state);
    } else log("掉线提醒今天已发过，静默");
  }

  if (!acc.token) {
    notify("还没抓到登录信息 ⚠️", "请先微信打开捷停车小程序，进停车币中心点一次一键领取，插件会自动保存。");
    recordSummaryJtc(false, "还没抓到签到接口，打开一次小程序点一次一键领取", false);
    return $done();
  }
  if (!acc.userId) acc.userId = userIdFromToken(acc.token);

  // 1) 刷新 token
  let tokenDead = false;
  if (acc.deviceId) {
    try {
      const b = signedBody({
        deviceId: acc.deviceId, osType: "iOS", signType: "MD5", applictionType: "APP",
        applictionVersion: acc.appVer || DEFAULT_VER, token: acc.token,
        timestamp: nowTs(), nonce: uuid()
      });
      const r = await post(SYT + "/core-gateway/user/login/verify/token", mbrHeaders(acc), b);
      if (r && r.success && r.obj && r.obj.token) {
        acc.token = r.obj.token;
        if (r.obj.userId) acc.userId = r.obj.userId;
        saveAcc(acc);
        log("token 刷新成功");
      } else if (r && (String(r.resultCode) === "10011" || String(r.resultCode) === "3126")) {
        tokenDead = true;
        log("token 已失效: " + JSON.stringify(r).slice(0, 150));
      } else { log("token 刷新未成功(继续用旧token试): " + JSON.stringify(r).slice(0, 120)); }
    } catch (e) { log("token 刷新网络出错(继续试): " + e); }
  }
  if (tokenDead) { alertOffline("登录信息已过期。"); recordSummaryJtc(false, "登录过期，打开一次App", true); return $done(); }

  const lines = [];
  let totalGain = 0;
  let progressDone = 0, progressTotal = 0;

  // 2) 签到(失败自动重试,每次都复查状态)
  progressTotal += 1;
  let signed = false, signInfo = null, lastErr = "";
  for (let attempt = 1; attempt <= args.retry && !signed; attempt++) {
    try {
      const sq = await mbrPost(acc, "/member-core-gateway/integral/v2/sign-in-task/query", {});
      if (sq && sq.success && sq.data) {
        signInfo = sq.data;
        if (sq.data.todaySingInTag) { signed = true; break; }
        const rc = await mbrPost(acc, "/member-core-gateway/integral/v2/task/receive-new",
          { taskNo: sq.data.taskNo || "T00", reqSource: "APP_JTC", osType: "IOS", platformType: "APP" });
        if (rc && rc.success && rc.data) {
          totalGain += rc.data.integralValue || 0;
          signInfo.gained = rc.data.integralValue;
          await sleep(1500);
          const chk = await mbrPost(acc, "/member-core-gateway/integral/v2/sign-in-task/query", {});
          if (chk && chk.success && chk.data && chk.data.todaySingInTag) { signed = true; signInfo = chk.data; signInfo.gained = rc.data.integralValue; }
          else lastErr = "领取后复查未显示已签到";
        } else { lastErr = (rc && rc.message) || "领取接口失败"; }
      } else { lastErr = (sq && sq.message) || "签到查询失败"; }
    } catch (e) { lastErr = String(e); }
    if (!signed && isRiskErr(lastErr)) { log("人机/账户异常，不重试: " + lastErr); break; }
    if (!signed && attempt < args.retry) { log("签到第" + attempt + "次未成功(" + lastErr + ")，5秒后重试"); await sleep(5000); }
  }
  if (signed) {
    progressDone += 1;
    if (signInfo && typeof signInfo.gained !== "undefined") lines.push("✅ 签到成功 +" + signInfo.gained + "币（连签第 " + (signInfo.continueDays || "?") + " 天）");
    else lines.push("✅ 今日已签到（连签第 " + ((signInfo && signInfo.continueDays) || "?") + " 天）");
  } else {
    lines.push(isRiskErr(lastErr) ? "❌ 签到失败（人机/账户异常，已暂停重试，今天只提醒一次，手动过一次人机校验）：" + lastErr : "❌ 签到失败（已重试 " + args.retry + " 次）：" + lastErr);
  }

  // 3) 任务列表
  let tasks = [];
  try {
    const tq = await mbrPost(acc, "/member-core-gateway/integral/v2/task/query-new",
      { osType: "IOS", reqVersion: "V2.0", platformType: "APP" });
    if (tq && tq.success && Array.isArray(tq.data)) tasks = tq.data;
  } catch (e) { log("任务查询出错: " + e); }

  const doneStatus = ["DONE", "FINISH", "FINISHED", "RECEIVED", "COMPLETED"];
  for (const t of tasks) {
    const name = t.showTitle || t.taskNo;
    const isBrowse = t.operateType === "SKIP_BROWSE";
    const isVideo = t.operateType === "WATCH_VIDEO";
    if (!isBrowse && !isVideo && t.taskStatus !== "RECEIVE") continue;
    progressTotal += 1;
    if (doneStatus.indexOf(t.taskStatus) > -1) { progressDone += 1; continue; }
    if (t.taskStatus === "RECEIVE") {
      try {
        const rc = await mbrPost(acc, "/member-core-gateway/integral/v2/task/receive-new",
          { taskNo: t.taskNo, reqSource: "APP_JTC", osType: "IOS", platformType: "APP" });
        if (rc && rc.success && rc.data) { totalGain += rc.data.integralValue || 0; progressDone += 1; lines.push("✅ 领取「" + name + "」 +" + rc.data.integralValue + "币"); }
        else lines.push("⚠️ 「" + name + "」领取失败：" + ((rc && rc.message) || ""));
      } catch (e) { lines.push("⚠️ 「" + name + "」领取出错：" + e); }
      continue;
    }
    if (t.taskStatus !== "GOTO") continue;
    if (isBrowse && args.browse) {
      const wait = Math.min((t.browseSeconds || 5) + 3, 30);
      log("浏览任务「" + name + "」等待 " + wait + " 秒");
      await sleep(wait * 1000);
      try {
        const cp = await mbrPost(acc, "/member-core-gateway/integral/v2/task/complete",
          { taskNo: t.taskNo, reqSource: "APP_JTC", receiveTag: "false", osType: "IOS", platformType: "APP" });
        if (cp && cp.success) {
          const rc = await mbrPost(acc, "/member-core-gateway/integral/v2/task/receive-new",
            { taskNo: t.taskNo, reqSource: "APP_JTC", osType: "IOS", platformType: "APP" });
          if (rc && rc.success && rc.data) { totalGain += rc.data.integralValue || 0; progressDone += 1; lines.push("✅ 「" + name + "」 +" + rc.data.integralValue + "币"); }
          else lines.push("⚠️ 「" + name + "」已完成，领取失败：" + ((rc && rc.message) || ""));
        } else lines.push("⚠️ 「" + name + "」完成失败：" + ((cp && cp.message) || ""));
      } catch (e) { lines.push("⚠️ 「" + name + "」出错：" + e); }
    } else if (isVideo) {
      if (args.video) {
        try {
          const cp = await mbrPost(acc, "/member-core-gateway/integral/v2/task/complete",
            { taskNo: t.taskNo, reqSource: "APP_JTC", receiveTag: "false", osType: "IOS", platformType: "APP" });
          if (cp && cp.success) {
            const rc = await mbrPost(acc, "/member-core-gateway/integral/v2/task/receive-new",
              { taskNo: t.taskNo, reqSource: "APP_JTC", osType: "IOS", platformType: "APP" });
            if (rc && rc.success && rc.data) { totalGain += rc.data.integralValue || 0; progressDone += 1; lines.push("🎉 「看视频」实验成功 +" + rc.data.integralValue + "币"); }
            else lines.push("🎬 「看视频」实验：完成通过，领取失败：" + ((rc && rc.message) || ""));
          } else lines.push("🎬 「看视频」实验失败：" + ((cp && cp.message) || "被广告校验拦截"));
        } catch (e) { lines.push("🎬 「看视频」实验出错：" + e); }
      } else {
        lines.push("🎬 「看视频」 +" + t.integralValue + "币（需看广告，未做）");
      }
    }
  }

  // 4) 余额
  let balanceLine = "";
  try {
    const bal = await mbrPost(acc, "/member-core-gateway/integral/v2/balance/query", { reqSource: "APP_JTC" });
    if (bal && bal.success && bal.data) balanceLine = "💰 今日共 +" + totalGain + "币｜余额 " + bal.data.accountAmt + "币（可抵扣 " + bal.data.deductAmount + " 元）";
  } catch (e) { log("余额查询出错: " + e); }
  if (balanceLine) lines.push(balanceLine);
  lines.push("📊 今日任务进度 " + progressDone + "/" + progressTotal);

  const allDone = signed && progressDone >= progressTotal - (tasks.some(t => t.operateType === "WATCH_VIDEO" && !args.video) ? 1 : 0);
  log(lines.join("\n"));

  // 5) 通知策略:成功每天只报一次;失败(未签到)每天只提醒一次;手动测试必报
  if (!signed) {
    if (!state.failNotified || args.manual) {
      notify("签到未成功 ❌", lines.join("\n") + (isRiskErr(lastErr) ? "\n已暂停重试，手动过一次人机校验后再等明天。" : "\n今天后面的检查还会自动重试。"));
      state.failNotified = true; saveState(state);
    } else log("失败提醒今天已发过，静默");
  } else if (args.manual || !state.successNotified) {
    if (args.notify || args.manual) notify(allDone ? "今日完成 ✅" : "今日结果", lines.join("\n"));
    state.successNotified = true; saveState(state);
  } else {
    log("今天已汇报过且已签到，本次检查静默");
  }
  recordSummaryJtc(!!signed, signed ? ("已签到" + (totalGain ? " +" + totalGain : "")) : (isRiskErr(lastErr) ? "人机/账户异常，已暂停重试，手动过一次人机校验：" + lastErr : "签到未成功，后面检查还会重试"), !!tokenDead);
  $done();
}


// ---------- 微信小程序版:停车币中心一键领取 ----------
function wxHeaders(acc) {
  return {
    "content-type": "application/json;charset=UTF-8",
    "accept": "*/*",
    "accept-language": "zh-CN,zh;q=0.9",
    "applicationVersion": "1.5.3",
    "token": acc.token,
    "UC_ID": acc.openId || "",
    "uc_id": acc.openId || "",
    "Referer": "https://servicewechat.com/wx24b70f0ad2a9a89a/347/page-frame.html",
    "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 26_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.80 NetType/WIFI Language/zh_CN"
  };
}
function wxPost(acc, path, extra) {
  const body = Object.assign({ userId: acc.userId, openId: acc.openId, token: acc.token }, extra || {});
  return post(MBR + path, wxHeaders(acc), body);
}
function wxPts(r) {
  if (!r || !r.success) return 0;
  if (typeof r.data === "number") return r.data;
  if (r.data && typeof r.data === "object") return parseInt(r.data.integralValue || 0, 10) || 0;
  return 0;
}
async function runDailyWx(args, state, accAll) {
  const acc = { token: accAll.wxToken, userId: accAll.wxUserId || accAll.userId, openId: accAll.wxOpenId || accAll.openId };
  const lines = [];
  let totalGain = 0, progressDone = 0, progressTotal = 1, signed = false, lastErr = "";
  let show = null;
  try { show = await wxPost(acc, "/member-core-gateway/integral/v2/show/query", { h5Source: "WX_XCX_JTC", reqVersion: "V2.0" }); } catch (e) { lastErr = String(e); }
  if (!show || !show.success || !show.data || !show.data.infoArea) {
    const msg = (show && (show.message || show.msg)) || lastErr || "小程序登录失效";
    if (!state.failNotified || args.manual) { notify("小程序登录失效 ⚠️", "打开微信捷停车小程序，进停车币中心点一次一键领取即可恢复。\n原因：" + msg); state.failNotified = true; saveState(state); }
    recordSummaryJtc(false, "小程序登录失效，打开一次小程序", true);
    return $done();
  }
  const signStatus = show.data.signArea && show.data.signArea.signStatus;
  if (signStatus === true || signStatus === 1 || signStatus === "1" || signStatus === "true") {
    signed = true; lines.push("✅ 今日已签到（小程序）");
  } else {
    for (let attempt = 1; attempt <= args.retry && !signed; attempt++) {
      try {
        const rc = await wxPost(acc, "/member-core-gateway/integral/v2/task/receive",
          { taskNo: "T00", reqSource: "WX_XCX_JTC", platformType: "WX_XCX_JTC", osType: "IOS" });
        if (rc && rc.success) {
          const g = wxPts(rc);
          let rechecked = g > 0;
          if (!rechecked) {
            try {
              const again = await wxPost(acc, "/member-core-gateway/integral/v2/show/query", { h5Source: "WX_XCX_JTC", reqVersion: "V2.0" });
              const ss = again && again.data && again.data.signArea && again.data.signArea.signStatus;
              rechecked = (ss === true || ss === 1 || ss === "1" || ss === "true");
            } catch (e) {}
          }
          if (rechecked) { signed = true; totalGain += g; lines.push("✅ 签到成功" + (g ? " +" + g + "币" : "") + "（小程序）"); }
          else lastErr = "签到接口回成功但复查未确认（停车币没到账、状态也没变）";
        }
        else if (/已领取|已签到|今日已|重复/.test((rc && (rc.message || rc.msg)) || "")) { signed = true; lines.push("✅ 今日已签到（小程序）"); }
        else lastErr = (rc && (rc.message || rc.msg)) || "签到领取失败";
      } catch (e) { lastErr = String(e); }
      if (!signed && isRiskErr(lastErr)) { log("人机/账户异常，不重试: " + lastErr); break; }
      if (!signed && attempt < args.retry) await sleep(3000);
    }
    if (!signed) lines.push(isRiskErr(lastErr) ? "❌ 签到失败（人机/账户异常，已暂停重试，今天只提醒一次，手动过一次人机校验）：" + lastErr : "❌ 签到失败（已重试 " + args.retry + " 次）：" + lastErr);
  }
  if (signed) progressDone += 1;
  // 报名/一键类奖励:有可领才领（人机/账户异常时全部暂停，避免越试越像机器人）
  if (!isRiskErr(lastErr)) try {
    const chk = await wxPost(acc, "/member-core-gateway/integral/v2/task-register/check-receive", { platformType: "WX_XCX_JTC" });
    const d = chk && chk.success && chk.data;
    if (d && d.checkTag && d.taskNo) {
      const rc = await wxPost(acc, "/member-core-gateway/integral/v2/task-register/receive",
        { taskNo: d.taskNo, reqSource: "WX_XCX_JTC", platformType: "WX_XCX_JTC", osType: "IOS" });
      if (rc && rc.success) { const g = parseInt(d.integralValue || 0, 10) || wxPts(rc); totalGain += g; lines.push("✅ 一键领取奖励 +" + g + "币"); }
    }
  } catch (e) { log("一键奖励检查出错: " + e); }
  // 任务列表:所有可领的一并领取(=停车币中心一键领取),浏览任务按开关做
  let tasks = [];
  if (!isRiskErr(lastErr)) try {
    const tq = await wxPost(acc, "/member-core-gateway/integral/v2/task/query-new", { platformType: "WX_XCX_JTC", osType: "IOS", reqVersion: "V2.0" });
    if (tq && tq.success && Array.isArray(tq.data)) tasks = tq.data;
  } catch (e) { log("小程序任务查询出错: " + e); }
  const doneStatus = ["DONE", "FINISH", "FINISHED", "RECEIVED", "COMPLETED", "DOWN"];
  for (const t of tasks) {
    if (!t || t.taskNo === "T00") continue;
    const name = t.showTitle || t.taskNo;
    const isBrowse = t.operateType === "SKIP_BROWSE";
    const isVideo = t.operateType === "WATCH_VIDEO";
    if (!isBrowse && !isVideo && t.taskStatus !== "RECEIVE") continue;
    progressTotal += 1;
    if (doneStatus.indexOf(t.taskStatus) > -1) { progressDone += 1; continue; }
    try {
      if (t.taskStatus === "RECEIVE") {
        const rc = await wxPost(acc, "/member-core-gateway/integral/v2/task/receive",
          { taskNo: t.taskNo, reqSource: "WX_XCX_JTC", platformType: "WX_XCX_JTC", osType: "IOS" });
        if (rc && rc.success) { const g = wxPts(rc); totalGain += g; progressDone += 1; lines.push("✅ 一键领取「" + name + "」 +" + g + "币"); }
        else lines.push("⚠️ 「" + name + "」领取失败：" + ((rc && (rc.message || rc.msg)) || ""));
      } else if (isBrowse && args.browse) {
        await sleep(Math.min((t.browseSeconds || 5) + 3, 30) * 1000);
        const cp = await wxPost(acc, "/member-core-gateway/integral/v2/task/complete",
          { taskNo: t.taskNo, reqSource: "WX_XCX_JTC", receiveTag: false, platformType: "WX_XCX_JTC", osType: "IOS" });
        if (cp && cp.success) {
          const rc = await wxPost(acc, "/member-core-gateway/integral/v2/task/receive",
            { taskNo: t.taskNo, reqSource: "WX_XCX_JTC", platformType: "WX_XCX_JTC", osType: "IOS" });
          if (rc && rc.success) { const g = wxPts(rc); totalGain += g; progressDone += 1; lines.push("✅ 「" + name + "」 +" + g + "币"); }
          else lines.push("⚠️ 「" + name + "」已完成，领取失败：" + ((rc && (rc.message || rc.msg)) || ""));
        } else lines.push("⚠️ 「" + name + "」完成失败：" + ((cp && (cp.message || cp.msg)) || ""));
      } else if (isVideo) {
        lines.push("🎬 「看视频」 +" + (t.integralValue || 60) + "币（需看广告，未做）");
      }
    } catch (e) { lines.push("⚠️ 「" + name + "」出错：" + e); }
  }
  try {
    const after = await wxPost(acc, "/member-core-gateway/integral/v2/show/query", { h5Source: "WX_XCX_JTC", reqVersion: "V2.0" });
    const bal = after && after.success && after.data && after.data.infoArea && after.data.infoArea.userIntegral;
    if (typeof bal !== "undefined") lines.push("💰 今日共 +" + totalGain + "币｜余额 " + bal + "币");
  } catch (e) {}
  lines.push("📊 今日任务进度 " + progressDone + "/" + progressTotal);
  log(lines.join("\n"));
  if (!signed) {
    if (!state.failNotified || args.manual) { notify("签到未成功 ❌", lines.join("\n") + (isRiskErr(lastErr) ? "\n已暂停重试，手动过一次人机校验后再等明天。" : "\n今天后面的检查还会自动重试。")); state.failNotified = true; saveState(state); }
  } else if (args.manual || !state.successNotified) {
    if (args.notify || args.manual) notify("今日完成 ✅", lines.join("\n"));
    state.successNotified = true; saveState(state);
  }
  recordSummaryJtc(!!signed, signed ? ("小程序已签到" + (totalGain ? " +" + totalGain : "")) : (isRiskErr(lastErr) ? "人机/账户异常，已暂停重试，手动过一次人机校验：" + lastErr : "签到未成功，后面检查还会重试"), false);
  $done();
}

function recordSummaryJtc(ok, reward, expired) {
  try {
    var _d = new Date();
    var _ds = _d.getFullYear() + "-" + (_d.getMonth() + 1) + "-" + _d.getDate();
    var _all = {};
    try { _all = JSON.parse($persistentStore.read("kemo_signin_results_v1") || "{}"); } catch (e) {}
    if (!_all[_ds]) _all[_ds] = {};
    _all[_ds]["捷停车"] = { ok: !!ok, reward: ok ? String(reward || "已签到") : "", msg: ok ? "" : String(reward || "没成功"), expired: !!expired, ts: Date.now() };
    $persistentStore.write(JSON.stringify(_all), "kemo_signin_results_v1");
  } catch (e) {}
}

// ---------- 入口 ----------
if (typeof $request !== "undefined") {
  capture();
} else if (typeof $argument !== "undefined" && String($argument).indexOf("mode=check") > -1) {
  var _lc = 0; try { _lc = parseInt($persistentStore.read("kemo_last_capture_捷停车") || "0", 10) || 0; } catch (e) {}
  var _age = _lc ? Math.round((Date.now() - _lc) / 360000) / 10 : null;
  var _health = !_lc ? "❌ 还没捕获，打开一次小程序" : (_age > 168 ? "⚠️ 7天没打开，不影响签到，顺手打开一次小程序更稳" : "✅ 正常");
  $notification.post("捷停车 登录检查", "", (_lc ? "最近捕获：" + _age + "小时前" : "最近捕获：无") + "\n健康：" + _health);
  $done({});
} else {
  runDaily();
}
