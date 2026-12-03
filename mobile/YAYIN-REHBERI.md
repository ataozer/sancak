# Sancak — Google Play yayın rehberi

## Hazır olanlar
| Ne | Nerede |
|---|---|
| Android projesi (Capacitor 9) — paket adı `com.sancakoyun.app` | `mobile/android/` |
| Oyun dosyalarını uygulamaya kopyalama | `npm run sync` (kök `index.html` + `maps/`) |
| AdMob: ödüllü reklam (🎁 düğmesi), maç sonu geçiş reklamı, AB izin formu (UMP), ☰ → Gizlilik seçenekleri | `index.html` içindeki `ADS` modülü |
| Simge, uyarlanır simge, açılış ekranı | `mobile/android/app/src/main/res/` (üretici: `tools/make-icons.html`) |
| Mağaza görselleri | `mobile/store/` — icon-512, feature-1024x500, screenshot-1..3 |
| Mağaza metni + Play Console form cevapları + Veri güvenliği | `mobile/store/magaza-metni.md` |
| Gizlilik politikası (TR + EN) | `mobile/store/gizlilik-politikasi.html` |

> Paket adı ilk yüklemeden sonra **asla** değiştirilemez. Değiştirmek istersen şimdi: `mobile/capacitor.config.json` ve `mobile/android/app/build.gradle` (namespace + applicationId) ve Java paket klasörü.

## Senin yapman gerekenler (hesap / ödeme / onay adımları)
1. **Google Play Console** geliştirici hesabı aç (tek seferlik 25 $, kimlik doğrulama). Kişisel hesaplarda yayından önce **12 test kullanıcısıyla 14 gün kapalı test** zorunlu.
2. **AdMob** hesabı aç → Uygulama ekle (Android, "Henüz yayında değil") → iki reklam birimi oluştur: *Ödüllü* ve *Geçiş*.
3. AdMob'da **Gizlilik ve mesajlaşma → GDPR mesajı** oluştur ve yayınla (AB kullanıcılarına izin formu bunun sayesinde çıkar).
4. Gizlilik politikasındaki `[GELİŞTİRİCİ ADI]`, `[E-POSTA]`, `[TARİH]` yerlerini doldur ve sayfayı herkese açık bir adreste yayınla (ör. GitHub Pages). Bu adresi Play Console'a ve AdMob'a gir.
5. Bir web siten varsa köküne `app-ads.txt` koy (AdMob içeriğini verir) ve Play'deki "web sitesi" alanına o adresi yaz.

## Gerçek reklam kimliklerine geçiş (yayından önce ŞART)
Şu an Google'ın **test** kimlikleri var; bunlarla para kazanılmaz. Gerçek kimlikleri aldıktan sonra:
- `index.html` → `const IDS={reward:'…',inter:'…'},TESTING=true;` satırında kendi reklam birimi kimliklerini yaz, `TESTING=false` yap.
- `mobile/android/app/src/main/res/values/strings.xml` → `admob_app_id` değerine AdMob **uygulama** kimliğini (`ca-app-pub-…~…`) yaz.
- Kendi reklamlarına test sırasında asla tıklama (hesap kapanabilir); test için kendi cihazını AdMob'da test cihazı olarak ekle.

## Derleme
```
cd mobile
npm run sync          # oyunu uygulamaya kopyalar
npm run aab           # imzalı .aab üretir → android/app/build/outputs/bundle/release/app-release.aab
```
Gerekenler: JDK 21 ve Android SDK (platform 37, build-tools). `android/local.properties` içinde `sdk.dir=...`.

### Yükleme anahtarı
`android/keystore.properties` (depoya girmez) şunu içerir:
```
storeFile=sancak-upload.jks
storePassword=...
keyAlias=sancak
keyPassword=...
```
`.jks` dosyasını ve şifreleri **güvenli bir yere yedekle**. Play App Signing açık olduğu için kaybedersen Play Console'dan yükleme anahtarı sıfırlatabilirsin, ama bu günler sürer.

## Her güncellemede
1. `mobile/android/app/build.gradle` → `versionCode` 1 artır, `versionName` güncelle.
2. `npm run aab` → Play Console'da yeni sürüm oluştur → .aab yükle.
