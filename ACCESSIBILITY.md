# Accessibility

Fadeshade should be usable by everyone who wants it, with a keyboard, a screen reader, a phone or a mouse. This page says what works today, what doesn't yet, and how to tell us about a barrier.

## What works

- **Keyboard:** every control in the popup and Settings can be reached with Tab and used with Enter or Space. Switches, menus and dialogs come from Radix UI (through shadcn/ui), which handles focus and arrow keys. Focus is always visible.
- **Screen readers:** switches and fields have labels, icon-only buttons have names, and the page language is set to the interface language, so speech uses the right voice.
- **Keyboard shortcuts** for Panic, blur on/off, filtering the current site and cleaning today's history work from any tab, without opening the popup (desktop browsers). They can be changed in the browser's shortcut settings.
- **Languages:** English, Chinese (Simplified), Polish, Spanish and Turkish, following the browser's language.
- **Phones:** on Edge for Android and Firefox for Android the popup fills the width of the screen.
- **Blurred media keeps its text:** blur is a visual filter only, so alt text and captions are still read out.

## Known limitations

- **Revealing blurred media needs a click or tap.** There's no keyboard way to reveal one image yet. As a workaround, turn blur off from the popup or with the blur shortcut, and on again afterwards.
- **The "Click to reveal" tooltip on blurred media is in English only.**
- **Dark theme only.** The popup and Settings don't follow a light system theme yet.
- **No keyboard shortcuts on Android:** the mobile browsers don't support them. Use the popup instead.
- We test with keyboards and with browser accessibility tools, but haven't done a full audit with every screen reader. Reports from screen reader users are especially welcome.

## Supported environments

Microsoft Edge (desktop and Android), Chrome, Brave, Opera, Vivaldi and other Chromium browsers with Manifest V3, and Firefox 128 or later on desktop and Android.

## Report a barrier

[Open a bug report](https://github.com/artechio/fadeshade/issues/new?template=bug_report.yml) and say "Accessibility" in the title. Tell us what you were trying to do, what got in the way, and which browser, operating system and assistive technology you use (for example NVDA with Edge on Windows, or TalkBack with Firefox on Android). We aim to answer within a week, and treat accessibility problems as bugs, not feature requests.
