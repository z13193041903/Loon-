// KEMO查签到历史（作者KEMO）手动运行显示最近7天
(function(){
  var hist=[];try{hist=JSON.parse($persistentStore.read("kemo_signin_history_v1")||"[]");}catch(e){}
  if(!hist.length){$notification.post("📋 查签到历史","","还没有记录，今晚22:00汇总后就能查");$done({});return;}
  var parts=hist.map(function(h){return h.title+"\n"+h.body;});
  $notification.post("📋 最近"+hist.length+"天签到汇总","",parts.join("\n\n——————\n\n"));
  $done({});
})();
