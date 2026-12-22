// 美团返返每日签到（KEMO）
// 用法：打开美团返返小程序，进福利页点一次签到，抓到后每天9:00自动签，14:00补签。
// 白天不弹窗，晚上22:00统一汇总。登录状态只存手机本地，不外发。
(function () {
  var CAP_KEY = "kemo_meituanfanfan_point_v2";
  var RES_KEY = "kemo_meituanfanfan_result_v2";
  var arg = (typeof $argument !== "undefined" && $argument) ? String($argument) : "";

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function readJSON(k, def) {
    try { var v = $persistentStore.read(k); return v ? JSON.parse(v) : def; } catch (e) { return def; }
  }
  function saveResult(ok, msg) {
    var r = readJSON(RES_KEY, {});
    r[today()] = { ok: !!ok, msg: String(msg || ""), time: new Date().toISOString() };
    // 只留最近7天
    var keys = Object.keys(r).sort();
    while (keys.length > 7) { delete r[keys.shift()]; }
    $persistentStore.write(JSON.stringify(r), RES_KEY);
  }
  function isSignLike(path) {
    return /sign|checkin|check-in|claim|reward|task|welfare|benefit/i.test(path);
  }
  function isLog(path) { return /\/log(\?|$)/i.test(path) || /\/point\/log/i.test(path); }

  // ---------- 22:00 汇总 ----------
  if (arg.indexOf("mode=summary") !== -1) {
    var res = readJSON(RES_KEY, {})[today()];
    var line;
    if (!res) line = "❌ 美团返返签到：今天没运行（Loon没开或还没抓取，打开福利页点一次签到）";
    else if (res.ok) line = "✅ 美团返返签到：成功" + (res.msg ? "（" + res.msg + "）" : "");
    else {
      line = "❌ 美团返返签到：没成功（" + (res.msg || "未知原因") + "）";
      if (/过期|未登录|登录|401|403/.test(res.msg || "")) line += " ⚠️打开美团返返福利页点一次签到重新抓取";
    }
    $notification.post("今日签到汇总", "", line);
    $done({});
    return;
  }

  // ---------- 抓取 ----------
  if (typeof $request !== "undefined" && $request && $request.url) {
    try {
      var url = $request.url || "";
      if (url.indexOf("offsiteact.meituan.com/act/point/") === -1) { $done({}); return; }
      var method = ($request.method || "GET").toUpperCase();
      var path = url.split("?")[0];
      var rec = {
        url: url, method: method,
        headers: $request.headers || {},
        body: $request.body || "",
        time: new Date().toISOString()
      };
      var all = readJSON(CAP_KEY, []);
      var id = method + " " + path;
      var old = null;
      all.forEach(function (r) { if ((r.method + " " + (r.url || "").split("?")[0]) === id) old = r; });
      var changed = !old || old.url !== url || old.body !== rec.body;
      all = all.filter(function (r) { return (r.method + " " + (r.url || "").split("?")[0]) !== id; });
      all.push(rec);
      $persistentStore.write(JSON.stringify(all.slice(-20)), CAP_KEY);
      console.log("[美团返返] 已保存 " + id);
      // 只在首次抓到签到类接口、或登录状态变化时弹窗，平时打开不打扰
      if (changed && (isSignLike(path) || !old)) {
        $notification.post("美团返返获取成功", "", "已存手机本地，之后每天9:00自动签到，22:00汇总。");
      }
    } catch (e) {
      console.log("[美团返返] 抓取错误 " + e);
    }
    $done({});
    return;
  }

  // ---------- 定时签到：重放保存的请求 ----------
  var caps = readJSON(CAP_KEY, []);
  if (!caps.length) {
    saveResult(false, "还没抓取，打开福利页点一次签到");
    $done({});
    return;
  }
  var prev = readJSON(RES_KEY, {})[today()];
  if (prev && prev.ok && arg.indexOf("force=1") === -1) {
    console.log("[美团返返] 今天已签成功，跳过补签");
    $done({});
    return;
  }
  // 优先签到类接口，其次非埋点的 point 接口，最后才用 log
  var pick = null;
  caps.forEach(function (r) { if (isSignLike((r.url || "").split("?")[0])) pick = r; });
  if (!pick) caps.forEach(function (r) { if (!isLog(r.url || "")) pick = r; });
  if (!pick) pick = caps[caps.length - 1];

  var headers = {};
  var src = pick.headers || {};
  Object.keys(src).forEach(function (k) {
    if (/^(host|content-length|connection|accept-encoding)$/i.test(k)) return;
    headers[k] = src[k];
  });
  var opts = { url: pick.url, headers: headers, body: pick.body || "" };
  var done = false;
  function finish(ok, msg) {
    if (done) return; done = true;
    saveResult(ok, msg);
    console.log("[美团返返] " + (ok ? "成功 " : "失败 ") + msg);
    $done({});
  }
  var cb = function (err, resp, data) {
    if (err) { finish(false, "网络错误 " + err); return; }
    var status = resp && resp.status ? resp.status : 0;
    var body = data || "";
    var msg = "";
    try {
      var j = JSON.parse(body);
      msg = j.msg || j.message || j.errMsg || j.error_msg || "";
      if (!msg && j.data && typeof j.data === "object") msg = j.data.msg || j.data.message || "";
    } catch (e) {}
    if (status === 401 || status === 403 || /未登录|登录过期|login|token.*(invalid|expire)/i.test(body)) {
      finish(false, "登录过期" + (msg ? "：" + msg : ""));
    } else if (status >= 200 && status < 300 && !/失败|错误|fail|error/i.test(msg)) {
      finish(true, msg || ("HTTP " + status));
    } else {
      finish(false, (msg || ("HTTP " + status)).slice(0, 80));
    }
  };
  try {
    if ((pick.method || "GET").toUpperCase() === "POST") $httpClient.post(opts, cb);
    else $httpClient.get(opts, cb);
  } catch (e) {
    finish(false, "请求异常 " + e);
  }
})();
