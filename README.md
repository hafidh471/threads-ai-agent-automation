# Threads AI Agent Automation

Sanitized automation script for a Threads posting workflow that runs through an existing logged-in Chromium session using Chrome DevTools Protocol (CDP).

This repository is meant as proof of AI-agent workflow usage, not as a credential dump. It does not include cookies, tokens, browser profiles, or account secrets.

## What this workflow does

- Starts or checks a local Chromium CDP session on `127.0.0.1:9222`
- Uses an existing logged-in browser profile
- Opens a Threads profile
- Verifies the account is logged in by checking for profile-owner signals
- Creates a text post
- Navigates back to the profile
- Verifies the expected text appears on the profile before reporting success

## Why this was built

The workflow reduces repeated manual work around content operations:

- drafting and preparing short posts
- opening the browser session
- posting through the same account profile
- checking whether the post actually appeared
- reporting verified status instead of assuming success

## Requirements

- Linux VPS or local Linux machine
- Node.js 18+
- Chromium or Google Chrome
- Existing logged-in Threads browser profile

Install dependencies:

```bash
npm install
```

Check whether Chrome CDP is already running:

```bash
npm run check:chrome
```

Start Chromium headless with CDP:

```bash
npm run start:chrome
```

## Usage

Create `.env` from the example:

```bash
cp .env.example .env
```

Set your Threads username in `.env` or pass it directly:

```bash
THREADS_USERNAME=your_username npm run post -- --text="contoh posting dari workflow automation"
```

Or:

```bash
npm run post -- --username="your_username" --text="contoh posting dari workflow automation"
```

## Verification behavior

The script only prints `VERIFIED_POSTED` after it navigates back to the profile page and finds the expected post text in the page content.

If posting is attempted but profile verification fails, it returns `UNVERIFIED`.

If login, composer, or CDP fails, it returns `FAILED`.

## Security notes

Do not commit:

- `.env`
- browser profiles
- cookie/session JSON files
- API keys
- GitHub tokens
- Threads or Instagram credentials

The `.gitignore` already excludes the common local files used by this workflow.

## Example output

```text
VERIFIED_POSTED @your_username
contoh posting dari workflow automation
```
