// 作者：KEMO
(function(){
  var s={retry:3,expireNotify:true,precheck:30,plugin:"歪麦",popup:true};
  try{
    if(typeof $argument==="object"&&$argument){var o=$argument;if(o.popup!==undefined)s.popup=!(o.popup===false||o.popup==="false"||o.popup===0||o.popup==="0");if(o.retry!==undefined)s.retry=Math.max(0,Math.min(5,parseInt(o.retry,10)||0));if(o.precheck!==undefined)s.precheck=parseInt(o.precheck,10)||30;if(o.expireNotify!==undefined)s.expireNotify=!(o.expireNotify===false||o.expireNotify==="false"||o.expireNotify===0||o.expireNotify==="0");} var raw=(typeof $argument==="string")?$argument:"";
    raw.split("&").forEach(function(p){var i=p.indexOf("=");if(i>0){var k=p.slice(0,i),v=decodeURIComponent(p.slice(i+1));if(k==="retry")s.retry=Math.max(0,Math.min(5,parseInt(v,10)||0));if(k==="expireNotify")s.expireNotify=!(v==="false"||v==="0");if(k==="precheck")s.precheck=Math.max(0,Math.min(180,parseInt(v,10)||0));if(k==="plugin")s.plugin=v;if(k==="mode")s.mode=v;if(k==="popup")s.popup=!(v==="false"||v==="0");}});
  }catch(e){}
  function today(){var d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  var _origPost=null;try{if(typeof $notification!=="undefined"&&$notification.post){_origPost=$notification.post.bind($notification);try{globalThis.__kemoOrigPost=_origPost;globalThis.__kemoPopup=s.popup;}catch(e2){}if(typeof $request!=="undefined"){$notification.post=function(){return;};}}}catch(e){}
  // 记录最近一次打开/抓取时间（自动续新证据）
  try{
    if(typeof $request!=="undefined"&&$request&&$request.url&&typeof $persistentStore!=="undefined"){
      var _ua="";try{var _hh=$request.headers||{};Object.keys(_hh).forEach(function(k){if(k.toLowerCase()==="user-agent")_ua=String(_hh[k]||"");});}catch(e){}
      var _isMini=/MicroMessenger|miniProgram/i.test(_ua);
      if(!(_isMini&&s.plugin==="歪麦"))$persistentStore.write(String(Date.now()),"kemo_last_capture_"+s.plugin);
      var _pk="kemo_capture_popup_"+s.plugin;var _last=parseInt($persistentStore.read(_pk)||"0",10)||0;
      var _u=String($request.url||"");var _focusCap=/^(歪麦|美团返返|笔笔省|小蚕)$/.test(s.plugin);var _signLike=/sign|checkin|check-in|claim|receive|redeem|coupon|attendance|clock/i.test(_u);var _queryLike=/query|list|info|detail|history|balance|profile/i.test(_u)&&!_signLike;
      if(!_focusCap&&!_queryLike&&s.plugin!=="签到"&&Date.now()-_last>5000){$persistentStore.write(String(Date.now()),_pk);if(s.popup&&_origPost){try{_origPost(s.plugin+" ✅已捕获","","");}catch(e){}}}
    }
  }catch(e){}
  // 立即检查：插件脚本里点运行按钮，只报告状态不签到
  if(s.mode==="check"){
    var last=0;try{last=parseInt($persistentStore.read("kemo_last_capture_"+s.plugin)||"0",10)||0;}catch(e){}
    var age=last?Math.round((Date.now()-last)/3600000*10)/10:null;
    var res="";try{var all=JSON.parse($persistentStore.read("kemo_signin_results_v1")||"{}");var r=(all[today()]||{})[s.plugin];if(r)res=r.ok?"今天已签到":("今天没成功："+(r.msg||"")); }catch(e){}
    var health=!last?"❌ 还没捕获，打开一次App":(age>168?"⚠️ 7天没打开，不影响签到，顺手打开一次App更稳":"✅ 正常");
    var srcInfo="";try{var _st=JSON.parse($persistentStore.read("kemo_waimai_sources_v4")||"{}");var _r=_st.app;if(!_r)srcInfo="\nApp：还没捕获，打开歪麦App到我的/订单，点金币文字，再点去签到，最后点立即签到领";else{var _dis=_st.disabled&&_st.disabled.app&&_st.disabled.app>_r.ts;srcInfo="\nApp：✅已捕获 "+new Date(_r.ts).toLocaleString()+(_dis?"（已停用，按我的/订单→金币文字→去签到→立即签到领重新点一次恢复）":"");}srcInfo+="\n脚本版本：v20261230b";if(_st.recentList&&_st.recentList.length)srcInfo+="\n最近接口：\n"+_st.recentList.join("\n");else if(_st.recentSeen)srcInfo+="\n最近接口："+_st.recentSeen;}catch(e){}
    var body=(last?("最近捕获："+age+"小时前"):"最近捕获：无")+"\n健康："+health+srcInfo+(res?"\n"+res:"");
    try{$notification.post(s.plugin+" 登录检查","",body);}catch(e){}
    // 阻止后面的签到逻辑重复运行
    if(typeof $done!=="undefined")$done({});
    throw new Error("kemo-check-done");
  }
  // 健康检查：签到前自动测最近捕获，久未续新当天提醒一次（不拦签到，签到本身也会测登录，过期另有立即提醒）
  try{
    if(typeof $request==="undefined"&&s.mode!=="check"&&s.expireNotify&&typeof $persistentStore!=="undefined"){
      var _lastCap=parseInt($persistentStore.read("kemo_last_capture_"+s.plugin)||"0",10)||0;
      if(!_lastCap||Date.now()-_lastCap>168*3600000){
        var _hk="kemo_health_notified_"+s.plugin;
        if($persistentStore.read(_hk)!==today()){$persistentStore.write(today(),_hk);$notification.post("⚠️ "+s.plugin+" 7天没打开","","不影响签到，顺手打开一次App更稳");}
      }
    }
  }catch(e){}
  // 失败重试：只重试网络错误和5xx，不重试登录过期/已签到，避免重复领取
  try{
    if(typeof $httpClient!=="undefined"&&s.retry>0){
      ["get","post"].forEach(function(m){
        var orig=$httpClient[m];if(typeof orig!=="function"||orig.__kemoWrapped)return;
        var wrapped=function(opts,cb){
          var tries=0;
          function attempt(){
            orig.call($httpClient,opts,function(err,resp,data){
              var status=resp&&resp.status?resp.status:0;
              if((err||status>=500)&&tries<s.retry){tries++;setTimeout(attempt,2000);return;}
              cb(err,resp,data);
            });
          }
          attempt();
        };
        wrapped.__kemoWrapped=true;
        try{$httpClient[m]=wrapped;}catch(e){}
      });
    }
  }catch(e){}
  // 过期立即提醒：结果写进汇总时若是过期，当天只提醒一次，不等22:00
  try{
    if(typeof $persistentStore!=="undefined"&&s.expireNotify){
      var origWrite=$persistentStore.write;
      if(typeof origWrite==="function"&&!origWrite.__kemoWrapped){
        var wrappedWrite=function(v,k){
          var ret=origWrite.call($persistentStore,v,k);
          try{
            if(k==="kemo_signin_results_v1"&&v){
              var all=JSON.parse(v);var r=(all[today()]||{})[s.plugin];
              if(r&&!r.ok&&r.expired){
                var flagKey="kemo_expire_notified_"+s.plugin;
                if($persistentStore.read(flagKey)!==today()){
                  origWrite.call($persistentStore,today(),flagKey);
                  $notification.post("⚠️ "+s.plugin+" 登录过期","","");
                }
              }
            }
          }catch(e){}
          return ret;
        };
        wrappedWrite.__kemoWrapped=true;
        try{$persistentStore.write=wrappedWrite;}catch(e){}
      }
    }
  }catch(e){}
})();


// 统一汇总结果（共享）
function kemoSaveResult(name,ok,reward,total,msg){
  try{
    var key="kemo_signin_results_v1";var all={};try{all=JSON.parse($persistentStore.read(key)||"{}");}catch(e){}
    var d=new Date();var ds=d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
    if(!all[ds])all[ds]={};
    var old=all[ds][name]||{};
    all[ds][name]={ok:!!ok,reward:(reward!==null&&reward!==undefined&&reward!=="")?reward:(old.reward||""),total:(total!==null&&total!==undefined&&total!=="")?total:(old.total||""),msg:String(msg||old.msg||""),expired:/登录过期|未登录|请登录|登录失效/.test(String(msg||""))};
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
  if(!total){m=s.match(/金币[：:\s]*([\d.]+)/);if(m)total=m[1]+"金币";}
  if(!reward){m=s.match(/"(?:rewardPoints|rewardPoint|gainPoints|addPoints|signPoints|rewardCoins|rewardAmount|pointsReward)"\s*:\s*"?([\d.]+)/i);if(m&&Number(m[1])>0)reward="+"+m[1]+"积分";}
  if(!total){m=s.match(/"(?:totalPoints|totalPoint|pointsTotal|pointBalance|pointsBalance|totalCoins|coinBalance|totalScore|scoreBalance|totalAccount)"\s*:\s*"?([\d.]+)/i);if(m)total=m[1];}
  if(total&&!/[^\d.]$/.test(total)&&reward){var u=reward.match(/(积分|金币|福气|麦粒|提现券)$/);if(u)total+=u[1];}
  return{reward:reward,total:total};
}

// 歪麦霸王餐每日签到，只用App（小程序没有金币签到入口，小程序请求直接忽略）
// 入口：我的/订单 → 点金币文字 → 点去签到 → 点立即签到领。真签到请求才弹已捕获，
// 用户信息/任务等查询请求只静默续新登录不弹窗。只存手机本地，不外发。
(function () {
  var STORE="kemo_waimai_sources_v4",RES_KEY="kemo_waimai_result_v3",LEGACY="kemo_waimai_point_v3";
  var BODY_KEY="jnd674751fh6fkgu",SIGN_KEY="asdf545asdf4545d";
  var arg=(typeof $argument!=="undefined"&&$argument)?String($argument):"";
  function today(){var d=new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();}
  function readJSON(k,def){try{var v=$persistentStore.read(k);return v?JSON.parse(v):def;}catch(e){return def;}}
  function saveResult(ok,msg){var r=readJSON(RES_KEY,{});r[today()]={ok:!!ok,msg:String(msg||""),time:new Date().toISOString()};var keys=Object.keys(r).sort();while(keys.length>7){delete r[keys.shift()];}$persistentStore.write(JSON.stringify(r),RES_KEY);var rt=kemoParseRewardTotal(msg);kemoSaveResult("歪麦",ok,rt.reward,rt.total,ok?msg:msg);}
  // AES-128 ECB（纯JS，无外部下载）
  var SBOX=[99, 124, 119, 123, 242, 107, 111, 197, 48, 1, 103, 43, 254, 215, 171, 118, 202, 130, 201, 125, 250, 89, 71, 240, 173, 212, 162, 175, 156, 164, 114, 192, 183, 253, 147, 38, 54, 63, 247, 204, 52, 165, 229, 241, 113, 216, 49, 21, 4, 199, 35, 195, 24, 150, 5, 154, 7, 18, 128, 226, 235, 39, 178, 117, 9, 131, 44, 26, 27, 110, 90, 160, 82, 59, 214, 179, 41, 227, 47, 132, 83, 209, 0, 237, 32, 252, 177, 91, 106, 203, 190, 57, 74, 76, 88, 207, 208, 239, 170, 251, 67, 77, 51, 133, 69, 249, 2, 127, 80, 60, 159, 168, 81, 163, 64, 143, 146, 157, 56, 245, 188, 182, 218, 33, 16, 255, 243, 210, 205, 12, 19, 236, 95, 151, 68, 23, 196, 167, 126, 61, 100, 93, 25, 115, 96, 129, 79, 220, 34, 42, 144, 136, 70, 238, 184, 20, 222, 94, 11, 219, 224, 50, 58, 10, 73, 6, 36, 92, 194, 211, 172, 98, 145, 149, 228, 121, 231, 200, 55, 109, 141, 213, 78, 169, 108, 86, 244, 234, 101, 122, 174, 8, 186, 120, 37, 46, 28, 166, 180, 198, 232, 221, 116, 31, 75, 189, 139, 138, 112, 62, 181, 102, 72, 3, 246, 14, 97, 53, 87, 185, 134, 193, 29, 158, 225, 248, 152, 17, 105, 217, 142, 148, 155, 30, 135, 233, 206, 85, 40, 223, 140, 161, 137, 13, 191, 230, 66, 104, 65, 153, 45, 15, 176, 84, 187, 22],INV=[82, 9, 106, 213, 48, 54, 165, 56, 191, 64, 163, 158, 129, 243, 215, 251, 124, 227, 57, 130, 155, 47, 255, 135, 52, 142, 67, 68, 196, 222, 233, 203, 84, 123, 148, 50, 166, 194, 35, 61, 238, 76, 149, 11, 66, 250, 195, 78, 8, 46, 161, 102, 40, 217, 36, 178, 118, 91, 162, 73, 109, 139, 209, 37, 114, 248, 246, 100, 134, 104, 152, 22, 212, 164, 92, 204, 93, 101, 182, 146, 108, 112, 72, 80, 253, 237, 185, 218, 94, 21, 70, 87, 167, 141, 157, 132, 144, 216, 171, 0, 140, 188, 211, 10, 247, 228, 88, 5, 184, 179, 69, 6, 208, 44, 30, 143, 202, 63, 15, 2, 193, 175, 189, 3, 1, 19, 138, 107, 58, 145, 17, 65, 79, 103, 220, 234, 151, 242, 207, 206, 240, 180, 230, 115, 150, 172, 116, 34, 231, 173, 53, 133, 226, 249, 55, 232, 28, 117, 223, 110, 71, 241, 26, 113, 29, 41, 197, 137, 111, 183, 98, 14, 170, 24, 190, 27, 252, 86, 62, 75, 198, 210, 121, 32, 154, 219, 192, 254, 120, 205, 90, 244, 31, 221, 168, 51, 136, 7, 199, 49, 177, 18, 16, 89, 39, 128, 236, 95, 96, 81, 127, 169, 25, 181, 74, 13, 45, 229, 122, 159, 147, 201, 156, 239, 160, 224, 59, 77, 174, 42, 245, 176, 200, 235, 187, 60, 131, 83, 153, 97, 23, 43, 4, 126, 186, 119, 214, 38, 225, 105, 20, 99, 85, 33, 12, 125],RCON=[1,2,4,8,16,32,64,128,27,54];
  function xtime(a){return ((a<<1)^(a&128?27:0))&255;}
  function mul(a,b){var r=0;while(b){if(b&1)r^=a;a=xtime(a);b>>=1;}return r;}
  function expandKey(key){var w=[];for(var i=0;i<16;i++)w[i]=key.charCodeAt(i)&255;for(var i=4;i<44;i++){var t=w.slice((i-1)*4,i*4);if(i%4===0){t=[SBOX[t[1]]^RCON[i/4-1],SBOX[t[2]],SBOX[t[3]],SBOX[t[0]]];}for(var j=0;j<4;j++)w[i*4+j]=w[(i-4)*4+j]^t[j];}return w;}
  function aesBlock(block,w,dec){
    var s=[];for(var i=0;i<16;i++)s[i]=block[i]^w[dec?160+i:i];
    function subShift(inv){
      var t=[];for(var i=0;i<16;i++)t[i]=(inv?INV:SBOX)[s[i]];
      var u=[];for(var c=0;c<4;c++)for(var row=0;row<4;row++){var sc=inv?(c-row+4)%4:(c+row)%4;u[c*4+row]=t[sc*4+row];}
      return u;
    }
    function mix(inv){
      var out=[];
      for(var c=0;c<4;c++){var a=s.slice(c*4,c*4+4);
        if(!inv){out[c*4]=mul(a[0],2)^mul(a[1],3)^a[2]^a[3];out[c*4+1]=a[0]^mul(a[1],2)^mul(a[2],3)^a[3];out[c*4+2]=a[0]^a[1]^mul(a[2],2)^mul(a[3],3);out[c*4+3]=mul(a[0],3)^a[1]^a[2]^mul(a[3],2);}
        else{out[c*4]=mul(a[0],14)^mul(a[1],11)^mul(a[2],13)^mul(a[3],9);out[c*4+1]=mul(a[0],9)^mul(a[1],14)^mul(a[2],11)^mul(a[3],13);out[c*4+2]=mul(a[0],13)^mul(a[1],9)^mul(a[2],14)^mul(a[3],11);out[c*4+3]=mul(a[0],11)^mul(a[1],13)^mul(a[2],9)^mul(a[3],14);}}
      return out;
    }
    if(!dec){
      for(var round=1;round<10;round++){s=subShift(false);s=mix(false);for(var i=0;i<16;i++)s[i]^=w[round*16+i];}
      s=subShift(false);for(var i=0;i<16;i++)s[i]^=w[160+i];
    }else{
      for(var round=9;round>=1;round--){s=subShift(true);for(var i=0;i<16;i++)s[i]^=w[round*16+i];s=mix(true);}
      s=subShift(true);for(var i=0;i<16;i++)s[i]^=w[i];
    }
    return s;
  }
  function utf8Bytes(str){var e=unescape(encodeURIComponent(str)),a=[];for(var i=0;i<e.length;i++)a.push(e.charCodeAt(i)&255);return a;}
  function bytesUtf8(a){var s="";for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);try{return decodeURIComponent(escape(s));}catch(e){return s;}}
  var B64="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function b64enc(a){var o="";for(var i=0;i<a.length;i+=3){var n=(a[i]<<16)|((a[i+1]||0)<<8)|(a[i+2]||0);o+=B64[(n>>18)&63]+B64[(n>>12)&63]+(i+1<a.length?B64[(n>>6)&63]:"=")+(i+2<a.length?B64[n&63]:"=");}return o;}
  function b64dec(s){s=String(s||"").replace(/[^A-Za-z0-9+/=]/g,"");var a=[];for(var i=0;i<s.length;i+=4){var n=0,c=0;for(var j=0;j<4;j++){var ch=s[i+j];if(ch&&ch!=="="){n=(n<<6)|B64.indexOf(ch);c++;}else n<<=6;}if(c>=2)a.push((n>>16)&255);if(c>=3)a.push((n>>8)&255);if(c>=4)a.push(n&255);}return a;}
  function aesEnc(text,key){var data=utf8Bytes(text),pad=16-(data.length%16);for(var i=0;i<pad;i++)data.push(pad);var w=expandKey(key),out=[];for(var i=0;i<data.length;i+=16)out=out.concat(aesBlock(data.slice(i,i+16),w,false));return b64enc(out);}
  function aesDec(b64,key){try{var data=b64dec(b64);if(!data.length||data.length%16)return "";var w=expandKey(key),out=[];for(var i=0;i<data.length;i+=16)out=out.concat(aesBlock(data.slice(i,i+16),w,true));var pad=out[out.length-1];if(pad>0&&pad<=16)out=out.slice(0,out.length-pad);return bytesUtf8(out);}catch(e){return "";}}
  function headerGet(h,name){var ks=Object.keys(h||{});for(var i=0;i<ks.length;i++)if(ks[i].toLowerCase()===name)return h[ks[i]];return "";}
  function sourceOf(headers){var ua=String(headerGet(headers,"user-agent")||""),app=String(headerGet(headers,"application")||"");return (/MicroMessenger|miniProgram/i.test(ua)||/mini|wechat|wx/i.test(app))?"mini":"app";}
  function loadStore(){
    var st=readJSON(STORE,null);
    if(!st){st={disabled:{}};
      // 迁移旧捕获：api_user_info_one 的 token+userId 作为 App 入口
      var caps=readJSON(LEGACY,[]);
      for(var i=caps.length-1;i>=0;i--){var r=caps[i];if(/api_user_info_one/.test(r.url||"")){var cred=extractCred(r.headers,r.body);if(cred){st.app=cred;st.app.ts=Date.parse(r.time)||Date.now();}break;}}
      $persistentStore.write(JSON.stringify(st),STORE);
    }
    if(!st.disabled)st.disabled={};
    return st;
  }
  function bodyPlain(body){
    try{var b=typeof body==="string"?JSON.parse(body||"{}"):(body||{});if(b.json)return aesDec(b.json,BODY_KEY)||"";return JSON.stringify(b);}catch(e){return "";}
  }
  function extractCred(headers,body,fallbackUserId){
    var token=headerGet(headers,"token");if(!token)return null;
    var userId="";
    try{var o=JSON.parse(bodyPlain(body)||"{}");userId=o.userId||o.user_id||"";}catch(e){}
    if(!userId&&fallbackUserId)userId=fallbackUserId;
    if(!userId)return null;
    var keep={};Object.keys(headers||{}).forEach(function(k){if(!/^(host|content-length|connection|accept-encoding|sign|timestamp|nonce|x-fetch-ts)$/i.test(k))keep[k]=headers[k];});
    return {token:String(token),userId:String(userId),headers:keep,ts:Date.now()};
  }
  if(arg.indexOf("mode=summary")!==-1){
    var res=readJSON(RES_KEY,{})[today()];var line;
    if(!res)line="❌ 歪麦：今天没运行（App还没捕获，打开歪麦App到我的/订单，点金币文字，再点去签到，最后点立即签到领）";
    else if(res.ok)line="✅ 歪麦：成功"+(res.msg?"（"+res.msg+"）":"");
    else line="❌ 歪麦：没成功（"+(res.msg||"未知原因")+"）";
    $notification.post("今日签到汇总","",line);$done({});return;
  }
  if(typeof $request!=="undefined"&&$request&&$request.url){
    try{
      var url=String($request.url||""),path=url.split("?")[0];
      var host=(url.match(/^https?:\/\/([^\/]+)/)||[])[1]||"";
      if(/(^|\.)waimaimingtang\.com$/i.test(host)){
        // 小程序没有金币签到入口：小程序请求直接忽略，不存、不弹窗、不覆盖App登录
        if(sourceOf($request.headers)==="mini"){$done({});return;}
        var st=loadStore();
        var plain=bodyPlain($request.body);
        // 真签到判定：路径、解密后服务名/行为任一命中；统计上报不覆盖真签到记录
        var isSign=/api_user_sign_in|sign_in|signin/i.test(path)||/api_user_sign_in|sign_in_v2|"userBehavior"\s*:\s*"sign/i.test(plain);
        var isReport=/\/(report|log|track|analytics|collect)(\/|$)/i.test(path);
        var seen="v20261230b App "+path.replace(/^https?:\/\/[^\/]+/,"")+(isSign?"（真签到）":isReport?"（统计，静默）":"（查询，静默）");
        st.recentList=Array.isArray(st.recentList)?st.recentList:[];
        if(!isReport||!st.recentList.length){st.recentList.unshift(seen);st.recentList=st.recentList.slice(0,5);st.recentSeen=seen;}
        st.scriptVersion="v20261230b";st.lastSeenAt=Date.now();
        // 任意App请求只要带token就静默续新；请求体没带userId时沿用上次存的
        var cred=extractCred($request.headers,$request.body,st.app&&st.app.userId);
        if(cred){
          cred.ts=Date.now();st.app=cred;
          if(st.disabled.app&&st.disabled.app<cred.ts)delete st.disabled.app;
          $persistentStore.write(JSON.stringify(st),STORE);
          try{$persistentStore.write(String(Date.now()),"kemo_last_capture_歪麦");}catch(e){}
          if(isSign&&globalThis.__kemoPopup!==false)(globalThis.__kemoOrigPost||$notification.post)("歪麦 ✅已捕获","","App真签到已抓到，已存手机本地，之后每天9:10自动签到，22:00汇总。");
        }else{
          $persistentStore.write(JSON.stringify(st),STORE);
          if(isSign&&globalThis.__kemoPopup!==false)(globalThis.__kemoOrigPost||$notification.post)("歪麦 ⚠️看到真签到但没抓到登录","","点立即检查登录截图发回，不要反复点。");
        }
      }
    }catch(e){console.log("[歪麦] 抓取错误 "+e);}
    $done({});return;
  }
  var st=loadStore();
  var prev=readJSON(RES_KEY,{})[today()];
  if(prev&&prev.ok&&arg.indexOf("force=1")===-1){console.log("[歪麦] 今天已签成功，跳过");$done({});return;}
  var order=["app"].filter(function(k){var r=st[k];return r&&r.token&&r.userId&&!(st.disabled[k]&&st.disabled[k]>r.ts);});
  if(!order.length){saveResult(false,"App还没捕获登录，打开歪麦App到我的/订单，点金币文字，再点去签到，最后点立即签到领");$done({});return;}
  var idx=0,errors=[],done=false;
  function finish(ok,msg){if(done)return;done=true;saveResult(ok,msg);console.log("[歪麦] "+(ok?"成功 ":"失败 ")+msg);$done({});}
  function tryNext(){
    if(idx>=order.length){finish(false,errors.join("；")||"签到失败");return;}
    var src=order[idx++],cred=st[src];
    var ts=String(Date.now()),nonce="";for(var i=0;i<16;i++)nonce+=Math.floor(Math.random()*9);
    var headers={};Object.keys(cred.headers||{}).forEach(function(k){headers[k]=cred.headers[k];});
    if(!headerGet(headers,"application"))headers["application"]="app";
    if(!headerGet(headers,"content-type"))headers["content-type"]="application/json;charset=UTF-8";
    headers["token"]=cred.token;headers["timestamp"]=ts;headers["x-fetch-ts"]=ts;headers["nonce"]=nonce;
    headers["sign"]=aesEnc(ts+nonce,SIGN_KEY);
    var body=JSON.stringify({json:aesEnc(JSON.stringify({userId:cred.userId,userBehavior:"sign_in_v2",serviceNoStr:"api_user_sign_in"}),BODY_KEY)});
    var opts={url:"https://wmapp-api.waimaimingtang.com/api/api/v2/user/api_user_sign_in",headers:headers,body:body};
    var cb=function(err,resp,data){
      if(err){errors.push("App网络错误");tryNext();return;}
      var status=resp&&resp.status?resp.status:0,bodyText=String(data||""),msg="",code=null;
      var plainData="";
      try{var j=JSON.parse(bodyText);msg=j.message||j.msg||j.errMsg||"";code=j.code;
        if(j.data&&typeof j.data==="string"){plainData=aesDec(j.data,BODY_KEY)||"";}
        else if(j.data)plainData=JSON.stringify(j.data);
      }catch(e){}
      if(status===401||status===403||/未登录|登录过期|请重新登录|token.*(invalid|expire)/i.test(msg+" "+bodyText.slice(0,300))){
        st.disabled[src]=Date.now();$persistentStore.write(JSON.stringify(st),STORE);
        errors.push("App登录过期，已停用，重新按我的/订单→金币文字→去签到→立即签到领点一次");tryNext();return;
      }
      var coinEvidence=/金币|coin|gold/i.test(plainData)&&/\d/.test(plainData);
      if(/已签到|今日已签|已经签到|重复签到/.test(msg)||((code===0||code==="0")&&(/成功/.test(msg)||coinEvidence))){
        if(st.disabled[src])delete st.disabled[src];
        $persistentStore.write(JSON.stringify(st),STORE);
        var extra="";try{var pd=JSON.parse(plainData||"{}");var gain=pd.coin||pd.coins||pd.goldCoin||pd.rewardCoin||pd.signCoin||"";var total=pd.totalCoin||pd.coinTotal||pd.balance||pd.total||"";if(gain)extra+=" +"+gain+"金币";if(total)extra+="，金币"+total;}catch(e){}
        finish(true,"App签到成功"+extra+(msg&&!/成功/.test(msg)?"："+msg:""));return;
      }
      errors.push("App没看到金币到账证据："+(msg||("HTTP "+status)).slice(0,60));tryNext();
    };
    try{$httpClient.post(opts,cb);}catch(e){errors.push("App请求异常");tryNext();}
  }
  tryNext();
})();
