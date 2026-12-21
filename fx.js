(function () {
  'use strict';

  if (window.online_filmix) return;
  window.online_filmix = true;

  var LOG_TAG = 'Filmix';
  var FX_VERSION = '1.3.1';
  var FX_PROXY_DEFAULT = 'https://cors.jacred.stream/';
  var REQUEST_TIMEOUT = 10000;
  var HOST_TIMEOUT = 4000;
  var PROFILE_TIMEOUT = 8000;
  var SEASON_RX = /s(\d+)e(\d+?)_\d+\.mp4/i;

  var unic_id = Lampa.Storage.get('fxapi_uid', '');
  if (!unic_id) {
    unic_id = Lampa.Utils.uid(16);
    Lampa.Storage.set('fxapi_uid', unic_id);
  }

  // shortcut: fixed host list instead of ap.gnft.pro/server.json, switch to it if these hosts rotate.
  var API_HOSTS = ['http://filmixapp.cyou', 'http://fxapp.biz', 'http://filmixapp.vip'];
  var APK_DEFAULT = '2.2.13';
  var ping_auth;

  function getToken() {
    return Lampa.Storage.get('fxapi_token', '');
  }

  function devToken(token) {
    token = typeof token === 'string' ? token : getToken();
    return 'app_lang=ru_RU&user_dev_apk=' + encodeURIComponent(Lampa.Storage.get('fxapi_apk', APK_DEFAULT)) + '&user_dev_id=' + unic_id +
      '&user_dev_name=Xiaomi+24069PC21G&user_dev_os=12&user_dev_token=' + token +
      '&user_dev_vendor=Xiaomi';
  }

  function getProxyUrl() {
    var url = Lampa.Storage.get('fxapi_proxy', FX_PROXY_DEFAULT) || FX_PROXY_DEFAULT;

    if (url.charAt(url.length - 1) !== '/') url += '/';

    return url;
  }

  function apiHosts() {
    var last = Lampa.Storage.get('fxapi_host', '');
    var pinned = Lampa.Storage.get('fxapi_api', '');

    return API_HOSTS.slice().sort(function (a, b) {
      return ((b === pinned) - (a === pinned)) || ((b === last) - (a === last));
    });
  }

  function isTrue(v) {
    return v === true || v === 1 || v === '1' || ('' + v).toLowerCase() === 'true';
  }

  // GET api/v2/<path>?<query>&<device params>, tries every host until one answers; remembers the working one.
  function apiGet(network, path, query, token, ok, fail) {
    var hosts = apiHosts();
    var i = 0;

    (function next() {
      // dead host must not eat the whole request timeout: short attempt, the last host gets the full one
      network.timeout(i < hosts.length - 1 ? HOST_TIMEOUT : REQUEST_TIMEOUT);

      var url = getProxyUrl() + hosts[i] + '/api/v2/' + path;

      if (query) url = Lampa.Utils.addUrlComponent(url, query);
      url = Lampa.Utils.addUrlComponent(url, devToken(token));

      network.silent(url, function (json) {
        Lampa.Storage.set('fxapi_host', hosts[i]);
        ok(json);
      }, function (a, c) {
        if (++i < hosts.length) next();
        else if (fail) fail(a, c);
      });
    })();
  }

  // POST form data; same host order, host is already known good from the GETs.
  function apiPost(network, path, data, ok, fail) {
    var host = apiHosts()[0];
    var url = Lampa.Utils.addUrlComponent(getProxyUrl() + host + '/api/v2/' + path, devToken());

    network.silent(url, function (json) {
      if (ok) ok(json);
    }, function (a, c) {
      if (fail) fail(a, c);
    }, data);
  }

  function proxyPhotoUrl(url) {
    if (!url) return '';

    if (url.indexOf('//') === 0) url = 'https:' + url;
    else if (url.charAt(0) === '/') return getProxyUrl() + apiHosts()[0] + url;
    else if (url.indexOf('http://') === 0) url = 'https://' + url.substring(7);

    if (url.indexOf('filmix') > -1 || url.indexOf('thumbs.') > -1) {
      return getProxyUrl() + url;
    }

    return url;
  }

  function isPlaylistMap(playlist) {
    return playlist && !Array.isArray(playlist) && Object.keys(playlist).length > 0;
  }

  function normalizePostResponse(data) {
    if (!data || !data.player_links) return data;

    var pl = data.player_links;

    if (Array.isArray(pl.playlist) && !pl.playlist.length) {
      pl.playlist = null;
    }

    return data;
  }

  function seasonLabel(key) {
    return key === '-1' ? '1' : key;
  }

  function playlistSeasonKeys(playlist) {
    if (!isPlaylistMap(playlist)) return [];

    return Object.keys(playlist).sort(function (a, b) {
      return parseInt(a, 10) - parseInt(b, 10);
    });
  }

  function episodeMap(episode_voice) {
    if (!episode_voice) return {};

    if (Array.isArray(episode_voice)) {
      var mapped = {};

      for (var i = 0; i < episode_voice.length; i++) {
        mapped[String(i + 1)] = episode_voice[i];
      }

      return mapped;
    }

    return episode_voice;
  }

  function isBlockedTranslation(name) {
    return typeof name === 'string' && name.toLowerCase().indexOf('заблокировано ') === 0;
  }

  function hasStreamLinks(data) {
    var pl = data && data.player_links;
    if (!pl) return false;
    if (pl.movie && pl.movie.length) return true;
    if (isPlaylistMap(pl.playlist)) return true;
    return false;
  }

  function getProDaysLeft(proDate) {
    if (proDate == null || proDate === '') return null;

    if (typeof proDate === 'number') {
      var ms = proDate > 9999999999 ? proDate : proDate * 1000;
      return Math.max(0, Math.ceil((ms - Date.now()) / 86400000));
    }

    var str = ('' + proDate).trim();
    var match = str.match(/(\d{2})\.(\d{2})\.(\d{4})/);

    if (match) str = match[3] + '-' + match[2] + '-' + match[1];

    var ts = Date.parse(str);

    if (isNaN(ts)) return null;

    return Math.max(0, Math.ceil((ts - Date.now()) / 86400000));
  }

  function normalizeProfile(raw) {
    if (!raw || typeof raw !== 'object') return null;

    var user = raw.user_data || raw;

    if (!user || typeof user !== 'object') return null;

    var login = user.login || user.user_login || '';
    var name = user.display_name || user.name || user.username || login;

    if (!login && !name) return null;

    var photo = user.avatar || user.photo || user.avatar_url || user.user_photo || user.img || user.foto || user.image || user.avatarUrl || '';

    photo = proxyPhotoUrl(photo);

    var proDays = null;
    var directDays = user.pro_days != null ? user.pro_days : (user.days_left != null ? user.days_left : (user.days != null ? user.days : user.day_count));

    if (directDays != null && directDays !== '') {
      proDays = parseInt(directDays, 10);
      if (isNaN(proDays)) proDays = null;
    }

    if (proDays == null && user.pro_date) proDays = getProDaysLeft(user.pro_date);

    return {
      login: login,
      name: name,
      photo: photo,
      is_pro: isTrue(user.is_pro),
      is_pro_plus: isTrue(user.is_pro_plus),
      pro_date: user.pro_date || '',
      pro_days: proDays,
      quality: isTrue(user.is_pro_plus) ? 2160 : (isTrue(user.is_pro) ? 1080 : 720),
      videoserver: user.videoserver || '',
      email: user.email || user.mail || '',
      id: user.id || user.user_id || ''
    };
  }

  function applyQualityFromProfile(user) {
    window.fxapi.max_qualitie = 720;

    if (isTrue(user.is_pro_plus)) window.fxapi.max_qualitie = 2160;
    else if (isTrue(user.is_pro)) window.fxapi.max_qualitie = 1080;
  }

  function getSubscriptionLabel(profile) {
    if (!profile) return Lampa.Lang.translate('filmix_sub_free');

    if (profile.is_pro_plus) return 'PRO+';
    if (profile.is_pro) return 'PRO';

    return Lampa.Lang.translate('filmix_sub_free');
  }

  function renderFxProfile() {
    var box = $('[data-name="fxapi_profile"]');

    if (!box.length) return;

    var profile = normalizeProfile(Lampa.Storage.get('fxapi_status', {}));
    var html = '';

    if (!profile) {
      html = '<div class="fxapi-profile fxapi-profile--empty">' + Lampa.Lang.translate('filmix_nodevice') + '</div>';
    } else {
      var rows = [];
      var badge = getSubscriptionLabel(profile);

      rows.push('<div class="fxapi-profile__badge">' + badge + '</div>');

      if ((profile.is_pro || profile.is_pro_plus) && profile.pro_days != null) {
        rows.push(Lampa.Lang.translate('filmix_sub_days') + ': <b>' + profile.pro_days + '</b>');
      }

      if ((profile.is_pro || profile.is_pro_plus) && profile.pro_date) {
        rows.push(Lampa.Lang.translate('filmix_pro_until') + ' ' + profile.pro_date);
      }

      rows.push(Lampa.Lang.translate('filmix_max_quality') + ': <b>' + profile.quality + 'p</b>');

      if (profile.videoserver) {
        rows.push(Lampa.Lang.translate('filmix_video_server') + ': ' + profile.videoserver);
      }

      if (profile.email) {
        rows.push(profile.email);
      }

      var avatarLetter = (profile.name || profile.login).charAt(0).toUpperCase();
      var avatar = profile.photo
        ? '<img src="' + profile.photo + '" alt="">'
        : '<div class="fxapi-profile__placeholder">' + avatarLetter + '</div>';

      html = '<div class="fxapi-profile">' +
        '<div class="fxapi-profile__wrap">' +
        '<div class="fxapi-profile__avatar">' + avatar + '</div>' +
        '<div class="fxapi-profile__body">' +
        '<div class="fxapi-profile__title">' + (profile.name || profile.login) + '</div>' +
        (profile.login && profile.login !== profile.name ? '<div class="fxapi-profile__login">@' + profile.login + '</div>' : '') +
        '<div class="fxapi-profile__meta">' + rows.join('<br>') + '</div>' +
        '</div></div></div>';
    }

    box.html(html);

    box.find('img').on('error', function () {
      var letter = box.find('.fxapi-profile__title').text().charAt(0).toUpperCase() || '?';
      $(this).replaceWith('<div class="fxapi-profile__placeholder">' + letter + '</div>');
    });
  }

  function fetchUserProfile(token, callback, onError) {
    var network = new Lampa.Reguest();

    network.timeout(PROFILE_TIMEOUT);
    apiGet(network, 'user_profile', '', token, function (json) {
      if (json && json.user_data) {
        applyQualityFromProfile(json.user_data);
        Lampa.Storage.set('fxapi_status', json.user_data);

        var profile = normalizeProfile(json);

        if (callback) callback(profile, json.user_data);
      } else {
        Lampa.Storage.set('fxapi_status', {});
        window.fxapi.max_qualitie = 720;
        window.fxapi.is_max_qualitie = false;

        if (callback) callback(null);
      }

      renderFxProfile();
    }, function (a, c) {
      if (onError) onError(a, c);
      else Lampa.Noty.show(network.errorDecode(a, c));
    });
  }

  function maxAllowedQuality() {
    return window.fxapi.max_qualitie;
  }

  function filterAllowedQualities(qualities) {
    var cap = maxAllowedQuality();

    return (qualities || []).filter(function (q) {
      return q > 0 && q <= cap;
    });
  }

  function parseLinkQualities(link) {
    var match = link && link.match(/\[([\d,\s]*)\]/);
    if (!match) return [];

    return filterAllowedQualities(match[1].split(',').map(function (q) {
      return parseInt(q, 10);
    }));
  }

  function maxQuality(list) {
    if (!list || !list.length) return 0;
    return Math.max.apply(null, list);
  }

  function parseSeasonNumber(key) {
    return parseInt(key === '-1' ? '1' : key, 10);
  }

  function parseEpisodeNumbers(link, seasonNum, episodeId) {
    var episodeNum = parseInt(episodeId, 10);
    var season = seasonNum;
    var match = link.slice(link.lastIndexOf('/') + 1).match(SEASON_RX);

    if (match) {
      season = parseInt(match[1], 10);
      episodeNum = parseInt(match[2], 10);
    } else if (isNaN(episodeNum)) {
      return null;
    }

    return { season: season, episode: episodeNum };
  }

  function normalizeStreamQualities(list) {
    var cap = maxAllowedQuality();
    var seen = {};
    var out = [];

    (list || []).forEach(function (q) {
      q = parseInt(q, 10);
      if (q > 0 && q <= cap && !seen[q]) {
        seen[q] = true;
        out.push(q);
      }
    });

    return out.sort(function (a, b) {
      return b - a;
    });
  }

  function parsePlayQuality(playQuality, availableQualities) {
    var qualities = normalizeStreamQualities(availableQualities);

    if (!qualities.length) return 0;

    var quality = parseInt(playQuality, 10);

    if (!isNaN(quality) && qualities.indexOf(quality) !== -1) {
      return quality;
    }

    return qualities[0];
  }

  function streamUrl(linkTemplate, quality) {
    var query = streamQuery(linkTemplate);
    var path = linkTemplate.split('?')[0];

    return path.replace('%s.mp4', quality + '.mp4') + query;
  }

  function streamQuery(linkTemplate) {
    var parts = linkTemplate.split('?');

    return parts.length > 1 ? '?' + parts.slice(1).join('?') : '';
  }

  function buildQualityMap(linkTemplate, availableQualities, playQuality) {
    if (!linkTemplate) return { file: '', quality: false };

    var qualities = normalizeStreamQualities(availableQualities);
    if (!qualities.length) return { file: '', quality: false };

    var selected = parsePlayQuality(playQuality, qualities);
    var quality = {};

    qualities.forEach(function (q) {
      quality[q + 'p'] = streamUrl(linkTemplate, q);
    });

    return {
      file: quality[selected + 'p'] || streamUrl(linkTemplate, selected),
      quality: quality
    };
  }

  function syncChoiceVoice(choice, filter_items) {
    if (choice.voice_name) {
      var index = filter_items.voice.map(function (v) {
        return v.toLowerCase();
      }).indexOf(choice.voice_name.toLowerCase());

      if (index === -1) choice.voice = 0;
      else if (index !== choice.voice) choice.voice = index;
    }

    if (choice.voice >= filter_items.voice.length) choice.voice = 0;
    if (filter_items.voice.length) choice.voice_name = filter_items.voice[choice.voice] || '';
  }

  function emptyChoice() {
    return { season: 0, voice: 0, voice_name: '' };
  }

  function movieYear(movie) {
    return parseInt(((movie.release_date || movie.first_air_date || '0000') + '').slice(0, 4));
  }

  if (!window.fxapi) {
    window.fxapi = {
      max_qualitie: 720,
      is_max_qualitie: false
    };
  }

  function fxapi(component, _object) {
    var network = new Lampa.Reguest();
    var catalog = null;
    var movies = [];
    var results = null;
    var object = _object;
    var wait_similars;
    var postId = '';
    var post = null;
    var filter_items = {};
    var choice = emptyChoice();

    this.search = function (_object, sim) {
      if (wait_similars) this.find(sim[0].id);
    };

    function normalizeString(str) {
      return str.toLowerCase().replace(/[^a-zа-я0-9]/g, '');
    }

    function currentSeasonKey() {
      if (!catalog || !catalog.seasonKeys.length) return '';

      return catalog.seasonKeys[choice.season] || catalog.seasonKeys[0];
    }

    function currentVoiceName() {
      return filter_items.voice[choice.voice] || '';
    }

    function refreshView(saveChoice) {
      filter();
      append(filtred());
      if (saveChoice !== false) component.saveChoice(choice);
    }

    this.searchByTitle = function (_object, query) {
      var _this = this;

      object = _object;
      var year = movieYear(object.movie);
      var orig = object.movie.original_name || object.movie.original_title;
      network.clear();
      network.timeout(REQUEST_TIMEOUT);
      apiGet(network, 'search', 'story=' + encodeURIComponent(query), undefined, function (json) {
        if (!json || !Array.isArray(json)) {
          component.doesNotAnswer();
          return;
        }

        var cards = json.filter(function (c) {
          c.year = parseInt(c.year || c.alt_name.split('-').pop());
          return c.year > year - 2 && c.year < year + 2;
        });
        var normOrig = normalizeString(orig);
        var card = cards.find(function (c) {
          return c.year == year && normalizeString(c.original_title) == normOrig;
        });

        if (!card) {
          card = cards.find(function (c) {
            return normalizeString(c.original_title) == normOrig;
          });
        }

        if (!card && cards.length == 1) card = cards[0];
        if (card) _this.find(card.id);
        else if (json.length) {
          wait_similars = true;
          component.similars(json);
          component.loading(false);
        } else component.doesNotAnswer();
      }, function () {
        component.doesNotAnswer();
      });
    };

    this.find = function (filmix_id) {
      var token = getToken();

      if (!window.fxapi.is_max_qualitie && token) {
        window.fxapi.is_max_qualitie = true;
        network.clear();
        network.timeout(REQUEST_TIMEOUT);
        apiGet(network, 'user_profile', '', token, function (found) {
          if (found && found.user_data) applyQualityFromProfile(found.user_data);
          loadPost(filmix_id);
        }, function () {
          loadPost(filmix_id);
        });
      } else {
        loadPost(filmix_id);
      }
    };

    function loadPost(filmix_id) {
      network.clear();
      network.timeout(REQUEST_TIMEOUT);
      apiGet(network, 'post/' + filmix_id, '', undefined, function (found) {
        found = normalizePostResponse(found);

        if (found && hasStreamLinks(found)) {
          postId = filmix_id;
          post = found;
          component.extraMenu = accountMenu;
          success(found);
          component.loading(false);
        } else if (found && found.id) component.empty(Lampa.Lang.translate('online_nostreams'));
        else component.doesNotAnswer();
      }, function () {
        component.doesNotAnswer();
      });
    }

    this.extendChoice = function (saved) {
      Lampa.Arrays.extend(choice, saved, true);
    };

    this.reset = function () {
      component.reset();
      choice = emptyChoice();
      refreshView();
    };

    this.filter = function (type, a, b) {
      choice[a.stype] = b.index;
      if (a.stype == 'voice') choice.voice_name = filter_items.voice[b.index];
      component.reset();
      refreshView();
    };

    this.destroy = function () {
      network.clear();
      results = null;
      catalog = null;
    };

    function success(json) {
      results = json;
      buildCatalog(json);
      refreshView(false);
    }

    function buildCatalog(data) {
      catalog = {
        type: 'empty',
        seasonKeys: [],
        voicesBySeason: {},
        episodes: {}
      };
      movies = [];

      var pl_links = data.player_links;

      if (isPlaylistMap(pl_links.playlist)) {
        catalog.type = 'series';
        catalog.seasonKeys = playlistSeasonKeys(pl_links.playlist);

        catalog.seasonKeys.forEach(function (seasonKey) {
          var voices = pl_links.playlist[seasonKey];
          var voiceNames = [];
          var voiceMap = {};

          for (var voiceName in voices) {
            voiceNames.push(voiceName);
            voiceMap[voiceName] = {};

            var episodes = episodeMap(voices[voiceName]);

            for (var episodeId in episodes) {
              var file_episod = episodes[episodeId];
              if (!file_episod || !file_episod.link) continue;

              var declared = normalizeStreamQualities(file_episod.qualities);
              if (!declared.length) continue;

              var numbers = parseEpisodeNumbers(
                streamUrl(file_episod.link, declared[0]),
                parseSeasonNumber(seasonKey),
                episodeId
              );

              if (!numbers) continue;

              voiceMap[voiceName][numbers.episode] = {
                seasonKey: seasonKey,
                voiceName: voiceName,
                season: numbers.season,
                episode: numbers.episode,
                linkTemplate: file_episod.link,
                qualities: declared
              };
            }
          }

          catalog.voicesBySeason[seasonKey] = voiceNames;
          catalog.episodes[seasonKey] = voiceMap;
        });
      } else if (pl_links.movie && pl_links.movie.length) {
        catalog.type = 'movie';

        for (var movieId in pl_links.movie) {
          var movieFile = pl_links.movie[movieId];
          if (isBlockedTranslation(movieFile.translation)) continue;

          var movieQualities = normalizeStreamQualities(parseLinkQualities(movieFile.link));
          if (!movieQualities.length) continue;

          movies.push({
            translation: movieFile.translation,
            linkTemplate: movieFile.link.replace(/_\[([\d,\s]*)\]\.mp4/i, '_%s.mp4'),
            qualities: movieQualities
          });
        }
      }
    }

    function getEpisodeEntry(element) {
      if (!element.season || !element.voice_name) return null;

      var seasonKey = currentSeasonKey();
      var voiceEpisodes = catalog &&
        catalog.episodes[seasonKey] &&
        catalog.episodes[seasonKey][element.voice_name];

      if (!voiceEpisodes || !voiceEpisodes[element.episode]) return null;

      var raw = voiceEpisodes[element.episode];
      var qualities = normalizeStreamQualities(raw.qualities);

      return {
        linkTemplate: raw.linkTemplate,
        qualities: qualities,
        max_quality: qualities.length ? qualities[0] : 0
      };
    }

    function getMovieEntry(element) {
      var movie = movies[element.translation - 1];
      if (!movie) return null;

      var qualities = normalizeStreamQualities(movie.qualities);

      return {
        linkTemplate: movie.linkTemplate,
        qualities: qualities,
        max_quality: qualities.length ? qualities[0] : 0,
        translation: movie.translation
      };
    }

    function getFile(element, playQuality) {
      var entry = element.season ? getEpisodeEntry(element) : getMovieEntry(element);

      if (!entry || !entry.linkTemplate || !entry.qualities.length) {
        return { file: '', quality: false };
      }

      if (playQuality == null || playQuality === '') {
        playQuality = element.max_quality || entry.max_quality;
      }

      return buildQualityMap(entry.linkTemplate, entry.qualities, playQuality);
    }

    function filter() {
      filter_items = { season: [], voice: [], voice_info: [] };

      if (!results) return;

      if (catalog && catalog.type === 'series') {
        var seasonPrefix = Lampa.Lang.translate('torrent_serial_season') + ' ';

        catalog.seasonKeys.forEach(function (key) {
          filter_items.season.push(seasonPrefix + seasonLabel(key));
        });

        var seasonKey = currentSeasonKey();
        var voiceNames = catalog.voicesBySeason[seasonKey] || [];

        voiceNames.forEach(function (voiceName, index) {
          filter_items.voice.push(voiceName);
          filter_items.voice_info.push({ id: index + 1 });
        });
      }

      syncChoiceVoice(choice, filter_items);
      component.filter(filter_items, choice);
    }

    function filtred() {
      var items = [];

      if (!catalog) return items;

      if (catalog.type === 'series') {
        var seasonKey = currentSeasonKey();
        var voiceName = currentVoiceName();
        var voiceEpisodes = catalog.episodes[seasonKey] && catalog.episodes[seasonKey][voiceName];

        if (!voiceEpisodes) return items;

        var episodeLabel = Lampa.Lang.translate('torrent_serial_episode');
        var voiceInfo = filter_items.voice_info[choice.voice];
        if (!voiceInfo) return items;

        Object.keys(voiceEpisodes).sort(function (a, b) {
          return parseInt(a, 10) - parseInt(b, 10);
        }).forEach(function (episodeNum) {
          var raw = voiceEpisodes[episodeNum];
          var qualities = normalizeStreamQualities(raw.qualities);
          var max_quality = qualities.length ? qualities[0] : 0;

          if (!max_quality) return;

          items.push({
            episode: parseInt(raw.episode, 10),
            season: raw.season,
            title: episodeLabel + ' ' + raw.episode,
            max_quality: max_quality,
            qualitys: qualities,
            quality: max_quality + 'p ',
            translation: voiceInfo.id,
            voice_name: voiceName,
            info: voiceName
          });
        });
      } else if (catalog.type === 'movie') {
        movies.forEach(function (movie, index) {
          var qualities = normalizeStreamQualities(movie.qualities);
          var max_quality = qualities.length ? qualities[0] : 0;
          if (!max_quality) return;

          items.push({
            title: movie.translation,
            max_quality: max_quality,
            quality: max_quality + 'p ',
            qualitys: qualities,
            translation: index + 1,
            voice_name: movie.translation
          });
        });
      }

      return items;
    }

    function toggleAccount(path, flag, onText, offText) {
      if (!getToken()) {
        Lampa.Noty.show(Lampa.Lang.translate('filmix_nodevice'));
        return;
      }

      apiGet(new Lampa.Reguest(), path + '/' + postId, '', undefined, function () {
        post[flag] = isTrue(post[flag]) ? 'False' : 'True';
        Lampa.Noty.show(Lampa.Lang.translate(isTrue(post[flag]) ? onText : offText));
      }, function () {
        Lampa.Noty.show(Lampa.Lang.translate('fxapi_sync_fail'));
      });
    }

    // Extra context-menu entries, only meaningful for a paired account.
    function accountMenu() {
      if (!getToken() || !post) return [];

      return [{
        title: Lampa.Lang.translate(isTrue(post.favorited) ? 'fxapi_fav_remove' : 'fxapi_fav_add'),
        onSelect: function () {
          toggleAccount('toggle_fav', 'favorited', 'fxapi_fav_added', 'fxapi_fav_removed');
        }
      }, {
        title: Lampa.Lang.translate(isTrue(post.watch_later) ? 'fxapi_wl_remove' : 'fxapi_wl_add'),
        onSelect: function () {
          toggleAccount('toggle_wl', 'watch_later', 'fxapi_wl_added', 'fxapi_wl_removed');
        }
      }];
    }

    // Report progress to the Filmix account (add_watched), at most once per 30s per element.
    function syncProgress(element) {
      var timeline = element.timeline;

      if (!timeline || timeline.fxapi || !getToken()) return;
      timeline.fxapi = true;

      var prev = timeline.handler;

      timeline.handler = function (percent, time, duration) {
        if (prev) prev(percent, time, duration);

        var now = Date.now();

        if (!(time > 0) || now - (element.push_at || 0) < 30000) return;
        element.push_at = now;

        apiPost(new Lampa.Reguest(), 'add_watched', {
          id: postId,
          translation: element.voice_name || '',
          season: element.season || '',
          episode: element.episode || '',
          time: Math.round(time),
          quality: element.max_quality || '',
          add_watched: 'true'
        });
      };
    }

    function toPlayElement(element) {
      syncProgress(element);
      var extra = getFile(element);

      return {
        title: element.title,
        url: extra.file,
        quality: extra.quality,
        timeline: element.timeline,
        callback: element.mark
      };
    }

    function append(items) {
      if (!items.length) {
        component.doesNotAnswer();
        return;
      }

      component.reset();
      component.draw(items, {
        similars: wait_similars,
        onEnter: function onEnter(item) {
          var extra = getFile(item);

          if (!extra.file) {
            Lampa.Noty.show(Lampa.Lang.translate('online_nolink'));
            return;
          }

          var playlist = item.season ? items.map(toPlayElement) : [toPlayElement(item)];
          // Play the clicked item, not playlist[0]; `first` is a separate object so first.playlist is not circular.
          var first = toPlayElement(item);

          if (playlist.length > 1) first.playlist = playlist;
          Lampa.Player.play(first);
          Lampa.Player.playlist(playlist);
          item.mark();
        },
        onContextMenu: function onContextMenu(item, html, data, call) {
          call(getFile(item));
        }
      });
    }
  }

  // Shared setup extracted so the pattern is consistent across all three online plugins.
  // Explorer expects: object.movie, object.source (optional), object.params (optional).
  // Filter expects: object.search, object.movie, object.search_one, object.search_two — all
  // provided by the Activity.push() call that launches this component.
  function createOnlineComponents(object) {
    return {
      network: new Lampa.Reguest(),
      scroll: new Lampa.Scroll({ mask: true, over: true }),
      files: new Lampa.Explorer(object),
      filter: new Lampa.Filter(object)
    };
  }

  function component(object) {
    var _c = createOnlineComponents(object);
    var network = _c.network;
    var scroll = _c.scroll;
    var files = _c.files;
    var filter = _c.filter;
    var sources = {
      fxapi: fxapi
    };
    var last;
    var extended;
    var selected_id;
    var source;
    var balanser = 'fxapi';
    var initialized;
    var balanser_timer;
    var images = [];
    var filter_translate = {
      season: Lampa.Lang.translate('torrent_serial_season'),
      voice: Lampa.Lang.translate('torrent_parser_voice'),
      source: Lampa.Lang.translate('settings_rest_source')
    };

    this.initialize = function () {
      var _this = this;

      source = this.createSource();

      filter.onSearch = function (value) {
        Lampa.Activity.replace({
          search: value,
          clarification: true
        });
      };

      filter.onBack = function () {
        _this.start();
      };

      filter.render().find('.selector').on('hover:enter', function () {
        clearInterval(balanser_timer);
      });

      filter.onSelect = function (type, a, b) {
        if (type == 'filter') {
          if (a.reset) {
            if (extended) source.reset();
            else _this.start();
          } else {
            source.filter(type, a, b);
          }
        } else if (type == 'sort') {
          Lampa.Select.close();
        }
      };

      if (filter.addButtonBack) filter.addButtonBack();
      filter.render().find('.filter--sort').remove();
      files.appendFiles(scroll.render());
      files.appendHead(filter.render());
      scroll.body().addClass('torrent-list');
      scroll.minus(files.render().find('.explorer__files-head'));
      this.search();
    };

    this.createSource = function () {
      return new sources[balanser](this, object);
    };

    /**
     * Подготовка
     */


    this.create = function () {
      return this.render();
    };
    /**
     * Начать поиск
     */


    this.search = function () {
      this.activity.loader(true);
      this.find();
    };

    this.find = function () {
      if (source.searchByTitle) {
        this.extendChoice();
        source.searchByTitle(object, object.search || object.movie.original_title || object.movie.original_name || object.movie.title || object.movie.name);
      }
    };

    this.getChoice = function (for_balanser) {
      var data = Lampa.Storage.cache('online_choice_' + (for_balanser || balanser), 3000, {});
      var save = data[selected_id || object.movie.id] || {};
      Lampa.Arrays.extend(save, {
        season: 0,
        voice: 0,
        voice_name: '',
        voice_id: 0,
        episodes_view: {},
        movie_view: ''
      });
      return save;
    };

    this.extendChoice = function () {
      extended = true;
      source.extendChoice(this.getChoice());
    };

    this.saveChoice = function (choice, for_balanser) {
      var data = Lampa.Storage.cache('online_choice_' + (for_balanser || balanser), 3000, {});
      data[selected_id || object.movie.id] = choice;
      Lampa.Storage.set('online_choice_' + (for_balanser || balanser), data);
    };
    /**
     * Есть похожие карточки
     * @param {Object} json
     */


    this.similars = function (json) {
      var _this3 = this;

      json.forEach(function (elem) {
        var info = [];
        var year = ((elem.start_date || elem.year || '') + '').slice(0, 4);
        if (elem.rating && elem.rating !== 'null' && elem.filmId) info.push(Lampa.Template.get('online_prestige_rate', {
          rate: elem.rating
        }, true));
        if (year) info.push(year);

        if (elem.countries && elem.countries.length) {
          info.push((elem.filmId ? elem.countries.map(function (c) {
            return c.country;
          }) : elem.countries).join(', '));
        }

        if (elem.categories && elem.categories.length) {
          info.push(elem.categories.slice(0, 4).join(', '));
        }

        var name = elem.title || elem.ru_title || elem.en_title || elem.nameRu || elem.nameEn;
        var orig = elem.orig_title || elem.nameEn || '';
        elem.title = name + (orig && orig !== name ? ' / ' + orig : '');
        elem.time = elem.filmLength || '';
        elem.info = info.join('<span class="online-prestige-split">●</span>');
        var item = Lampa.Template.get('online_prestige_folder', elem);
        item.on('hover:enter', function () {
          _this3.activity.loader(true);

          _this3.reset();

          object.search_date = year;
          selected_id = elem.id;

          _this3.extendChoice();

          if (source.search) {
            source.search(object, [elem]);
          } else {
            _this3.doesNotAnswer();
          }
        }).on('hover:focus', function (e) {
          last = e.target;
          scroll.update($(e.target), true);
        });
        scroll.append(item);
      });
    };

    this.clearImages = function () {
      images.forEach(function (img) {
        img.onerror = function () { };
        img.onload = function () { };
        img.src = '';
      });
      images = [];
    };
    /**
     * Очистить список файлов
     */


    this.reset = function () {
      last = false;
      clearInterval(balanser_timer);
      network.clear();
      this.clearImages();
      scroll.render().find('.empty').remove();
      scroll.clear();
    };
    /**
     * Загрузка
     */


    this.loading = function (status) {
      if (status) this.activity.loader(true);
      else {
        this.activity.loader(false);
        this.activity.toggle();
      }
    };
    /**
     * Построить фильтр
     */


    this.filter = function (filter_items, choice) {
      var _this4 = this;

      var select = [];

      var add = function add(type, title) {
        var need = _this4.getChoice();

        var items = filter_items[type];
        var subitems = [];
        var value = need[type];
        items.forEach(function (name, i) {
          subitems.push({
            title: name,
            selected: value == i,
            index: i
          });
        });
        select.push({
          title: title,
          subtitle: items[value],
          items: subitems,
          stype: type
        });
      };

      select.push({
        title: Lampa.Lang.translate('torrent_parser_reset'),
        reset: true
      });
      this.saveChoice(choice);
      if (filter_items.voice && filter_items.voice.length) add('voice', Lampa.Lang.translate('torrent_parser_voice'));
      if (filter_items.season && filter_items.season.length) add('season', Lampa.Lang.translate('torrent_serial_season'));
      filter.set('filter', select);
      this.selected(filter_items);
    };
    /**
     * Закрыть фильтр
     */


    this.closeFilter = function () {
      if ($('body').hasClass('selectbox--open')) Lampa.Select.close();
    };
    /**
     * Показать что выбрано в фильтре
     */


    this.selected = function (filter_items) {
      var need = this.getChoice(),
        select = [];

      for (var i in need) {
        if (filter_items[i] && filter_items[i].length) {
          if (i == 'voice') {
            select.push(filter_translate[i] + ': ' + filter_items[i][need[i]]);
          } else if (i !== 'source') {
            if (filter_items.season.length >= 1) {
              select.push(filter_translate.season + ': ' + filter_items[i][need[i]]);
            }
          }
        }
      }

      filter.chosen('filter', select);
      filter.chosen('sort', [balanser]);
    };

    this.getEpisodes = function (season, call) {
      var episodes = [];

      if (typeof object.movie.id == 'number' && object.movie.name) {
        var tmdburl = 'tv/' + object.movie.id + '/season/' + season + '?api_key=' + Lampa.TMDB.key() + '&language=' + Lampa.Storage.get('language', 'ru');
        var baseurl = Lampa.TMDB.api(tmdburl);
        network.timeout(1000 * 10);
        network["native"](baseurl, function (data) {
          episodes = data.episodes || [];
          call(episodes);
        }, function (a, c) {
          call(episodes);
        });
      } else call(episodes);
    };
    /**
     * Добавить элементы в список
     */


    this.append = function (item) {
      item.on('hover:focus', function (e) {
        last = e.target;
        scroll.update($(e.target), true);
      });
      scroll.append(item);
    };

    this.watched = function (set) {
      var file_id = Lampa.Utils.hash(object.movie.number_of_seasons ? object.movie.original_name : object.movie.original_title);
      var watched = Lampa.Storage.cache('online_watched_last', 5000, {});

      if (set) {
        if (!watched[file_id]) watched[file_id] = {};
        Lampa.Arrays.extend(watched[file_id], set, true);
        Lampa.Storage.set('online_watched_last', watched);
      } else {
        return watched[file_id];
      }
    };

    /**
     * Отрисовка файлов
     */


    this.draw = function (items) {
      var _this5 = this;

      var params = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {};
      if (!items.length) return this.empty();
      this.getEpisodes(items[0].season, function (episodes) {
        var viewed = Lampa.Storage.cache('online_view', 5000, []);
        var serial = object.movie.name ? true : false;

        var choice = _this5.getChoice();

        var fully = window.innerWidth > 480;
        var scroll_to_element = false;
        var scroll_to_mark = false;
        items.forEach(function (element, index) {
          var episode = serial && episodes.length && !params.similars ? episodes.find(function (e) {
            return e.episode_number == element.episode;
          }) : false;
          var episode_num = element.episode || index + 1;
          var episode_last = choice.episodes_view[element.season];
          Lampa.Arrays.extend(element, {
            info: '',
            quality: element.max_quality ? element.max_quality + 'p' : '',
            time: Lampa.Utils.secondsToTime((episode ? episode.runtime : object.movie.runtime) * 60, true)
          });
          var hash_timeline = Lampa.Utils.hash(element.season ? [element.season, element.episode, object.movie.original_title].join('') : object.movie.original_title);
          var hash_behold = Lampa.Utils.hash(element.season ? [element.season, element.episode, object.movie.original_title, element.voice_name].join('') : object.movie.original_title + element.voice_name);
          var data = {
            hash_timeline: hash_timeline,
            hash_behold: hash_behold
          };
          var info = [];

          if (element.season) {
            element.translate_episode_end = _this5.getLastEpisode(items);
            element.translate_voice = element.voice_name;
          }

          element.timeline = Lampa.Timeline.view(hash_timeline);

          if (episode) {
            element.title = episode.name;
            if (element.info.length < 30 && episode.vote_average) info.push(Lampa.Template.get('online_prestige_rate', {
              rate: parseFloat(episode.vote_average + '').toFixed(1)
            }, true));
            if (episode.air_date && fully) info.push(Lampa.Utils.parseTime(episode.air_date).full);
          } else if (object.movie.release_date && fully) {
            info.push(Lampa.Utils.parseTime(object.movie.release_date).full);
          }

          if (!serial && object.movie.tagline && element.info.length < 30) info.push(object.movie.tagline);
          if (element.info) info.push(element.info);
          if (info.length) element.info = info.map(function (i) {
            return '<span>' + i + '</span>';
          }).join('<span class="online-prestige-split">●</span>');
          var html = Lampa.Template.get('online_prestige_full', element);
          var loader = html.find('.online-prestige__loader');
          var image = html.find('.online-prestige__img');

          if (!serial) {
            if (choice.movie_view == hash_behold) scroll_to_element = html;
          } else if (typeof episode_last !== 'undefined' && episode_last == episode_num) {
            scroll_to_element = html;
          }

          if (serial && !episode) {
            image.append('<div class="online-prestige__episode-number">' + ('0' + (element.episode || index + 1)).slice(-2) + '</div>');
            loader.remove();
          } else {
            var img = html.find('img')[0];

            img.onerror = function () {
              img.src = './img/img_broken.svg';
            };

            img.onload = function () {
              image.addClass('online-prestige__img--loaded');
              loader.remove();
              if (serial) image.append('<div class="online-prestige__episode-number">' + ('0' + (element.episode || index + 1)).slice(-2) + '</div>');
            };

            img.src = Lampa.TMDB.image('t/p/w300' + (episode ? episode.still_path : object.movie.backdrop_path));
            images.push(img);
          }

          html.find('.online-prestige__timeline').append(Lampa.Timeline.render(element.timeline));

          if (viewed.indexOf(hash_behold) !== -1) {
            scroll_to_mark = html;
            html.find('.online-prestige__img').append('<div class="online-prestige__viewed">' + Lampa.Template.get('icon_viewed', {}, true) + '</div>');
          }

          element.mark = function () {
            viewed = Lampa.Storage.cache('online_view', 5000, []);

            if (viewed.indexOf(hash_behold) == -1) {
              viewed.push(hash_behold);
              Lampa.Storage.set('online_view', viewed);

              if (html.find('.online-prestige__viewed').length == 0) {
                html.find('.online-prestige__img').append('<div class="online-prestige__viewed">' + Lampa.Template.get('icon_viewed', {}, true) + '</div>');
              }
            }

            choice = _this5.getChoice();

            if (!serial) {
              choice.movie_view = hash_behold;
            } else {
              choice.episodes_view[element.season] = episode_num;
            }

            _this5.saveChoice(choice);

            _this5.watched({
              balanser: balanser,
              balanser_name: Lampa.Utils.capitalizeFirstLetter(balanser),
              voice_id: choice.voice_id,
              voice_name: choice.voice_name || element.voice_name,
              episode: element.episode,
              season: element.season
            });
          };

          element.unmark = function () {
            viewed = Lampa.Storage.cache('online_view', 5000, []);

            if (viewed.indexOf(hash_behold) !== -1) {
              Lampa.Arrays.remove(viewed, hash_behold);
              Lampa.Storage.set('online_view', viewed);
              if (Lampa.Manifest.app_digital >= 177) Lampa.Storage.remove('online_view', hash_behold);
              html.find('.online-prestige__viewed').remove();
            }
          };

          element.timeclear = function () {
            element.timeline.percent = 0;
            element.timeline.time = 0;
            element.timeline.duration = 0;
            Lampa.Timeline.update(element.timeline);
          };

          html.on('hover:enter', function () {
            if (object.movie.id) Lampa.Favorite.add('history', object.movie, 100);
            if (params.onEnter) params.onEnter(element, html, data);
          }).on('hover:focus', function (e) {
            last = e.target;
            if (params.onFocus) params.onFocus(element, html, data);
            scroll.update($(e.target), true);
          });
          if (params.onRender) params.onRender(element, html, data);

          _this5.contextMenu({
            html: html,
            element: element,
            onFile: function onFile(call) {
              if (params.onContextMenu) params.onContextMenu(element, html, data, call);
            },
            onClearAllMark: function onClearAllMark() {
              items.forEach(function (elem) {
                elem.unmark();
              });
            },
            onClearAllTime: function onClearAllTime() {
              items.forEach(function (elem) {
                elem.timeclear();
              });
            }
          });

          scroll.append(html);
        });

        if (serial && episodes.length > items.length && !params.similars) {
          var left = episodes.slice(items.length);
          left.forEach(function (episode) {
            var info = [];
            if (episode.vote_average) info.push(Lampa.Template.get('online_prestige_rate', {
              rate: parseFloat(episode.vote_average + '').toFixed(1)
            }, true));
            if (episode.air_date) info.push(Lampa.Utils.parseTime(episode.air_date).full);
            var air = new Date((episode.air_date + '').replace(/-/g, '/'));
            var now = Date.now();
            var day = Math.round((air.getTime() - now) / (24 * 60 * 60 * 1000));
            var txt = Lampa.Lang.translate('full_episode_days_left') + ': ' + day;
            var html = Lampa.Template.get('online_prestige_full', {
              time: Lampa.Utils.secondsToTime((episode ? episode.runtime : object.movie.runtime) * 60, true),
              info: info.length ? info.map(function (i) {
                return '<span>' + i + '</span>';
              }).join('<span class="online-prestige-split">●</span>') : '',
              title: episode.name,
              quality: day > 0 ? txt : ''
            });
            var loader = html.find('.online-prestige__loader');
            var image = html.find('.online-prestige__img');
            var season = items[0] ? items[0].season : 1;
            html.find('.online-prestige__timeline').append(Lampa.Timeline.render(Lampa.Timeline.view(Lampa.Utils.hash([season, episode.episode_number, object.movie.original_title].join('')))));
            var img = html.find('img')[0];

            if (episode.still_path) {
              img.onerror = function () {
                img.src = './img/img_broken.svg';
              };

              img.onload = function () {
                image.addClass('online-prestige__img--loaded');
                loader.remove();
                image.append('<div class="online-prestige__episode-number">' + ('0' + episode.episode_number).slice(-2) + '</div>');
              };

              img.src = Lampa.TMDB.image('t/p/w300' + episode.still_path);
              images.push(img);
            } else {
              loader.remove();
              image.append('<div class="online-prestige__episode-number">' + ('0' + episode.episode_number).slice(-2) + '</div>');
            }

            html.on('hover:focus', function (e) {
              last = e.target;
              scroll.update($(e.target), true);
            });
            scroll.append(html);
          });
        }

        if (scroll_to_element) {
          last = scroll_to_element[0];
        } else if (scroll_to_mark) {
          last = scroll_to_mark[0];
        }

        Lampa.Controller.enable('content');
      });
    };
    /**
     * Меню
     */


    this.contextMenu = function (params) {
      var self = this;

      params.html.on('hover:long', function () {
        function show(extra) {
          var enabled = Lampa.Controller.enabled().name;
          var menu = [];

          if (Lampa.Platform.is('webos')) {
            menu.push({
              title: Lampa.Lang.translate('player_lauch') + ' - Webos',
              player: 'webos'
            });
          }

          if (Lampa.Platform.is('android')) {
            menu.push({
              title: Lampa.Lang.translate('player_lauch') + ' - Android',
              player: 'android'
            });
          }

          menu.push({
            title: Lampa.Lang.translate('player_lauch') + ' - Lampa',
            player: 'lampa'
          });
          menu.push({
            title: Lampa.Lang.translate('online_video'),
            separator: true
          });
          menu.push({
            title: Lampa.Lang.translate('torrent_parser_label_title'),
            mark: true
          });
          menu.push({
            title: Lampa.Lang.translate('torrent_parser_label_cancel_title'),
            unmark: true
          });
          menu.push({
            title: Lampa.Lang.translate('time_reset'),
            timeclear: true
          });

          if (extra) {
            menu.push({
              title: Lampa.Lang.translate('copy_link'),
              copylink: true
            });
          }

          menu.push({
            title: Lampa.Lang.translate('more'),
            separator: true
          });

          if (Lampa.Account && Lampa.Account.Permit && Lampa.Account.Permit.access &&
            params.element && typeof params.element.season !== 'undefined' && params.element.translate_voice) {
            menu.push({
              title: Lampa.Lang.translate('online_voice_subscribe'),
              subscribe: true
            });
          }

          (self.extraMenu ? self.extraMenu() : []).forEach(function (item) {
            menu.push({
              title: item.title,
              extra_select: item.onSelect
            });
          });
          menu.push({
            title: Lampa.Lang.translate('online_clear_all_marks'),
            clearallmark: true
          });
          menu.push({
            title: Lampa.Lang.translate('online_clear_all_timecodes'),
            timeclearall: true
          });
          Lampa.Select.show({
            title: Lampa.Lang.translate('title_action'),
            items: menu,
            onBack: function onBack() {
              Lampa.Controller.toggle(enabled);
            },
            onSelect: function onSelect(a) {
              if (a.extra_select) a.extra_select();
              if (a.mark) params.element.mark();
              if (a.unmark) params.element.unmark();
              if (a.timeclear) params.element.timeclear();
              if (a.clearallmark) params.onClearAllMark();
              if (a.timeclearall) params.onClearAllTime();
              Lampa.Controller.toggle(enabled);

              if (a.player) {
                Lampa.Player.runas(a.player);
                params.html.trigger('hover:enter');
              }

              if (a.copylink) {
                if (extra.quality) {
                  var qual = [];

                  for (var i in extra.quality) {
                    qual.push({
                      title: i,
                      file: extra.quality[i]
                    });
                  }

                  Lampa.Select.show({
                    title: Lampa.Lang.translate('settings_server_links'),
                    items: qual,
                    onBack: function onBack() {
                      Lampa.Controller.toggle(enabled);
                    },
                    onSelect: function onSelect(b) {
                      Lampa.Utils.copyTextToClipboard(b.file, function () {
                        Lampa.Noty.show(Lampa.Lang.translate('copy_secuses'));
                      }, function () {
                        Lampa.Noty.show(Lampa.Lang.translate('copy_error'));
                      });
                    }
                  });
                } else {
                  Lampa.Utils.copyTextToClipboard(extra.file, function () {
                    Lampa.Noty.show(Lampa.Lang.translate('copy_secuses'));
                  }, function () {
                    Lampa.Noty.show(Lampa.Lang.translate('copy_error'));
                  });
                }
              }

              if (a.subscribe) {
                Lampa.Account.subscribeToTranslation({
                  card: object.movie,
                  season: params.element.season,
                  episode: params.element.translate_episode_end,
                  voice: params.element.translate_voice
                }, function () {
                  Lampa.Noty.show(Lampa.Lang.translate('online_voice_success'));
                }, function () {
                  Lampa.Noty.show(Lampa.Lang.translate('online_voice_error'));
                });
              }
            }
          });
        }

        params.onFile(show);
      }).on('hover:focus', function () {
        if (Lampa.Helper) Lampa.Helper.show('online_file', Lampa.Lang.translate('helper_online_file'), params.html);
      });
    };
    /**
     * Показать пустой результат
     */


    this.empty = function (msg) {
      var html = Lampa.Template.get('online_does_not_answer', {});
      html.find('.online-empty__buttons').remove();
      html.find('.online-empty__title').text(Lampa.Lang.translate('empty_title_two'));
      scroll.append(html);
      this.loading(false);
    };

    this.doesNotAnswer = function () {
      var _this6 = this;

      this.reset();
      var html = Lampa.Template.get('online_does_not_answer', {
        balanser: balanser
      });

      scroll.append(html);
      this.loading(false);
    };

    this.getLastEpisode = function (items) {
      var last_episode = 0;
      items.forEach(function (e) {
        if (typeof e.episode !== 'undefined') last_episode = Math.max(last_episode, parseInt(e.episode));
      });
      return last_episode;
    };
    /**
     * Начать навигацию по файлам
     */


    this.start = function () {
      if (Lampa.Activity.active().activity !== this.activity) return;

      if (!initialized) {
        initialized = true;
        this.initialize();
      }

      Lampa.Background.immediately(Lampa.Utils.cardImgBackgroundBlur(object.movie));
      Lampa.Controller.add('content', {
        toggle: function toggle() {
          Lampa.Controller.collectionSet(scroll.render(), files.render());
          Lampa.Controller.collectionFocus(last || false, scroll.render());
        },
        up: function up() {
          if (Navigator.canmove('up')) {
            Navigator.move('up');
          } else Lampa.Controller.toggle('head');
        },
        down: function down() {
          Navigator.move('down');
        },
        right: function right() {
          if (Navigator.canmove('right')) Navigator.move('right');
          else filter.show(Lampa.Lang.translate('title_filter'), 'filter');
        },
        left: function left() {
          if (Navigator.canmove('left')) Navigator.move('left');
          else Lampa.Controller.toggle('menu');
        },
        gone: function gone() {
          clearInterval(balanser_timer);
        },
        back: this.back
      });
      Lampa.Controller.toggle('content');
    };

    this.render = function () {
      return files.render();
    };

    this.back = function () {
      Lampa.Activity.backward();
    };

    this.pause = function () { };

    this.stop = function () { };

    this.destroy = function () {
      network.clear();
      this.clearImages();
      files.destroy();
      scroll.destroy();
      clearInterval(balanser_timer);
      if (source && source.destroy) source.destroy();
      clearInterval(ping_auth);
    };
  }

  function startPlugin() {
    console.log(LOG_TAG, 'v' + FX_VERSION);
    var manifest = {
      type: 'video',
      version: FX_VERSION,
      name: 'Онлайн - Filmix',
      description: 'Плагин для просмотра онлайн сериалов и фильмов',
      component: 'online_fxapi',
      onContextMenu: function onContextMenu(object) {
        return {
          name: Lampa.Lang.translate('online_watch'),
          description: ''
        };
      },
      onContextLauch: function onContextLauch(object) {
        resetTemplates();
        Lampa.Component.add('online_fxapi', component);
        Lampa.Activity.push({
          url: '',
          title: Lampa.Lang.translate('title_online'),
          component: 'online_fxapi',
          search: object.title,
          search_one: object.title,
          search_two: object.original_title,
          movie: object,
          page: 1
        });
      }
    };
    Lampa.Manifest.plugins = manifest;
    Lampa.Lang.add({
      online_watch: {
        ru: 'Смотреть онлайн',
        en: 'Watch online',
        ua: 'Дивитися онлайн',
        zh: '在线观看'
      },
      online_video: {
        ru: 'Видео',
        en: 'Video',
        ua: 'Відео',
        zh: '视频'
      },
      online_nolink: {
        ru: 'Не удалось извлечь ссылку',
        uk: 'Неможливо отримати посилання',
        en: 'Failed to fetch link',
        zh: '获取链接失败'
      },
      helper_online_file: {
        ru: 'Удерживайте клавишу "ОК" для вызова контекстного меню',
        uk: 'Утримуйте клавішу "ОК" для виклику контекстного меню',
        en: 'Hold the "OK" key to bring up the context menu',
        zh: '按住“确定”键调出上下文菜单'
      },
      title_online: {
        ru: 'Онлайн',
        uk: 'Онлайн',
        en: 'Online',
        zh: '在线的'
      },
      modal_text: {
        ru: 'Введите код на странице https://filmix.my/consoles',
        uk: 'Введіть код на сторінці https://filmix.my/consoles',
        en: 'Enter the code on the page https://filmix.my/consoles',
        zh: '在您的授权帐户中的 https://filmix.my/consoles'
      },
      modal_wait: {
        ru: 'Ожидаем код',
        uk: 'Очікуємо код',
        en: 'Waiting for the code',
        zh: '我们正在等待代码'
      },
      copy_secuses: {
        ru: 'Код скопирован в буфер обмена',
        uk: 'Код скопійовано в буфер обміну',
        en: 'Code copied to clipboard',
        zh: '代码复制到剪贴板'
      },
      copy_fail: {
        ru: 'Ошибка при копировании',
        uk: 'Помилка при копіюванні',
        en: 'Copy error',
        zh: '复制错误'
      },
      title_status: {
        ru: 'Статус',
        uk: 'Статус',
        en: 'Status',
        zh: '地位'
      },
      online_voice_subscribe: {
        ru: 'Подписаться на перевод',
        uk: 'Підписатися на переклад',
        en: 'Subscribe to translation',
        zh: '订阅翻译'
      },
      online_voice_success: {
        ru: 'Вы успешно подписались',
        uk: 'Ви успішно підписалися',
        en: 'You have successfully subscribed',
        zh: '您已成功订阅'
      },
      online_voice_error: {
        ru: 'Возникла ошибка',
        uk: 'Виникла помилка',
        en: 'An error has occurred',
        zh: '发生了错误'
      },
      online_clear_all_marks: {
        ru: 'Очистить все метки',
        uk: 'Очистити всі мітки',
        en: 'Clear all labels',
        zh: '清除所有标签'
      },
      online_clear_all_timecodes: {
        ru: 'Очистить все тайм-коды',
        uk: 'Очистити всі тайм-коди',
        en: 'Clear all timecodes',
        zh: '清除所有时间代码'
      },
      online_balanser_dont_work: {
        ru: 'Поиск не дал результатов',
        uk: 'Пошук не дав результатів',
        en: 'The search did not return any results',
        zh: '平衡器 未响应请求。'
      },
      online_nostreams: {
        ru: 'Контент найден, но ссылки на видео недоступны. Проверьте CORS-прокси или авторизацию Filmix.',
        uk: 'Контент знайдено, але посилання на відео недоступні. Перевірте CORS-проксі або авторизацію Filmix.',
        en: 'Content found, but video links are unavailable. Check the CORS proxy or Filmix authorization.',
        zh: '找到内容，但视频链接不可用。请检查 CORS 代理或 Filmix 授权。'
      },
      fxapi_fav_add: { ru: 'Filmix: в избранное', uk: 'Filmix: в обране', en: 'Filmix: add to favourites', zh: 'Filmix: 加入收藏' },
      fxapi_fav_remove: { ru: 'Filmix: убрать из избранного', uk: 'Filmix: прибрати з обраного', en: 'Filmix: remove from favourites', zh: 'Filmix: 取消收藏' },
      fxapi_wl_add: { ru: 'Filmix: смотреть позже', uk: 'Filmix: дивитися пізніше', en: 'Filmix: watch later', zh: 'Filmix: 稍后观看' },
      fxapi_wl_remove: { ru: 'Filmix: убрать из «смотреть позже»', uk: 'Filmix: прибрати з «дивитися пізніше»', en: 'Filmix: remove from watch later', zh: 'Filmix: 移出稍后观看' },
      fxapi_fav_added: { ru: 'Добавлено в избранное Filmix', uk: 'Додано в обране Filmix', en: 'Added to Filmix favourites', zh: '已加入 Filmix 收藏' },
      fxapi_fav_removed: { ru: 'Убрано из избранного Filmix', uk: 'Прибрано з обраного Filmix', en: 'Removed from Filmix favourites', zh: '已移出 Filmix 收藏' },
      fxapi_wl_added: { ru: 'Добавлено в «смотреть позже»', uk: 'Додано в «дивитися пізніше»', en: 'Added to watch later', zh: '已加入稍后观看' },
      fxapi_wl_removed: { ru: 'Убрано из «смотреть позже»', uk: 'Прибрано з «дивитися пізніше»', en: 'Removed from watch later', zh: '已移出稍后观看' },
      fxapi_sync_fail: { ru: 'Не удалось связаться с Filmix', uk: 'Не вдалося зв’язатися з Filmix', en: 'Could not reach Filmix', zh: '无法连接 Filmix' },
      fxapi_api_title: {
        ru: 'API сервер Filmix',
        uk: 'API сервер Filmix',
        en: 'Filmix API server',
        zh: 'Filmix API 服务器'
      },
      fxapi_api_descr: {
        ru: 'При ошибке автоматически пробуются остальные серверы',
        uk: 'У разі помилки автоматично пробуються інші сервери',
        en: 'Other servers are tried automatically on failure',
        zh: '失败时自动尝试其他服务器'
      },
      fxapi_api_auto: {
        ru: 'Авто',
        uk: 'Авто',
        en: 'Auto',
        zh: '自动'
      },
      fxapi_proxy_title: {
        ru: 'CORS прокси Filmix',
        uk: 'CORS проксі Filmix',
        en: 'Filmix CORS proxy',
        zh: 'Filmix CORS 代理'
      },
      fxapi_proxy_descr: {
        ru: 'Прокси должен подменять User-Agent для filmixapp (см. cors.conf)',
        uk: 'Проксі має підміняти User-Agent для filmixapp (див. cors.conf)',
        en: 'Proxy must override User-Agent for filmixapp (see cors.conf)',
        zh: '代理必须为 filmixapp 覆盖 User-Agent（见 cors.conf）'
      },
      filmix_param_add_title: {
        ru: 'Добавить ТОКЕН от Filmix',
        uk: 'Додати ТОКЕН від Filmix',
        en: 'Add TOKEN from Filmix',
        zh: '从 Filmix 添加 TOKEN'
      },
      filmix_param_add_descr: {
        ru: 'Добавьте ТОКЕН для подключения подписки',
        uk: 'Додайте ТОКЕН для підключення передплати',
        en: 'Add a TOKEN to connect a subscription',
        zh: '添加 TOKEN 以连接订阅'
      },
      filmix_param_placeholder: {
        ru: 'Например: nxjekeb57385b..',
        uk: 'Наприклад: nxjekeb57385b..',
        en: 'For example: nxjekeb57385b..',
        zh: '例如：nxjekeb57385b..'
      },
      filmix_param_add_device: {
        ru: 'Добавить устройство на Filmix',
        uk: 'Додати пристрій на Filmix',
        en: 'Add Device to Filmix',
        zh: '将设备添加到 Filmix'
      },
      filmix_nodevice: {
        ru: 'Устройство не авторизовано',
        uk: 'Пристрій не авторизований',
        en: 'Device not authorized',
        zh: '设备未授权'
      },
      filmix_sub_free: {
        ru: 'Бесплатно',
        uk: 'Безкоштовно',
        en: 'Free',
        zh: '免费'
      },
      filmix_sub_days: {
        ru: 'Осталось дней',
        uk: 'Залишилось днів',
        en: 'Days left',
        zh: '剩余天数'
      },
      filmix_max_quality: {
        ru: 'Макс. качество',
        uk: 'Макс. якість',
        en: 'Max quality',
        zh: '最高画质'
      },
      filmix_video_server: {
        ru: 'Видео сервер',
        uk: 'Відео сервер',
        en: 'Video server',
        zh: '视频服务器'
      },
      fxapi_refresh_profile: {
        ru: 'Обновить профиль Filmix',
        uk: 'Оновити профіль Filmix',
        en: 'Refresh Filmix profile',
        zh: '刷新 Filmix 个人资料'
      },
      filmix_pro_until: {
        ru: 'Подписка до',
        uk: 'Підписка до',
        en: 'Subscription until',
        zh: '订阅至'
      },
      filmix_profile_updated: {
        ru: 'Профиль Filmix обновлён',
        uk: 'Профіль Filmix оновлено',
        en: 'Filmix profile updated',
        zh: 'Filmix 个人资料已更新'
      }
    });
    Lampa.Template.add('fxapi_profile_css', '<style>.fxapi-profile{margin:1em 0;padding:1em;background:rgba(255,255,255,.08);border-radius:.6em;line-height:1.35}.fxapi-profile--empty{opacity:.75;padding:1.2em 1em}.fxapi-profile__wrap{display:flex;gap:1em;align-items:center}.fxapi-profile__avatar{width:4.5em;height:4.5em;border-radius:50%;overflow:hidden;background:rgba(0,0,0,.35);flex-shrink:0;display:flex;align-items:center;justify-content:center}.fxapi-profile__avatar img{width:100%;height:100%;object-fit:cover}.fxapi-profile__placeholder{font-size:1.8em;font-weight:600;text-transform:uppercase}.fxapi-profile__title{font-size:1.25em;font-weight:600}.fxapi-profile__login{opacity:.75;font-size:.95em;margin-top:.15em}.fxapi-profile__meta{opacity:.85;font-size:.92em;margin-top:.45em}.fxapi-profile__badge{display:inline-block;margin-bottom:.35em;padding:.15em .55em;border-radius:.3em;background:rgba(255,255,255,.14);font-size:.88em;font-weight:600}</style>');
    $('body').append(Lampa.Template.get('fxapi_profile_css', {}, true));
    Lampa.Template.add('online_prestige_css', "\n        <style>\n        @charset 'UTF-8';.online-prestige{position:relative;-webkit-border-radius:.3em;-moz-border-radius:.3em;border-radius:.3em;background-color:rgba(0,0,0,0.3);display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;will-change:transform}.online-prestige__body{padding:1.2em;line-height:1.3;-webkit-box-flex:1;-webkit-flex-grow:1;-moz-box-flex:1;-ms-flex-positive:1;flex-grow:1;position:relative}@media screen and (max-width:480px){.online-prestige__body{padding:.8em 1.2em}}.online-prestige__img{position:relative;width:13em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;min-height:8.2em}.online-prestige__img>img{position:absolute;top:0;left:0;width:100%;height:100%;-o-object-fit:cover;object-fit:cover;-webkit-border-radius:.3em;-moz-border-radius:.3em;border-radius:.3em;opacity:0;-webkit-transition:opacity .3s;-o-transition:opacity .3s;-moz-transition:opacity .3s;transition:opacity .3s}.online-prestige__img--loaded>img{opacity:1}@media screen and (max-width:480px){.online-prestige__img{width:7em;min-height:6em}}.online-prestige__folder{padding:1em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.online-prestige__folder>svg{width:4.4em !important;height:4.4em !important}.online-prestige__viewed{position:absolute;top:1em;left:1em;background:rgba(0,0,0,0.45);-webkit-border-radius:100%;-moz-border-radius:100%;border-radius:100%;padding:.25em;font-size:.76em}.online-prestige__viewed>svg{width:1.5em !important;height:1.5em !important}.online-prestige__episode-number{position:absolute;top:0;left:0;right:0;bottom:0;display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;-moz-box-pack:center;-ms-flex-pack:center;justify-content:center;font-size:2em}.online-prestige__loader{position:absolute;top:50%;left:50%;width:2em;height:2em;margin-left:-1em;margin-top:-1em;background:url(./img/loader.svg) no-repeat center center;-webkit-background-size:contain;-moz-background-size:contain;-o-background-size:contain;background-size:contain}.online-prestige__head,.online-prestige__footer{display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-box-pack:justify;-webkit-justify-content:space-between;-moz-box-pack:justify;-ms-flex-pack:justify;justify-content:space-between;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center}.online-prestige__timeline{margin:.8em 0}.online-prestige__timeline>.time-line{display:block !important}.online-prestige__title{font-size:1.7em;overflow:hidden;-o-text-overflow:ellipsis;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:1;line-clamp:1;-webkit-box-orient:vertical}@media screen and (max-width:480px){.online-prestige__title{font-size:1.4em}}.online-prestige__time{padding-left:2em}.online-prestige__info{display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center}.online-prestige__info>*{overflow:hidden;-o-text-overflow:ellipsis;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:1;line-clamp:1;-webkit-box-orient:vertical}.online-prestige__quality{padding-left:1em;white-space:nowrap}.online-prestige__scan-file{position:absolute;bottom:0;left:0;right:0}.online-prestige__scan-file .broadcast__scan{margin:0}.online-prestige .online-prestige-split{font-size:.8em;margin:0 1em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.online-prestige.focus::after{content:'';position:absolute;top:-0.6em;left:-0.6em;right:-0.6em;bottom:-0.6em;-webkit-border-radius:.7em;-moz-border-radius:.7em;border-radius:.7em;border:solid .3em #fff;z-index:-1;pointer-events:none}.online-prestige+.online-prestige{margin-top:1.5em}.online-prestige--folder .online-prestige__footer{margin-top:.8em}.online-prestige-watched{padding:1em}.online-prestige-watched__icon>svg{width:1.5em;height:1.5em}.online-prestige-watched__body{padding-left:1em;padding-top:.1em;display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap}.online-prestige-watched__body>span+span::before{content:' ● ';vertical-align:top;display:inline-block;margin:0 .5em}.online-prestige-rate{display:-webkit-inline-box;display:-webkit-inline-flex;display:-moz-inline-box;display:-ms-inline-flexbox;display:inline-flex;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center}.online-prestige-rate>svg{width:1.3em !important;height:1.3em !important}.online-prestige-rate>span{font-weight:600;font-size:1.1em;padding-left:.7em}.online-empty{line-height:1.4}.online-empty__title{font-size:2em;margin-bottom:.9em}.online-empty__time{font-size:1.2em;font-weight:300;margin-bottom:1.6em}.online-empty__buttons{display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex}.online-empty__buttons>*+*{margin-left:1em}.online-empty__button{background:rgba(0,0,0,0.3);font-size:1.2em;padding:.5em 1.2em;-webkit-border-radius:.2em;-moz-border-radius:.2em;border-radius:.2em;margin-bottom:2.4em}.online-empty__button.focus{background:#fff;color:black}.online-empty__templates .online-empty-template:nth-child(2){opacity:.5}.online-empty__templates .online-empty-template:nth-child(3){opacity:.2}.online-empty-template{background-color:rgba(255,255,255,0.3);padding:1em;display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center;-webkit-border-radius:.3em;-moz-border-radius:.3em;border-radius:.3em}.online-empty-template>*{background:rgba(0,0,0,0.3);-webkit-border-radius:.3em;-moz-border-radius:.3em;border-radius:.3em}.online-empty-template__ico{width:4em;height:4em;margin-right:2.4em}.online-empty-template__body{height:1.7em;width:70%}.online-empty-template+.online-empty-template{margin-top:1em}\n        </style>\n    ");
    $('body').append(Lampa.Template.get('online_prestige_css', {}, true));

    function resetTemplates() {
      Lampa.Template.add('online_prestige_full', "<div class=\"online-prestige online-prestige--full selector\">\n            <div class=\"online-prestige__img\">\n                <img alt=\"\">\n                <div class=\"online-prestige__loader\"></div>\n            </div>\n            <div class=\"online-prestige__body\">\n                <div class=\"online-prestige__head\">\n                    <div class=\"online-prestige__title\">{title}</div>\n                    <div class=\"online-prestige__time\">{time}</div>\n                </div>\n\n                <div class=\"online-prestige__timeline\"></div>\n\n                <div class=\"online-prestige__footer\">\n                    <div class=\"online-prestige__info\">{info}</div>\n                    <div class=\"online-prestige__quality\">{quality}</div>\n                </div>\n            </div>\n        </div>");
      Lampa.Template.add('online_does_not_answer', "<div class=\"online-empty\">\n            <div class=\"online-empty__title\" style=\"font-size: 2em; margin-bottom: .9em;\">\n                #{online_balanser_dont_work}\n            </div>\n          <div class=\"online-empty__templates\">\n                <div class=\"online-empty-template\">\n                    <div class=\"online-empty-template__ico\"></div>\n                    <div class=\"online-empty-template__body\"></div>\n                </div>\n                <div class=\"online-empty-template\">\n                    <div class=\"online-empty-template__ico\"></div>\n                    <div class=\"online-empty-template__body\"></div>\n                </div>\n                <div class=\"online-empty-template\">\n                    <div class=\"online-empty-template__ico\"></div>\n                    <div class=\"online-empty-template__body\"></div>\n                </div>\n            </div>\n        </div>");
      Lampa.Template.add('online_prestige_rate', "<div class=\"online-prestige-rate\">\n            <svg width=\"17\" height=\"16\" viewBox=\"0 0 17 16\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n                <path d=\"M8.39409 0.192139L10.99 5.30994L16.7882 6.20387L12.5475 10.4277L13.5819 15.9311L8.39409 13.2425L3.20626 15.9311L4.24065 10.4277L0 6.20387L5.79819 5.30994L8.39409 0.192139Z\" fill=\"#fff\"></path>\n            </svg>\n            <span>{rate}</span>\n        </div>");
      Lampa.Template.add('online_prestige_folder', "<div class=\"online-prestige online-prestige--folder selector\">\n            <div class=\"online-prestige__folder\">\n                <svg viewBox=\"0 0 128 112\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n                    <rect y=\"20\" width=\"128\" height=\"92\" rx=\"13\" fill=\"white\"></rect>\n                    <path d=\"M29.9963 8H98.0037C96.0446 3.3021 91.4079 0 86 0H42C36.5921 0 31.9555 3.3021 29.9963 8Z\" fill=\"white\" fill-opacity=\"0.23\"></path>\n                    <rect x=\"11\" y=\"8\" width=\"106\" height=\"76\" rx=\"13\" fill=\"white\" fill-opacity=\"0.51\"></rect>\n                </svg>\n            </div>\n            <div class=\"online-prestige__body\">\n                <div class=\"online-prestige__head\">\n                    <div class=\"online-prestige__title\">{title}</div>\n                    <div class=\"online-prestige__time\">{time}</div>\n                </div>\n\n                <div class=\"online-prestige__footer\">\n                    <div class=\"online-prestige__info\">{info}</div>\n                </div>\n            </div>\n        </div>");
    }

    var button = "<div class=\"full-start__button selector view--online\" data-subtitle=\"Filmix v".concat(manifest.version, "\">\n        <svg width=\"135\" height=\"147\" viewBox=\"0 0 135 147\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n            <path d=\"M121.5 96.8823C139.5 86.49 139.5 60.5092 121.5 50.1169L41.25 3.78454C23.25 -6.60776 0.750004 6.38265 0.750001 27.1673L0.75 51.9742C4.70314 35.7475 23.6209 26.8138 39.0547 35.7701L94.8534 68.1505C110.252 77.0864 111.909 97.8693 99.8725 109.369L121.5 96.8823Z\" fill=\"currentColor\"/>\n            <path d=\"M63 84.9836C80.3333 94.991 80.3333 120.01 63 130.017L39.75 143.44C22.4167 153.448 0.749999 140.938 0.75 120.924L0.750001 94.0769C0.750002 74.0621 22.4167 61.5528 39.75 71.5602L63 84.9836Z\" fill=\"currentColor\"/>\n        </svg>\n\n        <span>#{title_online}</span>\n    </div>"); // нужна заглушка, а то при страте лампы говорит пусто

    Lampa.Component.add('online_fxapi', component); //то же самое

    resetTemplates();
    Lampa.Listener.follow('full', function (e) {
      if (e.type == 'complite') {
        var btn = $(Lampa.Lang.translate(button));
        btn.on('hover:enter', function () {
          resetTemplates();
          Lampa.Component.add('online_fxapi', component);
          Lampa.Activity.push({
            url: '',
            title: Lampa.Lang.translate('title_online'),
            component: 'online_fxapi',
            search: e.data.movie.title,
            search_one: e.data.movie.title,
            search_two: e.data.movie.original_title,
            movie: e.data.movie,
            page: 1
          });
        });
        e.object.activity.render().find('.view--torrent').after(btn);
      }
    });

    window.fxapi = {
      max_qualitie: 720,
      is_max_qualitie: false
    };

    function checkToken(token) {
      fetchUserProfile(token);
    }

    Lampa.Params.select('fxapi_token', '', '');
    Lampa.Params.select('fxapi_api', {
      '': '#{fxapi_api_auto}',
      'http://filmixapp.vip': 'filmixapp.vip',
      'http://filmixapp.cyou': 'filmixapp.cyou',
      'http://fxapp.biz': 'fxapp.biz'
    }, '');
    Lampa.Params.select('fxapi_proxy', FX_PROXY_DEFAULT, '');

    Lampa.SettingsApi.addComponent({
      component: 'fxapi',
      name: 'Filmix FX',
      icon: '<svg height="57" viewBox="0 0 58 57" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 20.3735V45H26.8281V34.1262H36.724V26.9806H26.8281V24.3916C26.8281 21.5955 28.9062 19.835 31.1823 19.835H39V13H26.8281C23.6615 13 20 15.4854 20 20.3735Z" fill="white"/><rect x="2" y="2" width="54" height="53" rx="5" stroke="white" stroke-width="4"/></svg>'
    });

    Lampa.Template.add('settings_fxapi', '<div>\n        <div class="settings-param" data-name="fxapi_profile" data-static="true"></div>\n        <div class="settings-param selector" data-name="fxapi_refresh" data-static="true">\n            <div class="settings-param__name">#{fxapi_refresh_profile}</div>\n        </div>\n        <div class="settings-param selector" data-name="fxapi_proxy" data-type="input" placeholder="https://cors.example.com/">\n            <div class="settings-param__name">#{fxapi_proxy_title}</div>\n            <div class="settings-param__value"></div>\n            <div class="settings-param__descr">#{fxapi_proxy_descr}</div>\n        </div>\n        <div class="settings-param selector" data-name="fxapi_api" data-type="select">\n            <div class="settings-param__name">#{fxapi_api_title}</div>\n            <div class="settings-param__value"></div>\n            <div class="settings-param__descr">#{fxapi_api_descr}</div>\n        </div>\n        <div class="settings-param selector" data-name="fxapi_token" data-type="input" placeholder="#{filmix_param_placeholder}">\n            <div class="settings-param__name">#{filmix_param_add_title}</div>\n            <div class="settings-param__value"></div>\n            <div class="settings-param__descr">#{filmix_param_add_descr}</div>\n        </div>\n        <div class="settings-param selector" data-name="fxapi_add" data-static="true">\n            <div class="settings-param__name">#{filmix_param_add_device}</div>\n        </div>\n    </div>');

    Lampa.Storage.listener.follow('change', function (e) {
      if (e.name == 'fxapi_token') {
        window.fxapi.is_max_qualitie = false;
        if (e.value) checkToken(e.value);
        else {
          Lampa.Storage.set('fxapi_status', {});
          window.fxapi.max_qualitie = 720;
          renderFxProfile();
        }
      }
    });

    Lampa.Settings.listener.follow('open', function (e) {
      if (e.name != 'fxapi') return;

      renderFxProfile();

      var token = getToken();

      if (token) fetchUserProfile(token);

      e.body.find('[data-name="fxapi_refresh"]').unbind('hover:enter').on('hover:enter', function () {
        var refreshToken = getToken();

        if (!refreshToken) {
          Lampa.Noty.show(Lampa.Lang.translate('filmix_nodevice'));
          return;
        }

        fetchUserProfile(refreshToken, function (profile) {
          if (profile) Lampa.Noty.show(Lampa.Lang.translate('filmix_profile_updated'));
        });
      });

      e.body.find('[data-name="fxapi_add"]').unbind('hover:enter').on('hover:enter', function () {
        var network = new Lampa.Reguest();
        var user_code = '';
        var user_token = '';
        var modal = $('<div><div class="broadcast__text">' + Lampa.Lang.translate('modal_text') + '</div><div class="broadcast__device selector" style="text-align: center">' + Lampa.Lang.translate('modal_wait') + '...</div><br><div class="broadcast__scan"><div></div></div></div></div>');

        Lampa.Modal.open({
          title: '',
          html: modal,
          onBack: function () {
            Lampa.Modal.close();
            Lampa.Controller.toggle('settings_component');
            clearInterval(ping_auth);
          },
          onSelect: function () {
            Lampa.Utils.copyTextToClipboard(user_code, function () {
              Lampa.Noty.show(Lampa.Lang.translate('copy_secuses'));
            }, function () {
              Lampa.Noty.show(Lampa.Lang.translate('copy_fail'));
            });
          }
        });

        ping_auth = setInterval(function () {
          network.timeout(5000);
          if (!user_token) return;
          if (!document.body.contains(modal[0])) {
            clearInterval(ping_auth);
            return;
          }

          apiGet(network, 'user_profile', '', user_token, function (json) {
            if (json && json.user_data) {
              Lampa.Modal.close();
              clearInterval(ping_auth);
              Lampa.Storage.set('fxapi_token', user_token);
              e.body.find('[data-name="fxapi_token"] .settings-param__value').text(user_token);
              fetchUserProfile(user_token);
              Lampa.Controller.toggle('settings_component');
            }
          }, function () { });
        }, 2000);

        network.clear();
        network.timeout(REQUEST_TIMEOUT);
        apiGet(network, 'token_request', '', '', function (found) {
          if (found.status == 'ok') {
            user_token = found.code;
            user_code = found.user_code;
            modal.find('.selector').text(user_code);
          } else {
            Lampa.Noty.show(found);
          }
        }, function (a, c) {
          Lampa.Noty.show(network.errorDecode(a, c));
        });
      });
    });

    apiGet(new Lampa.Reguest(), 'check_update', '', '', function (json) {
      if (json && /^\d+(\.\d+){1,3}$/.test(json.version)) Lampa.Storage.set('fxapi_apk', json.version);
    });

    var token = getToken();
    if (token) checkToken(token);

    if (Lampa.Manifest.app_digital >= 177) {
      Lampa.Storage.sync('online_choice_fxapi', 'object_object');
    }
  }

  if (Lampa.Manifest.app_digital >= 155) {
    if (window.appready) startPlugin();
    else {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') startPlugin();
      });
    }
  }

})();
