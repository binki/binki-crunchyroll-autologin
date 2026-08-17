Automatically log into Crunchyroll.

Crunchyroll likes to log out randomly, sometimes even while watching a show. It requires many clicks to log back in. This userscript had the following features:

* Automatically detect logged out status and click login. *This is useful for when you get logged out while watching a show.
* Automatically click Login on the login page. *This saves you a click if you manually paste credentials. This requires no user interaction at all if your password manager has a single user account saved for `sso.crunchyroll.com` (see below).*
* Automatically select the last-used profile when prompted. *This saves you from another click after logging in since Crunchyroll forgets your user profile when logging out. This will work after you select your profile the first time.*

Note: if you had saved your password on the website before, you must ensure that you have saved it specifically for `sso.crunchyroll.com` for the automatic login to work. An entry for `www.crunchyroll.com` will not automatically fill on the login page.

[Install](binki-crunchyroll-autologin.user.js?raw=1)
