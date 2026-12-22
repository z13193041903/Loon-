// KEMO统一签到汇总 22:00（作者KEMO）
(function(){
  var names=["星星充电","莱充","T3打车","QQ音乐","美团返返","笔笔省","歪麦","小蚕"];
  var d=new Date();var ds=d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
  var all={};try{all=JSON.parse($persistentStore.read("kemo_signin_results_v1")||"{}");}catch(e){}
  var today=all[ds]||{};
  var okLines=[],badLines=[],okCount=0,total=0;
  names.forEach(function(n){
    var r=today[n]; if(!r)return; total++;
    if(r.ok){okCount++;var line="✅ "+n+"　已签到";var _m=String(r.reward||"").match(/[\d.]+/);if(_m&&Number(_m[0])>0)line+="　加"+_m[0];okLines.push(line);}
    else if(r.expired)badLines.push("⚠️ "+n+"　登录过期，打开一次"+(n==="歪麦"||n==="小蚕"?"APP":"小程序")+"点一次");
    else badLines.push("❌ "+n+"　"+(String(r.msg||"没成功").slice(0,40)));
  });
  if(!total){$done({});return;}
  var lines=okLines.slice();
  if(badLines.length){if(lines.length)lines.push("");lines=lines.concat(badLines);}
  lines.push("");
  lines.push("成功 "+okCount+" / 共 "+total);
  $notification.post("📋 今日签到汇总 "+(d.getMonth()+1)+"月"+d.getDate()+"日","",lines.join("\n"));
  $done({});
})();
