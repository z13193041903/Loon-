// KEMO统一签到汇总 22:00
(function(){
  var names=["星星充电","莱充","T3打车","QQ音乐","美团返返","笔笔省","歪麦","小蚕"];
  var d=new Date();var ds=d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
  var all={};try{all=JSON.parse($persistentStore.read("kemo_signin_results_v1")||"{}");}catch(e){}
  var today=all[ds]||{};
  // 兼容旧队列
  try{var q=JSON.parse($persistentStore.read("kemo_notify_queue")||"[]");}catch(e){var q=[];}
  var okLines=[],badLines=[],okCount=0,total=0;
  names.forEach(function(n){
    var r=today[n]; if(!r)return; total++;
    if(r.ok){okCount++;var line="✅ "+n+"　"+(r.reward||"已签到");if(r.total)line+="　总"+r.total;okLines.push(line);}
    else if(r.expired)badLines.push("⚠️ "+n+"　登录过期，打开一次"+(n==="歪麦"?"APP":"小程序"));
    else badLines.push("❌ "+n+"　"+(r.msg||"没成功"));
  });
  if(!total){$done({});return;}
  var lines=okLines.concat(badLines);
  lines.push("成功 "+okCount+" / 共 "+total);
  $notification.post("📋 今日签到汇总 "+(d.getMonth()+1)+"月"+d.getDate()+"日","",lines.join("\n"));
  $done({});
})();
