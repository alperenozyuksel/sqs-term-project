# TestDesk — CENG413 dönem projesi

TestDesk, bir yazılım ekibinin gereksinimlerini, sprintlerini ve manuel testlerini aynı proje ağacında izler. Örneğin bir öğrenciye dördüncü kitap verildiğinde hangi kabul kriterinin ihlal edildiğini, hatayı kimin gözlemlediğini ve sonraki denemede ne olduğunu gösterir. Test uzmanı işlemi hedef sistemde yapar ve gözlemini TestDesk'e kaydeder. TestDesk sonuçları hesaplar ve sprint panosunu günceller.

[Canlı uygulama](https://ceng413-210212032.okan-uni.atptech.services/) · [GitHub deposu](https://github.com/alperenozyuksel/sqs-term-project) · [Ders slaytı](https://github.com/mehmet-kahraman/okan-uni-ceng413/blob/main/Term%20Project/TermProject.pptx) · [AI kullanım günlüğü](docs/AI-KULLANIM-GUNLUGU.md)

**12 Aralık 2026 tarihinde doğrulanan sürüm** — VibeHub `20261212.5`, [uygulama kodu 61e0865](https://github.com/alperenozyuksel/sqs-term-project/commit/61e0865). [GitHub Actions kontrolü](https://github.com/alperenozyuksel/sqs-term-project/actions/runs/49002499872) başarılı. 25 birim testi ve 51 PostgreSQL entegrasyon kontrolü geçti.

## İnceleme rehberi

| Amaç                                                                   | Belge                                              |
| ---------------------------------------------------------------------- | -------------------------------------------------- |
| Ödevin beş özellik grubunu ve teknik kuralları kontrol etmek           | [Kapsam ve kanıtlar](docs/KAPSAM.md)               |
| Test sonuçlarını, güvenlik taramalarını ve canlı kontrolleri incelemek | [Doğrulama kaydı](docs/DOGRULAMA.md)               |
| Bir işlemi tarayıcıdan veritabanına kadar takip etmek                  | [Kod ve mimari](docs/KODU-ANLAMA.md)               |
| AI katkısını, hatalarını ve düzeltmeleri görmek                        | [AI kullanım günlüğü](docs/AI-KULLANIM-GUNLUGU.md) |
| Başarısız bir testi ve düzeltme sonrasındaki sonucu göstermek          | [Sunum ve demo](docs/SUNUM.md)                     |

## Canlı demoya erişim

[Oturum açın](https://ceng413-210212032.okan-uni.atptech.services/login) ve **Üniversite Kütüphane Otomasyon Sistemi · Demo** projesini seçin. İlk yönetici oluşturulduğu için herkese açık kayıt kapalıdır. Hesabı olmayan değerlendiriciye proje yöneticisi eşliğinde ekran paylaşımıyla demo yapılabilir. Gerekirse çalışma alanı yöneticisi ayrı bir hesap oluşturup proje rolü atayabilir. Parolalar depoya eklenmez.

Aktarım sırasında 9 epic, 22 gereksinim, 5 sprint, 61 test, 200 adım, 40 çalıştırma ve 1 PNG kanıtı vardı. Son sonuçlar 32 başarılı, 3 başarısız ve 26 bekleyen testti. Bunlar kurgusal kütüphane senaryolarının sonuçlarıdır. TestDesk'in kendi otomatik test sonuçları yukarıda verilmiştir.

## Yerel çalıştırma

Git, Node.js 24 ve Docker Compose v2 kurulu olmalıdır. Docker Desktop'ı başlatın. Aşağıdaki komutlar PowerShell içindir. Linux ve macOS üzerinde `npm.cmd` yerine `npm` kullanın.

### 1. Depoyu ve ayarları hazırlayın

```powershell
git clone https://github.com/alperenozyuksel/sqs-term-project.git
Set-Location sqs-term-project
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Depo zaten bilgisayarınızdaysa mevcut proje klasörüne geçin. İlk çalıştırmada `.env` içindeki `POSTGRES_PASSWORD` değerini yerel bir parolayla değiştirin. Halihazırda oluşturulmuş PostgreSQL diski için mevcut parolayı koruyun. Yerel testlerde canlı `DATABASE_URL` kullanmayın.

### 2. PostgreSQL ve Node.js'i başlatın

```powershell
npm.cmd ci
docker compose up -d --wait db
npm.cmd run db:init
npm.cmd start
```

[Yerel giriş sayfasını](http://127.0.0.1:3000/login) açın. Boş veritabanında ilk yönetici hesabını oluşturun. `npm.cmd start` terminali açık tutar. İkinci bir PowerShell penceresinde iki adresi kontrol edin.

```powershell
curl.exe -i http://127.0.0.1:3000/healthz
curl.exe -i http://127.0.0.1:3000/readyz
```

İkisinden de HTTP 200 beklenir. `/readyz` 503 dönerse `docker compose ps` ile veritabanını, ardından bağlantı ayarlarını kontrol edin.

### 3. İsteğe bağlı olarak uygulamayı Docker'da çalıştırın

İlk hesabı yukarıdaki yerel Node.js adımında oluşturun. Compose uygulaması üretim modunda çalışır ve boş veritabanında ilk kaydı varsayılan olarak açmaz. Node.js sürecini Ctrl+C ile durdurduktan sonra aynı yerel veritabanını kullanan uygulamayı başlatın.

```powershell
docker compose --profile app up -d --build --wait app
```

[Docker giriş ekranında](http://127.0.0.1:3001/login) aynı hesapla oturum açın. Durdurmak için `docker compose --profile app stop` kullanın. Veritabanı `postgres_data` biriminde kalır. `down -v` bu veriyi siler.

### İsteğe bağlı yerel örnek

Tek aktif yöneticisi olan ayrı bir geliştirme veritabanında `node --env-file=.env scripts/library-demo.mjs` komutu başlangıç örneğini ve dört demo hesabını oluşturur. Yerel betik 37 çalıştırma üretir. Canlıya aktarılan veride sonradan yapılan üç deneme ve bir ekran görüntüsü de bulunur. Betik yerel hesabın `Documents` klasöründe özel bir parola dosyası oluşturur. Bu dosyayı paylaşmayın veya depoya eklemeyin. Aynı adlı proje varsa betik yeniden eklemez.

## Kullanım

1. Üst çubuktan proje oluşturun veya seçin. Ana ekranda sprint ya da epic ağacını kullanın. Kartlar ayrıntıları, üstteki sayılar liste ekranlarını açar.
2. **Proje ve epicler** bölümünde öncelikli bir epic oluşturun.
3. **Gereksinimler** bölümünde epic, açıklama ve kabul kriterlerini girin.
4. **Test senaryoları** bölümünde gereksinimi seçip sıralı adım/beklenen sonuçları yazın. Adımları yukarı/aşağı taşıyabilir, testi kopyalayabilirsiniz.
5. **Sprintler** bölümünde tarihleri, kapsamı ve Aktif durumunu seçin.
6. Testi çalıştırın. Her adım için Başarılı/Başarısız ve gözlenen sonucu kaydedin.
7. **Sprint panosu** değişikliği gösterir. Diğer pencereler yaklaşık iki saniyede yenilenir.
8. Çalıştırmayı tamamlayarak geçmişi kilitleyin. Yeniden test, ayrı kayıt oluşturur. Geçmişte iki çalıştırmayı karşılaştırabilirsiniz.

## Test kanıtları

QA analisti veya yönetici, açık çalıştırmanın her adımına en fazla üç dosya ekleyebilir. PNG, JPEG, PDF ve UTF-8 TXT kabul edilir. Her dosya en fazla 5 MiB olabilir. Seçimle yükleme başlar. Sunucu dosya adını, türünü, boyutunu ve biçime göre imzasını veya metin kodlamasını denetler. Bu kontroller antivirüs taraması yapmaz. Proje üyeleri ve yönetici kanıtı çalıştırma ayrıntısından indirebilir. Tamamlanan çalıştırmalara dosya eklenemez.

## Durum kuralları

- Tek başarısız adım testi başarısız yapar. Tüm adımlar geçtiğinde test başarılı olur.
- Bir gereksinimin güncel testlerinden herhangi biri başarısızsa gereksinim başarısız olur. Hepsi başarılıysa doğrulanır. Hiç testi yoksa veya başarısızlık olmadan eksik sonuç kaldıysa bekler.
- Hesaplama seçili sprintte güncel test ve gereksinim sürümleriyle eşleşen son denemeyi kullanır. Kabul kriteri veya adımlar değişince yeniden test gerekir.
- **Çalıştırmayı tamamla** kaydı değişikliğe kapatır. Açık çalıştırma varken sprint kapatılamaz veya kapsam daraltılamaz.

## İlk giriş ve ekip

1. Boş yerel veritabanında ad, e-posta ve 12–128 karakterlik bir şifreyle ilk yönetici hesabını oluşturun.
2. Proje oluşturun. **Ekip** ekranındaki **Kullanıcı oluştur** ile ekip arkadaşınızın hesabını açın. **Üye / rol düzenle** ile hesaba bu proje için rol atayın.
3. Kullanıcılar kendi hesaplarıyla giriş yapar. Her proje için farklı roller atanabilir. Üyeliği kaldırmak ilgili projeye erişimi keser. Bir hesabı devre dışı bırakmak açık oturumlarını da iptal eder.

| Rol                      | Yapabildiği işlemler                                                            |
| ------------------------ | ------------------------------------------------------------------------------- |
| Çalışma alanı yöneticisi | Kullanıcıları ve tüm projeleri yönetir.                                         |
| Proje yöneticisi (PM)    | Proje oluşturur. Kendi projesinde epic, sprint ve üyelikleri yönetir.           |
| İş analisti (BA)         | Projesindeki gereksinimleri ve kabul kriterlerini düzenler.                     |
| Test uzmanı (QA)         | Projesindeki test senaryolarını, adımları, çalıştırmaları ve kanıtları yönetir. |

Sunucu her yazmada yetki kontrolü yapar. Testi çalıştıran kişinin adını oturumdan alır. TestDesk kendi giriş sistemini kullanır. E-posta daveti, parola sıfırlama, SSO ve çok faktörlü kimlik doğrulama uygulamada yoktur. İlk parolayı güvenli bir kanaldan iletin.

## Kontroller

Yerel PostgreSQL çalışırken proje klasöründe aşağıdaki komutları çalıştırın.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run test:integration
npm.cmd run security
npm.cmd audit --audit-level=high
```

Entegrasyon betiği `sqs_test_` ön ekli geçici PostgreSQL şeması oluşturur ve sonunda siler. Varsayılan 4313 ve 4314 portları boş olmalıdır. `TEST_PORT` ile ilk portu değiştirebilirsiniz. [CI iş akışı](.github/workflows/ci.yml) bu kontrolleri ve Docker imajının oluşturulmasını içerir.

## Ortam ve dağıtım

| Ayar                                                                                  | Kullanım                                                                                                      |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                        | VibeHub'ın bağlı PostgreSQL hizmetinden sağlanır. Tanımlıysa tekil bağlantı ayarlarına göre önceliklidir.     |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Yerel veritabanı ayarları. Node.js ana makinede `127.0.0.1`, Compose ağında `db` kullanır.                    |
| `HOST`, `PORT`                                                                        | Yerel Node.js varsayılanı `127.0.0.1:3000`. İmaj içinde `0.0.0.0:3000` kullanılır.                            |
| `DB_POOL_SIZE`                                                                        | Süreç başına bağlantı havuzu üst sınırı. Varsayılan değer 5.                                                  |
| `PUBLIC_ORIGIN`                                                                       | Canlı HTTPS adresi, sonunda eğik çizgi olmadan. Tarayıcıdan gelen yazma isteklerinin kaynağıyla eşleşmelidir. |
| `SETUP_CODE_SHA256`                                                                   | Yeni üretim ortamında ilk yönetici kurulum kodunun SHA-256 özeti. Gizli değişken olarak tanımlanır.           |

Yeni bir üretim ortamında HTTPS adresini ayarlayın. Kriptografik olarak rastgele 32 baytlık bir kod oluşturun. Kodun forma girilecek metin biçiminin SHA-256 özetini 64 küçük onaltılık karakter olarak kaydedin. İlk kayıt formunda kodun kendisi kullanılır. İlk hesaptan sonra form kapanır ve özet kaldırılabilir. Mevcut canlı ortamda kurulum tamamlandı.

VibeHub, `main` dalındaki [Dockerfile](Dockerfile) ile imajı oluşturur. Başarılı imajı dağıtmadan önce güvenlik taramalarını gözden geçirin. Dağıtımdan sonra [canlılık](https://ceng413-210212032.okan-uni.atptech.services/healthz) ve [veritabanı hazırlığı](https://ceng413-210212032.okan-uni.atptech.services/readyz) için HTTP 200 beklenir. [Canlı kaynak sınırları ve sürüm sonuçları](docs/DOGRULAMA.md) ayrıca kaydedilmiştir.

### Kütüphane verisinin aktarımı

[İçe aktarma modülü](library-import.mjs) başlangıçta isteğe bağlı `/config/library.json.gz` dosyasını okur. Yalnızca güvenilir bir paketi VibeHub'ın hassas dosya seçeneğiyle salt okunur bağlayın. Paket Git deposunda yer almaz. Normal çalışma için gerekli değildir.

Aktarımın başlaması için hiç proje bulunmamalı ve tek kullanıcı aktif yönetici olmalıdır. Proje, üyeler, roller, geçmiş ve PNG kanıtı tek PostgreSQL işlemiyle kaydedilir. Yönetici korunur. Sonraki açılışlarda proje varsa aktarım atlanır. Doğrulamadan sonra dosya bağlantısı kaldırılabilir. Eski uygulama sürümüne dönmek veritabanındaki kayıtları geri almaz.

## Teknik kaynaklar

- [PostgreSQL parametreli sorgular](https://node-postgres.com/features/queries) ve [işlemler](https://node-postgres.com/features/transactions)
- [OWASP parola saklama](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) ve [oturum yönetimi](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [Node.js Docker rehberi](https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md)
