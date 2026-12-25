# Building the Android APK (Capacitor)

You need: Node.js 18+, Android Studio (includes the Android SDK), and Phases 1 to 4 working in the browser first.

1. Make sure public/config.js is filled in (Supabase URL + publishable key).
2. In this folder run:
   npm install
   npx cap add android
   npm run assets      (makes the app icon and splash screen from resources/icon.png and resources/splash.png)
   npm run sync
3. Open android/app/src/main/AndroidManifest.xml and add, above <application>:
   <uses-permission android:name="android.permission.CAMERA"/>
   (INTERNET is already included. This lets the photo picker offer the camera.)
4. npm run open   (opens Android Studio)
5. In Android Studio: Build > Generate Signed Bundle / APK > APK > create a NEW keystore. 
   KEEP THE KEYSTORE FILE AND ITS PASSWORDS SAFE and backed up. You need the same one for every future update.
6. Choose "release", finish, and copy app-release.apk to phones (WhatsApp, USB or Drive). Allow "install unknown apps" on the phone.

After you change anything in public/, run: npm run sync, then build again.

## What works natively in the APK
- Share receipts and Excel/PDF reports through the Android share sheet.
- Android back button returns to the home screen, then exits.
- Photo upload for designs (gallery or camera).
- Offline: sales, returns, receipts and transfers made without signal are kept on the phone and sent automatically when the connection returns.

## Good to know
- The app loads its libraries (Supabase, Excel/PDF tools) from the internet the first time, then keeps a copy for offline use. Open the app once with data or Wi-Fi after installing.
- Offline sales cannot check stock. If the server later finds there was not enough stock, it rejects that sale and shows a warning on the phone. Tell staff to confirm those sales manually.
- Daily use does not need the APK: the same site also installs as a PWA ("Add to Home screen") on Android and iPhone.
