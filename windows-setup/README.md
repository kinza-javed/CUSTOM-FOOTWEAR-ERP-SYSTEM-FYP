# Windows setup (double-click)

Runs the ERP on a Windows computer for testing and demos. Everything stays on that computer.

**Needs:** Python 3.12 or 3.13 (python.org, tick "Add python.exe to PATH"), Node.js 22 LTS or newer
(nodejs.org) and Git. About 3 GB of free disk space.

1. **`setup.cmd`** — once. Installs the packages, creates the database with demo data and a test login,
   and builds the web app (10–20 minutes the first time). The login is written to `LOGIN.txt` in this
   folder; that file is not committed.
2. **`start-erp.cmd`** — every time. Opens two windows (API on port 8000, web app on port 3000) and the
   browser at http://localhost:3000. Close the two windows to stop. If Windows asks whether Python may
   use the network, click **Allow** (needed for the phone).
3. **Phone:** install the APK from the *Android APK for a phone* workflow (Actions tab → Run workflow,
   enter `http://<this computer's Wi-Fi IP>:8000/api/v1`). The phone must be on the same Wi-Fi.
   `start-log.txt` shows the address to use; it can also be changed on the app's sign-in screen.
   Without an APK: `start-mobile-expo.cmd` and scan the QR code with Expo Go.

If the Wi-Fi blocks devices from reaching each other (common on institute networks), connect the
computer to the phone's hotspot instead and use the new address from `start-log.txt`.
