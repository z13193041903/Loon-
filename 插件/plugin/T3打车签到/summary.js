// 晚上10点统一提醒（KEMO）
var key="kemo_notify_queue";
var q=[]; try{ q=JSON.parse($persistentStore.read(key)||"[]"); }catch(e){}
var today=new Date().toDateString();
var mine=q.filter(function(x){ return x.d===today; });
if(mine.length){
  var latest={};
  mine.forEach(function(x){ latest[x.t]=x; });
  var lines=Object.keys(latest).map(function(k){
    var x=latest[k];
    var text=(x.s||"")+" "+(x.b||"");
    var ok=/成功|已签|完成|领取|\+\d/.test(text) && !/失败|过期|未登录|异常/.test(text);
    var line=(ok?"✅ ":"❌ ")+k+"签到："+(ok?"成功":"没成功")+(x.b?"（"+x.b+"）":"");
    if(/过期|未登录|重新/.test(text)) line+=" ⚠️登录快到期/已过期，打开小程序一次";
    return line;
  });
  $notification.post("今日签到汇总","",lines.join("\n"));
  $persistentStore.write(JSON.stringify(q.filter(function(x){return x.d!==today;})),key);
}
$done({});
