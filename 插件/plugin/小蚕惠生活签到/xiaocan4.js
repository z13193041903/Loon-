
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

// 小蚕惠生活每天9:30抢通用大牌券（KEMO）
// 只看 gw.xiaocantech.com 的领取类请求，原样放行不改任何东西，登录状态只存手机本地。
// 用法：打开小蚕APP会员专区点一次领取抓取，之后每天9:29启动、9:30准时抢，每2秒一次最多30次，抢到即停。
// 抢券结果弹窗一次，22:00再汇总。注意：保底大牌券没领完时，9:30的券可能领不了。
(function () {
  var CAP_KEY = "kemo_xiaocan_cap_v1";
  var RES_KEY = "kemo_xiaocan_result_v1";
  var arg = (typeof $argument !== "undefined" && $argument) ? String($argument) : "";
  function today(){var d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  function readJSON(k,def){try{var v=$persistentStore.read(k);return v?JSON.parse(v):def;}catch(e){return def;}}
  function authFP(h){var out=[];Object.keys(h||{}).forEach(function(k){if(/cookie|authorization|token|session|auth/i.test(k))out.push(k.toLowerCase()+"="+h[k]);});return out.sort().join("&");}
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
      if(url.indexOf("https://gw.xiaocantech.com/")===0&&isClaimLike(url+" "+body)&&!isExcluded(url)){
        var method=($request.method||"GET").toUpperCase();
        var rec={url:url,method:method,headers:$request.headers||{},body:body,time:new Date().toISOString()};
        var all=readJSON(CAP_KEY,[]);var id=method+" "+url.split("?")[0]+" "+body.slice(0,120);var old=null;
        all.forEach(function(r){if((r.method+" "+(r.url||"").split("?")[0]+" "+(r.body||"").slice(0,120))===id)old=r;});
        var changed=all.length===0||(!old&&false)||(old&&authFP(rec.headers)!==""&&authFP(old.headers)!==authFP(rec.headers));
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
      var allText=msg+" "+text.slice(0,500);
      if(/领取成功|抢券成功|已领取|已领过|重复领取|今日已领|success/i.test(allText)&&!/失败|fail/i.test(msg))finish(true,(msg||"领取成功")+" "+text.slice(0,800));
      else if(status===401||status===403||/未登录|登录过期|token.*(invalid|expire)/i.test(allText))finish(false,"登录过期"+(msg?"："+msg:""));
      else if(/已抢光|抢完了|已领完|名额已满|库存不足|sold.?out/i.test(allText))finish(false,msg||"已抢光");
      else if(attempts<30)setTimeout(attempt,2000);
      else finish(false,(msg||("HTTP "+status)).slice(0,80));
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
