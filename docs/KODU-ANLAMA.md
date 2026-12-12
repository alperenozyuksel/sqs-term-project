# Sunuma hazırlanırken kodu anlama sırası

1. **Tarayıcı ve Node.js:** Tarayıcı `public/app.js` kodunu, Node.js `server.mjs` kodunu çalıştırır. `fetch` ile aralarında JSON taşınır.
2. **Bir kayıt örneği:** Form → `act('requirement.save', input)` → POST `/api/action` → `mutate` → `applyAction` → SQL INSERT/UPDATE → cevap → ekranın yenilenmesi.
3. **Domain:** `domain.mjs` kullanıcı girdisini doğrular. Gereksinimin seçilen projeye ait olması gibi kurallar burada kontrol edilir. Veritabanı veya HTTP bilmeden test edilebilir.
4. **Durum:** `aggregate` herhangi bir `fail` varsa başarısız; liste boş değil ve hepsi `pass` ise başarılı; aksi halde bekliyor döndürür. `requirementStatus`, seçili sprintteki güncel test sürümlerinin en son çalıştırmalarını birleştirir.
5. **Geçmiş:** `run.start`, testin o anki adımlarını ve gereksinimini kopyalar. Sonradan test değişse bile eski kaydın anlamı değişmez. `run.finish`, kaydı değişikliğe kapatır.
6. **PostgreSQL:** `store.mjs` alanları SQL sütunlarına eşler. Kullanıcı değerleri `$1`, `$2` gibi parametrelerdir; SQL metnine yapıştırılmaz. `BEGIN/COMMIT/ROLLBACK` bir işlemin ya tamamen yapılmasını ya da hiç yapılmamasını sağlar.
7. **Çakışma:** Her değişiklik revision sayısını artırır. İki pencere eski sürümle kaydetmeye çalışırsa biri 409 alır; sessiz veri kaybı olmaz. Kilit PostgreSQL'de olduğu için iki uygulama sürecinde de çalışır.
8. **Stateless:** Kalıcı kayıtlar Node.js belleğinde veya container diskinde bulunmaz. Uygulama yeniden başlatılınca PostgreSQL'den okunur.
9. **Sağlık:** `/healthz` sürecin cevap verdiğini; `/readyz` veritabanına erişebildiğini söyler. Canlı olmak, istek karşılamaya hazır olmakla aynı şey değildir.
10. **Docker/CI:** Dockerfile çalıştırma ortamını tarif eder. Non-root kullanıcı ve sabit image digest kullanılır. CI, birim/entegrasyon testlerini ve güvenlik kontrollerini her gönderimde çalıştırmak için hazırlanmıştır.

Sunum denemesi: Bir gereksinim ve iki adımlı test oluştur; aktif sprinte ekle; bir adımı başarısız kaydet; panoyu göster; çalıştırmayı tamamla; yeni çalıştırmayı başarılı bitir; eski başarısız kaydın hâlâ geçmişte olduğunu göster.
