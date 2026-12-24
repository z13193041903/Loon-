// KEMO发送测试邮件（作者KEMO）
(function(){
  var arg={};if(typeof $argument==="object"&&$argument)arg=$argument;else String(typeof $argument!=="undefined"?$argument:"").split("&").forEach(function(kv){var i=kv.indexOf("=");if(i>0){try{arg[kv.slice(0,i)]=decodeURIComponent(kv.slice(i+1));}catch(e){arg[kv.slice(0,i)]=kv.slice(i+1);}}});["email","resendKey","mailFrom"].forEach(function(k){if(arg[k])arg[k]=String(arg[k]).trim();});
  console.log("诊断：邮箱"+(arg.email?"已填":"没填")+"，密钥长度"+String(arg.resendKey||"").length+"，开头"+String(arg.resendKey||"").slice(0,3));if(!arg.email||!arg.resendKey){console.log("📧 还没填好：先在设置里填收件邮箱和发信密钥");$done({title:"📧 还没填好",content:"先在设置里填收件邮箱和发信密钥"});return;}
  $httpClient.post({url:"https://api.resend.com/emails",headers:{"Authorization":"Bearer "+arg.resendKey,"Content-Type":"application/json"},body:JSON.stringify({from:arg.mailFrom||"onboarding@resend.dev",to:[arg.email],subject:"签到汇总测试邮件",text:"收到这封，说明22:00汇总能发到你的邮箱。"})},function(err,resp,data){
    if(err||!resp||resp.status>=300){var reason=String(data||err||"未知原因").slice(0,300);console.log("📧 没发出去："+reason);$done({title:"📧 没发出去",content:reason});}
    else {console.log("📧 测试邮件已发，去QQ邮箱看一下，垃圾箱也看");$done({title:"📧 测试邮件已发",content:"去QQ邮箱看一下，垃圾箱也看"});}
  });
})();
