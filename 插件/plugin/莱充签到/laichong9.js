//     作者：KEMO
(function(){
  var s={retry:3,expireNotify:true,precheck:30,plugin:"莱充",popup:true};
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

// Loon 适配层（KEMO 转换）：把 Qx 的 $prefs/$task/$notify 转成 Loon 写法
if (typeof $persistentStore !== "undefined") {
  var $prefs = {
    valueForKey: function(k){ return $persistentStore.read(k); },
    setValueForKey: function(v,k){ return $persistentStore.write(v,k); },
    removeValueForKey: function(k){ return $persistentStore.write(null,k); }
  };
  var $task = { fetch: function(o){
    return new Promise(function(resolve,reject){
      var method=(o.method||"GET").toUpperCase();
      var cb=function(err,resp,data){
        if(err) reject(err);
        else resolve({statusCode:resp.status, headers:resp.headers, body:data});
      };
      if(method==="POST") $httpClient.post(o,cb); else $httpClient.get(o,cb);
    });
  }};
  
// KEMO统一汇总结果（共享）
function kemoSaveResult(name,ok,reward,total,msg){
  try{
    var key="kemo_signin_results_v1";var all={};try{all=JSON.parse($persistentStore.read(key)||"{}");}catch(e){}
    var d=new Date();var ds=d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
    if(!all[ds])all[ds]={};
    var old=all[ds][name]||{};
    all[ds][name]={ok:!!ok,reward:(reward!==null&&reward!==undefined&&reward!=="")?reward:(old.reward||""),total:(total!==null&&total!==undefined&&total!=="")?total:(old.total||""),msg:String(msg||old.msg||""),expired:/登录过期|未登录|请登录|登录失效/.test(String(msg||""))};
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

  var $notify = function(t,s,b){
    // 获取登录状态时立刻提醒；签到结果白天不弹窗，晚上10点统一提醒
    if (typeof $request !== "undefined") { $notification.post(t||"",s||"",b||""); return; }
    var key="kemo_notify_queue";
    var q=[]; try{ q=JSON.parse($persistentStore.read(key)||"[]"); }catch(e){}
    q.push({t:t||"",s:s||"",b:b||"",d:new Date().toDateString()});
    var _txt=(s||"")+" "+(b||"");var _signOk=/签到：今日已完成/.test(_txt)||/签到：成功/.test(_txt);var _taskBad=/需要关注/.test(s||"")||/(视频任务|分享任务)：[^\n]*(失败|未|错误)/.test(_txt)||/：\d+\/\d+（本轮/.test(_txt)&&/需要关注/.test(s||"");var _ok=_signOk; // 签到成功就算成功，任务未完只备注不判失败var _rt=kemoParseRewardTotal(_txt);kemoSaveResult("莱充",_ok,_rt.reward,_rt.total,_signOk&&_taskBad?"签到成功，任务未完成："+String(b||s||"").slice(0,80):(_ok?"":String(b||s||"").slice(0,80)));
    $persistentStore.write(JSON.stringify(q.slice(-30)),key);
  };
}
//2026/12/15  03:12
/*
@Name：莱充每日签到与视频分享任务
@Author：TG@ZenMoFiShi
[rewrite_local]
^https:\/\/saas\.laichon\.com\/api\/app\/.* url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/LaiChong.js

[task_local]
45 8 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/LaiChong.js, tag=莱充签到视频与分享, require-devices=18784FD7C73A, enabled=true

[MITM]
hostname = saas.laichon.com

*/
const LC_NAME = "莱充";
const LC_STORE = "laichon_qx_auth_v1";
const LC_HOST = "https://saas.laichon.com/api/app";
const LC_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x1800512c) NetType/WIFI Language/zh_CN";
const LC_REFERER = "https://servicewechat.com/wxa68db1dabe823e7e/668/page-frame.html";
const LC_GAP = 2500;
const LC_VIDEO_GAP = 48000;
const LC_VIDEO_TYPE = 5;
const LC_SHARE_TYPE = 8;
const lcIsRequest = typeof $request !== "undefined" && !!$request;

function lcHeader(headers, name) {
    const keys = Object.keys(headers || {});
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === name.toLowerCase()) return String(headers[keys[i]] || "");
    }
    return "";
}

function lcLoad() {
    try { return JSON.parse($prefs.valueForKey(LC_STORE) || "{}"); } catch (e) { return {}; }
}

function lcSave(value) { $prefs.setValueForKey(JSON.stringify(value), LC_STORE); }
function lcSleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
function lcNotify(title, body) { $notify(LC_NAME, title, body || ""); }

function lcError(err) {
    return (err && (err.message || err.error)) || String(err || "未知错误");
}

function lcPoints(data) {
    if (!data) return 0;
    const value = data.points !== undefined ? data.points : data.new_points;
    return Number(value) || 0;
}

function lcCstDate() {
    const d = new Date(Date.now() + 8 * 3600 * 1000);
    const z = n => String(n).padStart(2, "0");
    return d.getUTCFullYear() + "-" + z(d.getUTCMonth() + 1) + "-" + z(d.getUTCDate());
}

function lcServerTime(text) {
    if (!text) return 0;
    const value = Date.parse(String(text).replace(" ", "T") + "+08:00");
    return isNaN(value) ? 0 : value;
}

function lcMaybeExpired(err) {
    const text = lcError(err) + " " + ((err && err.code) || "");
    return /401|unauth|token|登录|授权|过期|失效/i.test(text);
}

async function lcApi(auth, path, body) {
    const headers = {
        "content-type": "application/json",
        "Authorization": auth.authorization,
        "Service-Code": auth.serviceCode || "WYC-MI-WEIXIN",
        "openid": auth.openid || "",
        "User-Agent": auth.ua || LC_UA,
        "Referer": LC_REFERER,
        "Accept": "application/json"
    };
    const resp = await $task.fetch({
        url: LC_HOST + path,
        method: "POST",
        headers: headers,
        body: JSON.stringify(body || {})
    });
    let obj;
    try { obj = JSON.parse(resp.body || "{}"); } catch (e) {
        throw new Error("HTTP " + resp.statusCode + "，返回非 JSON");
    }
    if (resp.statusCode !== 200) {
        const error = new Error("HTTP " + resp.statusCode + " " + (obj.msg || ""));
        error.code = obj.code;
        throw error;
    }
    if (Number(obj.code) !== 0) {
        const error = new Error(obj.msg || ("业务错误 " + obj.code));
        error.code = obj.code;
        throw error;
    }
    return obj.data || {};
}

async function lcClaim(auth, task) {
    if (!task || Number(task.unclaimed_points) <= 0) return 0;
    const amount = Number(task.unclaimed_points) || 0;
    await lcApi(auth, "/task/claim", { period_id: task.id });
    return amount;
}

async function lcWaitVideoSlot(lastAt) {
    const wait = LC_VIDEO_GAP - (Date.now() - lastAt);
    if (wait > 0) await lcSleep(wait);
    const lastSlot = Math.floor((lastAt + 8 * 3600 * 1000) / 60000);
    while (Math.floor((Date.now() + 8 * 3600 * 1000) / 60000) <= lastSlot) {
        await lcSleep(500);
    }
    await lcSleep(500);
}

async function lcFinishTask(auth, task, isVideo) {
    let current = task;
    let progress = Number(current.current_progress) || 0;
    const target = Number(current.target_progress) || 0;
    let completed = 0;
    let claimed = 0;
    let lastError = "";
    let lastAt = 0;
    if (isVideo && Number(task.current_progress) > 0) {
        const updated = lcServerTime(task.updated_at);
        if (updated && Date.now() - updated < 300000) lastAt = updated;
    }
    const maxAttempts = Math.max(target - progress, 0) + 2;
    let attempts = 0;
    while (progress < target && attempts < maxAttempts) {
        attempts++;
        if (isVideo && lastAt) await lcWaitVideoSlot(lastAt);
        let result;
        try {
            result = await lcApi(auth, "/task/complete", { period_id: current.id });
        } catch (e) {
            lastError = lcError(e);
            if (isVideo && (Number(e.code) === 500 || /HTTP 500/.test(lcError(e))) && attempts < maxAttempts) {
                lastAt = Date.now();
                continue;
            }
            break;
        }
        completed++;
        lastAt = Date.now();
        current = result || current;
        const newProgress = Number(result.current_progress);
        if (!isNaN(newProgress)) progress = newProgress;
        if (Number(result.unclaimed_points) > 0) {
            try { claimed += await lcClaim(auth, result); }
            catch (e) { lastError = "领取：" + lcError(e); }
        }
        if (!isVideo && progress < target) await lcSleep(LC_GAP);
    }
    return { completed: completed, progress: progress, target: target, claimed: claimed, error: lastError };
}

async function lcRun() {
    const auth = lcLoad();
    if (!auth.authorization || !auth.openid) {
        lcNotify("尚未获取 CK", "请打开莱充小程序，进入积分任务页面");
        return;
    }
    const lines = [];
    let hasError = false;
    let beforePoints = null;
    try {
        beforePoints = lcPoints(await lcApi(auth, "/task/pointsInfo", {}));
    } catch (e) {
        if (lcMaybeExpired(e)) { lcNotify("CK 已失效", "请重新打开莱充小程序积分页"); return; }
        throw e;
    }

    try {
        const sign = await lcApi(auth, "/task/signInfo", {});
        if (sign && sign.id) {
            if (sign.is_signed === true || (Number(sign.current_progress) > 0 && String(sign.updated_at || "").slice(0, 10) === lcCstDate())) {
                lines.push("签到：今日已完成");
            } else {
                try {
                    const result = await lcApi(auth, "/task/complete", { period_id: sign.id });
                    let claimOk = true;
                    if (Number(result.unclaimed_points) > 0) {
                        try { await lcApi(auth, "/task/claim", { period_id: sign.id }); } catch (e) { hasError = true; claimOk = false; }
                    }
                    if (claimOk && (Number(result.current_progress) > 0 || Number(result.unclaimed_points) > 0)) lines.push("签到：成功");
                    else { lines.push("签到：失败（没看到进度/积分到账证据）"); hasError = true; }
                } catch (e) {
                    const message = lcError(e);
                    if (/已签|重复|已完成/.test(message)) lines.push("签到：今日已完成");
                    else { lines.push("签到：" + message); hasError = true; }
                }
            }
        } else {
            lines.push("签到：未找到签到任务");
        }
    } catch (e) {
        if (lcMaybeExpired(e)) { lcNotify("CK 已失效", "请重新打开莱充小程序积分页"); return; }
        lines.push("签到：" + lcError(e));
        hasError = true;
    }

    // 签到结果先写汇总，视频任务耗时长被超时杀掉也不丢结果
    try { var _sl=lines.join("\n"); if (/签到：今日已完成|签到：成功/.test(_sl)) kemoSaveResult("莱充", true, "", "", "签到成功，任务进行中"); } catch(e) {}
    async function lcRunKind(type, label, isVideo) {
        let tasks = [];
        try {
            const data = await lcApi(auth, "/task/list", {});
            tasks = (data.doing_tasks || []).filter(t => Number(t.task_type) === type);
        } catch (e) {
            lines.push(label + "：获取任务失败 " + lcError(e));
            hasError = true;
            return;
        }
        if (!tasks.length) { lines.push(label + "：暂无任务"); return; }
        for (let i = 0; i < tasks.length; i++) {
            const task = tasks[i];
            const beforeProgress = Number(task.current_progress) || 0;
            const target = Number(task.target_progress) || 0;
            if (beforeProgress >= target) {
                lines.push(label + "：" + beforeProgress + "/" + target + " 已满");
                continue;
            }
            const result = await lcFinishTask(auth, task, isVideo);
            let line = label + "：" + result.progress + "/" + result.target + "（本轮 " + result.completed + " 次";
            if (result.claimed > 0) line += "，领取 " + result.claimed + " 积分";
            line += "）";
            if (result.progress < result.target) {
                if (result.error) line += " " + result.error;
                hasError = true;
            }
            lines.push(line);
            if (i + 1 < tasks.length) await lcSleep(LC_GAP);
        }
    }

    await lcRunKind(LC_VIDEO_TYPE, "视频任务", true);
    await lcSleep(LC_GAP);
    await lcRunKind(LC_SHARE_TYPE, "分享任务", false);

    try {
        const data = await lcApi(auth, "/task/list", {});
        const pending = (data.doing_tasks || []).filter(t => (Number(t.task_type) === LC_VIDEO_TYPE || Number(t.task_type) === LC_SHARE_TYPE) && Number(t.unclaimed_points) > 0);
        let claimed = 0;
        for (let i = 0; i < pending.length; i++) {
            try { claimed += await lcClaim(auth, pending[i]); } catch (e) { hasError = true; }
        }
        if (claimed > 0) lines.push("补领：" + claimed + " 积分");
    } catch (e) {}

    let afterPoints = beforePoints;
    try { afterPoints = lcPoints(await lcApi(auth, "/task/pointsInfo", {})); } catch (e) {}
    const delta = Math.max(0, afterPoints - beforePoints);
    lines.push("积分：" + beforePoints + " → " + afterPoints + "（+" + delta + "）");
    lcNotify(hasError ? "每日任务需要关注" : "每日任务完成", lines.join("\n"));
}

if (lcIsRequest) {
    try {
        const authorization = lcHeader($request.headers, "Authorization");
        const openid = lcHeader($request.headers, "openid");
        const serviceCode = lcHeader($request.headers, "Service-Code");
        const ua = lcHeader($request.headers, "User-Agent");
        if (/^bearer\s+\S+/i.test(authorization)) {
            const old = lcLoad();
            const next = {
                authorization: authorization,
                openid: openid || old.openid || "",
                serviceCode: serviceCode || old.serviceCode || "WYC-MI-WEIXIN",
                ua: ua || old.ua || LC_UA,
                updatedAt: Date.now()
            };
            if (next.authorization !== old.authorization || next.openid !== old.openid || next.serviceCode !== old.serviceCode) {
                lcSave(next);
                lcNotify("CK 已保存", "授权信息已更新，每日任务将自动执行");
            }
        }
    } catch (e) { console.log("[莱充] CK 保存失败：" + lcError(e)); }
    $done({});
} else {
    lcRun().catch(e => lcNotify("任务异常", lcError(e))).then(() => $done(), () => $done());
}
