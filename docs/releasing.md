# Releasing a new version

1. Update `version` in `package.json`.
2. Commit, then tag and push:

   ```bash
   git tag v0.2.0
   git push origin v0.2.0
   ```

3. The **Package for Windows** workflow builds `Kaamivo-Setup.exe` and attaches it to a GitHub release.
   The README's download button always points at the latest release.

Build-time settings (Google client, broker URL) come from the repository's secrets:
`MAIN_VITE_GOOGLE_CLIENT_ID`, `MAIN_VITE_GOOGLE_CLIENT_SECRET` and `MAIN_VITE_KAAMIVO_BROKER_URL`.
