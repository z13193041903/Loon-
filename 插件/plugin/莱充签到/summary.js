// 晚上10点统一提醒（KEMO）
var key="kemo_notify_queue";
var q=[]; try{ q=JSON.parse($persistentStore.read(key)||"[]"); }catch(e){}
var today=new Date().toDateString();
var mine=q.filter(function(x){ return x.d===today; });
if(mine.length){
  var lines=mine.map(function(x){ return "【"+x.t+"】"+(x.s?x.s+" ":"")+(x.b||""); });
  $notification.post("今日签到汇总","共"+mine.length+"条",lines.join("\n"));
  $persistentStore.write(JSON.stringify(q.filter(function(x){return x.d!==today;})),key);
}
$done({});
