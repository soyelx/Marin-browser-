# Marin — Browser (Expo / React Native)

App ka naam **Marin** set hai, aur `assets/icon.png` tumhari uploaded cupcake-globe image hai (app icon, adaptive icon, splash aur favicon sab isi se bane hain).

Features: bottom/top address bar toggle, Desktop site mode, Ad & pop-up blocker, Focus mode (single-tab erase), bookmarks, multi-tab, aur **OTA updates** (bina Play Store/App Store resubmit kiye naya code push karna) GitHub Actions ke through.

## 1. Project setup

```bash
npx create-expo-app marin-browser
cd marin-browser
npx expo install react-native-webview expo-haptics expo-updates @expo/vector-icons
```

Is folder ke `App.js`, `app.json`, `eas.json`, aur `assets/` (icon.png, adaptive-icon.png, splash-icon.png, favicon.png) apne project mein copy kar do, aur `.github/workflows/build-and-update.yml` bhi copy kar do.

## 2. EAS account set karo (zaroori OTA + APK dono ke liye)

```bash
npm install -g eas-cli
eas login
eas init
```

`eas init` chalane se ek **EAS project ID** milega. Usse `app.json` mein do jagah paste karo:
- `expo.extra.eas.projectId`
- `expo.updates.url` → `https://u.expo.dev/<PROJECT_ID>`

`app.json` mein `YOUR_EXPO_USERNAME` apne Expo account username se replace kar do.

## 3. GitHub Actions secret add karo

1. `eas login` ke baad token nikalo: Expo website → Account Settings → Access Tokens → naya token banao.
2. GitHub repo → Settings → Secrets and variables → Actions → **New repository secret**
   - Name: `EXPO_TOKEN`
   - Value: wahi token

## 4. Kaam kaise karega

`.github/workflows/build-and-update.yml` `main` branch par push hone par (ya manually "Run workflow" se) do kaam karta hai:

- **Build job**: `eas build --platform android --profile preview` chala ke ek **APK** banata hai (EAS ke servers par build hota hai, link EAS dashboard/email mein milega).
- **OTA update job**: `eas update --channel production` chala ke JS/asset changes ko seedha us APK mein already-installed app tak bhej deta hai — koi naya APK install karne ki zaroorat nahi, app khud background mein update check karke apply kar leta hai (hamara "Check for updates" button `App.js` mein isi ke liye hai, `Settings → About` mein).

**Important**: OTA sirf JS/asset changes ke liye hai. Agar koi naya native module (jaise koi naya package) add karte ho, tab naya APK banana/install karna padega — sirf OTA se nahi hoga.

## 5. Run locally (dev)

```bash
npx expo start
```

OTA update check dev mode mein kaam nahi karta (`__DEV__` true hota hai) — ye sirf production build (APK) mein test hoga.

## 6. Manual build/update (bina GitHub Actions ke)

```bash
eas build --platform android --profile preview   # APK banane ke liye
eas update --channel production --message "fix: bug"   # OTA push karne ke liye
```
