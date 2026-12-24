# GitHub Actions দিয়ে Android APK বানানোর নিয়ম

এই প্রোজেক্টটি এখন সরাসরি **GitHub**-এ পুশ করে ১-ক্লিকে সাইনড **Android APK** বিল্ড করার জন্য প্রস্তুত। কোনো Android Studio বা ভারী লোকাল সেটআপ লাগবে না।

## ফাইল স্ট্রাকচার (Android APK)
- `android/AndroidManifest.xml` — অ্যাপ কনফিগারেশন (`versionName 1.3.0`, `versionCode 4`, `INTERNET` permission)
- `android/src/com/bikash/advancetoolkit/MainActivity.java` — নেটিভ Android WebView, `AndroidNet` ব্রিজ (`takeResult` 3 MB), হিডেন Chromium `renderPage` রেন্ডারার ও ডাউনলোড সাপোর্ট
- `android/apk-runtime.js` — APK Basic Mode API রানটাইম (**AI Mode বন্ধ** রেখে সব টুল ইন্টারনেটে চলে, ৪-স্টেজ **Directory Profile URL Collector** সহ)
- `android/res/` — লঞ্চার আইকন (`mdpi`–`xxxhdpi`), থিম ও নেটওয়ার্ক সিকিউরিটি কনফিগ
- `scripts/build-apk.sh` — স্বয়ংক্রিয় APK বিল্ড ও সাইনিং স্ক্রিপ্ট
- `.github/workflows/build-apk.yml` — GitHub Actions অটো-বিল্ড ওয়ার্কফ্লো

---

## ধাপসমূহ (Step-by-Step)

1. **GitHub-এ পুশ করুন**: এই সম্পূর্ণ প্রোজেক্ট ফোল্ডার আপনার GitHub রিপোজিটরিতে (`main` অথবা `master` ব্রাঞ্চে) আপলোড/পুশ করুন।
2. **GitHub Actions খুলুন**: রিপোজিটরিতে গিয়ে **Actions** ট্যাবে ক্লিক করুন।
3. **APK বিল্ড চালান**: পুশ করলেই **Build Android APK** ওয়ার্কফ্লো অটোমেটিক শুরু হবে (অথবা বাম পাশ থেকে **Build Android APK → Run workflow** চাপুন)।
4. **APK ডাউনলোড করুন**: বিল্ড সবুজ (`✔`) হলে রান-এ ক্লিক করে নিচে **Artifacts** সেকশন থেকে **`advance-toolkit-apk`** জিপ ডাউনলোড করুন — এর ভেতরেই সাইনড `.apk` ফাইল পাবেন।

---

## (ঐচ্ছিক) নিজের Release Keystore দিয়ে সাইন করতে চাইলে
কোনো সিক্রেট না দিলেও GitHub Actions নিজে থেকেই একটি সাইনিং কী তৈরি করে ইনস্টলেবল APK বানিয়ে দেবে। তবে একই কী দিয়ে ভবিষ্যতে আপডেট দিতে চাইলে GitHub রিপোর **Settings → Secrets and variables → Actions**-এ নিচের ৪টি Secret যোগ করুন:
- `KEYSTORE_BASE64` — আপনার `.jks` ফাইলের base64 (`base64 -w0 release.jks`)
- `KEYSTORE_PASS` — Keystore পাসওয়ার্ড
- `KEY_ALIAS` — Key alias নাম
- `KEY_PASS` — Key পাসওয়ার্ড

> **নোট:** কখনোই `.jks`/`.keystore` ফাইল বা কোনো প্রাইভেট API Key সরাসরি GitHub রিপোজিটরিতে কমিট করবেন না (`.gitignore`-এ এগুলো ব্লক করা আছে)।
