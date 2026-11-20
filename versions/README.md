# Sürüm arşivi / Version archive

Her AssetForge sürümü burada kendi klasöründe durur. Hepsine bu bilgisayardan erişir, istediğini kurar ya da kurmadan çalıştırırsın.

**En kolayı:** `index.html` dosyasına çift tıkla. Tarayıcıda tüm sürümler listelenir: en yenisi üstte, her birinin öne çıkanları, kurulum / taşınabilir / kaynak kodu bağlantıları ve tüm değişiklik notları.

```
versions/
  index.html                          ← arşiv sayfası (çift tıkla)
  INDEX.md                            ← aynı liste, düz metin
  v0.16.0/
    AssetForge-Setup-0.16.0.exe       ← kurulum
    AssetForge-0.16.0-Portable.exe    ← kurmadan çalıştır
    AssetForge-0.16.0-source.zip      ← o sürümün kaynak kodu
    NOTES.md                          ← klasörde ne var, o sürümde neler değişti
  v0.15.0/
  …
```

## Bir sürümü kullanmak

- **Kur:** `vX.Y.Z/AssetForge-Setup-X.Y.Z.exe` dosyasını çalıştır. Kurulu AssetForge'un yerine o sürüm kurulur. Ayarların, şifreli anahtarların (`%APPDATA%\AssetForge`) ve projelerin (proje klasöründe) korunur. Kaldırırken "ayarları da sil" sorusuna Hayır de.
- **Kurmadan çalıştır:** `vX.Y.Z/AssetForge-X.Y.Z-Portable.exe` tek dosyadır. Kurulu sürüme dokunmadan açılır ve aynı ayarları kullanır. Eski bir sürümü denemenin en kolay yolu budur.
- **Dikkat:** Eski bir sürüm, sonraki sürümlerde eklenen proje alanlarını tanımaz. Eski bir sürümü yeni bir projeyle denerken projenin bir kopyasını aç.

## Kodu

Her sürüm bir git etiketidir:

```bash
git switch --detach v0.15.0       # o sürümün koduna bak / çalıştır
git switch -c deneme v0.15.0      # o sürümden yeni bir dal başlat
git switch -                      # geri dön
```

Git kullanmadan: `vX.Y.Z/AssetForge-X.Y.Z-source.zip` dosyasını bir klasöre aç, `npm install` ve `npm run dev`.

## Arşiv nasıl dolar

- `npm run release:minor` (ya da `release:patch`) sürüm etiketini atar, ardından **otomatik olarak** kurulumu ve taşınabilir exe'yi derleyip yeni `vX.Y.Z/` klasörüne koyar (`postversion` → `npm run dist`).
- `npm run dist` derler ve arşivler; `npm run versions` yalnız klasörleri, notları ve `index.html`'i yeniler.
- `npm run versions -- --download` eksik kurulumları GitHub Releases'ten indirir.

Bu klasörün içeriği git'e girmez (kurulumlar sürüm başına ~240 MB). Yalnız bu README depodadır.

Tüm sürümler internette de durur: <https://github.com/HErkanuzun/AssetForge/releases>

---

Every AssetForge version lives in its own folder here: installer, portable exe (runs without installing), source zip and release notes. Double-click `index.html` for a browsable list. `npm run release:minor` tags a version and then builds and archives it automatically; `npm run versions -- --download` fills missing installers from GitHub Releases. Install an older version by running its setup file (settings and projects are kept), run its portable exe side by side, or check out its git tag.
