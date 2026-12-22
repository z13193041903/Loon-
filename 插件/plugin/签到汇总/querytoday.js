// KEMO查签到汇总（作者KEMO）手动运行显示今天/最近一天
(function(){
  var hist=[];try{hist=JSON.parse($persistentStore.read("kemo_signin_history_v1")||"[]");}catch(e){}
  if(!hist.length){$notification.post("📋 查签到汇总","","还没有记录，今晚22:00汇总后就能查");$done({});return;}
  $notification.post(hist[0].title,"",hist[0].body);
  $done({});
})();
