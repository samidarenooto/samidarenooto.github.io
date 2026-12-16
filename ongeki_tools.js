(async function () {
  if (document.getElementById("ongeki-fetch-overlay")) return;   // 二重起動の防止

  var BASE = "https://ongeki-net.com/ongeki-mobile/record/musicLevel/search/?level=";
  var MAX_LEVEL = 32;
  var SITE = "https://samidarenooto.github.io/";

  // ===== 取得中ウィンドウ =====
  function mk(tag, css, text) {
    var e = document.createElement(tag);
    e.style.cssText = css;
    if (text != null) e.textContent = text;
    return e;
  }
  var ov = mk("div", "position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;font-family:sans-serif;");
  ov.id = "ongeki-fetch-overlay";
  var box = mk("div", "background:#fff;color:#222;width:84%;max-width:340px;border-radius:10px;padding:20px 18px;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.4);line-height:1.5;font-size:14px;");
  var title = mk("div", "font-size:16px;font-weight:bold;margin-bottom:10px;", "ONGEKI-NETからスコアを取得中…");
  var status = mk("div", "margin-bottom:10px;", "準備中…");
  var track = mk("div", "height:10px;background:#e3e5ea;border-radius:5px;overflow:hidden;margin-bottom:10px;");
  var bar = mk("div", "height:100%;width:0;background:#6b2fb3;transition:width .3s;");
  track.appendChild(bar);
  var note = mk("div", "font-size:12px;color:#666;margin-bottom:12px;", "完了まで30〜40秒ほどかかります。このページを閉じたり移動しないでください。");
  var btn = mk("button", "font-size:13px;padding:6px 14px;border:1px solid #bbb;border-radius:5px;background:#f5f5f5;color:#222;", "キャンセル");
  box.appendChild(title); box.appendChild(status); box.appendChild(track); box.appendChild(note); box.appendChild(btn);
  ov.appendChild(box);
  document.body.appendChild(ov);

  var cancelled = false;
  function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
  btn.onclick = function () { cancelled = true; close(); };

  function finishWithMessage(msg) {            // エラー時: メッセージを出して閉じるボタンだけ残す
    title.textContent = "取得できませんでした";
    status.textContent = msg;
    track.style.display = "none"; note.style.display = "none";
    btn.textContent = "閉じる";
    btn.onclick = close;
  }

  // ===== 取得処理 =====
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
      if (!m || !t || !table) return;                // 未プレイ曲は除外

      var tds = table.querySelectorAll("td.score_value");
      var p = b.querySelector(".platinum_high_score_text_block");
      var lv = b.querySelector(".score_level");
      var icons = b.querySelectorAll(".music_score_icon_area img");

      var pt = p ? p.textContent.trim().split("/") : [];
      out.push([
        t.textContent.trim(),
        m[1].toUpperCase(),
        lv ? lv.textContent.trim() : "",
        tds[2] ? tds[2].textContent.trim() : "",
        pt[0] ? pt[0].trim() : "",
        pt[1] ? pt[1].trim() : "",
        iconName(icons[2]),
        iconName(icons[3])
      ]);
    });
    return out;
  }

  // プレイヤー名（ホーム画面の .name_block）を取得
  var playerName = "";
  status.textContent = "プレイヤー情報を取得中…";
  try {
    var hres = await fetch("https://ongeki-net.com/ongeki-mobile/home/", { credentials: "include" });
    var hdoc = new DOMParser().parseFromString(await hres.text(), "text/html");
    var nb = hdoc.querySelector(".name_block span");
    if (nb) playerName = nb.textContent.trim();
  } catch (e) {
    console.error("プレイヤー名の取得失敗", e);
  }
  await new Promise(function (r) { setTimeout(r, 1000); });

  var origTitle = document.title;
  var rows = [];
  var seen = new Set();
  var failed = [];

  for (var lv = 1; lv <= MAX_LEVEL; lv++) {
    if (cancelled) { document.title = origTitle; return; }
    document.title = "取得中 " + lv + "/" + MAX_LEVEL;
    status.textContent = "レベル " + lv + " / " + MAX_LEVEL + "　（" + rows.length + "譜面取得済み）";
    bar.style.width = ((lv - 1) / MAX_LEVEL * 100) + "%";
    try {
      var res = await fetch(BASE + lv, { credentials: "include" });
      var html = await res.text();
      var doc = new DOMParser().parseFromString(html, "text/html");
      parse(doc).forEach(function (r) {
        var key = r[0] + "|" + r[1] + "|" + lv;
        if (!seen.has(key)) { seen.add(key); rows.push(r); }
      });
    } catch (e) {
      failed.push(lv);
      console.error("取得失敗: level=" + lv, e);
    }
    await new Promise(function (r) { setTimeout(r, 1000); });
  }
  document.title = origTitle;
  if (cancelled) return;

  if (!rows.length) {
    finishWithMessage("曲が見つかりませんでした。ONGEKI-NETにログインしているか確認してください。");
    return;
  }

  // ===== サイトへ転送 =====
  bar.style.width = "100%";
  status.textContent = rows.length + "譜面を取得しました。サイトへ移動します…";
  note.textContent = failed.length ? ("一部のレベル（" + failed.join(", ") + "）は取得に失敗しました。") : "";
  btn.style.display = "none";

  var csv =
    "title,difficulty,level,technical,platinum,platinumMAX,FB,AB/FC\n" +
    rows.map(function (r) {
      return r.map(function (x) { return '"' + x.replace(/"/g, '""') + '"'; }).join(",");
    }).join("\n");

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

  await new Promise(function (r) { setTimeout(r, failed.length ? 2000 : 600); });
  location.href = SITE + hash + (playerName ? "&n=" + encodeURIComponent(playerName) : "");
})();
