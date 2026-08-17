// ==UserScript==
// @name binki-crunchyroll-autologin
// @version 1.1.0
// @homepageURL https://github.com/binki/binki-crunchyroll-autologin
// @match https://www.crunchyroll.com/*
// @match https://sso.crunchyroll.com/*
// @grant GM.getValue
// @grant GM.setValue
// @require https://github.com/binki/binki-userscript-promise-race-abort-settle/raw/5079564a15095cc9c8b831048f2c04ae4548f9b4/binki-userscript-promise-race-abort-settle.js
// @require https://github.com/binki/binki-userscript-when-element-changed-async/raw/88cf57674ab8fcaa0e86bdf5209342ec7780739a/binki-userscript-when-element-changed-async.js
// @require https://github.com/binki/binki-userscript-when-element-query-selector-async/raw/0a9c204bdc304a9e82f1c31d090fdfdf7b554930/binki-userscript-when-element-query-selector-async.js
// @require https://github.com/binki/binki-userscript-when-event-dispatched-async/raw/73f7ac014fef5e8d940dea4b37cb111146f79a17/binki-userscript-when-event-dispatched-async.js
// @require https://github.com/binki/binki-userscript-when-input-completed/raw/d11bfc5021cb99fd80d5a2d008ffd4c7eabaf554/binki-userscript-when-input-completed.js
// ==/UserScript==

if (document.URL.startsWith('https://www.crunchyroll.com/')) {
  (async () => {
    while (true) {
      const loginLinkA = await binkiUserscriptPromiseRaceAbortSettle([async (signal) => {
        // This UI is visible when viewing an episode (/watch) or series (/series).
        const anonymousUserMenu = await whenElementQuerySelectorAsync(document.body, '#user-menu-anonymous', signal);
        return await whenElementQuerySelectorAsync(anonymousUserMenu, 'a[data-t=signin-link]', signal);
      }, async (signal) => {
        // This UI is visible on the homepage.
        const header = await whenElementQuerySelectorAsync(document.body, 'header', signal);
        return await whenElementQuerySelectorAsync(header, '.cr-login-button', signal);
      }]);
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
      // Because things up to this point were asynchronous, it is possible that the element we are referencing
      // was removed from the document in the meantime. Restart the checks if that was the case.
      if (!document.contains(loginLinkA)) continue;
      // Wait for the link to be populated with the current page as a redirect target. This appears to
      // happen asynchronously, so it is possible to click the link too early. See #1.
      const stateParameter = new URL(loginLinkA.href).searchParams.get('state');
      // We do want to make sure the path matches because Crunchyroll will initially populate it with “/” which
      // will be incorrect if we are viewing a specific show page at the moment.
      //
      // Note that the language code in the URI isn’t considered part of the state parameter.
      const documentPathname = new URL(document.URL).pathname;
      const languageCodeUriPrefixMatch = /^(\/[a-z]{2}(?:-[a-z]{2})?)\//.exec(documentPathname);
      const languageCodeUriPrefix = languageCodeUriPrefixMatch ? languageCodeUriPrefixMatch[1] : '';
      const documentDerivedState = documentPathname.substring(languageCodeUriPrefix.length);
      // Note that for the home page, there will be a mismatch because the home page points to “/discover”. So
      // ignore this check for the home page.
      // Note that the homepage is prefixed with a language and/or language+region code for non-English. For example, “/ko” or “/zh-tw”.
      const isHomePage = documentDerivedState == '/';
      if (!stateParameter || !(isHomePage || documentDerivedState === stateParameter)) {
        // Wait for the link element to change. Note that Crunchyroll might (or will) recreate the a element so we
        // are forced to do a document-level observation.
        await whenElementChangedAsync(document.body);
        // Reevaluate all conditions.
        continue;
      }
      loginLinkA.click();
      // There will be cross-site navigation now to sso.crunchyroll.com.
      break;
    }
  })();
  (async () => {
    const getProfileNameOptionElementsAsync = async (signal) => {
      await whenElementQuerySelectorAsync(document.body, '.erc-profiles-select', signal);
      return [...document.querySelectorAll('[data-t=profile-name]')].map(element => ({
        button: element.closest('button'),
        name: element.textContent,
      }));
    };
    const profileNameKey = 'profileName';
    // When the user switches profiles, the page is reloaded. So detecting if the profile options are displayed
    // because the user just logged in or because the user selected to switch them in the menu is more challenging.
    // I have not tried to see if there is something like cookie state to check. That could potentially avoid some
    // complication at the risk of that changing without being noticeable. Instead, the strategy will be to
    // check if the menu displays first or the user clicks on the switch profiles button first. The PromiseRaceAbortSettle()
    // pattern provides for automatically cleaning up the path which loses.
    await binkiUserscriptPromiseRaceAbortSettle([async signal => {
      // Find the switch profile button.
      const switchProfilesButton = await whenElementQuerySelectorAsync(document.body, 'button:has([data-t=switch-svg])', signal);
      // Wait for the user to click it.
      await whenEventDispatchedAsync(switchProfilesButton, 'click', undefined, {
        signal,
      });
      console.log('The user is opening the profile selection screen.');
      // By exiting, the other path is automatically cancelled.
    }, async signal => {
      const specifiedProfileName = await GM.getValue(profileNameKey);
      if (specifiedProfileName) {
        const profileNameOptions = await getProfileNameOptionElementsAsync(signal);
        for (const profileNameOption of profileNameOptions) {
          if (profileNameOption.name === specifiedProfileName) {
            console.log(`Automatically choosing profile name ${profileNameOption.name}`);
            profileNameOption.button.click();
          }
        }
      }
    }]);
    // Whenever we see the profiles next, simply observe whatever selection the user makes and update the storage.
    while (true) {
      await binkiUserscriptPromiseRaceAbortSettle([...await getProfileNameOptionElementsAsync()].map(profileNameOption => async signal => {
        await whenEventDispatchedAsync(profileNameOption.button, 'click', undefined, {
          signal,
        });
        await GM.setValue(profileNameKey, profileNameOption.name);
        console.log(`Set profile name to ${profileNameOption.name}`);
      }));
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
