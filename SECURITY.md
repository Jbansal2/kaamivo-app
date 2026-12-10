# Security

Kaamivo runs AI agents that can use your apps and, if you turn it on, your computer. Security problems matter.

## Reporting a problem

Please **don't open a public issue**. Report it privately through
[GitHub security advisories](https://github.com/Jbansal2/kaamivo-app/security/advisories/new).
Include what you found, how to reproduce it, and what someone could do with it. You'll get an answer within a few days.

## How Kaamivo protects you

- API keys and sign-ins are encrypted with Windows (DPAPI) and only the main process reads them.
- The window runs sandboxed, with context isolation and a strict Content-Security-Policy.
- Agents ask before each step that changes something, unless you give that agent Full access. Risky steps always ask.
