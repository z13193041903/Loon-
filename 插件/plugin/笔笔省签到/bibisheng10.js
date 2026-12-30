//     作者：KEMO
(function(){
  var s={retry:3,expireNotify:true,precheck:30,plugin:"笔笔省",popup:true};
  try{
    if(typeof $argument==="object"&&$argument){var o=$argument;if(o.popup!==undefined)s.popup=o.popup!==false;if(o.retry!==undefined)s.retry=Math.max(0,Math.min(5,parseInt(o.retry,10)||0));if(o.precheck!==undefined)s.precheck=parseInt(o.precheck,10)||30;if(o.expireNotify!==undefined)s.expireNotify=o.expireNotify!==false;} var raw=(typeof $argument==="string")?$argument:"";
    raw.split("&").forEach(function(p){var i=p.indexOf("=");if(i>0){var k=p.slice(0,i),v=decodeURIComponent(p.slice(i+1));if(k==="retry")s.retry=Math.max(0,Math.min(5,parseInt(v,10)||0));if(k==="expireNotify")s.expireNotify=!(v==="false"||v==="0");if(k==="precheck")s.precheck=Math.max(0,Math.min(180,parseInt(v,10)||0));if(k==="plugin")s.plugin=v;if(k==="mode")s.mode=v;if(k==="popup")s.popup=!(v==="false"||v==="0");}});
  }catch(e){}
  function today(){var d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  var _origPost=null;try{if(typeof $notification!=="undefined"&&$notification.post){_origPost=$notification.post.bind($notification);try{globalThis.__kemoOrigPost=_origPost;globalThis.__kemoPopup=s.popup;}catch(e2){}if(typeof $request!=="undefined"){$notification.post=function(){return;};}}}catch(e){}
  // 记录最近一次打开/抓取时间（自动续新证据）
  try{
    if(typeof $request!=="undefined"&&$request&&$request.url&&typeof $persistentStore!=="undefined"){
      $persistentStore.write(String(Date.now()),"kemo_last_capture_"+s.plugin);
      var _pk="kemo_capture_popup_"+s.plugin;var _last=parseInt($persistentStore.read(_pk)||"0",10)||0;
      var _u=String($request.url||"");var _focusCap=/^(歪麦|美团返返|笔笔省|小蚕)$/.test(s.plugin);var _signLike=/sign|checkin|check-in|claim|receive|redeem|coupon|attendance|clock/i.test(_u);var _queryLike=/query|list|info|detail|history|balance|profile/i.test(_u)&&!_signLike;
      if(!_focusCap&&!_queryLike&&s.plugin!=="签到"&&Date.now()-_last>5000){$persistentStore.write(String(Date.now()),_pk);if(s.popup&&_origPost){try{_origPost(s.plugin+" ✅已捕获","","");}catch(e){}}}
    }
  }catch(e){}
  // 立即检查：插件脚本里点运行按钮，只报告状态不签到
  if(s.mode==="check"){
    var last=0;try{last=parseInt($persistentStore.read("kemo_last_capture_"+s.plugin)||"0",10)||0;}catch(e){}
    var age=last?Math.round((Date.now()-last)/3600000*10)/10:null;
    var res="";try{var all=JSON.parse($persistentStore.read("kemo_signin_results_v1")||"{}");var r=(all[today()]||{})[s.plugin];if(r)res=r.ok?"今天已签到":("今天没成功："+(r.msg||"")); }catch(e){}
    var health=!last?"❌ 还没捕获，打开一次App":(age>168?"⚠️ 7天没打开，不影响签到，顺手打开一次App更稳":"✅ 正常");
    var body=(last?("最近捕获："+age+"小时前"):"最近捕获：无")+"\n健康："+health+(res?"\n"+res:"");
    try{$notification.post(s.plugin+" 登录检查","",body);}catch(e){}
    // 阻止后面的签到逻辑重复运行
    if(typeof $done!=="undefined")$done({});
    throw new Error("kemo-check-done");
  }
  // 健康检查：签到前自动测最近捕获，久未续新当天提醒一次（不拦签到，签到本身也会测登录，过期另有立即提醒）
  try{
    if(typeof $request==="undefined"&&s.mode!=="check"&&s.expireNotify&&typeof $persistentStore!=="undefined"){
      var _lastCap=parseInt($persistentStore.read("kemo_last_capture_"+s.plugin)||"0",10)||0;
      if(!_lastCap||Date.now()-_lastCap>168*3600000){
        var _hk="kemo_health_notified_"+s.plugin;
        if($persistentStore.read(_hk)!==today()){$persistentStore.write(today(),_hk);$notification.post("⚠️ "+s.plugin+" 7天没打开","","不影响签到，顺手打开一次App更稳");}
      }
    }
  }catch(e){}
  // 失败重试：只重试网络错误和5xx，不重试登录过期/已签到，避免重复领取
  try{
    if(typeof $httpClient!=="undefined"&&s.retry>0){
      ["get","post"].forEach(function(m){
        var orig=$httpClient[m];if(typeof orig!=="function"||orig.__kemoWrapped)return;
        var wrapped=function(opts,cb){
          var tries=0;
          function attempt(){
            orig.call($httpClient,opts,function(err,resp,data){
              var status=resp&&resp.status?resp.status:0;
              if((err||status>=500)&&tries<s.retry){tries++;setTimeout(attempt,2000);return;}
              cb(err,resp,data);
            });
          }
          attempt();
        };
        wrapped.__kemoWrapped=true;
        try{$httpClient[m]=wrapped;}catch(e){}
      });
    }
  }catch(e){}
  // 过期立即提醒：结果写进汇总时若是过期，当天只提醒一次，不等22:00
  try{
    if(typeof $persistentStore!=="undefined"&&s.expireNotify){
      var origWrite=$persistentStore.write;
      if(typeof origWrite==="function"&&!origWrite.__kemoWrapped){
        var wrappedWrite=function(v,k){
          var ret=origWrite.call($persistentStore,v,k);
          try{
            if(k==="kemo_signin_results_v1"&&v){
              var all=JSON.parse(v);var r=(all[today()]||{})[s.plugin];
              if(r&&!r.ok&&r.expired){
                var flagKey="kemo_expire_notified_"+s.plugin;
                if($persistentStore.read(flagKey)!==today()){
                  origWrite.call($persistentStore,today(),flagKey);
                  $notification.post("⚠️ "+s.plugin+" 登录过期","","");
                }
              }
            }
          }catch(e){}
          return ret;
        };
        wrappedWrite.__kemoWrapped=true;
        try{$persistentStore.write=wrappedWrite;}catch(e){}
      }
    }
  }catch(e){}
})();


// KEMO统一汇总结果（共享）
function kemoSaveResult(name,ok,reward,total,msg){
  try{
    var key="kemo_signin_results_v1";var all={};try{all=JSON.parse($persistentStore.read(key)||"{}");}catch(e){}
    var d=new Date();var ds=d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
    if(!all[ds])all[ds]={};
    var old=all[ds][name]||{};
    all[ds][name]={ok:!!ok,reward:(reward!==null&&reward!==undefined&&reward!=="")?reward:(old.reward||""),total:(total!==null&&total!==undefined&&total!=="")?total:(old.total||""),msg:String(msg||old.msg||""),expired:/^(登录过期|未登录|请登录|登录失效)/.test(String(msg||""))};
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

  function isAuthName(k){return /^(cookie|authorization|proxy-authorization)$/i.test(k)||/(^|[-_])(token|session|auth|openid|open_id|unionid|uid|user[-_]?id|login[-_]?key|access[-_]?key)([-_]|$)/i.test(k);}
  function mergeAuth(rec,url,headers){
    var changed=false;rec.headers=rec.headers||{};
    Object.keys(headers||{}).forEach(function(k){if(!isAuthName(k))return;var oldKey=null;Object.keys(rec.headers).forEach(function(ok){if(ok.toLowerCase()===k.toLowerCase())oldKey=ok;});if(oldKey&&oldKey!==k)delete rec.headers[oldKey];if(rec.headers[k]!==headers[k]){rec.headers[k]=headers[k];changed=true;}});
    try{
      var q=(String(url||"").split("?")[1]||"").split("#")[0];var fresh={};
      q.split("&").forEach(function(p){var i=p.indexOf("=");if(i>0&&isAuthName(decodeURIComponent(p.slice(0,i))))fresh[p.slice(0,i)]=p.slice(i+1);});
      if(Object.keys(fresh).length&&rec.url){
        var parts=String(rec.url).split("#");var base=parts[0];var hash=parts[1]?"#"+parts[1]:"";var bi=base.indexOf("?");var path=bi>=0?base.slice(0,bi):base;var pairs=bi>=0&&base.slice(bi+1)?base.slice(bi+1).split("&"):[];
        pairs=pairs.map(function(p){var i=p.indexOf("=");var k=i>=0?p.slice(0,i):p;if(Object.prototype.hasOwnProperty.call(fresh,k)){var np=k+"="+fresh[k];delete fresh[k];if(np!==p)changed=true;return np;}return p;});
        Object.keys(fresh).forEach(function(k){pairs.push(k+"="+fresh[k]);changed=true;});
        rec.url=path+(pairs.length?"?"+pairs.join("&"):"")+hash;
      }
    }catch(e){}
    if(changed)rec.authUpdatedAt=new Date().toISOString();
    return changed;
  }
  function mergeBodyAuth(rec,body){
    if(!body||!rec.body)return false;var changed=false;
    function freshFields(b){
      var out={};
      try{var j=JSON.parse(b);if(j&&typeof j==="object"){Object.keys(j).forEach(function(k){if(isAuthName(k)&&!/sign|timestamp|nonce/i.test(k))out[k]=j[k];});return out;}}catch(e){}
      String(b).split("&").forEach(function(pr){var i=pr.indexOf("=");if(i>0){var k=decodeURIComponent(pr.slice(0,i));if(isAuthName(k)&&!/sign|timestamp|nonce/i.test(k))out[k]=decodeURIComponent(pr.slice(i+1));}});
      return out;
    }
    var fresh=freshFields(body);if(!Object.keys(fresh).length)return false;
    try{
      var j=JSON.parse(rec.body);
      if(j&&typeof j==="object"){Object.keys(fresh).forEach(function(k){if(j[k]!==fresh[k]){j[k]=fresh[k];changed=true;}});if(changed)rec.body=JSON.stringify(j);return changed;}
    }catch(e){}
    var pairs=String(rec.body).split("&").map(function(pr){var i=pr.indexOf("=");var k=i>0?decodeURIComponent(pr.slice(0,i)):pr;if(Object.prototype.hasOwnProperty.call(fresh,k)){var np=encodeURIComponent(k)+"="+encodeURIComponent(fresh[k]);delete fresh[k];if(np!==pr)changed=true;return np;}return pr;});
    Object.keys(fresh).forEach(function(k){pairs.push(encodeURIComponent(k)+"="+encodeURIComponent(fresh[k]));changed=true;});
    if(changed)rec.body=pairs.join("&");
    return changed;
  }
  function silentRefresh(url,headers,body){
    var all=readJSON(CAP_KEY,[]);if(!all.length)return false;var changed=false;
    all.forEach(function(r){var c1=mergeAuth(r,url,headers);var c2=mergeBodyAuth(r,body);if(c1||c2){r.authUpdatedAt=new Date().toISOString();changed=true;}});
    if(changed)$persistentStore.write(JSON.stringify(all),CAP_KEY);
    return changed;
  }
  function serverInfo(body){
    var msg="",code="";
    try{var j=JSON.parse(body);function pick(o){if(!o||typeof o!=="object")return;if(!msg)msg=o.msg||o.message||o.errMsg||o.error_msg||o.retmsg||o.err_msg||o.desc||"";if(code===""&&o.code!==undefined)code=o.code;if(code===""&&o.errCode!==undefined)code=o.errCode;if(code===""&&o.retcode!==undefined)code=o.retcode;if(code===""&&o.status!==undefined&&typeof o.status!=="object")code=o.status;}pick(j);pick(j.data);pick(j.result);}catch(e){}
    return{msg:String(msg||"").replace(/\s+/g," ").slice(0,100),code:String(code)};
  }
  function classify(status,body){
    var info=serverInfo(body),msg=info.msg,code=info.code;
    var text=(msg+" "+String(body||"").slice(0,1200));
    var detail=(msg||"服务端没给原因")+(code?"（code="+code+"）":"")+"（HTTP "+status+"）";
    if(/已签到|今日已签|已经签到|已领取|今日已领|已经领取|已领过|重复领取|重复签到|already/i.test(text))return{kind:"already",ok:true,msg:"今日已完成："+detail};
    if(/已抢光|抢完了|已领完|名额已满|库存不足|活动结束|已结束|sold.?out/i.test(text))return{kind:"soldout",ok:false,msg:"没抢到/已结束："+detail};
    if(/签名|sign(ature)?\s*(invalid|error|fail)|timestamp|时间戳|nonce|请求参数.*(失效|过期|错误)|参数.*(失效|过期)|request.*expired/i.test(text))return{kind:"signature",ok:false,msg:"签名/一次性参数失效（不是登录问题）："+detail};
    if(/鉴权失败|未登录或登录/.test(text))return{kind:"authstale",ok:false,msg:"登录过期：捕获的登录鉴权已失效（多半隔夜过期、不是账号退出），打开小程序点一次领取重新捕获："+detail};
    if(status===401||/未登录|请先登录|请登录|登录过期|登录失效|登陆过期|session\s*(expired|invalid)|token\s*(expired|invalid)|access.?token.*(expired|invalid)/i.test(text))return{kind:"login",ok:false,msg:"登录过期："+detail};
    if(status===403)return{kind:"forbidden",ok:false,msg:"服务端拒绝（未确认是登录问题）："+detail};
    var codeOk=/^(0|200|success|ok|true)$/i.test(code);
    var codeBad=code!==""&&!codeOk;
    var amtM=String(body||"").match(/"(?:amount|couponAmount|rewardAmount|prizeAmount|faceValue|denomination|money|value)"\s*:\s*"?([\d.]+)/i)||String(body||"").match(/([\d.]+)\s*元[^"]{0,12}(?:提现券|券)/);
    var hasReward=!!(amtM&&Number(amtM[1])>0)||/领取成功|抢券成功|已到账|到账成功/.test(msg);
    if(status>=200&&status<300&&!codeBad&&hasReward)return{kind:"success",ok:true,msg:detail+(amtM&&Number(amtM[1])>0?" +"+amtM[1]+"元提现券":"")};
    if(status>=200&&status<300&&!codeBad&&codeOk)return{kind:"noevidence",ok:false,msg:"领取接口只回code=0、没看到金额/券到账证据，不能算成功："+detail};
    if(status>=200&&status<300&&!code&&!msg)return{kind:"unknown",ok:false,msg:"服务端没说清，不能算成功："+detail};
    return{kind:"fail",ok:false,msg:"没成功："+detail};
  }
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
      if (isLog(path)) { $done({}); return; }
      var _method0 = ($request.method || "GET").toUpperCase();
      var _trueClaim = _method0 === "POST" && /claimdailygiftcoupon|\/claim|receive|redeem/i.test(path) && !/query|list|getgift|getcarousel|qrycoupon|info|detail/i.test(path);
      if (!_trueClaim) {
        silentRefresh(url, $request.headers || {}, $request.body || ""); // 查询类静默续新（含body登录字段）不弹窗、不存领取
        if (/querydailygiftcoupons/i.test(path)) { // 存查询请求，定时先查当天券再领
          $persistentStore.write(JSON.stringify({url:url,method:_method0,headers:$request.headers||{},time:new Date().toISOString()}), "kemo_bibisheng_query_v1");
        }
        $done({}); return;
      }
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
      var _fp=authFP(rec.headers);var changed=all.length===0||(_fp!==""&&!all.some(function(r){return authFP(r.headers)===_fp;}));
      all = all.filter(function (r) { return (r.method + " " + (r.url || "").split("?")[0]) !== id; });
      all.push(rec);
      $persistentStore.write(JSON.stringify(all.slice(-20)), CAP_KEY);
      console.log("[笔笔省] 已保存 " + id);
      if (globalThis.__kemoPopup !== false && method === "POST" && /claimdailygiftcoupon|\/claim|receive|redeem/i.test(path) && !/query|list|getgift|getcarousel|qrycoupon|info|detail/i.test(path)) {
        (globalThis.__kemoOrigPost || $notification.post)("笔笔省领取接口 ✅已捕获", "", "已存手机本地，之后每天9:05自动领取，22:00汇总。");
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
    if ((r.method || "GET").toUpperCase() !== "POST") return false;
    if (/query|list|getgift|getcarousel|qrycoupon|info|detail/i.test(p)) return false;
    return /claimdailygiftcoupon|\/claim|receive|redeem/i.test(p) && !isLog(p);
  });
  if (!caps.length) {
    saveResult(false, "还没抓到真正的领取接口，打开小程序点一次领取提现券抓取（只打开页面不算）");
    $done({});
    return;
  }
  var prev = readJSON(RES_KEY, {})[today()];
  if (prev && prev.ok && /strict20261228b/.test(prev.msg || "") && arg.indexOf("force=1") === -1) {
    console.log("[笔笔省] 今天已领取成功，跳过补领");
    $done({});
    return;
  }
  // 先查当天券再领：coupon_id/exposure_token每天变，隔夜重放旧领取必失效
  var queryRec = readJSON("kemo_bibisheng_query_v1", null);
  if (!queryRec) { var _allCaps = readJSON(CAP_KEY, []); _allCaps.forEach(function(r){ if (/querydailygiftcoupons/i.test(r.url||"")) queryRec = r; }); }
  if (queryRec && caps.length) {
    var claimRec = caps.slice().sort(function(a,b){return String(a.time||"")<String(b.time||"")?-1:1;}).slice(-1)[0];
    var qh = {}; Object.keys(queryRec.headers||{}).forEach(function(k){ if(!/^(host|content-length|connection|accept-encoding)$/i.test(k)) qh[k]=queryRec.headers[k]; });
    Object.keys(claimRec.headers||{}).forEach(function(k){ if(/session|token|jscode|cookie|auth/i.test(k)) qh[k]=claimRec.headers[k]; });
    $httpClient.get({url: queryRec.url, headers: qh}, function(err, resp, data){
      var item=null, expo="";
      try { var j=JSON.parse(data); item=j.data.coupon_items[0]; expo=j.data.exposure_token; } catch(e){}
      if (err || !item) { saveResult(false, "查询当天券失败：" + (err || ("HTTP " + (resp&&resp.status) + " " + String(data||"").slice(0,80)))); $done({}); return; }
      var amtYuan = Number(item.coupon_info.face_value)/100;
      if (item.is_claimed) { saveResult(true, "今日已领取 +" + amtYuan + "元提现券 [strict20261228b]"); console.log("[笔笔省] 今日已领取"); $done({}); return; }
      var ch={}; Object.keys(qh).forEach(function(k){ ch[k]=qh[k]; }); ch["content-type"]="application/json";
      var cbody=JSON.stringify({coupon_id:item.coupon_info.coupon_id, daily_gift_type:item.daily_gift_type, expected_send_amount:item.coupon_info.face_value, exposure_token:expo});
      $httpClient.post({url: claimRec.url, headers: ch, body: cbody}, function(err2, resp2, data2){
        if (err2) { saveResult(false, "网络错误 " + err2); $done({}); return; }
        var r=classify(resp2&&resp2.status?resp2.status:0, data2||"");
        if (r.ok) saveResult(true, r.msg + " [strict20261228b]");
        else saveResult(false, r.msg);
        console.log("[笔笔省] " + (r.ok?"成功 ":"失败 ") + r.msg);
        $done({});
      });
    });
    return;
  }
  caps.sort(function(a,b){return String(a.time||"")<String(b.time||"")?-1:1;});
  caps = caps.slice(-1); // 只重放最新捕获的一条，旧的鉴权必失效
  var idx = 0, okCount = 0, msgs = [];
  function finish() {
    var ok = okCount > 0;
    saveResult(ok, (msgs.join("；") + (ok ? " [strict20261228b]" : "")).slice(0, 160));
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
      var r = classify(status, body);
      if (r.ok) { okCount++; msgs.push(r.msg + " " + body.slice(0,800)); }
      else msgs.push(r.msg);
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
