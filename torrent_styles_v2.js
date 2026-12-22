(function () {
  'use strict';

  if (window.__dso_torrent_styles_loaded) return;
  window.__dso_torrent_styles_loaded = true;

  var LOG_TAG = 'DSO Torrent Styles';

  var config = {
    version: '1.3.0',
    name: 'Torrent Styles',
    pluginId: 'dso_torrent_styles',
    settingsComponent: 'dso_torrent_styles_settings'
  };

  var defaults = {
    coloredBadges: true,
    enhancedFocus: true,
    metricStyle: 'both',
    audioBadges: true,
    hideBluRay: 'off'
  };

  var AUDIO_FILTER_KEYS = {
    selected: config.pluginId + '_audio_selected',
    showUnverified: config.pluginId + '_audio_unverified'
  };

  var translations = {
    settings_title: { ru: 'Torrent Styles', en: 'Torrent Styles' },
    settings_colored_badges: { ru: 'Цветные метки', en: 'Colored badges' },
    settings_colored_badges_desc: {
      ru: 'Apple HIG бейджи для сидов, битрейта, размера и пиров',
      en: 'Apple HIG tier badges for seeds, bitrate, size, and peers'
    },
    settings_metric_style: { ru: 'Подписи метрик', en: 'Metric labels' },
    settings_metric_style_desc: {
      ru: 'Текст, иконки с текстом или только иконки для битрейта, сидов и пиров',
      en: 'Text, icons with text, or icons only for bitrate, seeds, and peers'
    },
    settings_metric_text: { ru: 'Текст', en: 'Text' },
    settings_metric_both: { ru: 'Иконки и текст', en: 'Icons and text' },
    settings_metric_icons: { ru: 'Иконки', en: 'Icons' },
    settings_enhanced_focus: { ru: 'Усиленный фокус карточек', en: 'Enhanced card focus' },
    settings_enhanced_focus_desc: {
      ru: 'Лёгкий zoom на карточках; обводка — нативная белая Lampa',
      en: 'Subtle zoom on cards; focus ring stays native Lampa white'
    },
    settings_audio_badges: { ru: 'Бэйджи аудиокодеков', en: 'Audio codec badges' },
    settings_audio_badges_desc: {
      ru: 'Компактные метки кодеков из JacRed ffprobe на карточке торрента',
      en: 'Compact codec badges from JacRed ffprobe on torrent cards'
    },
    settings_hide_bluray: { ru: 'Скрывать Blu-Ray диски', en: 'Hide Blu-Ray discs' },
    settings_hide_bluray_desc: {
      ru: 'Скрывать образы и папки дисков (BDMV, BD25–100). Remux и BDRip всегда показываются',
      en: 'Hide disc folders and images (BDMV, BD25–100). Remux and BDRip are always shown'
    },
    settings_hide_bluray_off: { ru: 'Выкл', en: 'Off' },
    settings_hide_bluray_on: { ru: 'Скрывать', en: 'Hide' },
    audio_filter_title: { ru: 'Аудиокодеки', en: 'Audio codecs' },
    audio_filter_any: { ru: 'Любой', en: 'Any' },
    audio_filter_found_in: { ru: 'Найдено в {0} из {1} проверенных раздач', en: 'Found in {0} of {1} verified torrents' },
    audio_filter_show_unverified: { ru: 'Показывать непроверенные', en: 'Show unverified' },
    audio_filter_unverified_count: { ru: 'Раздач без ffprobe: {0}', en: 'Torrents without ffprobe: {0}' },
    audio_filter_reset: { ru: 'Сбросить аудиокодеки', en: 'Reset audio codecs' },
    audio_filter_empty: { ru: 'Нет данных ffprobe', en: 'No ffprobe data' },
    audio_filter_unverified_badge: { ru: 'Не проверено', en: 'Unverified' }
  };

  var CODEC_REGISTRY = [
    { id: 'ac3', title: 'AC3 (Dolby Digital)', short: 'AC3' },
    { id: 'eac3', title: 'E-AC3 (Dolby Digital Plus)', short: 'E-AC3' },
    { id: 'aac', title: 'AAC', short: 'AAC' },
    { id: 'aac_lc', title: 'AAC-LC', short: 'AAC-LC' },
    { id: 'dts', title: 'DTS', short: 'DTS' },
    { id: 'dts_hd_ma', title: 'DTS-HD MA', short: 'DTS-HD MA' },
    { id: 'dts_hd_hr', title: 'DTS-HD HR', short: 'DTS-HD HR' },
    { id: 'dts_x', title: 'DTS:X', short: 'DTS:X' },
    { id: 'truehd', title: 'TrueHD (Dolby TrueHD)', short: 'TrueHD' },
    { id: 'flac', title: 'FLAC', short: 'FLAC' },
    { id: 'opus', title: 'Opus', short: 'Opus' },
    { id: 'vorbis', title: 'Vorbis', short: 'Vorbis' },
    { id: 'pcm', title: 'PCM', short: 'PCM' },
    { id: 'mp3', title: 'MP3', short: 'MP3' },
    { id: 'mpeg_audio', title: 'MPEG Audio', short: 'MPEG' }
  ];

  var CODEC_MAP = {};
  (function () {
    for (var i = 0; i < CODEC_REGISTRY.length; i++) {
      CODEC_MAP[CODEC_REGISTRY[i].id] = CODEC_REGISTRY[i];
    }
  })();

  // Blu-Ray disc matcher (RU/EN tracker naming combinations)
  // Single-file releases (Remux, BDRip, BRRip) are intentionally never hidden.
  var RE_BLURAY_DISC = /(?:^|[\s._\-\[\(\/])(?:blu[\s._\-]?ray|bdmv|bd[\s._\-]?(?:25|50|66|100)|bd[\s._\-]?disc|uhd[\s._\-]?bd)(?:$|[\s._\-\]\)\/,])/i;
  var RE_BLURAY_SINGLE_FILE = /(?:^|[\s._\-\[\(\/])(?:bd[\s._\-]?remux|blu[\s._\-]?ray[\s._\-]?remux|remux|bd[\s._\-]?rip|br[\s._\-]?rip)(?:$|[\s._\-\]\)\/,])/i;

  // Lucide (ISC). circle-gauge fills the box; the semicircle gauge sinks to the bottom at 1em.
  function lucideIcon(paths) {
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" class="ts-ico" aria-hidden="true">' +
      paths +
      '</svg>'
    );
  }

  var METRIC_FIELDS = [
    { suffix: '__seeds', icon: 'seeds' },
    { suffix: '__grabs', icon: 'grabs' },
    { suffix: '__bitrate', icon: 'bitrate' }
  ];

  var METRIC_SVGS = {
    seeds: lucideIcon('<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>'),
    grabs: lucideIcon('<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>'),
    bitrate: lucideIcon(
      '<path d="M15.6 2.7a10 10 0 1 0 5.7 5.7"/><circle cx="12" cy="12" r="2"/><path d="M13.4 10.6 19 5"/>'
    )
  };

  // Apple HIG system colors (dark mode)
  var APPLE = {
    red: '#FF3B30',
    orange: '#FF9500',
    yellow: '#FFCC00',
    green: '#34C759',
    blue: '#007AFF',
    white: '#EBEBF5'
  };

  // Thresholds — keep in sync with color matrix comments below
  var TH = {
    seeds: {
      danger_below: 5,
      good_from: 10,
      top_from: 20
    },
    bitrate: {
      warn_from: 50,
      orange_from: 75,
      danger_from: 100
    },
    size: {
      mid_from_gb: 50,
      high_from_gb: 100,
      top_from_gb: 200
    },
    peers: {
      high_from: 10
    },
    debounce_ms: 60
  };

  var TIER_CLASSES = {
    seeds: ['low-seeds', 'good-seeds', 'high-seeds'],
    bitrate: ['high-bitrate', 'mid-bitrate', 'very-high-bitrate'],
    grabs: ['high-grabs'],
    size: ['mid-size', 'high-size', 'top-size']
  };

  var BADGE_MARKER_CLASSES = ['ts-seeds', 'ts-bitrate', 'ts-grabs', 'ts-size'];

  var FOCUS_SCOPES = [
    '.torrent-list .torrent-item ',
    '.torrent-list .torrent-item.focus ',
    '.torrent-list .torrent-item.selector.focus ',
    '.torrent-list .torrent-item.selector.hover '
  ];

  var tsUpdateTimer = null;
  var applySettingsTimer = null;
  var torrentRenderHooked = false;
  var settingsRegistered = false;
  var filtersHooked = false;
  var pendingBindings = [];
  var instanceStates = [];

  function t(key) {
    var lang =
      typeof Lampa !== 'undefined' && Lampa.Storage
        ? Lampa.Storage.get('language', 'ru')
        : 'ru';
    var entry = translations[key];
    return (entry && (entry[lang] || entry.ru)) || key;
  }

  function translate(key) {
    if (typeof Lampa !== 'undefined' && Lampa.Lang && typeof Lampa.Lang.translate === 'function') {
      return Lampa.Lang.translate(config.pluginId + '_' + key) || t(key);
    }
    return t(key);
  }

  function settingKey(name) {
    return config.pluginId + '_' + name;
  }

  function readSetting(name) {
    var key = settingKey(name);
    var fallback = defaults[name];

    if (!settingsRegistered) return fallback;

    if (typeof Lampa !== 'undefined' && Lampa.Storage && typeof Lampa.Storage.field === 'function') {
      return Lampa.Storage.field(key);
    }

    if (typeof Lampa !== 'undefined' && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
      return Lampa.Storage.get(key, fallback);
    }

    return fallback;
  }

  function isColoredBadges() {
    return readSetting('coloredBadges') !== false;
  }

  function isEnhancedFocus() {
    return readSetting('enhancedFocus') !== false;
  }

  function metricStyle() {
    var value = readSetting('metricStyle');
    if (value === 'both' || value === 'icons') return value;
    return 'text';
  }

  function isAudioBadges() {
    return readSetting('audioBadges') !== false;
  }

  function hideBluRayMode() {
    var value = readSetting('hideBluRay');
    if (value === 'discs' || value === 'all' || value === true) return 'discs';
    return 'off';
  }

  function setHideBluRayMode(mode) {
    var next = mode === 'discs' || mode === 'all' || mode === true ? 'discs' : 'off';
    if (typeof Lampa !== 'undefined' && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
      Lampa.Storage.set(settingKey('hideBluRay'), next);
    }
  }

  function getBluRaySummaryText(modeOpt) {
    var mode = modeOpt || hideBluRayMode();
    return mode === 'discs' ? translate('settings_hide_bluray_on') : translate('settings_hide_bluray_off');
  }

  function isArray(v) {
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  function uniqueStrings(arr) {
    var out = [];
    var seen = {};
    if (!isArray(arr)) return out;
    for (var i = 0; i < arr.length; i++) {
      var val = arr[i];
      if (typeof val === 'string' && val && !seen[val]) {
        seen[val] = true;
        out.push(val);
      }
    }
    return out;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function trimStr(s) {
    return typeof s === 'string' ? s.replace(/^\s+|\s+$/g, '') : '';
  }

  function parseStreamBitrate(val) {
    if (typeof val === 'number' && !isNaN(val)) return val;
    if (typeof val !== 'string' || !val) return 0;
    var n = parseInt(val.replace(/[^\d]/g, ''), 10);
    return isNaN(n) ? 0 : n;
  }

  function getSelectedCodecs() {
    if (typeof Lampa === 'undefined' || !Lampa.Storage || typeof Lampa.Storage.get !== 'function') {
      return [];
    }
    var raw = Lampa.Storage.get(AUDIO_FILTER_KEYS.selected, []);
    if (!isArray(raw)) return [];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      if (typeof raw[i] === 'string' && CODEC_MAP[raw[i]]) out.push(raw[i]);
    }
    return uniqueStrings(out);
  }

  function setSelectedCodecs(list) {
    if (typeof Lampa === 'undefined' || !Lampa.Storage || typeof Lampa.Storage.set !== 'function') return;
    Lampa.Storage.set(AUDIO_FILTER_KEYS.selected, uniqueStrings(list || []));
  }

  function getShowUnverified() {
    if (typeof Lampa === 'undefined' || !Lampa.Storage || typeof Lampa.Storage.get !== 'function') {
      return true;
    }
    var val = Lampa.Storage.get(AUDIO_FILTER_KEYS.showUnverified, true);
    return val !== false;
  }

  function setShowUnverified(flag) {
    if (typeof Lampa === 'undefined' || !Lampa.Storage || typeof Lampa.Storage.set !== 'function') return;
    Lampa.Storage.set(AUDIO_FILTER_KEYS.showUnverified, !!flag);
  }

  function isAudioFilterActive(selectedOpt) {
    var sel = isArray(selectedOpt) ? selectedOpt : getSelectedCodecs();
    return sel.length > 0;
  }

  function isBluRayTitle(title, mode) {
    var m = mode || hideBluRayMode();
    if (m === 'off' || m === false) return false;
    var t = String(title || '');
    if (!t) return false;
    return RE_BLURAY_DISC.test(t) && !RE_BLURAY_SINGLE_FILE.test(t);
  }

  function classifyAudioStream(stream) {
    if (!stream || typeof stream !== 'object') return [];

    var codecName = trimStr(String(stream.codec_name || '')).toLowerCase();
    var codecLong = trimStr(String(stream.codec_long_name || '')).toLowerCase();
    var profile = trimStr(String(stream.profile || '')).toLowerCase();
    var sampleFmt = trimStr(String(stream.sample_fmt || '')).toLowerCase();
    var tags = stream.tags && typeof stream.tags === 'object' ? stream.tags : {};
    var tagTitle = trimStr(String(tags.title || tags.handler_name || ''));
    var tagTitleLower = tagTitle.toLowerCase();
    var bitrate =
      parseStreamBitrate(stream.bit_rate) ||
      parseStreamBitrate(tags.BPS) ||
      parseStreamBitrate(tags['BPS-eng']) ||
      parseStreamBitrate(tags['BPS-rus']);

    var matched = [];

    if (codecName === 'ac3' || codecName === 'ac-3') {
      matched.push('ac3');
    } else if (codecName === 'eac3' || codecName === 'e-ac-3' || codecName === 'ec-3') {
      matched.push('eac3');
    } else if (codecName === 'aac' || codecName === 'aac_latm') {
      matched.push('aac');
      var isHeAac = /he-?aac|sbr|ps\b|aac\s*plus/i.test(profile) || /he-?aac|aac\s*plus/i.test(tagTitleLower);
      var isLcProfile = profile === 'lc' || /\baac[- ]?lc\b/i.test(profile) || /\blc\b/i.test(profile);
      var isLcTag = /\baac[- ]?lc\b/i.test(tagTitleLower);
      if (!isHeAac && (isLcProfile || isLcTag)) {
        matched.push('aac_lc');
      }
    } else if (codecName === 'dts' || codecName === 'dca') {
      var isDtsX = /dts[:\- ]?x\b|\bdtsx\b/i.test(profile) || /dts[:\- ]?x\b|\bdtsx\b/i.test(tagTitleLower);
      var isDtsHdMa =
        /dts[- ]?hd[- ]?ma\b|master\s*audio|\bxll\b/i.test(profile) ||
        /dts[- ]?hd[- .]?ma\b|\bhd[- .]?ma\b|master\s*audio/i.test(tagTitleLower) ||
        /^(s16|s16p|s24|s24p|s32|s32p)$/.test(sampleFmt);
      var isDtsHdHr =
        /dts[- ]?hd[- ]?hra?\b|high\s*resolution/i.test(profile) ||
        /dts[- ]?hd[- .]?hr[a]?\b|\bhd[- .]?hra?\b|high\s*resolution/i.test(tagTitleLower) ||
        (sampleFmt === 'fltp' && bitrate > 1600000);

      if (isDtsX) {
        matched.push('dts_x');
      } else if (isDtsHdMa) {
        matched.push('dts_hd_ma');
      } else if (isDtsHdHr) {
        matched.push('dts_hd_hr');
      } else {
        matched.push('dts');
      }
    } else if (codecName === 'truehd' || codecName === 'mlp') {
      matched.push('truehd');
    } else if (codecName === 'flac') {
      matched.push('flac');
    } else if (codecName === 'opus') {
      matched.push('opus');
    } else if (codecName === 'vorbis') {
      matched.push('vorbis');
    } else if (codecName === 'pcm' || codecName.indexOf('pcm_') === 0 || codecLong.indexOf('pcm ') === 0) {
      matched.push('pcm');
    } else if (
      codecName === 'mp3' ||
      codecName === 'mp3float' ||
      codecName === 'mp3adu' ||
      codecName === 'mp3on4'
    ) {
      matched.push('mp3');
    } else if (
      codecName === 'mp2' ||
      codecName === 'mp2float' ||
      codecName === 'mp1' ||
      codecName === 'mp1float' ||
      /mpeg audio layer [12]\b/i.test(codecLong)
    ) {
      matched.push('mpeg_audio');
    }

    return uniqueStrings(matched);
  }

  function analyzeFfprobeStreams(ffprobeData) {
    var streams = null;
    if (isArray(ffprobeData)) {
      streams = ffprobeData;
    } else if (ffprobeData && isArray(ffprobeData.streams)) {
      streams = ffprobeData.streams;
    } else if (ffprobeData && isArray(ffprobeData.audio)) {
      streams = [];
      for (var ai = 0; ai < ffprobeData.audio.length; ai++) {
        var a = ffprobeData.audio[ai];
        if (!a) continue;
        streams.push({
          codec_type: 'audio',
          codec_name: a.codec_name || a.codec || '',
          codec_long_name: a.codec_long_name || '',
          profile: a.profile || '',
          sample_fmt: a.sample_fmt || '',
          bit_rate: a.bit_rate || a.bitrate || 0,
          channels: a.channels || 0,
          tags: a.tags || {}
        });
      }
    }

    if (!streams || !streams.length) return null;

    var codecs = [];
    var unknown = [];
    var audioCount = 0;

    for (var i = 0; i < streams.length; i++) {
      var st = streams[i];
      if (!st || typeof st !== 'object') continue;
      var ctype = trimStr(String(st.codec_type || '')).toLowerCase();
      if (ctype !== 'audio') continue;
      audioCount++;
      var found = classifyAudioStream(st);
      if (found.length) {
        for (var j = 0; j < found.length; j++) codecs.push(found[j]);
      } else {
        var rawName = trimStr(String(st.codec_name || st.codec_long_name || '')).toLowerCase();
        if (rawName) unknown.push(rawName);
      }
    }

    if (audioCount === 0) return null;

    return {
      status: 'verified',
      codecs: uniqueStrings(codecs),
      unknownCodecs: uniqueStrings(unknown),
      audioTrackCount: audioCount
    };
  }

  function torrentAnalysisKey(element) {
    if (!element) return '';
    if (element.MagnetUri) return 'm:' + element.MagnetUri;
    if (element.Link) return 'l:' + element.Link;
    if (element.Title) return 't:' + element.Title + '|' + (element.Size || 0);
    return '';
  }

  function getOrAnalyzeElement(element, state) {
    if (!element) return { status: 'unverified', codecs: [], unknownCodecs: [], audioTrackCount: 0 };

    var key = torrentAnalysisKey(element);
    if (state && state.analysisMap && key && state.analysisMap[key]) {
      return state.analysisMap[key];
    }

    if (element.ffprobe) {
      var parsed = analyzeFfprobeStreams(element.ffprobe);
      if (parsed) {
        if (state && state.analysisMap && key) state.analysisMap[key] = parsed;
        return parsed;
      }
    }

    var unverified = { status: 'unverified', codecs: [], unknownCodecs: [], audioTrackCount: 0 };
    if (state && state.analysisMap && key) state.analysisMap[key] = unverified;
    return unverified;
  }

  function passesAudioFilter(analysis, selectedCodecs, showUnverified) {
    var sel = isArray(selectedCodecs) ? selectedCodecs : getSelectedCodecs();
    if (!sel.length) return true;

    if (!analysis || analysis.status !== 'verified') {
      return showUnverified !== false;
    }

    var codecs = analysis.codecs || [];
    for (var i = 0; i < sel.length; i++) {
      if (codecs.indexOf(sel[i]) !== -1) return true;
    }
    return false;
  }

  function filterTorrentList(list, state) {
    if (!isArray(list)) return [];
    var blurayMode = hideBluRayMode();
    var selected = getSelectedCodecs();
    var audioActive = selected.length > 0;
    var showUnv = getShowUnverified();

    if (blurayMode === 'off' && !audioActive) return list;

    var out = [];
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (!el) continue;
      if (blurayMode !== 'off' && isBluRayTitle(el.Title, blurayMode)) continue;
      if (audioActive) {
        var analysis = getOrAnalyzeElement(el, state);
        if (!passesAudioFilter(analysis, selected, showUnv)) continue;
      }
      out.push(el);
    }
    return out;
  }

  function getAudioFilterSummaryText(selectedOpt) {
    var sel = isArray(selectedOpt) ? selectedOpt : getSelectedCodecs();
    if (!sel.length) return translate('audio_filter_any');
    var labels = [];
    for (var i = 0; i < sel.length; i++) {
      var def = CODEC_MAP[sel[i]];
      labels.push(def ? def.short : sel[i].toUpperCase());
    }
    if (labels.length <= 3) return labels.join(', ');
    return labels.slice(0, 3).join(', ') + ' +' + (labels.length - 3);
  }

  function computeCodecStats(state) {
    var raw = state && isArray(state.rawResults) ? state.rawResults : [];
    var counts = {};
    var verified = 0;
    var unverified = 0;

    for (var ci = 0; ci < CODEC_REGISTRY.length; ci++) {
      counts[CODEC_REGISTRY[ci].id] = 0;
    }

    for (var i = 0; i < raw.length; i++) {
      var an = getOrAnalyzeElement(raw[i], state);
      if (an.status === 'verified') {
        verified++;
        for (var j = 0; j < an.codecs.length; j++) {
          var cid = an.codecs[j];
          if (typeof counts[cid] === 'number') counts[cid]++;
        }
      } else {
        unverified++;
      }
    }

    return {
      total: raw.length,
      verified: verified,
      unverified: unverified,
      counts: counts
    };
  }

  function isTorrentItemNode(node) {
    return !!(node && node.nodeType === 1 && node.classList && node.classList.contains('torrent-item'));
  }

  function metricSelector(suffix, root) {
    if (isTorrentItemNode(root)) return '.torrent-item' + suffix;
    return '.torrent-list .torrent-item' + suffix;
  }

  function queryMetrics(root, suffix) {
    var scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    var selector = metricSelector(suffix, scope === document ? document : scope);
    return scope.querySelectorAll(selector);
  }

  function appleBadge(hex, opts) {
    opts = opts || {};
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    var bgA = opts.bg != null ? opts.bg : 0.12;
    return {
      color: hex,
      '-webkit-text-fill-color': hex,
      opacity: '1',
      'background-color': 'rgba(' + r + ', ' + g + ', ' + b + ', ' + bgA + ')',
      border: '0.1em solid ' + hex,
      'box-shadow': 'none',
      'text-shadow': 'none'
    };
  }

  function tsExpandSelectors(selector) {
    return FOCUS_SCOPES.map(function (prefix) {
      return prefix + selector;
    }).join(', ');
  }

  function tsSetRule(styles, selector, props) {
    styles[tsExpandSelectors(selector)] = props;
  }

  function tsBitrateSelector(tierClass) {
    var suffix = tierClass ? '.' + tierClass : '';
    return (
      '.torrent-item__bitrate > span.ts-bitrate' +
      suffix +
      ', .torrent-item__bitrate.bitrate > span.ts-bitrate' +
      suffix
    );
  }

  function tsSetBitrateBadge(styles, tierClass, hex, opts) {
    tsSetRule(styles, tsBitrateSelector(tierClass), appleBadge(hex, opts));
  }

  function buildBadgeStyles(styles) {
    var badgeBase = tsExpandSelectors(
      tsBitrateSelector('') +
        ', ' +
        '.torrent-item__seeds > span.ts-seeds, ' +
        '.torrent-item__grabs > span.ts-grabs, ' +
        '.torrent-item__size.ts-size'
    );

    styles[badgeBase] = {
      display: 'inline-flex',
      '-webkit-box-align': 'center',
      '-webkit-align-items': 'center',
      '-moz-box-align': 'center',
      '-ms-flex-align': 'center',
      'align-items': 'center',
      '-webkit-box-pack': 'center',
      '-webkit-justify-content': 'center',
      '-moz-box-pack': 'center',
      '-ms-flex-pack': 'center',
      'justify-content': 'center',
      'box-sizing': 'border-box',
      'min-height': '1.7em',
      padding: '0.15em 0.45em',
      'border-radius': '0.5em',
      'font-weight': '700',
      'font-size': '0.9em',
      'line-height': '1',
      'white-space': 'nowrap',
      'vertical-align': 'middle',
      'font-variant-numeric': 'tabular-nums',
      opacity: '1'
    };

    tsSetRule(styles, '.torrent-item__bitrate, .torrent-item__grabs, .torrent-item__seeds', {
      'margin-right': '0.55em'
    });

    tsSetRule(styles, '.torrent-item__seeds > span.ts-seeds', appleBadge(APPLE.orange));
    tsSetRule(styles, '.torrent-item__seeds > span.ts-seeds.low-seeds', appleBadge(APPLE.red));
    tsSetRule(styles, '.torrent-item__seeds > span.ts-seeds.good-seeds', appleBadge(APPLE.yellow, { bg: 0.14 }));
    tsSetRule(styles, '.torrent-item__seeds > span.ts-seeds.high-seeds', appleBadge(APPLE.green, { bg: 0.16 }));

    tsSetRule(styles, '.torrent-item__grabs > span.ts-grabs', appleBadge(APPLE.blue, { bg: 0.1 }));
    tsSetRule(styles, '.torrent-item__grabs > span.ts-grabs.high-grabs', appleBadge(APPLE.blue, { bg: 0.16 }));

    tsSetBitrateBadge(styles, '', APPLE.green, { bg: 0.1 });
    tsSetBitrateBadge(styles, 'high-bitrate', APPLE.yellow, { bg: 0.14 });
    tsSetBitrateBadge(styles, 'mid-bitrate', APPLE.orange, { bg: 0.16 });
    tsSetBitrateBadge(styles, 'very-high-bitrate', APPLE.red, { bg: 0.16 });

    tsSetRule(
      styles,
      '.torrent-item__size.ts-size',
      Object.assign(appleBadge(APPLE.green, { bg: 0.1 }), {
        'font-weight': '700'
      })
    );
    tsSetRule(styles, '.torrent-item__size.ts-size.mid-size', appleBadge(APPLE.yellow, { bg: 0.14 }));
    tsSetRule(styles, '.torrent-item__size.ts-size.high-size', appleBadge(APPLE.orange, { bg: 0.16 }));
    tsSetRule(styles, '.torrent-item__size.ts-size.top-size', appleBadge(APPLE.red, { bg: 0.16 }));
  }

  function buildFocusStyles(styles) {
    // Zoom + brightness only — ::after ring stays Lampa native (0.3em solid #fff)
    styles['.torrent-list .torrent-item'] = {
      transform: 'scale(1)',
      transition: 'transform 0.28s cubic-bezier(0.22, 0.61, 0.36, 1), filter 0.28s ease',
      'transform-origin': 'center center'
    };
    styles['.torrent-list .torrent-item.selector.focus'] = {
      transform: 'scale(1.02)',
      position: 'relative',
      'z-index': '2',
      filter: 'brightness(1.04)'
    };
  }

  function iconColor(styles, selector, hex) {
    styles[selector] = {
      color: hex,
      '-webkit-text-fill-color': hex
    };
  }

  function buildIconStyles(styles) {
    // Icons-only: glyph stays inside the number pill.
    styles['.ts-metric--icons .ts-ico'] = {
      display: 'block',
      width: '1em',
      height: '1em',
      'margin-right': '0.28em',
      flex: 'none'
    };
    styles['.ts-metric--icons > .ts-label'] = {
      display: 'none'
    };

    // Text + icons: colored glyph, then the label, then the number pill.
    styles[
      '.torrent-item__bitrate.ts-metric--both, .torrent-item__grabs.ts-metric--both, .torrent-item__seeds.ts-metric--both'
    ] = {
      display: 'inline-flex',
      '-webkit-box-align': 'center',
      '-webkit-align-items': 'center',
      'align-items': 'center',
      'vertical-align': 'middle'
    };
    styles['.ts-metric--both > .ts-ico'] = {
      display: 'block',
      width: '1.15em',
      height: '1.15em',
      margin: '0 0.4em 0 0',
      flex: 'none'
    };
    styles['.ts-metric--both > .ts-label'] = {
      'line-height': '1',
      'margin-right': '0.35em'
    };
    // Lampa paints every direct span in the metric as a chip. The label must stay plain text.
    styles[
      '.torrent-item__bitrate > .ts-label, .torrent-item__grabs > .ts-label, .torrent-item__seeds > .ts-label'
    ] = {
      background: 'none',
      'background-color': 'transparent',
      border: '0',
      padding: '0',
      'min-width': '0',
      'border-radius': '0',
      'box-shadow': 'none',
      color: 'inherit',
      '-webkit-text-fill-color': 'inherit',
      'text-align': 'left'
    };

    iconColor(styles, '.ts-metric--both > .ts-ico.ts-seeds', APPLE.orange);
    iconColor(styles, '.ts-metric--both > .ts-ico.ts-seeds.low-seeds', APPLE.red);
    iconColor(styles, '.ts-metric--both > .ts-ico.ts-seeds.good-seeds', APPLE.yellow);
    iconColor(styles, '.ts-metric--both > .ts-ico.ts-seeds.high-seeds', APPLE.green);
    iconColor(styles, '.ts-metric--both > .ts-ico.ts-grabs', APPLE.blue);
    iconColor(styles, '.ts-metric--both > .ts-ico.ts-grabs.high-grabs', APPLE.blue);
    iconColor(styles, '.ts-metric--both > .ts-ico.ts-bitrate', APPLE.green);
    iconColor(styles, '.ts-metric--both > .ts-ico.ts-bitrate.high-bitrate', APPLE.yellow);
    iconColor(styles, '.ts-metric--both > .ts-ico.ts-bitrate.mid-bitrate', APPLE.orange);
    iconColor(styles, '.ts-metric--both > .ts-ico.ts-bitrate.very-high-bitrate', APPLE.red);
  }

  function buildAudioBadgeStyles(styles) {
    // Match native Lampa .torrent-item__ffprobe > div / .m-resolution geometry exactly
    styles['.torrent-list .torrent-item__ffprobe > div.ts-codec-badge'] = {
      float: 'left',
      'background-color': 'rgba(0, 0, 0, 0.2)',
      border: '0',
      'box-shadow': 'inset 0 0 0 0.1em rgba(255, 255, 255, 0.3)',
      color: '#fff',
      '-webkit-text-fill-color': '#fff',
      'font-size': '1em',
      'font-weight': '600',
      'line-height': 'inherit',
      padding: '0.4em',
      'margin-right': '0.5em',
      'margin-top': '0.5em',
      'border-radius': '0.3em',
      'white-space': 'nowrap',
      'text-shadow': 'none',
      opacity: '1'
    };

    styles['.torrent-list .torrent-item__ffprobe > div.ts-codec-badge::before'] = {
      display: 'none'
    };

    styles['.torrent-list .torrent-item__ffprobe > div.ts-codec-badge--match'] = {
      'background-color': 'rgba(52, 199, 89, 0.2)',
      'box-shadow': 'inset 0 0 0 0.1em ' + APPLE.green,
      color: APPLE.green,
      '-webkit-text-fill-color': APPLE.green
    };

    styles['.torrent-list .torrent-item__ffprobe > div.ts-codec-badge--unverified'] = {
      'background-color': 'rgba(0, 0, 0, 0.15)',
      'box-shadow': 'none',
      border: '0.1em dashed rgba(255, 255, 255, 0.28)',
      color: 'rgba(255, 255, 255, 0.65)',
      '-webkit-text-fill-color': 'rgba(255, 255, 255, 0.65)',
      'font-weight': '400',
      padding: '0.3em 0.4em'
    };
  }

  function buildStyles(options) {
    options = options || {};
    var styles = {};

    if (options.badges) buildBadgeStyles(styles);
    if (options.focus) buildFocusStyles(styles);
    if (options.icons) buildIconStyles(styles);
    if (options.audioBadges) buildAudioBadgeStyles(styles);

    return styles;
  }

  function stylesToCss(styles) {
    return Object.keys(styles)
      .map(function (selector) {
        var props = styles[selector];
        var rules = Object.keys(props)
          .map(function (prop) {
            return prop + ': ' + props[prop] + ' !important';
          })
          .join('; ');
        return selector + ' { ' + rules + ' }';
      })
      .join('\n');
  }

  function injectStyles() {
    try {
      var attr = 'data-' + config.pluginId + '-styles';
      var existing = document.querySelector('[' + attr + '="true"]');
      if (existing) existing.remove();

      var styles = buildStyles({
        badges: isColoredBadges(),
        focus: isEnhancedFocus(),
        icons: metricStyle() !== 'text',
        audioBadges: isAudioBadges()
      });

      if (!Object.keys(styles).length) return;

      var style = document.createElement('style');
      style.setAttribute(attr, 'true');
      style.innerHTML = stylesToCss(styles);
      document.head.appendChild(style);
    } catch (e) {
      console.error(LOG_TAG, 'style injection error:', e);
    }
  }

  function allTierClasses() {
    var out = [];
    Object.keys(TIER_CLASSES).forEach(function (key) {
      out = out.concat(TIER_CLASSES[key]);
    });
    return out;
  }

  function stripClassesFromNodes(nodes, tierClasses) {
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var j;
      for (j = 0; j < BADGE_MARKER_CLASSES.length; j++) el.classList.remove(BADGE_MARKER_CLASSES[j]);
      for (j = 0; j < tierClasses.length; j++) el.classList.remove(tierClasses[j]);
    }
  }

  function stripBadgeClasses(root) {
    try {
      var tierClasses = allTierClasses();

      stripClassesFromNodes(queryMetrics(root, '__seeds span'), tierClasses);
      stripClassesFromNodes(queryMetrics(root, '__bitrate span'), tierClasses);
      stripClassesFromNodes(queryMetrics(root, '__grabs span'), tierClasses);
      stripClassesFromNodes(queryMetrics(root, '__size'), tierClasses);
    } catch (e) {
      console.error(LOG_TAG, 'strip badges error:', e);
    }
  }

  function scheduleUpdate(delayMs) {
    try {
      if (tsUpdateTimer) clearTimeout(tsUpdateTimer);
    } catch (e) { }

    var ms = typeof delayMs === 'number' ? delayMs : TH.debounce_ms;
    tsUpdateTimer = setTimeout(function () {
      tsUpdateTimer = null;
      updateTorrentStyles();
    }, ms);
  }

  function tsParseFloat(text) {
    var t = ((text || '') + '').trim();
    var m = t.match(/(\d+(?:[.,]\d+)?)/);
    return m ? parseFloat(m[1].replace(',', '.')) || 0 : 0;
  }

  function tsParseInt(text) {
    var t = ((text || '') + '').trim();
    var v = parseInt(t, 10);
    return isNaN(v) ? 0 : v;
  }

  function tsHasNumber(text) {
    return /(\d+(?:[.,]\d+)?)/.test(((text || '') + '').trim());
  }

  function tsApplyTier(el, classesToClear, classToAdd) {
    try {
      for (var i = 0; i < classesToClear.length; i++) el.classList.remove(classesToClear[i]);
      if (classToAdd) el.classList.add(classToAdd);
    } catch (e) { }
  }

  function tsParseSizeToGb(text) {
    try {
      var t = ((text || '') + '').replace(/\u00A0/g, ' ').trim();
      var m = t.match(/(\d+(?:[.,]\d+)?)\s*(kb|mb|gb|tb|кб|мб|гб|тб)/i);
      if (!m) return null;

      var num = parseFloat((m[1] || '0').replace(',', '.')) || 0;
      var unit = (m[2] || '').toLowerCase();

      if (unit === 'tb' || unit === 'тб') return num * 1024;
      if (unit === 'gb' || unit === 'гб') return num;
      if (unit === 'mb' || unit === 'мб') return num / 1024;
      if (unit === 'kb' || unit === 'кб') return num / (1024 * 1024);
      return 0;
    } catch (e) {
      return null;
    }
  }

  function tsResolveTorrentNode(e) {
    if (!e) return null;
    var raw = e.item || e.element;
    if (!raw) return null;
    if (raw.nodeType === 1) return raw;
    if (raw[0]) return raw[0];
    if (raw.get && typeof raw.get === 'function') return raw.get(0);
    return null;
  }

  function tsSeedTier(value) {
    if (value < TH.seeds.danger_below) return 'low-seeds';
    if (value >= TH.seeds.top_from) return 'high-seeds';
    if (value >= TH.seeds.good_from) return 'good-seeds';
    return '';
  }

  function tsBitrateTier(value) {
    if (value > TH.bitrate.danger_from) return 'very-high-bitrate';
    if (value >= TH.bitrate.orange_from) return 'mid-bitrate';
    if (value >= TH.bitrate.warn_from) return 'high-bitrate';
    return '';
  }

  function tsSizeTier(gb) {
    if (gb > TH.size.top_from_gb) return 'top-size';
    if (gb >= TH.size.high_from_gb) return 'high-size';
    if (gb >= TH.size.mid_from_gb) return 'mid-size';
    return '';
  }

  function directLabel(container) {
    var child = container.firstChild;
    while (child) {
      if (child.nodeType === 1 && child.classList && child.classList.contains('ts-label')) return child;
      child = child.nextSibling;
    }
    return null;
  }

  function valueSpan(container) {
    var spans = container.getElementsByTagName('span');
    for (var i = 0; i < spans.length; i++) {
      if (!spans[i].classList.contains('ts-label')) return spans[i];
    }
    return null;
  }

  function wrapLabel(container) {
    if (directLabel(container)) return;
    var child = container.firstChild;
    while (child) {
      var next = child.nextSibling;
      if (child.nodeType === 3 && ((child.textContent || '').replace(/\u00A0/g, ' ').trim())) {
        var wrap = document.createElement('span');
        wrap.className = 'ts-label';
        container.insertBefore(wrap, child);
        wrap.appendChild(child);
      }
      child = next;
    }
  }

  function unwrapLabel(container) {
    var label = directLabel(container);
    if (!label || !label.parentNode) return;
    var parent = label.parentNode;
    while (label.firstChild) parent.insertBefore(label.firstChild, label);
    parent.removeChild(label);
  }

  function ensureIcon(parent, svgHtml) {
    var existing = null;
    var child = parent.firstChild;
    while (child) {
      if (child.nodeType === 1 && child.classList && child.classList.contains('ts-ico')) {
        existing = child;
        break;
      }
      child = child.nextSibling;
    }
    if (existing) return existing;
    parent.insertAdjacentHTML('afterbegin', svgHtml);
    return parent.firstChild;
  }

  function removeIcons(el) {
    if (!el || !el.querySelectorAll) return;
    var icons = el.querySelectorAll('.ts-ico');
    for (var i = icons.length - 1; i >= 0; i--) {
      if (icons[i].parentNode) icons[i].parentNode.removeChild(icons[i]);
    }
  }

  function clearMetricMode(container) {
    container.classList.remove('ts-metric--both', 'ts-metric--icons');
  }

  function iconPaintClasses() {
    return ['ts-seeds', 'ts-bitrate', 'ts-grabs'].concat(allTierClasses());
  }

  function clearIconPaint(ico) {
    var classes = iconPaintClasses();
    for (var i = 0; i < classes.length; i++) ico.classList.remove(classes[i]);
  }

  function directIcon(container) {
    var child = container.firstChild;
    while (child) {
      if (child.nodeType === 1 && child.classList && child.classList.contains('ts-ico')) return child;
      child = child.nextSibling;
    }
    return null;
  }

  function syncBothIcon(container, span, marker) {
    var ico = directIcon(container);
    if (!ico) return;
    clearIconPaint(ico);
    if (!span || !isColoredBadges()) return;
    ico.classList.add(marker);
    var tiers = allTierClasses();
    for (var i = 0; i < tiers.length; i++) {
      if (span.classList.contains(tiers[i])) ico.classList.add(tiers[i]);
    }
  }

  function applyMetricIcons(root, mode) {
    METRIC_FIELDS.forEach(function (field) {
      queryMetrics(root, field.suffix).forEach(function (container) {
        var span = valueSpan(container);
        if (mode === 'text') {
          removeIcons(container);
          unwrapLabel(container);
          clearMetricMode(container);
          return;
        }
        wrapLabel(container);
        removeIcons(container);
        if (mode === 'icons') {
          if (span) ensureIcon(span, METRIC_SVGS[field.icon]);
        } else {
          ensureIcon(container, METRIC_SVGS[field.icon]);
        }
        clearMetricMode(container);
        container.classList.add(mode === 'icons' ? 'ts-metric--icons' : 'ts-metric--both');
      });
    });
  }

  function updateTorrentStyles(root) {
    try {
      applyMetricIcons(root, metricStyle());

      if (!isColoredBadges()) {
        stripBadgeClasses(root);
        return;
      }

      queryMetrics(root, '__seeds span').forEach(function (span) {
        if (span.classList.contains('ts-label')) return;
        if (!tsHasNumber(span.textContent)) return;
        span.classList.add('ts-seeds');
        tsApplyTier(span, TIER_CLASSES.seeds, tsSeedTier(tsParseInt(span.textContent)));
        syncBothIcon(span.parentNode, span, 'ts-seeds');
      });

      queryMetrics(root, '__bitrate span').forEach(function (span) {
        if (span.classList.contains('ts-label')) return;
        if (!tsHasNumber(span.textContent)) return;
        span.classList.add('ts-bitrate');
        tsApplyTier(span, TIER_CLASSES.bitrate, tsBitrateTier(tsParseFloat(span.textContent)));
        syncBothIcon(span.parentNode, span, 'ts-bitrate');
      });

      queryMetrics(root, '__grabs span').forEach(function (span) {
        if (span.classList.contains('ts-label')) return;
        if (!tsHasNumber(span.textContent)) return;
        span.classList.add('ts-grabs');
        tsApplyTier(
          span,
          TIER_CLASSES.grabs,
          tsParseInt(span.textContent) > TH.peers.high_from ? 'high-grabs' : ''
        );
        syncBothIcon(span.parentNode, span, 'ts-grabs');
      });

      queryMetrics(root, '__size').forEach(function (el) {
        el.classList.add('ts-size');
        var gb = tsParseSizeToGb(el.textContent || '');
        tsApplyTier(el, TIER_CLASSES.size, gb === null ? '' : tsSizeTier(gb));
      });
    } catch (e) {
      console.error(LOG_TAG, 'torrent update error:', e);
    }
  }

  function registerInstanceState(inst, state) {
    instanceStates.push({ inst: inst, state: state });
    if (instanceStates.length > 20) instanceStates.shift();
  }

  function getStateForInstance(inst) {
    for (var i = instanceStates.length - 1; i >= 0; i--) {
      if (instanceStates[i].inst === inst) return instanceStates[i].state;
    }
    return null;
  }

  function removeStateForInstance(inst) {
    for (var i = instanceStates.length - 1; i >= 0; i--) {
      if (instanceStates[i].inst === inst) {
        instanceStates.splice(i, 1);
      }
    }
  }

  function getActiveTorrentsContext() {
    if (typeof Lampa === 'undefined' || !Lampa.Activity || typeof Lampa.Activity.active !== 'function') {
      return null;
    }
    var act = Lampa.Activity.active();
    if (!act || act.component !== 'torrents' || !act.activity || !act.activity.component) return null;
    var inst = act.activity.component;
    return { inst: inst, state: getStateForInstance(inst) };
  }

  function takePendingBinding(params) {
    for (var i = pendingBindings.length - 1; i >= 0; i--) {
      if (pendingBindings[i].params === params) {
        var found = pendingBindings[i];
        pendingBindings.splice(i, 1);
        return found;
      }
    }
    return null;
  }

  function applyActiveTorrentsFilter() {
    try {
      var ctx = getActiveTorrentsContext();
      if (ctx && ctx.inst && typeof ctx.inst.applyFilter === 'function') {
        ctx.inst.applyFilter();
      }
    } catch (e) {
      console.error(LOG_TAG, 'apply active filter error:', e);
    }
  }

  function updateFilterButtonBadge(inst) {
    try {
      if (!inst || typeof inst.render !== 'function') return;
      var root = inst.render();
      if (!root || !root.find) return;
      var btn = root.find('.filter--filter .simple-button__value, .filter--filter .filter__value');
      if (!btn || !btn.length) return;
      btn.find('.ts-filter-pill').remove();
      var parts = [];
      var selected = getSelectedCodecs();
      if (selected.length) parts.push(getAudioFilterSummaryText(selected));
      var brMode = hideBluRayMode();
      if (brMode !== 'off') parts.push('Blu-Ray: ' + getBluRaySummaryText(brMode));
      if (!parts.length) return;
      btn.append(' <span class="ts-filter-pill">· ' + escapeHtml(parts.join(' · ')) + '</span>');
    } catch (e) {}
  }

  function removeAllAudioBadges(root) {
    var scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    var badges = scope.querySelectorAll('.ts-codec-badge');
    for (var i = badges.length - 1; i >= 0; i--) {
      if (badges[i].parentNode) badges[i].parentNode.removeChild(badges[i]);
    }
  }

  function renderAudioBadges(node, element) {
    try {
      if (!node || !node.querySelector) return;
      var ffprobeEl = node.querySelector('.torrent-item__ffprobe');
      if (!ffprobeEl) return;

      var old = ffprobeEl.querySelectorAll('.ts-codec-badge');
      for (var oi = old.length - 1; oi >= 0; oi--) {
        if (old[oi].parentNode) old[oi].parentNode.removeChild(old[oi]);
      }

      if (!isAudioBadges() || !element) return;

      var ctx = getActiveTorrentsContext();
      var state = ctx && ctx.state ? ctx.state : null;
      var analysis = getOrAnalyzeElement(element, state);
      var selected = getSelectedCodecs();
      var filterActive = selected.length > 0;
      var added = 0;

      if (analysis.status === 'verified') {
        if (analysis.codecs.length > 0) {
          for (var i = 0; i < analysis.codecs.length; i++) {
            var cid = analysis.codecs[i];
            var def = CODEC_MAP[cid];
            var label = def ? def.short : cid.toUpperCase();
            var isMatch = filterActive && selected.indexOf(cid) !== -1;
            var badge = document.createElement('div');
            badge.className = 'ts-codec-badge' + (isMatch ? ' ts-codec-badge--match' : '');
            badge.textContent = label;
            ffprobeEl.appendChild(badge);
            added++;
          }
        } else if (analysis.unknownCodecs.length > 0) {
          var unk = document.createElement('div');
          unk.className = 'ts-codec-badge';
          unk.textContent = analysis.unknownCodecs.join(', ').toUpperCase();
          ffprobeEl.appendChild(unk);
          added++;
        }
      } else if (filterActive) {
        var unv = document.createElement('div');
        unv.className = 'ts-codec-badge ts-codec-badge--unverified';
        unv.textContent = translate('audio_filter_unverified_badge');
        ffprobeEl.appendChild(unv);
        added++;
      }

      if (added > 0) ffprobeEl.classList.remove('hide');
    } catch (e) {
      console.error(LOG_TAG, 'audio badge render error:', e);
    }
  }

  function isTorrentsFilterSelectMenu(activeObj) {
    if (!activeObj || !isArray(activeObj.items) || activeObj.items.length < 3) return false;
    var hasQuality = false;
    var hasVoice = false;
    for (var i = 0; i < activeObj.items.length; i++) {
      var it = activeObj.items[i];
      if (!it) continue;
      if (it.stype === 'quality') hasQuality = true;
      if (it.stype === 'voice') hasVoice = true;
    }
    return hasQuality && hasVoice;
  }

  function openAudioCodecSubmenu(inst, state, reopenParent) {
    if (typeof Lampa === 'undefined' || !Lampa.Select) return;

    var stats = computeCodecStats(state);
    var selected = getSelectedCodecs();
    var showUnv = getShowUnverified();
    var items = [];

    items.push({
      title: translate('audio_filter_show_unverified'),
      subtitle: translate('audio_filter_unverified_count').replace('{0}', String(stats.unverified)),
      checkbox: true,
      checked: showUnv,
      tsAction: 'toggle_unverified'
    });

    items.push({
      title: translate('audio_filter_reset'),
      noselect: true,
      tsAction: 'reset_codecs'
    });

    items.push({
      title: translate('audio_filter_title'),
      separator: true
    });

    var visibleCodecs = [];
    for (var i = 0; i < CODEC_REGISTRY.length; i++) {
      var def = CODEC_REGISTRY[i];
      var count = stats.counts[def.id] || 0;
      var isChecked = selected.indexOf(def.id) !== -1;
      if (count === 0 && !isChecked) continue;
      visibleCodecs.push({
        def: def,
        count: count,
        checked: isChecked,
        order: i
      });
    }

    visibleCodecs.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.order - b.order;
    });

    if (!visibleCodecs.length) {
      items.push({
        title: translate('audio_filter_empty'),
        noselect: true,
        noenter: true
      });
    } else {
      for (var vi = 0; vi < visibleCodecs.length; vi++) {
        var entry = visibleCodecs[vi];
        items.push({
          title: entry.def.title,
          subtitle: translate('audio_filter_found_in')
            .replace('{0}', String(entry.count))
            .replace('{1}', String(stats.verified)),
          checkbox: true,
          checked: entry.checked,
          codecId: entry.def.id
        });
      }
    }

    Lampa.Select.show({
      title: translate('audio_filter_title'),
      items: items,
      onCheck: function (item) {
        if (!item) return;
        if (item.tsAction === 'toggle_unverified') {
          setShowUnverified(!!item.checked);
        } else if (item.codecId) {
          var current = getSelectedCodecs();
          var idx = current.indexOf(item.codecId);
          if (item.checked && idx === -1) current.push(item.codecId);
          else if (!item.checked && idx !== -1) current.splice(idx, 1);
          setSelectedCodecs(current);
        }
        if (inst && typeof inst.applyFilter === 'function' && (!state || !state.destroyed)) {
          inst.applyFilter();
        }
      },
      onSelect: function (item) {
        if (item && item.tsAction === 'reset_codecs') {
          setSelectedCodecs([]);
          if (inst && typeof inst.applyFilter === 'function' && (!state || !state.destroyed)) {
            inst.applyFilter();
          }
          openAudioCodecSubmenu(inst, state, reopenParent);
        }
      },
      onBack: function () {
        if (typeof reopenParent === 'function') reopenParent();
      }
    });
  }

  function openBluRaySubmenu(inst, state, reopenParent) {
    if (typeof Lampa === 'undefined' || !Lampa.Select) return;

    var current = hideBluRayMode();
    var items = [
      {
        title: translate('settings_hide_bluray_off'),
        value: 'off',
        selected: current === 'off'
      },
      {
        title: translate('settings_hide_bluray_on'),
        subtitle: 'BDMV, BD25/50/66/100, UHD BD (без Remux и BDRip)',
        value: 'discs',
        selected: current === 'discs'
      }
    ];

    Lampa.Select.show({
      title: translate('settings_hide_bluray'),
      items: items,
      onSelect: function (item) {
        if (item && item.value) {
          setHideBluRayMode(item.value);
          if (inst && typeof inst.applyFilter === 'function' && (!state || !state.destroyed)) {
            inst.applyFilter();
          }
        }
        if (typeof reopenParent === 'function') reopenParent();
      },
      onBack: function () {
        if (typeof reopenParent === 'function') reopenParent();
      }
    });
  }

  function handleSelectPreshow(event) {
    if (!event || !event.active) return;
    var activeObj = event.active;
    if (!isTorrentsFilterSelectMenu(activeObj)) return;

    var ctx = getActiveTorrentsContext();
    if (!ctx || !ctx.inst) return;

    var inst = ctx.inst;
    var state = ctx.state;

    function reopenParentMenu() {
      if (typeof Lampa === 'undefined' || !Lampa.Select) return;
      for (var k = 0; k < activeObj.items.length; k++) {
        var it = activeObj.items[k];
        if (!it) continue;
        if (it.stype === 'ts_audio') it.subtitle = getAudioFilterSummaryText();
        else if (it.stype === 'ts_bluray') it.subtitle = getBluRaySummaryText();
      }
      Lampa.Select.show(activeObj);
    }

    if (!activeObj._tsResetWrapped && typeof activeObj.onSelect === 'function') {
      var origParentOnSelect = activeObj.onSelect;
      activeObj._tsResetWrapped = true;
      activeObj.onSelect = function (a) {
        if (a && a.reset) {
          setSelectedCodecs([]);
        }
        return origParentOnSelect.apply(this, arguments);
      };
    }

    var existingAudioIdx = -1;
    var existingBluRayIdx = -1;
    var qualityIdx = -1;
    for (var i = 0; i < activeObj.items.length; i++) {
      var item = activeObj.items[i];
      if (!item) continue;
      if (item.stype === 'ts_audio') existingAudioIdx = i;
      if (item.stype === 'ts_bluray') existingBluRayIdx = i;
      if (item.stype === 'quality') qualityIdx = i;
    }

    var audioMenuItem = {
      title: translate('audio_filter_title'),
      subtitle: getAudioFilterSummaryText(),
      noselect: true,
      stype: 'ts_audio',
      onSelect: function () {
        openAudioCodecSubmenu(inst, state, reopenParentMenu);
      }
    };

    var blurayMenuItem = {
      title: translate('settings_hide_bluray'),
      subtitle: getBluRaySummaryText(),
      noselect: true,
      stype: 'ts_bluray',
      onSelect: function () {
        openBluRaySubmenu(inst, state, reopenParentMenu);
      }
    };

    if (existingAudioIdx >= 0) {
      activeObj.items[existingAudioIdx] = audioMenuItem;
    } else {
      var audioInsertAt = qualityIdx >= 0 ? qualityIdx + 1 : 1;
      activeObj.items.splice(audioInsertAt, 0, audioMenuItem);
      existingAudioIdx = audioInsertAt;
      if (existingBluRayIdx >= audioInsertAt) existingBluRayIdx++;
    }

    if (existingBluRayIdx >= 0) {
      activeObj.items[existingBluRayIdx] = blurayMenuItem;
    } else {
      activeObj.items.splice(existingAudioIdx + 1, 0, blurayMenuItem);
    }
  }

  function onTorrentResultsArrived(state, data) {
    if (!state || state.destroyed || !data || !isArray(data.Results)) return;

    state.dataRef = data;
    state.rawResults = data.Results.slice();
    state.analysisMap = {};

    // Pre-analyze inline JacRed ffprobe before torrents.js deletes element.ffprobe on render
    for (var i = 0; i < state.rawResults.length; i++) {
      getOrAnalyzeElement(state.rawResults[i], state);
    }
  }

  function ensureParserObserver() {
    if (typeof Lampa === 'undefined' || !Lampa.Parser || typeof Lampa.Parser.get !== 'function') return;
    if (Lampa.Parser.get._tsObserver) return;

    var origParserGet = Lampa.Parser.get;
    var observedGet = function (params, oncomplete, onerror) {
      var binding = takePendingBinding(params);
      if (!binding) {
        return origParserGet.apply(this, arguments);
      }
      return origParserGet.call(
        this,
        params,
        function (data) {
          if (data && isArray(data.Results)) {
            try {
              onTorrentResultsArrived(binding.state, data);
            } catch (e) {
              console.error(LOG_TAG, 'results analysis error:', e);
            }
          }
          if (oncomplete) oncomplete(data);
        },
        onerror
      );
    };
    observedGet._tsObserver = true;
    Lampa.Parser.get = observedGet;
  }

  function attachTorrentsFilterHooks() {
    if (filtersHooked) return;
    if (typeof Lampa === 'undefined' || !Lampa.Component || !Lampa.Select) return;

    filtersHooked = true;
    ensureParserObserver();

    var OrigTorrents = Lampa.Component.get('torrents');
    if (OrigTorrents && !OrigTorrents._tsWrapped) {
      var WrappedTorrents = function (object) {
        var inst = new OrigTorrents(object);
        var state = {
          dataRef: null,
          rawResults: [],
          analysisMap: {},
          destroyed: false
        };

        registerInstanceState(inst, state);

        if (typeof inst.parse === 'function') {
          var origParse = inst.parse;
          inst.parse = function () {
            ensureParserObserver();
            pendingBindings.push({ params: object, inst: inst, state: state });
            if (pendingBindings.length > 20) pendingBindings.shift();
            return origParse.apply(inst, arguments);
          };
        }

        if (typeof inst.sortResults === 'function') {
          var origSortResults = inst.sortResults;
          inst.sortResults = function () {
            if (state.dataRef && state.rawResults) {
              state.dataRef.Results = state.rawResults;
            }
            var res = origSortResults.apply(inst, arguments);
            if (state.dataRef && isArray(state.dataRef.Results)) {
              state.rawResults = state.dataRef.Results.slice();
            }
            return res;
          };
        }

        if (typeof inst.filtred === 'function') {
          var origFiltred = inst.filtred;
          inst.filtred = function () {
            if (state.dataRef && isArray(state.rawResults)) {
              state.dataRef.Results = filterTorrentList(state.rawResults, state);
              try {
                return origFiltred.apply(inst, arguments);
              } finally {
                state.dataRef.Results = state.rawResults;
              }
            }
            return origFiltred.apply(inst, arguments);
          };
        }

        if (typeof inst.selectedFilter === 'function') {
          var origSelectedFilter = inst.selectedFilter;
          inst.selectedFilter = function () {
            var res = origSelectedFilter.apply(inst, arguments);
            updateFilterButtonBadge(inst);
            return res;
          };
        }

        if (typeof inst.destroy === 'function') {
          var origDestroy = inst.destroy;
          inst.destroy = function () {
            state.destroyed = true;
            state.rawResults = [];
            state.analysisMap = {};
            state.dataRef = null;
            removeStateForInstance(inst);
            return origDestroy.apply(inst, arguments);
          };
        }

        return inst;
      };
      WrappedTorrents._tsWrapped = true;
      Lampa.Component.add('torrents', WrappedTorrents);
    }

    if (Lampa.Select.listener && typeof Lampa.Select.listener.follow === 'function') {
      Lampa.Select.listener.follow('preshow', handleSelectPreshow);
    } else if (typeof Lampa.Select.show === 'function' && !Lampa.Select._tsShowWrapped) {
      var origSelectShow = Lampa.Select.show;
      Lampa.Select._tsShowWrapped = true;
      Lampa.Select.show = function (obj) {
        try {
          handleSelectPreshow({ active: obj });
        } catch (e) {}
        return origSelectShow.call(Lampa.Select, obj);
      };
    }
  }

  function applySettingsNow() {
    injectStyles();
    if (!isAudioBadges()) removeAllAudioBadges(document);
    scheduleUpdate(0);
  }

  function applySettings() {
    try {
      if (applySettingsTimer) clearTimeout(applySettingsTimer);
    } catch (e) { }

    applySettingsTimer = setTimeout(function () {
      applySettingsTimer = null;
      applySettingsNow();
    }, 0);
  }

  function onSettingChange() {
    applySettings();
  }

  function onFilterSettingChange() {
    applySettings();
    applyActiveTorrentsFilter();
  }

  function addTranslations() {
    if (typeof Lampa === 'undefined' || !Lampa.Lang || typeof Lampa.Lang.add !== 'function') return;

    var payload = {};
    Object.keys(translations).forEach(function (key) {
      payload[config.pluginId + '_' + key] = translations[key];
    });
    Lampa.Lang.add(payload);
  }

  function addSettings() {
    if (settingsRegistered) return;
    if (typeof Lampa === 'undefined' || !Lampa.SettingsApi) return;

    settingsRegistered = true;

    Lampa.SettingsApi.addComponent({
      component: config.settingsComponent,
      name: 'Torrent Styles',
      icon:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">' +
        '<rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.5"/>' +
        '<path d="M7 10h6M7 13h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
        '<circle cx="17" cy="12" r="2" stroke="currentColor" stroke-width="1.5"/>' +
        '</svg>'
    });

    Lampa.SettingsApi.addParam({
      component: config.settingsComponent,
      param: { name: config.pluginId + '_title', type: 'title' },
      field: { name: translate('settings_title') }
    });

    Lampa.SettingsApi.addParam({
      component: config.settingsComponent,
      param: {
        name: settingKey('coloredBadges'),
        type: 'trigger',
        default: defaults.coloredBadges
      },
      field: {
        name: translate('settings_colored_badges'),
        description: translate('settings_colored_badges_desc')
      },
      onChange: onSettingChange
    });

    Lampa.SettingsApi.addParam({
      component: config.settingsComponent,
      param: {
        name: settingKey('metricStyle'),
        type: 'select',
        default: defaults.metricStyle,
        values: {
          text: translate('settings_metric_text'),
          both: translate('settings_metric_both'),
          icons: translate('settings_metric_icons')
        }
      },
      field: {
        name: translate('settings_metric_style'),
        description: translate('settings_metric_style_desc')
      },
      onChange: onSettingChange
    });

    Lampa.SettingsApi.addParam({
      component: config.settingsComponent,
      param: {
        name: settingKey('enhancedFocus'),
        type: 'trigger',
        default: defaults.enhancedFocus
      },
      field: {
        name: translate('settings_enhanced_focus'),
        description: translate('settings_enhanced_focus_desc')
      },
      onChange: onSettingChange
    });

    Lampa.SettingsApi.addParam({
      component: config.settingsComponent,
      param: {
        name: settingKey('audioBadges'),
        type: 'trigger',
        default: defaults.audioBadges
      },
      field: {
        name: translate('settings_audio_badges'),
        description: translate('settings_audio_badges_desc')
      },
      onChange: onFilterSettingChange
    });

    Lampa.SettingsApi.addParam({
      component: config.settingsComponent,
      param: {
        name: settingKey('hideBluRay'),
        type: 'select',
        default: defaults.hideBluRay,
        values: {
          off: translate('settings_hide_bluray_off'),
          discs: translate('settings_hide_bluray_on')
        }
      },
      field: {
        name: translate('settings_hide_bluray'),
        description: translate('settings_hide_bluray_desc')
      },
      onChange: onFilterSettingChange
    });
  }

  /**
   * Lampa: Listener.send('torrent', { type: 'render', element, item })
   * from src/components/torrents.js
   */
  function attachTorrentRenderHook() {
    if (torrentRenderHooked) return;
    if (typeof Lampa === 'undefined' || !Lampa.Listener || typeof Lampa.Listener.follow !== 'function') return;

    torrentRenderHooked = true;

    Lampa.Listener.follow('torrent', function (e) {
      if (!e || e.type !== 'render') return;
      var node = tsResolveTorrentNode(e);
      if (node) {
        updateTorrentStyles(node);
        renderAudioBadges(node, e.element);
      }
    });

    scheduleUpdate(0);
  }

  function registerPlugin() {
    try {
      if (typeof Lampa !== 'undefined') {
        Lampa.Manifest = Lampa.Manifest || {};
        Lampa.Manifest.plugins = Lampa.Manifest.plugins || {};

        Lampa.Manifest.plugins[config.pluginId] = {
          type: 'other',
          name: config.name,
          version: config.version,
          component: config.settingsComponent,
          description:
            'Стили списка торрентов: цветовые бейджи, иконки метрик, фокус карточек, бэйджи и фильтр аудиокодеков (JacRed ffprobe), скрытие Blu-Ray.'
        };
      }
    } catch (e) {
      console.error(LOG_TAG, 'register error:', e);
    }
  }

  function onAppReady() {
    addTranslations();
    addSettings();
    attachTorrentsFilterHooks();
    attachTorrentRenderHook();
    registerPlugin();
    applySettingsNow();
  }

  function init() {
    if (window.appready) {
      onAppReady();
    } else if (typeof Lampa !== 'undefined' && Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') onAppReady();
      });
    } else {
      setTimeout(onAppReady, 500);
    }

    console.log(LOG_TAG, 'loaded, version:', config.version);
  }

  init();
})();
