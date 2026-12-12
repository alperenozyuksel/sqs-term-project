# CENG413 gereksinimleri ve TestDesk karşılıkları

[README](../README.md) · [Doğrulama kaydı](DOGRULAMA.md) · [Sunum akışı](SUNUM.md)

17 Kasım 2026 tarihli [ödev slaytı](https://github.com/mehmet-kahraman/okan-uni-ceng413/blob/main/Term%20Project/TermProject.pptx) 24 özelliği beş aralıkta tanımlar. Aşağıdaki numaralar slayt 5'teki grupları izler. Uygulamanın ürettiği `FR-01` gibi gereksinim kodları ise her projenin kendi kayıtlarına aittir.

## İşlevler ve kabul ölçütleri

| Slayttaki grup                    | Uygulamada nasıl kontrol edilir?                                                                                                                     | Beklenen sonuç                                                                                                                                           |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-01–04 · Proje ve epic          | Yeni proje oluşturun. Ağacın üstündeki epic sayısından öncelikli bir epic ekleyin. Düzenleyip arşivleyin ve geri açın. Aynı döngüyü projede deneyin. | Arşiv geçmişi korur. Arşivli projede değişiklik yapılamaz. Arşivli epic yeni gereksinim kabul etmez.                                                     |
| FR-05–08 · Gereksinimler          | Bir epic altında başlık ve kabul kriteri girin. Düzenleyin. Kod, metin, epic veya durumla filtreleyin. Gereksinim ayrıntısını açın.                  | Bağlı testler görünür. Epic seçimi ilgili sprint seçeneklerini daraltır. Kabul kriteri değişince önceki sonuç yeni tanımı doğrulamaz.                    |
| FR-09–13 · Testler                | Gereksinime bağlı test oluşturun. İşlem ve beklenen sonuç içeren adımlar ekleyin, sıralayın, kaldırın ve testi kopyalayın.                           | Her senaryoda 1–30 sıralı adım bulunur. Kopya yeni kod alır. Önceki sonuçlar ve geçmiş asıl testte kalır.                                                |
| FR-14–17 · Sprintler              | Ad, hedef ve tarihlerle sprint açın. Gereksinim ekleyip çıkarın. Planlandı, Aktif ve Tamamlandı durumlarını deneyin.                                 | Kapsama aynı projenin gereksinimleri girer. Test yürütmek için sprint aktif olmalıdır. Açık çalıştırma varken kapsam daraltılamaz ve sprint kapatılamaz. |
| FR-18–24 · Yürütme ve canlı durum | Test başlatın, adımları değerlendirin ve sprint panosunu izleyin. Çalıştırmayı tamamlayıp yeniden deneyin. Geçmişten iki denemeyi karşılaştırın.     | Test ve gereksinim sonuçları otomatik hesaplanır. Sonuç değişikliği panoya yansır. Tamamlanan kayıt eski adımları ve sonuçları korur.                    |

Ekranlar [public/app.js](../public/app.js) içinde, kurallar [domain.mjs](../domain.mjs) içinde bulunur. [Birim testleri](../test/domain.test.mjs), [sınır durumları](../test/edge-cases.test.mjs) ve [PostgreSQL kontrolleri](../scripts/integration.mjs) bu davranışları farklı düzeylerde sınar.

## Durum kuralları · slayt 6

| Girdi                                                      | Sonuç                    |
| ---------------------------------------------------------- | ------------------------ |
| En az bir adım başarısız, diğerleri başarılı veya bekliyor | Test başarısız           |
| Tüm adımlar başarılı                                       | Test başarılı            |
| Eksik adım var, henüz başarısız adım yok                   | Test bekliyor            |
| Bir gereksinimin en az bir güncel testi başarısız          | Gereksinim başarısız     |
| En az bir test var ve tüm güncel testler başarılı          | Gereksinim doğrulandı    |
| Test yok veya başarısızlık olmadan bir test eksik          | Gereksinim test bekliyor |

`latestRun` seçili sprint, test sürümü ve gereksinim sürümüyle eşleşen son denemeyi bulur. `aggregate` başarısızlığa öncelik verir. Örneğin bir test başarılı ve diğeri bekliyorsa gereksinim bekler. Bekleyen testin ilk adımı başarısız olunca gereksinim hemen başarısız olur. `run.finish` tüm adımlar sonuçlandıktan sonra kaydı kilitler.

## Mühendislik kuralları · slayt 8

| Kural                                   | Uygulama ve kanıt                                                                                                                                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VibeHub yayını ve kalıcılık             | [Canlı uygulama](https://ceng413-210212032.okan-uni.atptech.services/) iş verilerini, oturumları ve kanıtları PostgreSQL'de tutar. [Veri katmanı](../store.mjs) kalıcı durum için pod belleğine bağımlı değildir. |
| Sabit imaj ve root dışı kullanıcı       | [Dockerfile](../Dockerfile) iki aşamada da Node.js 24 Alpine imajını SHA-256 özetiyle sabitler. Uygulama `USER node` ile başlar.                                                                                  |
| Ortam ve gizli bilgiler                 | [Bağlantı havuzu](../db.js) ortam değişkenlerini okur. Demo dosyası VibeHub'da hassas dosya olarak bağlanır. Parolalar ve anahtarlar teslim belgelerine konmaz.                                                   |
| Sağlık ve kaynak sınırları              | [Sunucu](../server.mjs) iki sağlık adresi sunar. [Compose](../compose.yaml) yerel sınırları, [doğrulama kaydı](DOGRULAMA.md) canlı sınırları gösterir.                                                            |
| Birim testleri ve güvenlik kontrollü CI | [GitHub Actions](../.github/workflows/ci.yml) sözdizimi, test, kaynak taraması, bağımlılık denetimi ve Docker build adımlarını çalıştırır. VibeHub imajı ayrıca tarar.                                            |
| Çalıştırma adımları ve AI kaydı         | [README](../README.md) ve [AI kullanım günlüğü](AI-KULLANIM-GUNLUGU.md) araçları, kararları, hataları ve düzeltmeleri açıklar.                                                                                    |

## Roller ve isteğe bağlı özellikler · slayt 3 ve 7

PM proje, epic ve sprint kapsamını yönetir. İş analisti gereksinimi ve kabul kriterini yazar. QA analisti test senaryosunu oluşturur ve gözlemlerini kaydeder. TestDesk bu iş bölümünü proje bazlı yetki kontrolleriyle destekler. Örneğin QA hesabının gereksinim yazma isteğine API 403 döndürür. [Yetki testleri](../test/auth.test.mjs) rol sınırlarını kontrol eder.

Giriş, proje üyeliği ve [dosya kanıtları](../evidence.mjs) uygulanmıştır. Uygulama içi AI önerileri isteğe bağlıdır ve teslim sürümünden kaldırılmıştır. Geliştirmede kullanılan Codex ayrı olarak belgelenmiştir. [Örnek AI istemi](https://github.com/mehmet-kahraman/okan-uni-ceng413/blob/main/Term%20Project/sample-prompt.md) bölüm tanıtım sitesini örnekler. TestDesk'in işlevsel kapsamı slayttaki takip uygulamasıdır.

## Sunum ve teslim · slayt 9 ve 10

[Sunum rehberi](SUNUM.md) sıfırdan proje oluşturmayı, başarısız adımın panoya yansımasını ve kod sorularını kapsar. Canlı yayın ve CI sonuçları doğrulandı. Ders sistemine bağlantı teslimi ve sözlü sunum ayrı adımlardır.
