#!/usr/bin/env node
import CDP from 'chrome-remote-interface';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function arg(name, fallback = undefined) {
  const prefix = `--${name}=`;
  const found = process.argv.find((item) => item.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const username = arg('username', process.env.THREADS_USERNAME || 'YOUR_THREADS_USERNAME').replace(/^@/, '');
const text = arg('text', process.env.THREADS_TEXT || '').trim();
const cdpUrl = new URL(arg('cdp', process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222'));

if (!text) {
  console.error('Missing post text. Use: npm run post -- --text="your post" --username="your_username"');
  process.exit(1);
}

if (username === 'YOUR_THREADS_USERNAME') {
  console.error('Missing username. Set THREADS_USERNAME or pass --username="your_username"');
  process.exit(1);
}

async function evalJs(Runtime, expression) {
  const result = await Runtime.evaluate({
    expression,
    awaitPromise: true,
    returnByValue: true,
  });

  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || 'Runtime.evaluate failed');
  }

  return result.result.value;
}

async function navigate(Page, url) {
  await Page.navigate({ url });
  await Page.loadEventFired().catch(() => undefined);
  await sleep(3500);
}

async function getPageText(Runtime) {
  return evalJs(Runtime, `document.body ? document.body.innerText : ''`);
}

async function verifyLoggedIn(Runtime, username) {
  const pageText = await getPageText(Runtime);
  const loggedOutSignals = [
    'Log in or sign up for Threads',
    'Continue with Instagram',
    'Log in with username instead',
    `Log in to see more from ${username}`,
  ];

  const hasLogoutSignal = loggedOutSignals.some((signal) => pageText.includes(signal));
  const hasEditProfile = pageText.includes('Edit profile');

  return {
    ok: hasEditProfile && !hasLogoutSignal,
    hasEditProfile,
    hasLogoutSignal,
  };
}

async function clickByText(Runtime, textOptions) {
  const options = Array.isArray(textOptions) ? textOptions : [textOptions];
  return evalJs(Runtime, `(() => {
    const wanted = ${JSON.stringify(options)};
    const candidates = [...document.querySelectorAll('div[role="button"], button, a')];
    const el = candidates.find(node => wanted.some(text => (node.innerText || node.ariaLabel || '').trim().includes(text)));
    if (!el) return false;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    el.click();
    return true;
  })()`);
}

async function fillComposer(Runtime, text) {
  return evalJs(Runtime, `(() => {
    const text = ${JSON.stringify(text)};
    const boxes = [...document.querySelectorAll('[contenteditable="true"], textarea, input[type="text"]')];
    const box = boxes.find(node => {
      const label = node.getAttribute('aria-label') || '';
      const placeholder = node.getAttribute('placeholder') || '';
      const value = node.innerText || node.value || '';
      return label.includes("What's new") || placeholder.includes("What's new") || value.length === 0;
    }) || boxes[0];
    if (!box) return false;
    box.focus();
    if (box.isContentEditable) {
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, text);
    } else {
      box.value = text;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  })()`);
}

async function createPost(Page, Runtime, username, text) {
  await navigate(Page, `https://www.threads.com/@${username}`);
  const login = await verifyLoggedIn(Runtime, username);
  if (!login.ok) {
    throw new Error(`Not logged in as @${username}. editProfile=${login.hasEditProfile} logoutSignal=${login.hasLogoutSignal}`);
  }

  let opened = await clickByText(Runtime, ["What's new?", 'Create', 'New thread']);
  if (!opened) {
    throw new Error('Could not open Threads composer');
  }

  await sleep(2500);
  const filled = await fillComposer(Runtime, text);
  if (!filled) {
    throw new Error('Could not fill composer');
  }

  await sleep(1000);
  const posted = await clickByText(Runtime, ['Post']);
  if (!posted) {
    throw new Error('Could not click Post');
  }

  await sleep(6000);
}

async function verifyPost(Page, Runtime, username, text) {
  await navigate(Page, `https://www.threads.com/@${username}`);
  const pageText = await getPageText(Runtime);
  return pageText.includes(text.slice(0, Math.min(text.length, 180)));
}

const client = await CDP({
  host: cdpUrl.hostname,
  port: Number(cdpUrl.port || 9222),
});

try {
  const { Page, Runtime, DOM } = client;
  await Promise.all([Page.enable(), Runtime.enable(), DOM.enable()]);

  await createPost(Page, Runtime, username, text);
  const verified = await verifyPost(Page, Runtime, username, text);

  if (!verified) {
    console.error(`UNVERIFIED: post action completed, but newest profile content did not contain expected text for @${username}`);
    process.exitCode = 2;
  } else {
    console.log(`VERIFIED_POSTED @${username}`);
    console.log(text);
  }
} catch (error) {
  console.error(`FAILED: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.close();
}
