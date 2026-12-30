# Aetheria: Twin Worlds — Android APK

Landscape (`sensorLandscape`, Free Fire / COD Mobile dual-thumb style) offline WebView wrapper bundling the full Three.js game (`index.html` + `assets/{css,js,maps,models,textures}` — quantized game GLBs, ~16 MB).

## Key details
- **Package ID:** `com.aetheria.twinworlds`
- **Min SDK:** API 26 (Android 8.0+) · **Target SDK:** API 35 (Android 15)
- **Orientation:** `sensorLandscape` with immersive sticky fullscreen & display-cutout short-edge support
- **Offline loading:** `MainActivity` serves bundled assets from `AssetManager` over `https://appassets.androidplatform.net/` so `fetch()`, `GLTFLoader`, `wade-worker.js`, and IndexedDB work offline with real byte progress (`Content-Length` preserved via uncompressed packaging).

## Build
```bash
chmod +x android/build-apk.sh
./android/build-apk.sh
```
Output: `android/build/Aetheria-Twin-Worlds-v1.0.0.apk` (gitignored).
