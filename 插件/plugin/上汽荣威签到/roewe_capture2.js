/**
 * 上汽荣威 · Token 自动捕获脚本
 * 由插件的 Rewrite 规则触发，自动抓取 token 和 userid 存入本地
 * 用户无需手动翻请求记录！
 */

const $ = new Env("荣威Token捕获");
const _popup = !(typeof $argument !== "undefined" && String($argument).indexOf("popup=false") > -1);

if (typeof $argument !== "undefined" && String($argument).indexOf("mode=check") > -1) {
  const _lc = parseInt($persistentStore.read("kemo_last_capture_荣威") || "0", 10) || 0;
  const _age = _lc ? Math.round((Date.now() - _lc) / 360000) / 10 : null;
  const _health = !_lc ? "❌ 还没捕获，打开一次App" : (_age > 168 ? "⚠️ 7天没打开，不影响签到，顺手打开一次App更稳" : "✅ 正常");
  $.notify("荣威 登录检查", "", (_lc ? "最近捕获：" + _age + "小时前" : "最近捕获：无") + "\n健康：" + _health);
  $.done({});
} else {
const token = $request.headers?.token || $request.headers?.Token || "";
const userid = $request.headers?.userid || $request.headers?.UserID || "";

if (token && userid) {
  const old = JSON.parse($persistentStore.read("roewe_token_info") || "{}");
  if (old.token === token) {
    // token 没变，不打扰用户
    console.log("Token 未变化，跳过通知");
  } else {
    $persistentStore.write(
      JSON.stringify({ token: token, userid: userid }),
      "roewe_token_info"
    );
    if (_popup) $.notify("荣威 ✅已捕获", "", "");
  }
} else {
  // 查询类请求没带token时静默续新，不弹窗吓人
  console.log("本次请求未带token，静默跳过");
}

try { $persistentStore.write(String(Date.now()), "kemo_last_capture_荣威"); } catch (e) {}
$.done({});
}

function Env(name) {
  this.name = name;
  this.notify = (t, s, c) => {
    if (typeof $notification !== "undefined") $notification.post(t, s, c);
  };
  this.done = (v) => { if (typeof $done !== "undefined") $done(v); };
}
