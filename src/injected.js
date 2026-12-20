// Injected into the WebView. Runs inside the page — treat anything it reports as
// untrusted data coming back through postMessage.
//
// Detection rules (deliberately conservative — see task constraints):
//  - Only <video> elements with a resolvable, same-protocol HTTP(S) src/currentSrc.
//  - Skips blob: URLs (MediaSource-backed players — usually DRM/adaptive streaming).
//  - Skips anything with video.mediaKeys set (EME/DRM in use) or a <video> wrapped
//    by common DRM players (shaka-player, dash.js with protection, video.js drm plugin).
//  - Skips .m3u8 / .mpd manifests — those are streaming manifests, not single
//    downloadable files, and downloading+reassembling them is out of scope here.
//  - Only flags direct file-like URLs (.mp4, .webm, .ogg, .mov, .m4v) or src without
//    extension IS NOT flagged (too ambiguous / likely to be a protected endpoint).
export const VIDEO_DETECTOR_JS = `
(function() {
  if (window.__marinVideoDetectorInstalled) return true;
  window.__marinVideoDetectorInstalled = true;

  var DOWNLOADABLE_EXT = /\\.(mp4|webm|ogg|ogv|mov|m4v)(\\?.*)?$/i;
  var reportedIds = {};
  var nextId = 1;

  function isDrmProtected(video) {
    try {
      if (video.mediaKeys) return true;
      if (video.closest && (video.closest('.shaka-video-container') || video.closest('.dashjs-video-player'))) return true;
      if (video.getAttribute('data-drm') || video.hasAttribute('data-encrypted')) return true;
    } catch (e) {}
    return false;
  }

  function resolvableSrc(video) {
    var src = video.currentSrc || video.src || '';
    if (!src) {
      var source = video.querySelector('source');
      if (source) src = source.src || source.getAttribute('src') || '';
    }
    if (!src) return null;
    if (src.indexOf('blob:') === 0) return null;
    if (src.indexOf('data:') === 0) return null;
    if (!/^https?:\\/\\//i.test(src)) return null;
    if (!DOWNLOADABLE_EXT.test(src)) return null;
    return src;
  }

  function scan() {
    try {
      var videos = document.querySelectorAll('video');
      var found = [];
      for (var i = 0; i < videos.length; i++) {
        var v = videos[i];
        if (isDrmProtected(v)) continue;
        var src = resolvableSrc(v);
        if (!src) continue;
        if (v.readyState < 1) continue; // metadata not loaded yet
        if (!v.__marinId) v.__marinId = 'v' + (nextId++);
        var rect = v.getBoundingClientRect();
        if (rect.width < 80 || rect.height < 45) continue; // ignore tiny/hidden players
        found.push({
          id: v.__marinId,
          src: src,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          top: Math.round(rect.top),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          bottom: Math.round(rect.bottom),
          inView: rect.top < window.innerHeight && rect.bottom > 0,
        });
      }
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'marin_videos', videos: found }));
    } catch (e) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'marin_videos_error', message: String(e) }));
    }
  }

  var scheduled = false;
  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function() { scheduled = false; scan(); });
  }

  window.addEventListener('scroll', scheduleScan, { passive: true });
  window.addEventListener('resize', scheduleScan, { passive: true });
  document.addEventListener('loadedmetadata', scheduleScan, true);
  document.addEventListener('play', scheduleScan, true);

  var mo = new MutationObserver(scheduleScan);
  mo.observe(document.documentElement, { childList: true, subtree: true });

  // Lightweight periodic fallback (covers players that swap src without firing events)
  setInterval(scheduleScan, 1800);
  scheduleScan();
  return true;
})();
true;
`;

// Simplified "reader mode" extractor — picks the largest text block on the page,
// strips scripts/ads/nav, and re-renders it with readable typography. Not a full
// port of Mozilla Readability, but a reasonable lightweight approximation.
export const READER_MODE_JS = `
(function() {
  try {
    function scoreNode(node) {
      var text = node.innerText || '';
      var pCount = node.querySelectorAll('p').length;
      return text.length + pCount * 50;
    }
    var candidates = Array.prototype.slice.call(document.querySelectorAll('article, main, [role=main], div, section'));
    var best = null, bestScore = 0;
    for (var i = 0; i < candidates.length; i++) {
      var s = scoreNode(candidates[i]);
      if (s > bestScore) { bestScore = s; best = candidates[i]; }
    }
    if (!best) return false;
    var title = (document.querySelector('h1') && document.querySelector('h1').innerText) || document.title || '';
    var contentHtml = best.innerHTML;
    document.open();
    document.write(
      '<html><head><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<style>body{font-family:-apple-system,Georgia,serif;max-width:680px;margin:0 auto;padding:24px 20px 60px;' +
      'line-height:1.6;font-size:18px;color:#1c1c1e;background:#fdfaf4;}' +
      'h1{font-size:26px;margin-bottom:6px;} img,video,iframe{max-width:100%;height:auto;}' +
      'a{color:#007AFF;} script,ins,.ad,.ads,[class*=advert]{display:none !important;}</style></head>' +
      '<body><h1>' + title + '</h1>' + contentHtml + '</body></html>'
    );
    document.close();
    return true;
  } catch (e) {
    return false;
  }
})();
true;
`;
