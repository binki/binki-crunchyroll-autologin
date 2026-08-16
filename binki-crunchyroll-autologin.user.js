// ==UserScript==
// @name binki-crunchyroll-autologin
// @version 1.0.0
// @homepageURL https://github.com/binki/binki-crunchyroll-autologin
// @match https://www.crunchyroll.com/*
// @match https://sso.crunchyroll.com/*
// @require https://github.com/binki/binki-userscript-when-element-query-selector-async/raw/0a9c204bdc304a9e82f1c31d090fdfdf7b554930/binki-userscript-when-element-query-selector-async.js
// @require https://github.com/binki/binki-userscript-when-event-dispatched-async/raw/73f7ac014fef5e8d940dea4b37cb111146f79a17/binki-userscript-when-event-dispatched-async.js
// @require https://github.com/binki/binki-userscript-when-input-completed/raw/d11bfc5021cb99fd80d5a2d008ffd4c7eabaf554/binki-userscript-when-input-completed.js
// ==/UserScript==

if (document.URL.startsWith('https://www.crunchyroll.com/')) {
	(async () => {
    while (true) {
      const anonymousUserMenu = await whenElementQuerySelectorAsync(document.body, '#user-menu-anonymous');
      const loginLinkA = await whenElementQuerySelectorAsync(anonymousUserMenu, 'a[data-t=signin-link]');
      // Wait for the page to become visible before fixing the login status. This way,
      // background tabs don’t all try to log in.
      while (document.visibilityState !== 'visible') {
        await whenEventDispatchedAsync(document, 'visibilitychange');
      }
      // When the page first loads, it is in anonymous mode. So first check if we are actually logged out.
      const isLoggedIn = await (async () => {
        const device_id = await cookieStore.get('device_id').then(v => v ? v.value : null);
        if (device_id === null) return false;
        const tokenResponse = await fetch("https://www.crunchyroll.com/auth/v1/token", {
          credentials: 'include',
          headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'Authorization': 'Basic bm9haWhkZXZtXzZpeWcwYThsMHE6',
          },
          body: `device_id=${encodeURIComponent(device_id)}&device_type=Firefox%20on%20Windows&grant_type=etp_rt_cookie`,
          method: "POST",
        });
        return tokenResponse.ok;
      })();
      if (isLoggedIn) continue;
      loginLinkA.click();
      // There will be cross-site navigation now to sso.crunchyroll.com.
      break;
    }
	})();
}
if (document.URL.startsWith('https://sso.crunchyroll.com/')) {
  (async () => {
    // No loop because if this fails then we don’t want to spam click on failed credentials.
    const form = await whenElementQuerySelectorAsync(document.body, '.cx-app .cx-content main [class*=AuthForm] form');
    const emailInput = await whenElementQuerySelectorAsync(form, 'input[type=email]');
    await whenInputCompletedAsync(emailInput);
    const passwordInput = await whenElementQuerySelectorAsync(form, 'input[type=password]');
    await whenInputCompletedAsync(passwordInput);
    const submit = await whenElementQuerySelectorAsync(form, 'button:not([type=button]), button[type=submit]');
    submit.click();
  })();
}
