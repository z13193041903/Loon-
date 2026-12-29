//     作者：KEMO
(function(){
  var s={retry:3,expireNotify:true,precheck:30,plugin:"茉莉奶白",popup:true};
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

// 茉莉奶白 Loon版（作者KEMO，待真机确认）
// 来源核实：鲸屿 ZenmoFeiShi/Qx 仓库 mlnb.js v1.0.0（2026-12-25，明文可读，非混淆）。
// 本版只做Loon适配：QX的$prefs/$task/$notify换成Loon写法，结果进22:00签到汇总，白天不弹窗；捕获保持开静默续新，弹窗提醒单独开关只弹一行。
var $prefs={valueForKey:function(k){return $persistentStore.read(k);},setValueForKey:function(v,k){$persistentStore.write(v,k);}};
function __kemoSave(ok,msg){
  try{var key="kemo_signin_results_v1";var all={};try{all=JSON.parse($persistentStore.read(key)||"{}");}catch(e){}
  var d=new Date();var ds=d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();if(!all[ds])all[ds]={};
  var m=String(msg||"").match(/\+\s*([\d.]+)\s*积分|积分[×x]\s*([\d.]+)/);var reward=m?("+"+(m[1]||m[2])):"";
  all[ds]["茉莉奶白"]={ok:!!ok,reward:reward,total:"",msg:String(msg||"").slice(0,120),expired:/登录过期|未登录|请登录|登录失效|CK失效|CK过期/.test(String(msg||""))};
  var ks=Object.keys(all).sort();while(ks.length>7){delete all[ks.shift()];}
  $persistentStore.write(JSON.stringify(all),key);}catch(e){}
}
var $notify=function(name,title,body){
  title=String(title||"");body=String(body||"");
  var text=(title+" "+body).replace(/\n/g," ");
  if(/CK 已获取|CK 已自动|CK 获取成功/.test(title))return; // 捕获弹窗由设置层一行提示，关弹窗开关不弹
  if(/签到成功|今日已签到/.test(title)&&!/失败|未完成|异常/.test(title)){__kemoSave(true,text);return;}
  if(/签到：/.test(body)&&/已签到|签到成功/.test(body.split("\n")[0])){__kemoSave(true,text);return;}
  __kemoSave(false,text);
};
var $task={fetch:function(opts){return new Promise(function(resolve,reject){
  var cb=function(err,resp,data){if(err)reject(new Error(String(err)));else resolve({statusCode:resp?resp.status:0,body:data||"",headers:resp?resp.headers:{}});};
  var o={url:opts.url,headers:opts.headers||{},body:opts.body||""};
  if(String(opts.method||"GET").toUpperCase()==="POST")$httpClient.post(o,cb);else $httpClient.get(o,cb);
});}};

const MLNB_NAME = "茉莉奶白";
const MLNB_KEY = "mlnb_qx_state_v1";
const MLNB_BASE = "https://webapi.qmai.cn/web";
const MLNB_APPID = "wx17102e91e70c9b9b";
const MLNB_STORE_ID = "217777";
const MLNB_DEFAULT_ACT = "1256313914410254337";
const MLNB_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005131) NetType/WIFI Language/zh_CN";
const MLNB_REFERER = "https://servicewechat.com/" + MLNB_APPID + "/172/page-frame.html";
const MLNB_CAP_NOTIFY_GAP = 10 * 60 * 1000;
let mlnbDoneCalled = false;

function mlnbDone(v) {
    if (mlnbDoneCalled) return;
    mlnbDoneCalled = true;
    if (typeof $done !== "function") return;
    if (v !== undefined) $done(v);
    else $done();
}

function mlnbLoad() {
    try {
        const raw = $prefs.valueForKey(MLNB_KEY);
        const o = raw ? JSON.parse(raw) : {};
        return (o && typeof o === "object") ? o : {};
    } catch (e) {
        return {};
    }
}

function mlnbSave(st) {
    const clean = {
        token: st.token || "",
        storeId: st.storeId || MLNB_STORE_ID,
        activityId: st.activityId || "",
        mobile: st.mobile || "",
        capturedAt: st.capturedAt || 0,
        lastCaptureNotifyAt: st.lastCaptureNotifyAt || 0,
        lastAuthNotifyDate: st.lastAuthNotifyDate || ""
    };
    try { $prefs.setValueForKey(JSON.stringify(clean), MLNB_KEY); } catch (e) {}
}

function mlnbHdr(headers, name) {
    const h = headers || {};
    const keys = Object.keys(h);
    const target = String(name).toLowerCase();
    for (let i = 0; i < keys.length; i++) {
        if (String(keys[i]).toLowerCase() === target) return String(h[keys[i]] == null ? "" : h[keys[i]]);
    }
    return "";
}

function mlnbJson(text) {
    try { return JSON.parse(text || ""); } catch (e) { return null; }
}

function mlnbSleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function mlnbErrText(e) {
    if (!e) return "网络异常";
    if (typeof e === "string") return e.slice(0, 120);
    return String(e.message || e.error || "请求异常").slice(0, 120);
}

function mlnbCst() {
    const d = new Date(Date.now() + 8 * 3600 * 1000);
    const pad = n => (n < 10 ? "0" + n : String(n));
    return {
        day: d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()),
        hm: pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes())
    };
}

function mlnbNotify(sub, body) {
    try { $notify(MLNB_NAME, sub || "", body || ""); } catch (e) {}
    console.log("[" + MLNB_NAME + "] " + (sub || "") + " | " + String(body || "").replace(/\n/g, " | "));
}

function mlnbOk(j) {
    return !!j && j.status === true && Number(j.code) === 0;
}

function mlnbIsAuthErr(j) {
    if (!j || typeof j !== "object") return false;
    const code = Number(j.code);
    if (code === 9001 || code === 100005 || code === 401 || code === 100104) return true;
    const msg = String(j.message || j.msg || "");
    return /登录超时|用户未登录|登录失效|登录过期|登录已过期|请重新登录|重新登录/.test(msg);
}

function mlnbMaskMobile(m) {
    const s = String(m || "").trim();
    if (/^1\d{10}$/.test(s)) return s.slice(0, 3) + "****" + s.slice(7);
    return s.length <= 20 ? s : "";
}

function mlnbShortName(r) {
    if (!r) return "";
    if (Number(r.rewardType) === 2) return "积分×" + Number(r.sendNum || 0);
    const nm = String(r.rewardName || "").replace(/^签到[·•:：]\s*/, "").trim();
    const n = Number(r.sendNum || 1);
    if (!nm) return "";
    return nm + (n > 1 ? "×" + n : "");
}

function mlnbRewardText(list) {
    if (!Array.isArray(list) || !list.length) return "";
    const out = [];
    for (let i = 0; i < list.length; i++) {
        const t = mlnbShortName(list[i]);
        if (t) out.push(t);
    }
    return out.join("、");
}

function mlnbExtractActivityId(raw) {
    if (!raw || typeof raw !== "string") return "";
    const hits = [];
    function walk(o, depth) {
        if (depth > 14 || o === null || o === undefined) return;
        if (typeof o === "string") {
            const t = o.trim();
            if (t.charAt(0) === "{" || t.charAt(0) === "[") {
                try { walk(JSON.parse(t), depth + 1); } catch (e) {}
            }
            return;
        }
        if (Array.isArray(o)) {
            for (let i = 0; i < o.length; i++) walk(o[i], depth + 1);
            return;
        }
        if (typeof o === "object") {
            if (typeof o.link === "string" && o.link.indexOf("checkin") !== -1) {
                const m = o.link.match(/[?&]activityId=(\d+)/);
                if (m) {
                    const score = (o.linkType === "newCheckIn" ? 10 : 0) + (o.link.indexOf("checkin/index") !== -1 ? 2 : 0);
                    hits.push({ id: m[1], score: score });
                }
            }
            for (const k in o) {
                if (Object.prototype.hasOwnProperty.call(o, k)) walk(o[k], depth + 1);
            }
        }
    }
    try { walk(JSON.parse(raw), 0); } catch (e) { walk(raw, 0); }
    if (hits.length) {
        hits.sort((a, b) => b.score - a.score);
        return hits[0].id;
    }
    const m2 = raw.match(/checkin[^"'\s]*?activityId[=\\:"%]+(\d{10,})/);
    return m2 ? m2[1] : "";
}

function mlnbQueryAppid(url) {
    const m = String(url || "").match(/[?&]appid=([^&#]+)/i);
    if (!m) return "";
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
}

function mlnbRefAppid(headers) {
    const m = mlnbHdr(headers, "Referer").match(/servicewechat\.com\/(wx[0-9a-z]+)\//i);
    return m ? m[1] : "";
}

function mlnbBrandMatchReq(headers, body, url) {
    const b = mlnbJson(body) || {};
    const refA = mlnbRefAppid(headers);
    const appid = refA || String(b.appid || "") || mlnbQueryAppid(url);
    if (appid) return appid === MLNB_APPID;
    const sid = mlnbHdr(headers, "store-id") || String(b.storeId || "");
    if (sid !== MLNB_STORE_ID) return false;
    return !/(?:common-info|\/mall-apiserver\/)/.test(String(url || ""));
}

function mlnbStoreToken(token, extra) {
    const tok = String(token || "").trim();
    if (tok.length < 20) return;
    const st = mlnbLoad();
    const had = !!st.token;
    const changed = tok !== st.token;
    st.storeId = MLNB_STORE_ID;
    if (extra && extra.mobile) st.mobile = String(extra.mobile);
    if (changed) {
        st.token = tok;
        st.capturedAt = Date.now();
        st.lastAuthNotifyDate = "";
    }
    const now = Date.now();
    if (changed && now - Number(st.lastCaptureNotifyAt || 0) > MLNB_CAP_NOTIFY_GAP) {
        st.lastCaptureNotifyAt = now;
        mlnbSave(st);
        mlnbNotify(had ? "CK 已自动刷新" : "CK 已自动获取", (st.mobile ? st.mobile + " · " : "") + "登录态已自动保存");
    } else {
        mlnbSave(st);
    }
    console.log("[茉莉奶白] CK " + (changed ? "已更新" : "未变化") + "（长度 " + tok.length + "）");
}

function mlnbCaptureRequest() {
    const url = String(($request && $request.url) || "");
    if (url.indexOf("/account-center/oauth/") !== -1) return;
    const headers = $request.headers || {};
    if (!mlnbBrandMatchReq(headers, $request.body || "", url)) return;
    const tok = mlnbHdr(headers, "Qm-User-Token");
    const sid = mlnbHdr(headers, "store-id");
    if (tok) mlnbStoreToken(tok, sid ? { storeId: sid } : null);
}

function mlnbCaptureLogin() {
    const headers = ($request && $request.headers) || {};
    const refA = mlnbRefAppid(headers);
    const reqB = mlnbJson(($request && $request.body) || "") || {};
    const reqAppid = refA || String(reqB.appid || "") || mlnbQueryAppid($request && $request.url);
    if (reqAppid && reqAppid !== MLNB_APPID) return;
    const j = mlnbJson($response && $response.body);
    if (!j || typeof j !== "object" || !j.data || typeof j.data !== "object") return;
    const d = j.data;
    const lt = d.loginToken && typeof d.loginToken === "object" ? d.loginToken : null;
    const tok = d.token || (lt && lt.token) || (d.data && d.data.token) || d.access_token || "";
    if (!tok || typeof tok !== "string") return;
    const storeObj = d.store || (lt && lt.store) || {};
    const sid = storeObj && storeObj.id != null ? String(storeObj.id) : "";
    const sname = storeObj && storeObj.name ? String(storeObj.name) : "";
    if (sid && sid !== MLNB_STORE_ID && reqAppid !== MLNB_APPID && sname.indexOf("茉莉奶白") === -1) return;
    const uobj = d.user || (lt && lt.user) || {};
    const mobile = mlnbMaskMobile(d.purePhoneNumber || d.mobile || d.phoneNumber || uobj.mobile || "");
    mlnbStoreToken(tok, {
        storeId: sid && sid === MLNB_STORE_ID ? sid : (sid || undefined),
        mobile: mobile || undefined
    });
}

async function mlnbReq(st, method, path, body) {
    const headers = {
        "Accept": "v=1.0",
        "content-type": "application/json",
        "Qm-From": "wechat",
        "Qm-From-Type": "catering",
        "store-id": String(st.storeId || MLNB_STORE_ID),
        "Qm-User-Token": String(st.token || ""),
        "Accept-Language": "zh-CN",
        "User-Agent": MLNB_UA,
        "Referer": MLNB_REFERER
    };
    const opts = {
        url: MLNB_BASE + path,
        method: method,
        headers: headers
    };
    if (body !== null && body !== undefined && method !== "GET") opts.body = JSON.stringify(body);
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await $task.fetch(opts);
            if (!res || res.statusCode < 200 || res.statusCode >= 300) {
                throw new Error("HTTP " + (res && res.statusCode));
            }
            const j = mlnbJson(res.body);
            if (!j || typeof j !== "object") throw new Error("响应非 JSON");
            return j;
        } catch (e) {
            lastErr = e;
            if (attempt === 0) await mlnbSleep(1200);
        }
    }
    throw new Error(mlnbErrText(lastErr));
}

function mlnbAuthFailNotify(st) {
    const fresh = mlnbLoad();
    const day = mlnbCst().day;
    const useSt = fresh.token ? fresh : st;
    if (useSt.lastAuthNotifyDate === day) {
        console.log("[茉莉奶白] CK 仍失效（今日已提醒）");
        return;
    }
    useSt.lastAuthNotifyDate = day;
    mlnbSave(useSt);
    mlnbNotify("CK 已失效", (useSt.mobile ? useSt.mobile + " · " : "") + "登录态已过期，打开茉莉奶白小程序一次即可自动恢复（无需手动复制）");
}

async function mlnbStatsChecked(st, actId) {
    let r = null;
    let netErr = "";
    try {
        r = await mlnbReq(st, "POST", "/cmk-center/sign/userSignStatistics", { activityId: actId, appid: MLNB_APPID });
    } catch (e) {
        netErr = mlnbErrText(e);
    }
    if (mlnbIsAuthErr(r)) {
        const fresh = mlnbLoad();
        if (fresh.token && fresh.token !== st.token) {
            st.token = fresh.token;
            st.storeId = fresh.storeId || st.storeId;
            try {
                r = await mlnbReq(st, "POST", "/cmk-center/sign/userSignStatistics", { activityId: actId, appid: MLNB_APPID });
                netErr = "";
            } catch (e) {
                netErr = mlnbErrText(e);
            }
        }
    }
    return { r: r, netErr: netErr, st: st };
}

async function mlnbRunTask() {
    let st = mlnbLoad();
    if (!st.token) {
        mlnbNotify("未获取 CK", "打开茉莉奶白小程序一次即可自动获取登录态（无需手动复制）");
        return;
    }
    const today = mlnbCst().day;
    let actId = st.activityId || MLNB_DEFAULT_ACT;

    try {
        const cfg = await mlnbReq(st, "POST", "/account-center/design/config-profile", {
            app: 1,
            type: "catering.personalserviceV2",
            appid: MLNB_APPID
        });
        if (mlnbIsAuthErr(cfg)) {
            mlnbAuthFailNotify(st);
            return;
        }
        if (cfg && cfg.data && typeof cfg.data.value === "string") {
            const found = mlnbExtractActivityId(cfg.data.value);
            if (found) {
                actId = found;
                st.activityId = found;
                mlnbSave(st);
            }
        }
    } catch (e) {
        console.log("[茉莉奶白] 活动配置刷新跳过：" + mlnbErrText(e));
    }

    let sr = await mlnbStatsChecked(st, actId);
    st = sr.st;
    let stats = sr.r;
    if (mlnbIsAuthErr(stats)) {
        mlnbAuthFailNotify(st);
        return;
    }
    if (!mlnbOk(stats)) {
        mlnbNotify("签到异常", "状态查询失败：" + (stats && stats.message ? stats.message : (sr.netErr || "未知错误")));
        return;
    }

    const before = stats.data || {};
    const wasAlready = Number(before.signStatus) === 1;
    let already = wasAlready;
    let signedNow = false;
    let signFailMsg = "";
    let signRewards = [];

    if (!already) {
        await mlnbSleep(500);
        let act = null;
        let actNetErr = "";
        try {
            act = await mlnbReq(st, "POST", "/cmk-center/sign/takePartInSign", {
                activityId: actId,
                storeId: String(st.storeId || MLNB_STORE_ID),
                appid: MLNB_APPID
            });
        } catch (e) {
            actNetErr = mlnbErrText(e);
        }
        if (mlnbIsAuthErr(act)) {
            const fresh = mlnbLoad();
            if (fresh.token && fresh.token !== st.token) {
                st.token = fresh.token;
                try {
                    act = await mlnbReq(st, "POST", "/cmk-center/sign/takePartInSign", {
                        activityId: actId,
                        storeId: String(st.storeId || MLNB_STORE_ID),
                        appid: MLNB_APPID
                    });
                } catch (e) {
                    act = null;
                    actNetErr = mlnbErrText(e);
                }
            }
            if (mlnbIsAuthErr(act)) {
                mlnbAuthFailNotify(st);
                return;
            }
        }
        if (mlnbOk(act)) {
            signedNow = true;
            signRewards = (act.data && Array.isArray(act.data.rewardDetailList)) ? act.data.rewardDetailList : [];
        } else if (act && /已签|已经签|重复/.test(String(act.message || ""))) {
            already = true;
        } else {
            signFailMsg = act ? String(act.message || ("code " + act.code)) : (actNetErr || "请求失败");
        }
        await mlnbSleep(600);
        const afterSr = await mlnbStatsChecked(st, actId);
        if (mlnbOk(afterSr.r)) stats = afterSr.r;
        else if (mlnbIsAuthErr(afterSr.r)) {
            mlnbAuthFailNotify(afterSr.st);
            return;
        }
    }

    const after = (stats && stats.data) ? stats.data : before;
    const signedOk = Number(after.signStatus) === 1 || (Array.isArray(signRewards) && signRewards.length > 0);
    const days = Number(after.signDays || before.signDays || 0);
    const rw0 = Array.isArray(after.rewardList) && after.rewardList.length ? after.rewardList[0] : null;
    const calcType = Number(rw0 && rw0.signCalculateType || 2);
    const calcLabel = calcType === 1 || calcType === 3 ? "连续" : "累计";

    let mobile = st.mobile || "";
    if (!mobile) {
        try {
            const info = await mlnbReq(st, "POST", "/account-center/crm/query-person-info", { appid: MLNB_APPID });
            if (mlnbOk(info) && info.data && info.data.mobilePhone) {
                mobile = mlnbMaskMobile(info.data.mobilePhone);
                st.mobile = mobile;
                mlnbSave(st);
            }
        } catch (e) {}
    }

    let todayIssued = [];
    try {
        const rw = await mlnbReq(st, "POST", "/cmk-center/sign/userReward", {
            activityId: actId,
            pageNo: 1,
            pageSize: 30,
            appid: MLNB_APPID
        });
        if (mlnbOk(rw) && rw.data && Array.isArray(rw.data.list)) {
            const seen = {};
            for (let i = 0; i < rw.data.list.length; i++) {
                const it = rw.data.list[i];
                if (!it || String(it.date || "").slice(0, 10) !== today) continue;
                const nm = mlnbShortName(it);
                if (nm && !seen[nm]) {
                    seen[nm] = true;
                    todayIssued.push(nm);
                }
            }
        }
    } catch (e) {}

    let pointsText = "";
    try {
        const pr = await mlnbReq(st, "GET", "/cmk-center/common/getCrmAvailablePoints?appid=" + MLNB_APPID, null);
        if (pr && pr.data !== null && pr.data !== undefined && typeof pr.data !== "object" && isFinite(Number(pr.data))) {
            pointsText = String(Math.round(Number(pr.data) * 100) / 100);
        }
    } catch (e) {}

    let sub = "";
    if (signedOk && signedNow) sub = "签到成功";
    else if (signedOk) sub = "今日已签到";
    else sub = "签到未完成";
    if (signedOk) sub += " · " + calcLabel + " " + days + " 天";

    const lines = [];
    if (mobile) lines.push("账号：" + mobile);
    if (signFailMsg && !signedOk) lines.push("签到结果：失败（" + signFailMsg.slice(0, 80) + "）");
    else if (signedOk && signedNow) lines.push("签到结果：签到成功");
    else if (signedOk) lines.push("签到结果：今日已签到");

    const signGain = mlnbRewardText(signRewards);
    if (signGain) lines.push("本次获得：" + signGain);
    else if (todayIssued.length) lines.push("今日已领：" + todayIssued.join("、"));

    const milestones = Array.isArray(after.rewardList) ? after.rewardList : [];
    if (milestones.length) {
        const got = milestones.filter(m => Number(m.attain) === 1);
        if (got.length === milestones.length) {
            lines.push("天数奖励：全部 " + milestones.length + " 档已领完");
        } else {
            const gotNums = got.map(m => String(m.signNum) + "天");
            lines.push("天数奖励：已领 " + got.length + "/" + milestones.length + " 档" + (gotNums.length ? "（" + gotNums.join("、") + "）" : ""));
            const nextArr = (Array.isArray(after.nextRewardList) && after.nextRewardList.length) ? after.nextRewardList : milestones.filter(m => Number(m.attain) !== 1);
            const nxt = nextArr[0];
            if (nxt) {
                const nNames = mlnbRewardText(nxt.rewardList) || "阶梯好礼";
                const nd = Number(after.nextSignDays);
                const ndText = isFinite(nd) && nd > 0 ? "（还差 " + nd + " 天）" : "";
                lines.push("下一档奖励：" + nxt.signNum + "天档 " + nNames + ndText);
            }
        }
    }

    const tail = [];
    if (pointsText !== "") tail.push("当前积分 " + pointsText);
    tail.push("CK 状态正常");
    lines.push(tail.join(" · "));

    mlnbNotify(sub, lines.join("\n"));
}

if (typeof $response !== "undefined" && $response) {
    try { mlnbCaptureLogin(); } catch (e) { console.log("[茉莉奶白] 登录捕获异常：" + mlnbErrText(e)); }
    mlnbDone({});
} else if (typeof $request !== "undefined" && $request) {
    try { mlnbCaptureRequest(); } catch (e) { console.log("[茉莉奶白] CK 捕获异常：" + mlnbErrText(e)); }
    mlnbDone({});
} else {
    mlnbRunTask().catch(function (e) {
        mlnbNotify("签到异常", mlnbErrText(e));
    }).then(function () {
        mlnbDone();
    }, function () {
        mlnbDone();
    });
}
