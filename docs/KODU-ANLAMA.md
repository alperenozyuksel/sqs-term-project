# TestDesk nasıl çalışıyor?

[README](../README.md) · [Kapsam](KAPSAM.md) · [Sunum provası](SUNUM.md)

Bir öğrenci üç kitap almışken dördüncü kitap isteği kabul ediliyor. QA uzmanı bu hatayı bir test adımına kaydettiğinde sprint panosu nasıl değişiyor?

## Bir sonucun izlediği yol

```mermaid
sequenceDiagram
    participant QA as QA tarayıcısı
    participant API as Node.js
    participant DB as PostgreSQL
    participant PM as Pano tarayıcısı
    QA->>API: POST /api/action (run.step, revision)
    API->>DB: Oturumu ve yetkiyi doğrula, sürümü denetle
    API->>API: applyAction ile sonucu işle
    API->>DB: Çalıştırmayı, etkinliği ve revision değerini kaydet
    DB-->>API: COMMIT
    API-->>QA: İşlem başarılı
    PM->>API: GET /api/revision
    PM->>API: Sürüm değiştiyse GET /api/state
    API->>DB: Tutarlı durumu oku
    API-->>PM: Güncel gereksinimler ve sprint panosu
```

1. [public/app.js](../public/app.js) içindeki `act` işlem adını, form verisini ve ekranın okuduğu `revision` değerini gönderir.
2. [server.mjs](../server.mjs) oturum çerezini, istek kaynağını ve yazma işlemindeki CSRF belirtecini kontrol eder. Oturum yoksa 401, izin yoksa 403 döner.
3. [store.mjs](../store.mjs) içindeki `mutate` bir veritabanı işlemi başlatır. `app_meta` satırını kilitler. [auth.mjs](../auth.mjs) kullanıcının ilgili projedeki yetkisini kontrol eder. Ekran eski bir sürümü kaydetmeye çalışırsa 409 döner.
4. [domain.mjs](../domain.mjs) içindeki `applyAction` çalışma kaydının açık olduğunu ve adım numarasının geçerli olduğunu denetler. `results` ve `actuals` dizilerinde aynı sıradaki sonucu ve gözlemi değiştirir.
5. `persistChanges` değişen satırları parametreli SQL ile kaydeder. Başarılı işlem `COMMIT` ile kalıcı olur. Hata durumunda `ROLLBACK` kısmi değişiklikleri geri alır.
6. `board` her gereksinim için `requirementStatus` çağırır. `latestRun` geçerli denemeyi seçer. `runStatus` ve `aggregate` adım sonuçlarını birleştirir. Bir adımın başarısız olması bu örnekte gereksinimi başarısız yapar.
7. Diğer açık pano yaklaşık iki saniyede bir `/api/revision` sorgular. Sürüm arttıysa veriyi yeniler. Gizli sekme, açık düzenleme penceresi veya devam eden veri girişi yenilemeyi erteleyebilir.

## Veriler nerede tutuluyor?

| Tablolar                            | İşlev                                                                                                                                                      |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `projects`, `epics`, `requirements` | Projeyi, yüksek seviyeli iş başlıklarını ve ölçülebilir kabul kriterlerini ilişkilendirir.                                                                 |
| `test_cases`, `sprints`             | Test adımlarını ve sprint kapsamındaki gereksinim kimliklerini JSONB olarak saklar.                                                                        |
| `test_runs`                         | Her denemenin başlangıçtaki tanımını, adımları, sonuçları ve gözlemleri ayrı bir kayıt olarak korur.                                                       |
| `run_evidence`                      | PNG, JPEG, PDF veya TXT içeriklerini ilgili çalıştırma ve adım numarasıyla saklar. [evidence.mjs](../evidence.mjs) indirmede erişimi yeniden kontrol eder. |
| `app_users`, `project_members`      | Kullanıcıları ve proje bazlı rolleri bağlar. Yönetici yetkisi çalışma alanı düzeyindedir.                                                                  |
| `auth_sessions`, `login_limits`     | Oturum özetlerini ve giriş deneme sayılarını saklar.                                                                                                       |
| `activity_events`, `app_meta`       | İşlem geçmişini, ortak değişiklik sayacını ve şema sürümünü tutar.                                                                                         |

**İki farklı sürüm kavramı vardır.** `revision` iki kişinin aynı anda eski bilgiyle kayıt yapmasını engeller. Test ve gereksinim üzerindeki `version` ise eski bir test sonucunun değişen tanımı doğrulamasını önler. Örneğin kitap sınırı üçten ikiye düşerse eski başarı geçmişte görünür. Yeni kriter yeniden test edilmelidir.

## Çalışma ortamı

- [index.js](../index.js) sunucuyu yükler. `initialize` gerekli tabloları hazırlar. [library-import.mjs](../library-import.mjs) özel paket varsa boş çalışma alanını kontrol eder. Ancak bundan sonra sunucu istek kabul eder.
- [db.js](../db.js) PostgreSQL bağlantılarını bir havuzda yönetir. Çalışma alanı, oturum ve dosyalar PostgreSQL'de kaldığı için pod değiştiğinde veriler korunur. Uygulamanın bu özelliğine _stateless_ denir.
- Bir pod, VibeHub üzerinde uygulamanın çalışan örneğini barındırır. `/healthz` süreci kontrol eder. `/readyz` veritabanı sorgusu başarısızsa 503 döndürür. `SIGTERM` geldiğinde sunucu yeni istekleri durdurur, bağlantı havuzunu kapatır ve en fazla 20 saniye bekler.
- Parolalar rastgele salt ve scrypt ile işlenir. Oturum belirtecinin SHA-256 özeti veritabanında tutulur. Oturum süresi 12 saattir. Çerez `HttpOnly` ve `SameSite=Strict` kullanır. HTTPS yapılandırmasında `Secure` da eklenir.
- [CI](../.github/workflows/ci.yml) her push ve pull request için kodu kontrol eder. VibeHub build işlemi dağıtılabilir imajı oluşturur ve tarar. Deploy ise seçilen imajı çalıştırır.

## Tasarımın sınırları

Uygulama küçük ekipler için tüm çalışma alanını okur ve projeye göre filtreler. Yazmalar aynı `app_meta` satırında sıraya girer. Veri hacmi büyürse sorguları proje bazında daraltmak, geçmişi sayfalara bölmek ve kilitleri proje düzeyine taşımak gerekir. Projenin mevcut testleri yüksek trafik kapasitesini ölçmez.
