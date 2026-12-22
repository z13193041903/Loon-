// 美团返返签到抓取版（KEMO）
// 只把请求存手机本地，不发送到任何地方。抓到新接口时弹窗一次。
(function () {
  var KEY = "kemo_meituanfanfan_capture_v1";
  var SEEN = "kemo_meituanfanfan_seen_v1";
  if (typeof $request === "undefined") { $done({}); return; }
  try {
    var url = $request.url || "";
    var method = ($request.method || "GET").toUpperCase();
    var path = url.split("?")[0];
    var seen = [];
    try { seen = JSON.parse($persistentStore.read(SEEN) || "[]"); } catch (e) {}
    var id = method + " " + path;
    var isNew = seen.indexOf(id) === -1;
    if (isNew) {
      seen.push(id);
      $persistentStore.write(JSON.stringify(seen.slice(-200)), SEEN);
    }
    // 保存最近一次完整请求（仅本地），供后续做自动签到
    var rec = {
      url: url, method: method,
      headers: $request.headers || {},
      body: $request.body || "",
      time: new Date().toISOString()
    };
    var all = [];
    try { all = JSON.parse($persistentStore.read(KEY) || "[]"); } catch (e) {}
    all = all.filter(function (r) { return (r.method + " " + (r.url || "").split("?")[0]) !== id; });
    all.push(rec);
    $persistentStore.write(JSON.stringify(all.slice(-50)), KEY);
    console.log("[美团返返抓取] " + id);
    if (isNew) {
      $notification.post("美团返返抓取成功", method + " " + path, "已存手机本地。把这条通知截图发回即可。");
    }
  } catch (e) {
    console.log("[美团返返抓取] 错误 " + e);
  }
  $done({});
})();
