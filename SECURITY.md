# Security policy

## Supported versions

Only the latest release gets fixes. The stores update the extension automatically; if you installed from a ZIP, take the newest one from [Releases](https://github.com/artechio/fadeshade/releases).

| Version | Supported |
| --- | --- |
| Latest 3.x | Yes |
| Older | No |

## Reporting a vulnerability

**Please don't open a public issue.** Report it privately through GitHub: [Security → Report a vulnerability](https://github.com/artechio/fadeshade/security/advisories/new).

Include what an attacker can do, the browser and Fadeshade version, and the steps to reproduce it. You'll get an answer within 7 days. Once a fix is released you'll be credited in the advisory and the changelog, unless you'd rather not be.

## What counts

Examples of what we want to hear about:

- A web page that can read or change Fadeshade's settings, lists, passcode or stored data
- A web page that can tell Fadeshade is installed, or learn what it has removed or blurred
- Anything that sends browsing data, history or images off the device
- Getting past the passcode lock other than with the recovery code or by removing the extension
- Script injection through a site list, a list source or an imported backup

Out of scope:

- Someone with full access to the unlocked computer or browser profile. The passcode keeps casual hands out; it isn't strong security, as the README says.
- Images the model blurs wrongly or misses. Report those as a [Wrong blur](https://github.com/artechio/fadeshade/issues/new/choose) issue.
- Problems in the browser itself or in the third-party domain lists
