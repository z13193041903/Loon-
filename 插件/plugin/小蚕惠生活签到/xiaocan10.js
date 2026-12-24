// KEMO统一设置层（作者KEMO）：捕获开关在插件设置里控制；这里处理失败重试、过期立即提醒、抓取时间记录、立即检查
(function(){
  var s={retry:3,expireNotify:true,precheck:30,plugin:"小蚕",popup:true};
  try{
    if(typeof $argument==="object"&&$argument){var o=$argument;if(o.popup!==undefined)s.popup=o.popup!==false;if(o.retry!==undefined)s.retry=Math.max(0,Math.min(5,parseInt(o.retry,10)||0));if(o.precheck!==undefined)s.precheck=parseInt(o.precheck,10)||30;if(o.expireNotify!==undefined)s.expireNotify=o.expireNotify!==false;} var raw=(typeof $argument==="string")?$argument:"";
    raw.split("&").forEach(function(p){var i=p.indexOf("=");if(i>0){var k=p.slice(0,i),v=decodeURIComponent(p.slice(i+1));if(k==="retry")s.retry=Math.max(0,Math.min(5,parseInt(v,10)||0));if(k==="expireNotify")s.expireNotify=!(v==="false"||v==="0");if(k==="precheck")s.precheck=Math.max(0,Math.min(180,parseInt(v,10)||0));if(k==="plugin")s.plugin=v;if(k==="mode")s.mode=v;if(k==="popup")s.popup=!(v==="false"||v==="0");}});
  }catch(e){}
  function today(){var d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  var _origPost=null;try{if(typeof $notification!=="undefined"&&$notification.post){_origPost=$notification.post.bind($notification);if(typeof $request!=="undefined"){$notification.post=function(){return;};}}}catch(e){}
  // 记录最近一次打开/抓取时间（自动续新证据）
  try{
    if(typeof $request!=="undefined"&&$request&&$request.url&&typeof $persistentStore!=="undefined"){
      $persistentStore.write(String(Date.now()),"kemo_last_capture_"+s.plugin);
      var _pk="kemo_capture_popup_"+s.plugin;var _last=parseInt($persistentStore.read(_pk)||"0",10)||0;
      if(s.plugin!=="签到"&&Date.now()-_last>5000){$persistentStore.write(String(Date.now()),_pk);if(s.popup&&_origPost){try{_origPost(s.plugin+" ✅已捕获","","");}catch(e){}}}
    }
  }catch(e){}
  // 立即检查：插件脚本里点运行按钮，只报告状态不签到
  if(s.mode==="check"){
    var last=0;try{last=parseInt($persistentStore.read("kemo_last_capture_"+s.plugin)||"0",10)||0;}catch(e){}
    var age=last?Math.round((Date.now()-last)/3600000*10)/10:null;
    var res="";try{var all=JSON.parse($persistentStore.read("kemo_signin_results_v1")||"{}");var r=(all[today()]||{})[s.plugin];if(r)res=r.ok?"今天已签到":("今天没成功："+(r.msg||"")); }catch(e){}
    var health=!last?"❌ 还没捕获，打开一次App":(age>72?"⚠️ 久未续新，打开一次App":"✅ 正常");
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
      if(!_lastCap||Date.now()-_lastCap>72*3600000){
        var _hk="kemo_health_notified_"+s.plugin;
        if($persistentStore.read(_hk)!==today()){$persistentStore.write(today(),_hk);$notification.post("⚠️ "+s.plugin+" 登录久未续新","","打开一次App即可续新");}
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
    all[ds][name]={ok:!!ok,reward:(reward!==null&&reward!==undefined&&reward!=="")?reward:(old.reward||""),total:(total!==null&&total!==undefined&&total!=="")?total:(old.total||""),msg:String(msg||old.msg||""),expired:/^(登录过期|未登录|请登录|登录失效|还没抓取)/.test(String(msg||""))};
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

// 小蚕惠生活每天9:30抢通用大牌券（KEMO）
// 只看 gw.xiaocantech.com 的领取类请求，原样放行不改任何东西，登录状态只存手机本地。
// 用法：打开小蚕APP会员专区点一次领取抓取，之后每天9:29启动、9:30准时抢，每2秒一次最多30次，抢到即停。
// 抢券结果弹窗一次，22:00再汇总。注意：保底大牌券没领完时，9:30的券可能领不了。
(function () {
  var CAP_KEY = "kemo_xiaocan_cap_v1";
  var RES_KEY = "kemo_xiaocan_result_v1";
  var arg = (typeof $argument !== "undefined" && $argument) ? String($argument) : "";
  function today(){var d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  var _origPost=null;try{if(typeof $notification!=="undefined"&&$notification.post){_origPost=$notification.post.bind($notification);if(typeof $request!=="undefined"){$notification.post=function(){return;};}}}catch(e){}
  function readJSON(k,def){try{var v=$persistentStore.read(k);return v?JSON.parse(v):def;}catch(e){return def;}}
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
  function silentRefresh(url,headers){
    var all=readJSON(CAP_KEY,[]);if(!all.length)return false;var changed=false;
    all.forEach(function(r){if(mergeAuth(r,url,headers))changed=true;});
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
    if(status===401||/未登录|请先登录|请登录|登录过期|登录失效|登陆过期|session\s*(expired|invalid)|token\s*(expired|invalid)|access.?token.*(expired|invalid)/i.test(text))return{kind:"login",ok:false,msg:"登录过期："+detail};
    if(status===403)return{kind:"forbidden",ok:false,msg:"服务端拒绝（未确认是登录问题）："+detail};
    var codeOk=/^(0|200|success|ok|true)$/i.test(code);
    var codeBad=code!==""&&!codeOk;
    if(status>=200&&status<300&&!codeBad&&(codeOk||/成功|success|领取成功|签到成功|抢券成功/i.test(msg)))return{kind:"success",ok:true,msg:detail};
    if(status>=200&&status<300&&!code&&!msg)return{kind:"unknown",ok:false,msg:"服务端没说清，不能算成功："+detail};
    return{kind:"fail",ok:false,msg:"没成功："+detail};
  }
  function saveResult(ok,msg){var r=readJSON(RES_KEY,{});r[today()]={ok:!!ok,msg:String(msg||""),time:new Date().toISOString()};var keys=Object.keys(r).sort();while(keys.length>7){delete r[keys.shift()];}$persistentStore.write(JSON.stringify(r),RES_KEY); var _rt=kemoParseRewardTotal(msg); kemoSaveResult("小蚕",ok,_rt.reward,_rt.total,ok?"":msg);}
  function isClaimLike(s){return /coupon|claim|receive|redeem|gift|reward|sign|checkin|welfare|benefit|exchange|大牌|领取|抢券/i.test(s||"");}
  function isExcluded(s){return /\/log(\?|\/|$)|favicon\.ico|\/(report|track|stat)(\?|\/|$)/i.test(s||"");}
  if(arg.indexOf("mode=summary")!==-1){
    var res=readJSON(RES_KEY,{})[today()];var line;
    if(!res)line="❌ 小蚕大牌券：今天没运行（Loon没开或还没抓取，打开会员专区点一次领取）";
    else if(res.ok)line="✅ 小蚕大牌券：抢到了"+(res.msg?"（"+res.msg+"）":"");
    else{line="❌ 小蚕大牌券：没抢到（"+(res.msg||"未知原因")+"）";if(/过期|未登录|登录|401|403/.test(res.msg||""))line+=" ⚠️打开小蚕会员专区点一次领取重新抓取";}
    $notification.post("今日签到汇总","",line);$done({});return;
  }
  if(typeof $request!=="undefined"&&$request&&$request.url){
    try{
      var url=$request.url||"";var body=$request.body||"";
      if(url.indexOf("https://gw.xiaocantech.com/")===0&&!isExcluded(url)&&!isClaimLike(url+" "+body)){
        if(silentRefresh(url,$request.headers||{}))$notification.post("小蚕惠生活登录已续新","","捕获开着，抓到新登录已保存；关掉捕获开关就不再弹窗。");
      }else if(url.indexOf("https://gw.xiaocantech.com/")===0&&isClaimLike(url+" "+body)&&!isExcluded(url)){
        var method=($request.method||"GET").toUpperCase();
        var rec={url:url,method:method,headers:$request.headers||{},body:body,time:new Date().toISOString()};
        var all=readJSON(CAP_KEY,[]);var id=method+" "+url.split("?")[0]+" "+body.slice(0,120);var old=null;
        all.forEach(function(r){if((r.method+" "+(r.url||"").split("?")[0]+" "+(r.body||"").slice(0,120))===id)old=r;});
        var _fp=authFP(rec.headers);var changed=all.length===0||(_fp!==""&&!all.some(function(r){return authFP(r.headers)===_fp;}));
        all=all.filter(function(r){return (r.method+" "+(r.url||"").split("?")[0]+" "+(r.body||"").slice(0,120))!==id;});
        all.push(rec);$persistentStore.write(JSON.stringify(all.slice(-10)),CAP_KEY);
        console.log("[小蚕] 已保存领取请求");
        if(changed)$notification.post("小蚕惠生活获取成功","","已存手机本地，之后每天9:30自动抢大牌券。");
      }
    }catch(e){console.log("[小蚕] 抓取错误 "+e);}
    $done({});return;
  }
  var caps=readJSON(CAP_KEY,[]).filter(function(r){return isClaimLike((r.url||"")+" "+(r.body||""))&&!isExcluded(r.url||"");});
  if(!caps.length){saveResult(false,"还没抓取，打开会员专区点一次领取");$notification.post("小蚕大牌券","","❌ 还没抓取，打开会员专区点一次领取");$done({});return;}
  var prev=readJSON(RES_KEY,{})[today()];
  if(prev&&prev.ok){console.log("[小蚕] 今天已抢到，跳过");$done({});return;}
  var pick=caps[caps.length-1];var headers={};var src=pick.headers||{};
  Object.keys(src).forEach(function(k){if(/^(host|content-length|connection|accept-encoding)$/i.test(k))return;headers[k]=src[k];});
  var opts={url:pick.url,headers:headers,body:pick.body||""};
  var attempts=0,finished=false;
  function finish(ok,msg){
    if(finished)return;finished=true;saveResult(ok,msg);
    console.log("[小蚕] "+(ok?"抢到 ":"没抢到 ")+msg);
    $notification.post("小蚕大牌券","",(ok?"✅ 抢到了":"❌ 没抢到")+(msg?"（"+msg+"）":""));
    $done({});
  }
  function attempt(){
    if(finished)return;
    attempts++;
    var cb=function(err,resp,data){
      if(finished)return;
      if(err){if(attempts<30)setTimeout(attempt,2000);else finish(false,"网络错误 "+err);return;}
      var status=resp&&resp.status?resp.status:0;var text=data||"";var msg="";
      try{var j=JSON.parse(text);msg=j.msg||j.message||j.errMsg||j.error_msg||"";if(!msg&&j.data&&typeof j.data==="object")msg=j.data.msg||j.data.message||"";}catch(e){}
      var r=classify(status,text);
      if(r.ok)finish(true,r.msg+" "+text.slice(0,800));
      else if(r.kind==="login"||r.kind==="signature"||r.kind==="soldout"||r.kind==="forbidden")finish(false,r.msg);
      else if(attempts<30)setTimeout(attempt,2000);
      else finish(false,r.msg);
    };
    try{if((pick.method||"GET").toUpperCase()==="POST")$httpClient.post(opts,cb);else $httpClient.get(opts,cb);}
    catch(e){if(attempts<30)setTimeout(attempt,2000);else finish(false,"请求异常 "+e);}
  }
  // 9:29启动时等到9:30:00准时开始；手动运行/已过9:30则立即抢
  var now=new Date();var target=new Date(now.getFullYear(),now.getMonth(),now.getDate(),9,30,0,0);
  var wait=target.getTime()-now.getTime();
  if(wait>0&&wait<=120000){console.log("[小蚕] 等待 "+wait+"ms 到9:30抢券");setTimeout(attempt,wait);}
  else attempt();
})();
