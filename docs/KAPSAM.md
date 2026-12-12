# Zorunlu özelliklerle eşleme

Slayt FR-01–24 numaralarını beş grup halinde verir; tek tek numaralara yeni açıklamalar uydurulmamıştır.

| Slayt grubu | Uygulama                                                                                                   |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| FR-01–04    | Proje ve epic oluşturma/düzenleme/arşivleme, geri açma, epic önceliği                                      |
| FR-05–08    | Epic altında gereksinim ve kabul kriteri, düzenleme, metin/epic/durum filtresi, bağlı testler              |
| FR-09–13    | Gereksinime bağlı test, sıralı adım ve beklenen sonuç, ekleme/kaldırma/sıralama, sonuçsuz kopyalama        |
| FR-14–17    | Sprint oluşturma, tarih/hedef, kapsam ekleme/çıkarma, Planlandı/Aktif/Tamamlandı                           |
| FR-18–24    | Test çalıştırması, adım sonucu, sunucuda türetilen durum, otomatik yenilenen pano, geçmiş ve karşılaştırma |

Teknik gereksinimler: PostgreSQL kalıcılığı, stateless uygulama, environment ayarları, non-root ve digest-pinned Docker image, health/readiness, Compose kaynak sınırları, birim/entegrasyon testleri, güvenlik kontrolü içeren CI, README ve AI günlüğü.

VibeHub üzerinde yayın ve platform doğrulaması henüz yapılmadı. Bu nedenle yerel özelliklerin tamamlanması, ders tesliminin tamamlanmış olması anlamına gelmez.

İsteğe bağlı kullanıcı/rol yönetimi uygulandı: giriş/çıkış, ilk yönetici, kullanıcı oluşturma, devre dışı bırakma, proje üyeliği, PM/BA/QA ve API yetki kontrolleri. Adımlara kalıcı dosya kanıtı ekleme, test taslağı, öncelik ve sprint özeti önerileri eklendi. Gerçek AI için sağlayıcı ayarları gerekir. Ayarsız durumda yerel şablonlar sunulur. Test çalıştırması, manuel QA yürütmesinin kaydıdır; dış projeyi kendiliğinden çalıştıran bir ajan değildir.
