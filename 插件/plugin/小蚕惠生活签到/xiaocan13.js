//     作者：KEMO
(function(){
  var s={retry:3,expireNotify:true,precheck:30,plugin:"小蚕",popup:true};
  try{
    if(typeof $argument==="object"&&$argument){var o=Array.isArray($argument)?(typeof $argument[0]==="object"&&$argument[0]?$argument[0]:{popup:$argument[0],retry:$argument[1],precheck:$argument[2],expireNotify:$argument[3]}):$argument;if(o.popup!==undefined)s.popup=!(o.popup===false||o.popup==="false"||o.popup===0||o.popup==="0");if(o.retry!==undefined)s.retry=Math.max(0,Math.min(5,parseInt(o.retry,10)||0));if(o.precheck!==undefined)s.precheck=parseInt(o.precheck,10)||30;if(o.expireNotify!==undefined)s.expireNotify=!(o.expireNotify===false||o.expireNotify==="false"||o.expireNotify===0||o.expireNotify==="0");} var raw=(typeof $argument==="string")?$argument:"";
    raw.split("&").forEach(function(p){var i=p.indexOf("=");if(i>0){var k=p.slice(0,i),v=decodeURIComponent(p.slice(i+1));if(k==="retry")s.retry=Math.max(0,Math.min(5,parseInt(v,10)||0));if(k==="expireNotify")s.expireNotify=!(v==="false"||v==="0");if(k==="precheck")s.precheck=Math.max(0,Math.min(180,parseInt(v,10)||0));if(k==="plugin")s.plugin=v;if(k==="mode")s.mode=v;if(k==="popup")s.popup=!(v==="false"||v==="0");}});
  }catch(e){}
  function today(){var d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  // 作者：KEMO
  // 记录最近一次打开/抓取时间（自动续新证据）
  try{
    if(typeof $request!=="undefined"&&$request&&$request.url&&typeof $persistentStore!=="undefined"){
      /* last_capture only on mini capture below */
      // 作者：KEMO
      // 捕获不在这里弹窗；只由下面主逻辑弹窗，开关开着每次捕获都弹，关着绝不弹
    }
  }catch(e){}
  // 立即检查：插件脚本里点运行按钮，只报告状态不签到
  if(s.mode==="check"){
    var last=0;try{last=parseInt($persistentStore.read("kemo_last_capture_"+s.plugin)||"0",10)||0;}catch(e){}
    var age=last?Math.round((Date.now()-last)/3600000*10)/10:null;
    var res="";try{var all=JSON.parse($persistentStore.read("kemo_signin_results_v1")||"{}");var r=(all[today()]||{})[s.plugin];if(r)res=r.ok?"今天已签到":("今天没成功："+(r.msg||"")); }catch(e){}
    var health=!last?"❌ 还没捕获，打开一次小程序":(age>168?"⚠️ 7天没打开，不影响签到，顺手打开一次小程序更稳":"✅ 正常");
    var caps={};try{caps=JSON.parse($persistentStore.read("kemo_xiaocan_cap_v2")||"{}");}catch(e){}
    function capLine(label,key){var c=caps[key];if(!c)return label+"：❌还没抓到真接口";var t=c.time?new Date(c.time):null;var when=t&&!isNaN(t)?((t.getMonth()+1)+"月"+t.getDate()+"日 "+(t.getHours()<10?"0":"")+t.getHours()+":"+(t.getMinutes()<10?"0":"")+t.getMinutes()):"时间未知";return label+"："+(c.query?"⚠️只有查询接口（不算捕获）":"✅已捕获真接口")+"，"+when;}
    var seen=[];try{seen=JSON.parse($persistentStore.read("kemo_xiaocan_seen_v1")||"[]");}catch(e){}
    var seenTxt=seen.slice(0,5).map(function(x){return x.m+" "+x.h+x.p+" ["+x.c+(x.q?"/查询":"")+"]";}).join("\n");
    var body=(last?("最近打开/捕获："+age+"小时前"):"最近打开/捕获：无")+"\n"+capLine("签到","sign")+"\n"+capLine("大牌券","coupon")+"\n"+capLine("元宝","yuanbao")+"\n健康："+health+(res?"\n"+res:"")+(seenTxt?"\n最近见到的接口：\n"+seenTxt:"\n最近见到的接口：无（真接口没进捕获）")+"\n弹窗开关关着时抓到不弹，看这里确认；想看弹窗请打开弹窗提醒再点一次签到/领取。";
    try{$notification.post(s.plugin+" 登录检查","",body);}catch(e){}
    // 阻止后面的签到逻辑重复运行
    try{globalThis.__kemoCheckDone=true;}catch(e){}
    if(typeof $done!=="undefined")$done({});
    return;
  }
  // 健康检查：签到前自动测最近捕获，久未续新当天提醒一次（不拦签到，签到本身也会测登录，过期另有立即提醒）
  try{
    if(typeof $request==="undefined"&&s.mode!=="check"&&s.expireNotify&&typeof $persistentStore!=="undefined"){
      var _lastCap=parseInt($persistentStore.read("kemo_last_capture_"+s.plugin)||"0",10)||0;
      if(!_lastCap||Date.now()-_lastCap>168*3600000){
        var _hk="kemo_health_notified_"+s.plugin;
        if($persistentStore.read(_hk)!==today()){$persistentStore.write(today(),_hk);$notification.post("⚠️ "+s.plugin+" 7天没打开","","不影响签到，顺手打开一次小程序更稳");}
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
              if((err||status>=500)&&tries<s.retry&&!/api\.resend\.com/.test(String((opts&&opts.url)||""))){tries++;setTimeout(attempt,2000);return;}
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
    all[ds][name]={ok:!!ok,reward:(reward!==null&&reward!==undefined&&reward!=="")?reward:(old.reward||""),total:(total!==null&&total!==undefined&&total!=="")?total:(old.total||""),msg:String(msg||old.msg||""),expired:!ok&&/(登录过期|未登录|请登录|登录失效)/.test(String(msg||""))};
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

// 作者：KEMO
// 捕获：打开小蚕小程序，进SVIP会员页点大牌券领取/点签到、进元宝乐园点可领元宝，分别弹窗✅已捕获。
// 只读保存请求原样放行；登录状态只存手机本地。若接口带动态签名重放会报签名失效，需重新打开小程序捕获。
(function(){
  try{if(globalThis.__kemoCheckDone)return;}catch(e){}
  var CAP_KEY="kemo_xiaocan_cap_v2", DAY_KEY="kemo_xiaocan_day_v2";
  var mailArg={};try{if(typeof $argument==="object"&&$argument){["email","resendKey","mailFrom"].forEach(function(k){if($argument[k])mailArg[k]=String($argument[k]).trim();});}else{String(typeof $argument!=="undefined"?$argument:"").split("&").forEach(function(kv){var i=kv.indexOf("=");if(i>0){var k=kv.slice(0,i);if(k==="email"||k==="resendKey"||k==="mailFrom"){try{mailArg[k]=decodeURIComponent(kv.slice(i+1)).trim();}catch(e){mailArg[k]=kv.slice(i+1).trim();}}}});}}catch(e){}
  function today(){var d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  function readJSON(k,def){try{var v=$persistentStore.read(k);return v?JSON.parse(v):def;}catch(e){return def;}}
  function writeJSON(k,v){try{$persistentStore.write(JSON.stringify(v),k);}catch(e){}}
  function isExcluded(s){return /sensorsdata|analytics|\/sa(\?|$)|\/log(\?|\/|$)|favicon\.ico|\/(report|track|stat|collect)(\?|\/|$)/i.test(s||"");}
  function category(url,body){
    var u=String(url||"").toLowerCase(), b=String(body||"");
    if(/yuanbao|ingot|goldbean|元宝/.test(u))return "yuanbao";
    if(/sign|checkin|check-in|attendance|签到/.test(u))return "sign";
    if(/dapai|coupon|bigbrand|svip|大牌|畅享/.test(u))return "coupon";
    if(/元宝/.test(b))return "yuanbao";
    if(/大牌|畅享/.test(b))return "coupon";
    if(/签到/.test(b))return "sign";
    if(/claim|receive|reward|welfare|benefit|task/.test(u))return "other";
    return "";
  }
  var LABEL={coupon:"大牌券",sign:"签到",yuanbao:"元宝",other:"福利"};
  function serverInfo(body){var msg="",code="";try{var j=JSON.parse(body);function pick(o){if(!o||typeof o!=="object")return;if(!msg)msg=o.msg||o.message||o.errMsg||o.error_msg||o.retmsg||o.err_msg||o.desc||"";if(code===""&&o.code!==undefined)code=o.code;if(code===""&&o.errCode!==undefined)code=o.errCode;if(code===""&&o.retcode!==undefined)code=o.retcode;}pick(j);pick(j.data);pick(j.result);}catch(e){}return{msg:String(msg||"").replace(/\s+/g," ").slice(0,100),code:String(code)};}
  function classify(status,body){
    var info=serverInfo(body),msg=info.msg,code=info.code;
    var text=msg+" "+String(body||"").slice(0,1200);
    var detail=(msg||"服务端没给原因")+(code?"（code="+code+"）":"")+"（HTTP "+status+"）";
    if(/未开始|还没开始|活动未|请在.*(9:30|09:30)|not.?start/i.test(text))return{kind:"notstart",ok:false,msg:"还没到时间："+detail};
    if(/已签到|今日已签|已经签到|已领取|今日已领|已经领取|已领过|重复领取|重复签到|already/i.test(text))return{kind:"already",ok:true,msg:"今日已完成："+detail};
    if(/已抢光|抢完了|已领完|名额已满|库存不足|活动结束|已结束|sold.?out/i.test(text))return{kind:"soldout",ok:false,msg:"没抢到/已结束："+detail};
    if(/保底/.test(text)&&/未领|先领|领完/.test(text))return{kind:"needbase",ok:false,msg:"保底大牌券须先领完才能抢："+detail};
    if(/签名|sign(ature)?\s*(invalid|error|fail)|timestamp|时间戳|nonce|请求参数.*(失效|过期|错误)|参数.*(失效|过期)|request.*expired/i.test(text))return{kind:"signature",ok:false,msg:"签名/一次性参数失效（不是登录问题，重新打开小程序捕获）："+detail};
    if(status===401||/未登录|请先登录|请登录|登录过期|登录失效|session\s*(expired|invalid)|token\s*(expired|invalid)/i.test(text))return{kind:"login",ok:false,msg:"登录过期："+detail};
    if(status===403)return{kind:"forbidden",ok:false,msg:"服务端拒绝（未确认是登录问题）："+detail};
    if(/未完成|未达成|暂无可领|没有可领|不可领取|条件不足|not.?eligible/i.test(text))return{kind:"none",ok:false,msg:"暂无可领："+detail};
    var codeOk=/^(0|200|success|ok|true)$/i.test(code),codeBad=code!==""&&!codeOk;
    var amtM=String(body||"").match(/"(?:amount|rewardAmount|prizeAmount|yuanbao|ingot|points?|integral|coin|couponAmount)"\s*:\s*"?([\d.]+)/i);
    var hasReward=!!(amtM&&Number(amtM[1])>0)||/签到成功|领取成功|抢券成功|已到账|到账成功/.test(msg);
    if(status>=200&&status<300&&!codeBad&&hasReward)return{kind:"success",ok:true,msg:detail+(amtM&&Number(amtM[1])>0?" +"+amtM[1]:"")};
    if(status>=200&&status<300&&!codeBad&&codeOk)return{kind:"noevidence",ok:false,msg:"接口只回code=0、没看到到账证据，不能算成功："+detail};
    if(status>=200&&status<300&&!code&&!msg)return{kind:"unknown",ok:false,msg:"服务端没说清，不能算成功："+detail};
    return{kind:"fail",ok:false,msg:"没成功："+detail};
  }
  function dayState(){var all=readJSON(DAY_KEY,{});if(!all[today()])all[today()]={};var ks=Object.keys(all).sort();while(ks.length>7)delete all[ks.shift()];return all;}
  function saveDay(cat,ok,msg){var all=dayState();all[today()][cat]={ok:!!ok,strict:true,msg:String(msg||""),time:new Date().toISOString()};writeJSON(DAY_KEY,all);syncSummary(all[today()]);}
  function syncSummary(d){
    var parts=[],allOk=true,any=false;
    ["coupon","sign","yuanbao"].forEach(function(c){
      var r=d[c];any=true;
      if(!r){allOk=false;parts.push("❌ "+LABEL[c]+":今天没运行/还没抓到接口");return;}
      if(c==="yuanbao"&&/暂无可领/.test(r.msg||"")){allOk=false;parts.push("⚪ 元宝:暂无可领(不算成功)");return;}
      if(r.ok)parts.push("✅ "+LABEL[c]+":"+(c==="coupon"?"抢到了":c==="sign"?"已签到":"已领取"));
      else{allOk=false;parts.push("❌ "+LABEL[c]+":"+(r.msg||"没成功").slice(0,40));}
    });
    if(any)kemoSaveResult("小蚕",allOk,parts.join("；"),"",allOk?"":parts.join("；"));
  }

  function sendCouponMail(doneCb){
    var cfg={};
    try{var saved=readJSON("kemo_mail_settings_v1",{});["email","resendKey","mailFrom"].forEach(function(k){if(saved[k])cfg[k]=String(saved[k]).trim();});}catch(e){}
    ["email","resendKey","mailFrom"].forEach(function(k){if(mailArg[k])cfg[k]=mailArg[k];});
    if(mailArg.email&&mailArg.resendKey){try{writeJSON("kemo_mail_settings_v1",cfg);}catch(e){}}
    var t=new Date(),pad=function(n){return (n<10?"0":"")+n;};
    var when=t.getFullYear()+"年"+(t.getMonth()+1)+"月"+t.getDate()+"日 "+pad(t.getHours())+":"+pad(t.getMinutes())+":"+pad(t.getSeconds());
    if(!cfg.email||!cfg.resendKey){
      try{$notification.post("⚠️小C大牌抢到了，但邮件没发出去","","还没填邮箱设置：在签到汇总插件设置里填收件邮箱和Resend密钥（今晚22:00汇总跑一次会自动同步），或在本插件设置里填同样的");}catch(e){}
      doneCb(false);return;
    }
    var subject="🎉小蚕大牌券抢到了，快去使用";
    var text="🎉 小蚕大牌券抢到了！\n\n抢到时间："+when+"\n有效期：领取后3天内有效，过期作废\n提醒：每天限领1张，今天这张记得用，别浪费\n\n打开小蚕小程序，进SVIP会员页就能看到这张通用大牌券，点餐时使用。";
    try{
      $httpClient.post({url:"https://api.resend.com/emails",headers:{"Authorization":"Bearer "+cfg.resendKey,"Content-Type":"application/json"},body:JSON.stringify({from:cfg.mailFrom||"onboarding@resend.dev",to:[cfg.email],subject:subject,text:text})},function(err,resp,data){
        var st=resp&&resp.status?resp.status:0;
        if(!err&&st>=200&&st<300){console.log("[小蚕] 大牌券邮件已发送");doneCb(true);return;}
        var reason=err?String(err):("HTTP "+st+" "+String(data||"").slice(0,120));
        try{$notification.post("⚠️小C大牌抢到了，但邮件没发出去","","原因："+reason);}catch(e){}
        doneCb(false);
      });
    }catch(e){
      try{$notification.post("⚠️小C大牌抢到了，但邮件没发出去","","原因："+e);}catch(e2){}
      doneCb(false);
    }
  }
  // ---- 捕获 ----
  if(typeof $request!=="undefined"&&$request&&$request.url){
    try{
      var url=$request.url||"",body=$request.body||"";
      if(/^https:\/\/[a-z0-9.-]*(xiaocantech\.com|xiaocanapp\.com|xiaocan\.com)\//.test(url)&&!isExcluded(url)){
        var hdrs=$request.headers||{},ua="";
        Object.keys(hdrs).forEach(function(k){if(/^user-agent$/i.test(k))ua=String(hdrs[k]||"");});
        var isApp=/okhttp|CFNetwork|Darwin|xiao-?can.*app/i.test(ua)&&!/MicroMessenger/i.test(ua);
        var isMini=!isApp;
        var cat=category(url,body)||"other";
        // 作者：KEMO
        if(isMini){
          var caps=readJSON(CAP_KEY,{});
          var _method=($request.method||"GET").toUpperCase();
          var _isAction=/sign|checkin|check-in|attendance|claim|receive|redeem|coupon|dapai|yuanbao|ingot|签到|大牌|元宝|领取/i.test(url+" "+body);
          var isQuery=!_isAction&&_method!=="POST"&&/query|list|info|detail|\/get(\/|\?|$)/i.test(url);
          var oldCap=caps[cat];
          if(!(isQuery&&oldCap&&!oldCap.query))caps[cat]={url:url,method:($request.method||"GET").toUpperCase(),headers:hdrs,body:body,time:new Date().toISOString(),query:!!isQuery};
          writeJSON(CAP_KEY,caps);try{$persistentStore.write(String(Date.now()),"kemo_last_capture_小蚕");}catch(e){}
          try{var _seen=readJSON("kemo_xiaocan_seen_v1",[]);var _m=url.match(/^https:\/\/([^\/\?]+)([^\?]*)/);_seen.unshift({t:new Date().toISOString(),h:_m?_m[1]:"",p:_m?_m[2]:"",m:_method,c:cat,q:!!isQuery});writeJSON("kemo_xiaocan_seen_v1",_seen.slice(0,20));}catch(e){}
          console.log("[小蚕] 已捕获 "+cat);
          var popupOn=true;
          try{
            var a=(typeof $argument!=="undefined")?$argument:null;
            if(Array.isArray(a)){var _v=a[0];a=(typeof _v==="object"&&_v)?_v:{popup:_v};}
            if(a&&typeof a==="object"&&a.popup!==undefined)popupOn=!(a.popup===false||a.popup==="false"||a.popup===0||a.popup==="0");
            else if(typeof a==="string"){var m=a.match(/(?:^|&)popup=([^&]*)/);if(m)popupOn=!(decodeURIComponent(m[1])==="false"||decodeURIComponent(m[1])==="0");else if(/^\[\s*(false|"false"|0)\b/.test(a))popupOn=false;}
          }catch(e){}
          if(popupOn&&cat&&!isQuery&&(_method==="POST"||cat!=="other")){
            try{$notification.post("小蚕"+LABEL[cat]+" ✅已捕获","","");}catch(e){}
          }
        }
      }
    }catch(e){console.log("[小蚕] 捕获错误 "+e);}
    $done({});return;
  }
  // ---- 定时执行，按时间分工 ----
  var now=new Date(),mins=now.getHours()*60+now.getMinutes();
  var caps=readJSON(CAP_KEY,{});
  var queue=[];
  if(mins>=560&&mins<585){queue=["sign","coupon"];}        // 09:20-09:44 抢券场（9:29启动）
  else if(mins<560){queue=["sign","yuanbao"];}              // 早上签到+元宝
  else{queue=["yuanbao","sign"];}                           // 白天多次查元宝，签到补漏
  var day=dayState()[today()];
  queue=queue.filter(function(c){
    if(day[c]&&day[c].ok&&day[c].strict)return false;
    if(c==="yuanbao"&&day[c]&&/已领取/.test(day[c].msg||""))return false;
    return true;
  });
  if(!queue.length){console.log("[小蚕] 本时段无待办");$done({});return;}
  function replay(cat,cb){
    var pick=caps[cat];
    if(!pick){cb(false,"还没抓到"+LABEL[cat]+"接口，打开小蚕小程序进会员页点一次"+LABEL[cat],"nocapture");return;}
    var headers={},src=pick.headers||{};
    Object.keys(src).forEach(function(k){if(/^(host|content-length|connection|accept-encoding)$/i.test(k))return;headers[k]=src[k];});
    var opts={url:pick.url,headers:headers,body:pick.body||""};
    var deadline=Date.now()+(cat==="coupon"?150000:30000);
    var attempts=0;
    function attempt(){
      attempts++;
      var done=function(err,resp,data){
        if(err){if(Date.now()<deadline)setTimeout(attempt,1500);else cb(false,"网络错误 "+err,"network");return;}
        var r=classify(resp&&resp.status?resp.status:0,data||"");
        if(r.ok){cb(true,r.msg,r.kind);return;}
        if(cat==="coupon"&&(r.kind==="notstart"||r.kind==="fail"||r.kind==="unknown")&&Date.now()<deadline){setTimeout(attempt,1200);return;}
        if(cat!=="coupon"&&(r.kind==="fail")&&attempts<3){setTimeout(attempt,2000);return;}
        cb(false,r.msg,r.kind);
      };
      try{if((pick.method||"GET")==="POST")$httpClient.post(opts,done);else $httpClient.get(opts,done);}
      catch(e){if(Date.now()<deadline)setTimeout(attempt,1500);else cb(false,"请求异常 "+e,"network");}
    }
    if(cat==="coupon"){
      var target=new Date(now.getFullYear(),now.getMonth(),now.getDate(),9,29,30,0);
      var wait=target.getTime()-Date.now();
      if(wait>0&&wait<=180000){console.log("[小蚕] 提前准备，"+wait+"ms后开始连抢");setTimeout(attempt,wait);return;}
    }
    attempt();
  }
  var idx=0,results=[];
  function next(){
    if(idx>=queue.length){
      var line=results.join("；");
      try{$notification.post("小蚕","",""+line);}catch(e){}
      $done({});return;
    }
    var cat=queue[idx++];
    replay(cat,function(ok,msg,kind){
      if(cat==="yuanbao"&&/暂无可领/.test(msg)){saveDay(cat,false,msg);results.push("元宝暂无可领");next();return;}
      saveDay(cat,ok,msg);
      results.push((ok?"✅":"❌")+LABEL[cat]+(ok?"":":"+msg.slice(0,40)));
      if(cat==="coupon"&&ok&&kind==="success"){
        try{$notification.post("🎉小C大牌抢到了","","领取后3天有效，记得使用");}catch(e){}
        sendCouponMail(function(){next();});
        return;
      }
      next();
    });
  }
  next();
})();
