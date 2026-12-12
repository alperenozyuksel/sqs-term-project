# AI kullanım günlüğü

## 11 Aralık 2026 — Codex

- Kullanıcıyla ilk Node.js sunucusu, HTML formu, PostgreSQL bağlantısı ve proje kaydı adım adım kuruldu. Kullanıcı bu sürümü `0ce1b93` commit'iyle kaydetti.
- Kullanıcının geliştirmeyi devralma isteği üzerine Codex; proje/epic/gereksinim/test/sprint/yürütme/geçmiş özelliklerini tamamlamak için önceki yerel örneğin saf domain ve ekran kodunu yeniden kullandı.
- SQLite depolaması taşınmadı. Mevcut PostgreSQL tabloları korunarak ek tablolar, ilişkiler, şema sürümü, transaction ve çakışma denetimi eklendi.
- Örnekteki tüm adımlar başarılı olsa bile Tamamla bekleme davranışı slaytla karşılaştırıldı ve düzeltildi: sonuç anında başarılı, tamamlanma ise geçmişi kilitleyen ayrı işlem.
- Önceki örnekteki birden fazla süreçte çalışmayan süreç-içi bildirim yaklaşımı yerine PostgreSQL revision kontrolü ve iki saniyelik tarayıcı yenilemesi eklendi.
- Kod formatı, testler, Dockerfile, CI, README ve kapsam belgesi hazırlandı.
- Somut hata: Windows entegrasyon testi temizliği, sinyalle kapanmış sürecin exitCode değerinin null kalabileceğini hesaba katmıyordu ve bekledi. signalCode kontrolü eklenerek düzeltildi.
- Kullanıcı verileri test girdisi olarak kullanılmadı; entegrasyon testleri geçici ayrı şemada çalıştırılır.

Bu günlük AI katkısını kaydeder; öğrencinin kodu incelediği veya bütün satırları anladığı iddiasında bulunmaz. Sunumdan önce HTTP akışı, SQL parametreleri, transaction, durum hesaplama ve testler öğrenciyle gözden geçirilmelidir.

## 11 Aralık 2026 — Arayüz ve kullanıcılar

- Kullanıcı isteğiyle koyu arayüz açık, sade ve mor vurgulu düzene dönüştürüldü. Mobilde menü kaydırılır; sayfa yatay taşmaz. Boş proje için üç adımlı başlangıç ekranı eklendi.
- Yerel hesap kurulumu, giriş/çıkış, scrypt parola hashleri, PostgreSQL oturumları, CSRF ve giriş denemesi sınırı eklendi.
- Proje üyelikleri ve PM/BA/QA yazma yetkileri sunucuda uygulanıyor. Kullanıcıya sadece kendi projelerinin kayıtları dönüyor. Yönetici hesabı kullanıcı oluşturuyor ve etkinliğini yönetiyor.
- Gerçek kullanıcı hesabı veya parola Codex tarafından oluşturulmadı. Tarayıcı incelemesinde yalnızca geçici test şemasındaki sahte hesaplar kullanıldı.
- Somut düzeltme: CSRF karşılaştırmasında karakter sayısı ile UTF-8 bayt sayısı farklı olabileceği fark edildi. Çok baytlı hatalı token için 500 yerine 403 dönmesi, hex biçim kontrolü ve regresyon testiyle sağlandı.
- Kullanıcının onay kuralı gereği bu değişiklikler için commit, push, Docker build veya VibeHub deploy yapılmadı. Önizleme doğrudan Node.js ile çalıştırılır.

## 12 Aralık 2026 — Proje ağacı, kanıtlar ve öneriler

Codex ile yerel kütüphane demo verileri, sprint ve epic dalları, durum sayaçları ve kart işlemleri eklendi. İlk tam ekran tasarımında Daralt düğmesi panelin dışında kaldı. Tarayıcı testi bunu yakaladı ve düğmeler ağacın araç çubuğuna taşındı.

Codex ile test adımı kanıtları, dosya denetimi, kalıcı PostgreSQL depolaması ve üç öneri akışı geliştirildi. Öneriler açık onayla kaydedilir. AI sağlayıcısı yerine entegrasyon testlerinde geçici yerel HTTP sunucusu kullanıldı. Gerçek modelin çıktı kalitesi doğrulanmadı.

## 12 Aralık 2026 — Önerilerin kaldırılması

Kullanıcının isteğiyle Codex, model bağlantısını, yerel öneri şablonlarını, test taslağı, öncelik önerisi ve sprint özeti akışlarını kaldırdı. Manuel testler, öncelik seçimi ve dosya kanıtları korundu. Önceki sürümde kaydedilmiş veriler silinmedi.
