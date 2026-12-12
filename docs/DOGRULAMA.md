# Yerel doğrulama — 11 Aralık 2026

- JavaScript sözdizimi kontrolü geçti.
- 22 birim testi geçti: durum hesapları, arşivleme, test kopyalama, sürüm değişimi, geçmişin korunması, tarih/kapsam doğrulaması ve bozuk girişler.
- Gerçek PostgreSQL ile 18 entegrasyon kontrolü geçti: uçtan uca akış, eşzamanlı yazma/409, iki uygulama süreci, yeniden başlatma, rollback, kaynak kontrolü, JSON doğrulama ve sağlık uçları. Geçici test şemaları temizlendi.
- Sınırlı kaynak güvenlik taraması geçti. `npm audit --audit-level=high` çalıştırıldığında 0 bilinen paket açığı raporlandı. Bu sonuç gelecekteki açıkları veya kapsamlı uygulama güvenliğini garanti etmez.
- Docker image oluşturuldu. Çalışan uygulamanın kullanıcı kimliği `uid=1000(node)`, RAM sınırı 256 MiB, CPU sınırı 0.5 olarak doğrulandı. Image içinde `.env` dosyası yok; `/readyz` 200 döndürüyor.
- Tarayıcıda ayrı örnek projeyle epic → gereksinim → iki adımlı test → aktif sprint → başarısız/başarılı adım sonuçları → çalıştırmayı tamamlama → geçmiş akışı denendi.
- İkinci tarayıcı penceresindeki pano, başarısız adım kaydedildikten sonra sayfa yenilenmeden Başarısız sütununa geçti.
- Kullanıcının önceden oluşturduğu Kütüphane Sistemi projesi korundu. Arayüz denemesi için ayrı “Örnek — Kütüphane kalite takibi” projesi bırakıldı; içindeki sonuçlar örnek verilerdir.
- GitHub Actions uzak koşusu, VibeHub yayını ve platform image güvenlik taraması yapılmadı.

Kod değiştikçe bu doğrulama sonuçları yeniden değerlendirilmelidir.

## Giriş, roller ve yeni arayüz doğrulaması

- 25 birim testi ve 41 PostgreSQL entegrasyon kontrolü geçti.
- Anonim veri erişimi 401; yetkisiz proje işlemleri 403 döndürüyor. PM, BA ve QA yetkileri; projeler arası izolasyon; rol yükseltme girişimi; üyelik kaldırma; hesabı devre dışı bırakma test edildi.
- İlk yönetici kurulumunun önceki projeyi koruduğu, ikinci yönetici kurulumu girişimini engellediği doğrulandı.
- Şifrelerin salt ile hashlenmesi, yanlış şifre, süresi dolan oturum, çıkışta iptal, giriş denemesi sınırı ve CSRF doğrulaması kontrol edildi.
- Tarayıcıda ayrı geçici şemadaki hesaplarla yönetici girişi, ekip sayfası, kullanıcı formu, çıkış ve QA girişi denendi. QA ekranında gereksinim ekleme/düzenleme düğmeleri yoktu.
- Dar ekran incelemesinde sayfa yatay taşmadı; menü kendi alanında kaydırılabiliyor. Test şemaları kaldırıldı.
- Gerçek veritabanına kullanıcı hesabı eklenmedi. İlk hesabı kullanıcı kendi şifresiyle oluşturacak.
- Eski kimlik doğrulamasız süreçler durduruldu. Güncel kod, Node.js ile localhost:3001 üzerinde açıldı; /healthz ve /readyz 200, anonim /api/state 401 doğrulandı.
- Bu değişiklikler için Docker build, commit, push veya VibeHub deploy yapılmadı. Yukarıdaki Docker doğrulaması önceki sürüme aittir; yeni image için kullanıcı onayı beklenir.

## 12 Aralık 2026 — Ek özellikler

25 birim testi, 55 PostgreSQL entegrasyon kontrolü, sözdizimi ve temel kaynak taraması geçti. Geçici şemada tarayıcıyla PNG yükleme, indirme, gözlemin korunması, geçmiş, test taslağı düzenleme, öncelik reddi ve kabulü, sprint özeti düzenleme doğrulandı. Sahte model sunucusuyla üç yanıt türü ve bozuk yanıt reddi sınandı. Canlı AI bağlantısı doğrulanmadı.

## 12 Aralık 2026 — Öneriler kaldırıldıktan sonra

Önerilere özgü dokuz kontrol çıkarıldı. Kalan 25 birim testi ve 46 entegrasyon kontrolü geçti. Oturum açıkken eski öneri adresinin 404 verdiği, öneri düğmelerinin kaldırıldığı ve manuel test oluşturma ile çalıştırma formlarının açıldığı doğrulandı.
