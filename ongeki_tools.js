(async function () {
  var BASE = "https://ongeki-net.com/ongeki-mobile/record/musicLevel/search/?level=";
  var MAX_LEVEL = 32;

  // アイコンのsrcから music_icon_ 以降の文字列を取り出す。back なら空欄、それ以外は大文字
  function iconName(img) {
    if (!img) return "";
    var m = (img.getAttribute("src") || "").match(/music_icon_([^.?\/]+)\./);
    if (!m) return "";
    return m[1] === "back" ? "" : m[1].toUpperCase();
  }

  function parse(doc) {
    var out = [];
    doc.querySelectorAll("div.basic_btn").forEach(function (b) {
      var m = b.className.match(/(\w+)_score_back/);
      var t = b.querySelector(".music_label");
      var table = b.querySelector("table.score_table");
      if (!m || !t || !table) return;                // 未プレイ曲（tableなし）は除外

      var tds = table.querySelectorAll("td.score_value");
      var p = b.querySelector(".platinum_high_score_text_block");
      var lv = b.querySelector(".score_level");
      var icons = b.querySelectorAll(".music_score_icon_area img");

      // "906 / 1,506" を "906" と "1,506" に分割
      var pt = p ? p.textContent.trim().split("/") : [];
      var plat = pt[0] ? pt[0].trim() : "";
      var platMax = pt[1] ? pt[1].trim() : "";

      out.push([
        t.textContent.trim(),                        // title
        m[1].toUpperCase(),                          // difficulty
        lv ? lv.textContent.trim() : "",             // level
        tds[2] ? tds[2].textContent.trim() : "",     // technical
        plat,                                        // platinum
        platMax,                                     // platinumMAX
        iconName(icons[2]),                          // FB
        iconName(icons[3])                           // AB/FC
      ]);
    });
    return out;
  }

  var origTitle = document.title;
  var rows = [];
  var seen = new Set();

  for (var lv = 1; lv <= MAX_LEVEL; lv++) {
    document.title = "取得中 " + lv + "/" + MAX_LEVEL;
    try {
      var res = await fetch(BASE + lv, { credentials: "include" });
      var html = await res.text();
      var doc = new DOMParser().parseFromString(html, "text/html");
      parse(doc).forEach(function (r) {
        var key = r[0] + "|" + r[1] + "|" + lv;
        if (!seen.has(key)) {
          seen.add(key);
          rows.push(r);
        }
      });
    } catch (e) {
      console.error("取得失敗: level=" + lv, e);
    }
    await new Promise(function (r) { setTimeout(r, 1000); });
  }

  document.title = origTitle;

  if (!rows.length) {
    alert("曲が見つかりませんでした。ログイン状態を確認してください。");
    return;
  }

  var csv =
    "title,difficulty,level,technical,platinum,platinumMAX,FB,AB/FC\n" +
    rows.map(function (r) {
      return r.map(function (x) { return '"' + x.replace(/"/g, '""') + '"'; }).join(",");
    }).join("\n");

  var SITE = "https://samidarenooto.github.io/";

  function toB64url(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  var bytes = new TextEncoder().encode(csv);
  var hash;
  if (typeof CompressionStream !== "undefined") {
    var cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
    var zipped = new Uint8Array(await new Response(cs).arrayBuffer());
    hash = "#z=" + toB64url(zipped);
  } else {
    hash = "#c=" + toB64url(bytes);
  }

  location.href = SITE + hash;
})();
