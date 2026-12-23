---
id: LER-0C884C
fingerprint: 0c884cbeee6ea3c9
name: Error
message: "Failed to load <style>"
category: resource
kind: resource
location: @fs/home/claude/loksurvivor/packages/lok-error-report/src/reporter.ts:161:25
app: survivor616 0.67.3 (local)
mode: dev
firstSeen: 2026-12-23T23:22:01.162Z
lastSeen: 2026-12-23T23:30:20.861Z
occurrences: 14
---

# LER-0C884C: Error

Failed to load <style> 

## Where it happened

- `@fs/home/claude/loksurvivor/packages/lok-error-report/src/reporter.ts:161:25` in `onError`

```
  158 |       if (el && typeof (el as Element).tagName === 'string' && el !== (win as unknown)) {
  159 |         const tag = (el as Element).tagName.toLowerCase();
  160 |         const src = (el as HTMLImageElement).currentSrc || (el as HTMLImageElement).src || (el as HTMLLinkElement).href || '';
> 161 |         report({ error: new Error(`Failed to load <${tag}> ${normalizeFile(src)}`), kind: 'resource' });
  162 |         return;
  163 |       }
  164 |       if (event.error !== undefined && event.error !== null) {
```

## Stack

```
at onError (http://localhost:3000/@[opaque].ts:113:25)
```

## Context

- screen: run
- viewport: 390x844
- reducedMotion: false
- lang: en

## Just before

- 23:30:20 error: Error: Failed to load <script> /lok-mail.js
- 23:30:20 log: Browser error without an exception object: [object]
- 23:30:20 nav: run
- 23:30:20 nav: run

## Environment

- Path: /
- Browser: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.8154.112 Safari/537.36
