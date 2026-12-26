// KEMO统一签到汇总 22:00 存历史5天（作者KEMO）
(function(){
  var names=["星星充电","莱充","T3打车","QQ音乐","美团返返","笔笔省","歪麦","小蚕","拼多多打卡","一点点奶茶","茉莉奶白","特来电","WPS","荣威","捷停车"];
  var d=new Date();var ds=d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
  var all={};try{all=JSON.parse($persistentStore.read("kemo_signin_results_v1")||"{}");}catch(e){}
  var today=all[ds]||{};
  var okLines=[],badLines=[],urgentLines=[],okCount=0,total=0;
  names.forEach(function(n){
    var r=today[n];
    if(!r){
      // 特来电重点监测：今天没结果也算漏签风险，置顶紧急提醒
      if(n==="特来电"){total++;urgentLines.push("🚨【特来电漏签风险】特来电\u3000今天没打卡结果，赶紧打开特来电小程序→我的→签到手动打卡，别断365天");}
      return;
    }
    total++;
    if(r.ok){okCount++;var rw=String(r.reward||"").slice(0,160);var line;if(rw.indexOf("；")>=0)line="✅ "+n+"\u3000"+rw;else{line="✅ "+n+"\u3000已签到";var m=rw.match(/[\d.]+/);if(m&&Number(m[0])>0)line+="\u3000+"+m[0];}okLines.push(line);}
    else if(n==="特来电")urgentLines.push("🚨【特来电漏签风险】特来电\u3000没签成功："+(String(r.msg||"没成功").slice(0,60))+"，赶紧手动打卡，别断365天");
    else if(r.expired)badLines.push("⚠️ "+n+"\u3000登录过期，打开一次"+(n==="歪麦"||n==="小蚕"||n==="拼多多打卡"?"APP":"小程序")+"点一次");
    else badLines.push("❌ "+n+"\u3000"+(String(r.msg||"没成功").slice(0,40)));
  });
  if(!total){$done({});return;}
  var lines=urgentLines.slice();
  if(lines.length&&okLines.length)lines.push("");
  lines=lines.concat(okLines);
  if(badLines.length){if(lines.length)lines.push("");lines=lines.concat(badLines);}
  lines.push("");lines.push("成功 "+okCount+" / 共 "+total);
  var baseTitle="📋 今日签到汇总 "+(d.getMonth()+1)+"月"+d.getDate()+"日";
  var title=(urgentLines.length?"🚨【特来电漏签风险】":"")+baseTitle;
  var body=lines.join("\n");
  var hist=[];try{hist=JSON.parse($persistentStore.read("kemo_signin_history_v1")||"[]");}catch(e){}
  hist=hist.filter(function(h){return h.date!==ds;});
  hist.unshift({date:ds,title:title,body:body});
  hist=hist.slice(0,5);
  $persistentStore.write(JSON.stringify(hist),"kemo_signin_history_v1");
  $notification.post(title,"点开没了也没事，点查签到汇总看5天",body);
  var arg={};if(typeof $argument==="object"&&$argument)arg=$argument;else String(typeof $argument!=="undefined"?$argument:"").split("&").forEach(function(kv){var i=kv.indexOf("=");if(i>0){try{arg[kv.slice(0,i)]=decodeURIComponent(kv.slice(i+1));}catch(e){arg[kv.slice(0,i)]=kv.slice(i+1);}}});["email","resendKey","mailFrom"].forEach(function(k){if(arg[k])arg[k]=String(arg[k]).trim();});
  try{if(arg.email&&arg.resendKey)$persistentStore.write(JSON.stringify({email:arg.email,resendKey:arg.resendKey,mailFrom:arg.mailFrom||"onboarding@resend.dev"}),"kemo_mail_settings_v1");}catch(e){}
  if(arg.email&&arg.resendKey){
    $httpClient.post({url:"https://api.resend.com/emails",headers:{"Authorization":"Bearer "+arg.resendKey,"Content-Type":"application/json"},body:JSON.stringify({from:arg.mailFrom||"onboarding@resend.dev",to:[arg.email],subject:(urgentLines.length?"🚨🚨【特来电漏签风险】":"")+baseTitle,text:title+"\n\n"+body})},function(err,resp,data){
      if(err||!resp||resp.status>=300)$notification.post("📧 汇总邮件没发出去","","检查收件邮箱和发信密钥，或点发送测试邮件看原因");
      $done({});
    });
  }else $done({});
})();
