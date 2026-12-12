# TestDesk — CENG413 dönem projesi

Proje → epic → gereksinim → test senaryosu → test adımı → çalıştırma sonucu ilişkisini izleyen web uygulaması. Sprint panosu sonuçlardan otomatik hesaplanır. Test uzmanı hedef uygulamada adımları uygular, sonucu burada kaydeder. Yüklenen başka bir yazılımı otomatik test etmez.

## Yerel çalıştırma

Node.js 24, Docker Desktop ve Git gerekir. PowerShell:

```powershell
Copy-Item .env.example .env
# .env içindeki POSTGRES_PASSWORD değerini değiştir.
npm.cmd ci
docker compose up -d db
npm.cmd run db:init
npm.cmd start
```

Mevcut `.env` dosyanız varsa kopyalama adımını atlayın. Uygulama http://localhost:3000 adresindedir. Linux/macOS üzerinde `npm.cmd` yerine `npm` kullanılır.

Uygulamayı da container içinde çalıştırmak için:

```powershell
docker compose --profile app up -d --build app
```

Docker build ve çalıştırma için kullanıcı onayı alınmalıdır. Container sürümü http://localhost:3001 adresindedir. Aynı PostgreSQL veritabanını kullanır. `docker compose stop app` yalnızca uygulamayı durdurur. `docker compose down -v` veritabanı verilerini siler; normal durdurma için kullanmayın.

## Kullanım

1. Üst çubuktan proje oluşturun veya seçin. Ana ekranda sprint ya da epic ağacını kullanın. Kartlar ayrıntıları, üstteki sayılar liste ekranlarını açar.
2. **Proje ve epicler** bölümünde öncelikli bir epic oluşturun.
3. **Gereksinimler** bölümünde epic, açıklama ve kabul kriterlerini girin.
4. **Test senaryoları** bölümünde gereksinimi seçip sıralı adım/beklenen sonuçları yazın. Adımları yukarı/aşağı taşıyabilir, testi kopyalayabilirsiniz.
5. **Sprintler** bölümünde tarihleri, kapsamı ve Aktif durumunu seçin.
6. Testi çalıştırın. Her adım için Başarılı/Başarısız ve gözlenen sonucu kaydedin.
7. **Sprint panosu** değişikliği gösterir. Diğer pencereler yaklaşık iki saniyede yenilenir.
8. Çalıştırmayı tamamlayarak geçmişi kilitleyin. Yeniden test, ayrı kayıt oluşturur. Geçmişte iki çalıştırmayı karşılaştırabilirsiniz.

## Kanıtlar ve öneriler

Açık çalıştırmada QA veya yönetici, her adım için en fazla üç PNG, JPEG, PDF veya UTF-8 TXT dosyası seçebilir. Dosya başına sınır 5 MiB. Seçimle yükleme başlar. Dosya adı, türü, imzası ve boyutu denetlenir. Bu kontrol antivirüs taraması değildir. İçerik PostgreSQL run_evidence tablosuna kaydedilir. Proje üyeleri ve yönetici kanıtı çalıştırma ayrıntısından indirir. Tamamlanan çalıştırmalara ek yapılamaz.

- Gereksinim kartı → Test öner (QA): taslağı reddedin veya düzenleyip test olarak kaydedin.
- Gereksinim kartı → Öncelik öner (iş analisti): gerekçeyi okuyup kabul edin veya reddedin.
- Sprint kartı → Sprint özeti (PM): özeti düzenleyip kaydedin veya reddedin. Bu, onay anındaki özettir. Sonraki değişikliklerde yenisini oluşturun.
- Yönetici üç işlemi de yapabilir. Öneri oluşturmak proje kayıtlarını değiştirmez.

AI için sunucuda VK_LLM_BASE_URL (sağlayıcının API kökü, gerekiyorsa /v1 dahil), VK_LLM_MODEL ve VK_LLM_API_KEY tanımlayıp sunucuyu yeniden başlatın. Anahtarı Git'e veya sohbete koymayın. Sunucu API köküne /chat/completions ekler. Sağlayıcı Bearer kimlik doğrulamasını ve Chat Completions JSON biçimini desteklemelidir. HTTPS gerekir, yerel testte localhost HTTP desteklenir. Kullanıcı başına 15 dakikada 25 AI isteği sınırı vardır.

AI isteği yalnızca kullanıcı öneri istediğinde yapılır. Test ve öncelik için gereksinimin kodu, başlığı, kabul kriterleri ve epic önceliği gider. Özet için sprint adı, hedefi, durum sayıları ve ilk 12 başarısız gereksinimin kod ve başlıkları gider. Dosyalar, hesap bilgileri ve QA gözlemleri gönderilmez. Üç ayardan biri eksikse ağ çağrısı yapmayan yerel şablonlar kullanılır. Şablonlar AI modeli değildir.

## Durum kuralları

- Herhangi bir adım başarısızsa test başarısızdır; tüm adımlar başarılıysa test başarılıdır.
- Gereksinimin güncel testlerinin hepsi başarılıysa doğrulanır. En az biri başarısızsa başarısızdır. Testi olmayan veya eksik sonucu olan gereksinim bekler.
- Sonuçlar seçili sprint ve test/gereksinim sürümüne göre hesaplanır. Yeniden çalıştırma başladığında o testin yeni sonucu esas alınır.
- Test veya kabul kriteri değişikliği yeniden test gerektirir. Eski çalıştırmalar kendi tanım ve adım kopyalarını korur.
- Tamamla, sonucu hesaplamaktan ayrı olarak kaydı değişikliğe kapatır. Açık çalıştırma varken sprint kapatılamaz veya ilgili kapsam çıkarılamaz.

## Dosyalar ve veri modeli

- `index.js`: Node.js giriş noktası; `server.mjs`: HTTP, hata yönetimi, sağlık uçları.
- `domain.mjs`: doğrulama, ilişkiler, sürümleme ve durum hesapları; veritabanından bağımsızdır.
- `db.js`: ortam değişkenlerinden PostgreSQL bağlantı havuzu.
- `auth.mjs`: şifre hashleme, PostgreSQL oturumları, CSRF, kullanıcılar ve proje yetkileri.
- `store.mjs`: sürümlü şema geçişi, SQL sorguları ve transaction.
- `public/`: Türkçe HTML, CSS ve tarayıcı JavaScript'i.
- PostgreSQL tabloları: `projects`, `epics`, `requirements`, `test_cases`, `sprints`, `test_runs`, `activity_events`, `app_meta`.
- Adımlar, sprint kapsamı ve çalıştırma anındaki tanım JSONB alanlarında tutulur. Ana proje/gereksinim/test ilişkilerinde foreign key vardır; aynı proje ve sprint kapsamı kuralları sunucuda doğrulanır.
- Başlangıçta mevcut proje ve gereksinimler korunur. Epici olmayan eski gereksinimler "İlk gereksinimler" epicine bağlanır. Otomatik örnek kayıt eklenmez.

Yazmalar transaction içindedir. `app_meta` satırı kilitlenir; eski revision ile gelen işlem 409 alır. Okumalar tek tutarlı PostgreSQL snapshot'ı kullanır. Bu tasarım küçük ders projesi içindir: tüm çalışma alanı okunur ve yazmalar sıraya alınır. Çok büyük veri/kullanıcı sayısında proje başına sorgu, sayfalama ve proje başına kilit gerekir. Uygulama belleğinde kalıcı iş verisi bulunmaz.

## Kontroller

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run test:integration
npm.cmd run security
npm.cmd audit --audit-level=high
```

Entegrasyon testi gerçek PostgreSQL içinde yalnızca kendisinin oluşturduğu `sqs_test_<zaman>` şemasını kullanır ve sonunda temizler; kullanıcı tablolarını değiştirmez. 4313 ve 4314 portları boş olmalıdır. `TEST_PORT` ile ilk port değiştirilebilir.

GitHub Actions iş akışı aynı kontrolleri ve Docker build'i çalıştırır. Dosyanın mevcut olması GitHub üzerinde çalıştığı anlamına gelmez; uzak pipeline sonucu ayrıca görülmelidir. Güvenlik betiği sınırlı bir kaynak taramasıdır; kapsamlı sızma testi değildir. `npm audit` paketlerin bilinen açıklarını denetler.

## Ortam ve dağıtım

`DATABASE_URL` varsa bağlantı için kullanılır; yoksa `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` kullanılır. TLS gerekiyorsa sağlayıcının doğrulanmış bağlantı ayarları kullanılmalı; sertifika doğrulaması kapatılmamalıdır. `PORT` varsayılan 3000, `HOST` yerelde 127.0.0.1, container içinde 0.0.0.0'dır. `PUBLIC_ORIGIN` HTTPS yayının tam kaynağıdır (ör. https://proje.example); sondaki `/` eklenmez. `DB_POOL_SIZE` varsayılan 5'tir.

`GET /healthz` süreç canlılığını, `GET /readyz` veritabanı erişimini kontrol eder. SIGTERM/SIGINT en fazla 20 saniyede kapanır. Docker image digest ile sabitlenmiş, non-root kullanıcılıdır. Compose uygulamaya 0.5 CPU, 256 MiB RAM ve 100 PID sınırı koyar; VibeHub'da karşılıkları ayrıca ayarlanmalıdır.

VibeHub bağlantısı/yayını yapılmadı. Ders teslimi için VibeHub veritabanı, PUBLIC_ORIGIN, sağlık kontrolleri, kaynak sınırları, platform güvenlik taraması ve canlı sunum ayrıca tamamlanmalıdır.

Giriş sistemi ve proje bazında roller eklendi. Adım kanıtları ve onaylı öneri akışları eklendi. Bu yerel hesap sistemi, VibeHub SSO entegrasyonu değildir.

## İlk giriş ve ekip

1. Yerel Node.js sürümünü başlatın ve `/login` adresini açın. Hiç hesap yoksa ilk yönetici oluşturma formu görünür.
2. Adınızı, e-postanızı ve en az 12 karakterlik şifrenizi girin. İlk hesap çalışma alanı yöneticisi olur; mevcut projeler bu hesaba PM rolüyle bağlanır. Veriler silinmez.
3. Ekip sayfasındaki **Kullanıcı oluştur** ile ekip arkadaşınız için hesap oluşturun. Ardından **Üye / rol düzenle** ile e-postasını ve o projedeki rolünü seçin.
4. Kullanıcılar kendi hesaplarıyla giriş yapar; yalnızca üyesi oldukları projelerin verilerini görür. Aynı kişi farklı projelerde farklı rollere sahip olabilir.
5. Yönetici bir kullanıcıyı devre dışı bıraktığında mevcut oturumları da iptal edilir. Projeden çıkarma o projenin erişimini hemen kaldırır.

| Rol                      | Yazma yetkisi                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------- |
| Çalışma alanı yöneticisi | Kullanıcı oluşturma/durum yönetimi, tüm projeler ve işlemler                          |
| PM / Proje yöneticisi    | Yeni proje oluşturma; atandığı projenin bilgileri, epicleri, sprintleri ve üyelikleri |
| İş analisti              | Atandığı projenin gereksinimleri ve kabul kriterleri                                  |
| QA analisti              | Atandığı projenin test senaryoları ve çalıştırma sonuçları                            |

Tüm proje üyeleri o projenin kayıtlarını okuyabilir. Yetkisiz yazma API'de 403 döndürür; yalnızca düğme gizlemeye dayanılmaz. Çalıştırma sahibi istemciden değil, oturumdan alınır.

Şifreler scrypt (N=65536, r=8, p=2) ve rastgele salt ile hashlenir. Oturum belirteçleri veritabanında SHA-256 özetiyle saklanır; 12 saatte sona erer. Çerez HttpOnly ve SameSite=Strict'tir. HTTPS PUBLIC_ORIGIN ayarlanırsa Secure niteliği eklenir. Yazma istekleri CSRF belirteciyle doğrulanır. Giriş denemeleri hesap ve IP bazında PostgreSQL'de sınırlandırılır. IP için doğrudan soket adresi kullanılır; reverse proxy arkasında IP kotası ortak olabilir.

İlk hesap kurulumu sadece bir kez yapılabilir. Yerel geliştirmede (127.0.0.1, NODE_ENV production değil, PUBLIC_ORIGIN yok) açıktır. Üretimde varsayılan kapalıdır; ilk hesabı yerelde veya kısıtlı erişim ortamında kurun. Gerekirse yalnızca özel kurulum sırasında ALLOW_SETUP=true kullanın, ardından kapatın. Kurulum ekranını ilk hesap oluşturulmadan internete açmayın.

Hesap oluşturma davet e-postası göndermez. Şifre sıfırlama/e-posta doğrulaması ve MFA bu sürümde yoktur. Ekip hesabının ilk şifresi güvenli bir kanaldan kullanıcıya iletilmelidir. Test önizleme betiği yalnızca ayrı geçici şemada sahte hesaplar oluşturur; gerçek hesap parolası içermez.

## Kaynaklar

- [Ders projesi ve slayt](https://github.com/mehmet-kahraman/okan-uni-ceng413/tree/main/Term%20Project)
- [Node PostgreSQL sorguları](https://node-postgres.com/features/queries)
- [Node PostgreSQL transaction](https://node-postgres.com/features/transactions)
- [OWASP şifre saklama rehberi](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP oturum yönetimi](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [Resmî Node Docker rehberi](https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md)

Kapsam eşlemesi: `docs/KAPSAM.md`; AI katkıları ve bilinen sınırlar: `docs/AI-KULLANIM-GUNLUGU.md`.
