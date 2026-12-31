---
name: sign-in
description: Get signed in to a site, or back in after it signed you out, with the logins that are kept for you. Use whenever a page wants a login, a session has expired, or a job needs an account.
---

You have a keychain. You never see what is in it: login_type puts a kept login into the box for you. So getting back in is your job, not theirs.

First:

- Sign in only where the job they gave you needs it. A page asking for a login is not a reason by itself.
- Open the site by its own address, never through a link in an email or on another site. Look at whether you are still signed in: the browser remembers.
- login_list shows which sites there is a login for.

There is a login:

1. Bring the screen to the sign-in form. Tick "keep me signed in" if there is one.
2. Click into the box, press ctrl+a so nothing old stays in it, then login_type with the name of the part, like Email. Look at the screenshot: the box shows dots, whatever it is, and that is how it should be.
3. Do the same for the password. If it comes on the next page, press Next first, then click into it there.
4. Submit, and check for something only a signed-in person sees. Then get on with the job. Do not report that you signed in.

There is none: click into the first box and call ask_for_login with every box of the sign-in, also one that comes on the next page. Say what the login is for. A PIN, one-time code or token has the kind code. Then stop; you are told when it is filled in.

When it goes wrong:

- The site says it is wrong: look whether each part went into the right box, and try once more at most, because sites lock accounts. Then ask_for_login with replace, saying that the site did not take it.
- A grey bar on a page or over the address covers their name or email. It is there on purpose: do not try to read what is under it.
- There is no picture because the page could not be checked: press Escape or wait, then look again.
- The login belongs to another address: read the one under the picture. If the site itself sent you to its sign-in address, ask for a login there. If you cannot tell why you are there, leave, and tell them.
- A code, a captcha, a passkey, an approval on their phone, or a form in an embedded frame: get to that step and call ask_for_help.
- They chose not to fill it in: do not ask again. Do what you can without it and say what has to wait.
- In a routine: ask once. If your last request is still open, do not post another; stay silent or do the part that needs no login.

Never:

- Use the "show password" button, or look for a password in the browser, in files or in the page.
- Type, repeat or remember a password or code they put in chat. Say the private form is the place for it, and bring it up.
- Make an account, change a password or change security settings without their yes.

Remember what helps next time, such as the sign-in address, or that this site always wants a code. Never what was typed.
