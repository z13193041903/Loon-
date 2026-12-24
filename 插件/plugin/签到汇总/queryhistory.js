// KEMO查签到历史（作者KEMO）手动运行在Loon里显示最近5天，最新在上
(function(){
  var hist=[];try{hist=JSON.parse($persistentStore.read("kemo_signin_history_v1")||"[]");}catch(e){}
  hist=hist.slice(0,5);
  if(!hist.length){console.log("还没有记录，今晚22:00汇总后就能查");$done({title:"📋 查签到历史",content:"还没有记录，今晚22:00汇总后就能查"});return;}
  var parts=hist.map(function(h){return h.title+"\n"+h.body;});
  var text=parts.join("\n\n——————\n\n");
  console.log(text);
  $done({title:"📋 最近"+hist.length+"天签到汇总",content:text});
})();
