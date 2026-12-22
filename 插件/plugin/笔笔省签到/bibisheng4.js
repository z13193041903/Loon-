
// KEMO统一汇总结果（共享）
function kemoSaveResult(name,ok,reward,total,msg){
  try{
    var key="kemo_signin_results_v1";var all={};try{all=JSON.parse($persistentStore.read(key)||"{}");}catch(e){}
    var d=new Date();var ds=d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
    if(!all[ds])all[ds]={};
    var old=all[ds][name]||{};
    all[ds][name]={ok:!!ok,reward:(reward!==null&&reward!==undefined&&reward!=="")?reward:(old.reward||""),total:(total!==null&&total!==undefined&&total!=="")?total:(old.total||""),msg:String(msg||old.msg||""),expired:/过期|失效|未登录|重新打开|还没抓取/.test(String(msg||""))};
    var ks=Object.keys(all).sort();while(ks.length>7){delete all[ks.shift()];}
    $persistentStore.write(JSON.stringify(all),key);
  }catch(e){}
}
function kemoParseRewardTotal(text){
  var s=String(text||"");var reward="",total="";
  var m=s.match(/积分[：:]\s*[\d.]+\s*→\s*([\d.]+)(?:（\+?(-?[\d.]+)）)?/);
  if(m){total=m[1]+"积分";if(m[2]&&Number(m[2])>0)reward="+"+m[2]+"积分";}
  if(!reward){m=s.match(/\+\s*([\d.]+)\s*(积分|金币|福气|麦粒|提现券)/);if(m)reward="+"+m[1]+m[2];}
  if(!total){m=s.match(/(?:余额|总积分|目前|当前)[：:\s]*([\d.]+)\s*(积分|金币|福气|麦粒|提现券)?/);if(m)total=m[1]+(m[2]||"");}
  if(!total){m=s.match(/→\s*([\d.]+)/);if(m)total=m[1];}
  if(!reward){m=s.match(/"(?:rewardPoints|rewardPoint|gainPoints|addPoints|signPoints|rewardCoins|rewardAmount|pointsReward)"\s*:\s*"?([\d.]+)/i);if(m&&Number(m[1])>0)reward="+"+m[1]+"积分";}
  if(!total){m=s.match(/"(?:totalPoints|totalPoint|pointsTotal|pointBalance|pointsBalance|totalCoins|coinBalance|totalScore|scoreBalance|totalAccount)"\s*:\s*"?([\d.]+)/i);if(m)total=m[1];}
  if(total&&!/[^\d.]$/.test(total)&&reward){var u=reward.match(/(积分|金币|福气|麦粒|提现券)$/);if(u)total+=u[1];}
  return{reward:reward,total:total};
}

// 提现笔笔省每日领取提现券（KEMO）
// 用法：打开提现笔笔省小程序，点一次领取提现券，抓到后每天9:05自动领，14:05补领。
// 白天不弹窗，晚上22:00统一汇总。登录状态只存手机本地，不外发。
(function () {
  var CAP_KEY = "kemo_bibisheng_claim_v1";
  var RES_KEY = "kemo_bibisheng_result_v1";
  var arg = (typeof $argument !== "undefined" && $argument) ? String($argument) : "";

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function readJSON(k, def) {
    try { var v = $persistentStore.read(k); return v ? JSON.parse(v) : def; } catch (e) { return def; }
  }
  function authFP(h){var out=[];Object.keys(h||{}).forEach(function(k){if(/cookie|authorization|token|session|auth/i.test(k))out.push(k.toLowerCase()+"="+h[k]);});return out.sort().join("&");}
  function saveResult(ok, msg) {
    var r = readJSON(RES_KEY, {});
    r[today()] = { ok: !!ok, msg: String(msg || ""), time: new Date().toISOString() };
    var keys = Object.keys(r).sort();
    while (keys.length > 7) { delete r[keys.shift()]; }
    $persistentStore.write(JSON.stringify(r), RES_KEY); var _rt=kemoParseRewardTotal(msg); kemoSaveResult("笔笔省",ok,_rt.reward,_rt.total,ok?"":msg);
  }
  function isClaimLike(path) {
    return /claim|receive|redeem|coupon|gift|point|sign|checkin|reward|welfare|benefit|draw|lottery/i.test(path);
  }
  function isLog(path) { return /\/(log|report|track|stat)(\?|\/|$)/i.test(path); }

  // ---------- 22:00 汇总 ----------
  if (arg.indexOf("mode=summary") !== -1) {
    var res = readJSON(RES_KEY, {})[today()];
    var line;
    if (!res) line = "❌ 笔笔省提现券：今天没运行（Loon没开或还没抓取，打开小程序点一次领取）";
    else if (res.ok) line = "✅ 笔笔省提现券：领取成功" + (res.msg ? "（" + res.msg + "）" : "");
    else {
      line = "❌ 笔笔省提现券：没成功（" + (res.msg || "未知原因") + "）";
      if (/过期|未登录|登录|401|403/.test(res.msg || "")) line += " ⚠️打开笔笔省小程序点一次领取重新抓取";
    }
    $notification.post("今日签到汇总", "", line);
    $done({});
    return;
  }

  // ---------- 抓取 ----------
  if (typeof $request !== "undefined" && $request && $request.url) {
    try {
      var url = $request.url || "";
      var path = url.split("?")[0];
      if (!isClaimLike(path) || isLog(path)) { $done({}); return; }
      var method = ($request.method || "GET").toUpperCase();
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
      var changed = all.length === 0 || (old && authFP(rec.headers) !== "" && authFP(old.headers) !== authFP(rec.headers));
      all = all.filter(function (r) { return (r.method + " " + (r.url || "").split("?")[0]) !== id; });
      all.push(rec);
      $persistentStore.write(JSON.stringify(all.slice(-20)), CAP_KEY);
      console.log("[笔笔省] 已保存 " + id);
      if (changed) {
        $notification.post("笔笔省获取成功", "", "已存手机本地，之后每天9:05自动领取，22:00汇总。");
      }
    } catch (e) {
      console.log("[笔笔省] 抓取错误 " + e);
    }
    $done({});
    return;
  }

  // ---------- 定时领取：依次重放保存的领取请求 ----------
  var caps = readJSON(CAP_KEY, []).filter(function (r) {
    var p = (r.url || "").split("?")[0];
    return isClaimLike(p) && !isLog(p);
  });
  if (!caps.length) {
    saveResult(false, "还没抓取，打开小程序点一次领取");
    $done({});
    return;
  }
  var prev = readJSON(RES_KEY, {})[today()];
  if (prev && prev.ok && arg.indexOf("force=1") === -1) {
    console.log("[笔笔省] 今天已领取成功，跳过补领");
    $done({});
    return;
  }
  var idx = 0, okCount = 0, msgs = [];
  function finish() {
    var ok = okCount > 0;
    saveResult(ok, msgs.join("；").slice(0, 120));
    console.log("[笔笔省] " + (ok ? "成功 " : "失败 ") + msgs.join("；"));
    $done({});
  }
  function next() {
    if (idx >= caps.length) { finish(); return; }
    var pick = caps[idx++];
    var headers = {};
    var src = pick.headers || {};
    Object.keys(src).forEach(function (k) {
      if (/^(host|content-length|connection|accept-encoding)$/i.test(k)) return;
      headers[k] = src[k];
    });
    var opts = { url: pick.url, headers: headers, body: pick.body || "" };
    var cb = function (err, resp, data) {
      if (err) { msgs.push("网络错误 " + err); next(); return; }
      var status = resp && resp.status ? resp.status : 0;
      var body = data || "";
      var msg = "";
      try {
        var j = JSON.parse(body);
        msg = j.msg || j.message || j.errMsg || j.error_msg || j.retmsg || "";
        if (!msg && j.data && typeof j.data === "object") msg = j.data.msg || j.data.message || "";
      } catch (e) {}
      if (status === 401 || status === 403 || /未登录|登录过期|login|token.*(invalid|expire)/i.test(body)) {
        msgs.push("登录过期" + (msg ? "：" + msg : ""));
      } else if (status >= 200 && status < 300 && !/失败|错误|fail|error/i.test(msg)) {
        okCount++;
        msgs.push((msg||"领取成功")+" "+body.slice(0,800));
      } else {
        msgs.push((msg || ("HTTP " + status)).slice(0, 80));
      }
      next();
    };
    try {
      if ((pick.method || "GET").toUpperCase() === "POST") $httpClient.post(opts, cb);
      else $httpClient.get(opts, cb);
    } catch (e) {
      msgs.push("请求异常 " + e);
      next();
    }
  }
  next();
})();
