# Doğrulama kaydı

[README](../README.md) · [Gereksinim eşlemesi](KAPSAM.md) · [Sunum](SUNUM.md)

**12 Aralık 2026** — İncelenen uygulama kodu [61e0865](https://github.com/alperenozyuksel/sqs-term-project/commit/61e0865), VibeHub sürümü `20261212.5`, servis `service-web`. Aşağıdaki sayılar bu sürümün doğrulama anına aittir.

## Otomatik kontroller

| Kontrol                                                                                                  | Sonuç    | Örnek kapsam                                                                                            |
| -------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------- |
| `npm.cmd run check`                                                                                      | Geçti    | JavaScript sözdizimi                                                                                    |
| `npm.cmd test`                                                                                           | 25/25    | Durum önceliği, adım sırası, sürüm değişimi, arşiv, test kopyalama, roller ve oturum koruması           |
| `npm.cmd run test:integration`                                                                           | 51/51    | PostgreSQL, iki sunucu süreci, işlem geri alma, çakışma, yetkiler, dosya kalıcılığı ve sağlık uçları    |
| `npm.cmd run security`                                                                                   | Geçti    | Sınırlı kaynak kodu taraması                                                                            |
| `npm.cmd audit --audit-level=high`                                                                       | CI geçti | Bilinen yüksek ve kritik paket açıkları için eşik kontrolü                                              |
| [GitHub Actions çalışması](https://github.com/alperenozyuksel/sqs-term-project/actions/runs/49002499872) | Başarılı | [İş akışı](../.github/workflows/ci.yml) bağımlılıkları kurdu, kontrolleri çalıştırdı ve imaj oluşturdu. |

[Kurulum ve komutlar](../README.md) yerel tekrar için kullanılabilir. [Entegrasyon betiği](../scripts/integration.mjs) gerçek PostgreSQL üzerinde geçici şema kullanır. Ders demosundaki kurgusal başarısız testler bu otomatik kontrollerin sayısına dahil değildir.

## Docker ve canlı ortam

| Ortam              | CPU sınırı | Bellek sınırı | Doğrulanan ayrıntı                                         |
| ------------------ | ---------- | ------------- | ---------------------------------------------------------- |
| Yerel uygulama     | 0,5 CPU    | 256 MiB       | 100 süreç sınırı, salt okunur dosya sistemi, PostgreSQL 17 |
| VibeHub web        | 300m       | 350 MiB       | 1/1 pod hazır, imaj çalışan sürümle eşleşti                |
| VibeHub PostgreSQL | 250m       | 256 MiB       | PostgreSQL 16.6, uygulamanın hazırlık sorgusu başarılı     |

1000m bir CPU çekirdeğine karşılık gelir. Tablodaki değerler kaynakların üst sınırlarını gösterir.

[Dockerfile](../Dockerfile) SHA-256 özetiyle sabitlenmiş Node.js 24 Alpine tabanını kullanır. Bağımlılıklar ilk aşamada kurulur. Son aşama `node` kullanıcısıyla başlar. Uygulama imajından npm ve npx kaldırılmıştır.

VibeHub build kaydı `vibehub-build-32f7db5c-d37514` için on aşama tamamlandı. Kaynak kodu, gizli bilgi, bağımlılık ve imaj taramalarının günlüklerinde `FINDING` satırı görülmedi. Yazılım bileşenleri listesi (SBOM) oluşturulup saklandı. VibeHub paket sorgusu 12 Aralık'ta açık bulgu döndürmedi. Yeni güvenlik bildirimleri bu sonucu değiştirebilir.

## Canlı HTTP kontrolleri

Aşağıdaki komutlar veri yazmaz ve oturum gerektirmez.

```powershell
$base = 'https://ceng413-210212032.okan-uni.atptech.services'
curl.exe -i "$base/healthz"
curl.exe -i "$base/readyz"
curl.exe -i "$base/api/auth/status"
curl.exe -i "$base/api/state"
```

| İstek                  | Gözlenen sonuç                                     | Anlamı                                        |
| ---------------------- | -------------------------------------------------- | --------------------------------------------- |
| `GET /`                | `/login` yönlendirmesinden sonra 200               | Oturumsuz kullanıcı giriş ekranına ulaşır.    |
| `GET /healthz`         | 200                                                | HTTP sunucusu yanıt veriyor.                  |
| `GET /readyz`          | 200                                                | PostgreSQL üzerinden `app_meta` okunabiliyor. |
| `GET /api/auth/status` | 200, `setupRequired=false` ve `setupAllowed=false` | İlk hesap oluşturulmuş ve kurulum kapalı.     |
| `GET /api/state`       | 401                                                | Oturumsuz istek proje verisi alamıyor.        |

## Demo aktarımı

- Geçici PostgreSQL şemasında iki eşzamanlı aktarım denendi. Biri kaydetti, diğeri atlandı. Docker tekrar başlatıldığında da sayılar değişmedi.
- Canlı sunucu çalıştırma günlüğü aktarımın tamamlandığını gösterdi. QA hesabıyla giriş yapıldı, veriler yerel paketle karşılaştırıldı ve oturum kapatıldı.
- Proje, 9 epic, 22 gereksinim, 61 test, 5 sprint, 40 çalıştırma ve 322 etkinlik kaydı birebir eşleşti. Testler toplam 200 adım içeriyordu.
- Dört demo üyesinin rolleri ve mevcut tek yönetici doğrulandı. İndirilen PNG dosyası kaynakla bayt düzeyinde eşleşti.
- Yönetici ekranında 32 başarılı, 3 başarısız ve 26 bekleyen test görüldü. Toplam 61 ayrı test vardır. Aynı testin önceki denemeleri geçmişte tutulur.

## Önceki bulguların takibi

| VibeHub sürümü | Gözlem ve yapılan işlem                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `20261212.1`   | Yerel önizleme betiğindeki iki HTTP isteği statik analizi durdurdu. Örnek veriler doğrudan geçici şemada oluşturuldu.        |
| `20261212.2`   | İmajda npm ile gelen paketlerde 22 yüksek ve 6 orta bulgu görüldü. Üretim katmanındaki gereksiz paket yöneticisi kaldırıldı. |
| `20261212.3`   | Taramalar geçti. İlk dağıtım ve PostgreSQL bağlantısı doğrulandı.                                                            |
| `20261212.4`   | İlk kurulum kodu eklendi. Yerel Docker kontrolünde eksik ve yanlış kod 403, doğru kod 200, ikinci kayıt 409 döndürdü.        |
| `20261212.5`   | Kütüphane verileri aktarıldı. Yukarıdaki karşılaştırmalar tamamlandı.                                                        |

Yeni bir uyarıda VibeHub paketler ekranından etkilenen sürüm incelenir. Düzeltmeden sonra testler ve imaj taraması tekrarlanır. Sonuçlar güncel sürüm üzerinden kontrol edilir.
