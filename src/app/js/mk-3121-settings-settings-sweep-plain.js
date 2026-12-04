
/* 3.12.1 settings sweep 2: plain words for raw network errors, and sign-in comes back by itself when the connection does */
(function () {
  const RAW = /^(TypeError: )?(Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed|The network connection was lost\.?|Network request failed)$/i;
  window.mkNetMsg = function (e) {
    const m = String((e && e.message) || e || '');
    if (!RAW.test(m.trim())) return m;
    try { Health.add('note:raw_net_err', 20); } catch (x) { /* no counts */ }
    return navigator.onLine === false ? 'This device is offline. Connect to the internet and try again.' : 'Your internet connection dropped. Try again in a moment.';
  };
  try { const t0 = toast; toast = function (msg, kind) { if (kind === 'err' && typeof msg === 'string') arguments[0] = window.mkNetMsg(msg); return t0.apply(this, arguments); }; } catch (e) { /* toast missing */ }
  addEventListener('online', () => { try { if (!Account.client && Account.error) { Account.error = ''; Account.ensure().finally(() => Account.render()); } } catch (e) { /* no accounts */ } });
})();
