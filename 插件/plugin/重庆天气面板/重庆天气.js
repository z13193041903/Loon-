// ============================================
// 重庆天气 + 空气质量 + 每日一言 —— KEMO 的第一个 Loon 小项目
// 不用抓包、不用账号、不用密钥，纯练手
// 做法：问三个免费接口（天气、空气质量、一句话），拼成一段话交给 Loon 显示
// ============================================

// 第 1 步：要查的城市写在这里
// 想换城市：改名字，再改下面两个数（纬度、经度，网上搜"城市名 经纬度"就有）
var CITY = "重庆";
var LAT = 29.56;   // 纬度
var LON = 106.55;  // 经度

// 天气代码翻译表：天气接口返回的是数字（比如 0 是晴），这里翻成中文
var WEATHER_WORDS = {
  0: "晴", 1: "多云", 2: "多云", 3: "阴",
  45: "雾", 48: "雾凇",
  51: "毛毛雨", 53: "毛毛雨", 55: "毛毛雨",
  61: "小雨", 63: "中雨", 65: "大雨",
  71: "小雪", 73: "中雪", 75: "大雪",
  80: "阵雨", 81: "阵雨", 82: "暴雨",
  85: "阵雪", 86: "阵雪",
  95: "雷阵雨", 96: "雷阵雨伴冰雹", 99: "雷阵雨伴冰雹"
};

function weatherWord(code) {
  // 查表翻中文，查不到就说"未知天气"，不让它报错
  return WEATHER_WORDS[code] || "未知天气";
}

// 空气质量提示：接口给的 AQI 是数字，越大空气越差，150 以上就该戴口罩
function aqiHint(aqi) {
  if (aqi >= 150) { return "空气差，出门戴口罩"; }
  if (aqi >= 100) { return "空气一般，敏感人群戴口罩"; }
  if (aqi >= 51) { return "空气还行"; }
  return "空气好";
}

// 今天是几月几号、星期几
function todayText() {
  var d = new Date();
  var week = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
  return (d.getMonth() + 1) + "月" + d.getDate() + "日 星期" + week;
}

// 第 2 步：先问天气（open-meteo，免费接口，不用注册、不用密钥）
var weatherUrl = "https://api.open-meteo.com/v1/forecast?latitude=" + LAT
  + "&longitude=" + LON
  + "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=Asia%2FShanghai";

$httpClient.get(weatherUrl, function (error, response, data) {
  var weatherLine = "天气暂时没查到";
  if (!error && data) {
    try {
      var w = JSON.parse(data).current;
      weatherLine = weatherWord(w.weather_code) + " " + w.temperature_2m + "°C"
        + "  湿度" + w.relative_humidity_2m + "%"
        + "  风速" + w.wind_speed_10m + "km/h";
    } catch (e) { /* 接口回的东西不对，就用上面那句"没查到" */ }
  }

  // 第 3 步：再问空气质量（open-meteo 的空气接口，同样免费、不用注册）
  // pm2_5 是细颗粒物的浓度，us_aqi 是空气质量指数，都是"越大越差"
  var aqiUrl = "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + LAT
    + "&longitude=" + LON
    + "&current=pm2_5,us_aqi&timezone=Asia%2FShanghai";

  $httpClient.get(aqiUrl, function (error3, response3, data3) {
    var aqiLine = "";
    if (!error3 && data3) {
      try {
        var a = JSON.parse(data3).current;
        aqiLine = "空气质量 AQI " + a.us_aqi
          + "（PM2.5 " + a.pm2_5 + "）" + aqiHint(a.us_aqi);
      } catch (e) { /* 查不到就不显示这一行 */ }
    }

    // 第 4 步：再问一句每日一言（一言接口，免费、不用注册）
    $httpClient.get("https://v1.hitokoto.cn/?c=d&encode=json", function (error2, response2, data2) {
      var quote = "";
      if (!error2 && data2) {
        try { quote = JSON.parse(data2).hitokoto; } catch (e) { }
      }

      // 第 5 步：把几行字拼好，交给 Loon 显示在面板上
      var content = todayText() + "\n" + weatherLine;
      if (aqiLine) { content += "\n" + aqiLine; }
      if (quote) { content += "\n「" + quote + "」"; }

      $done({
        title: CITY + "天气",
        content: content,
        icon: "cloud.sun.fill",
        "icon-color": "#4A90D9",
        backgroundColor: "#F2F6FC"
      });
    });
  });
});
