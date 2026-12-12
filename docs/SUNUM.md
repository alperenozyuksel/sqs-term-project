# TestDesk canlı demo ve sunum rehberi

[README](../README.md) · [Kod rehberi](KODU-ANLAMA.md) · [Doğrulama kaydı](DOGRULAMA.md)

**Sunumun amacı** bir gereksinimin kabul kriterinden test adımına, oradan sprint panosundaki sonuca nasıl ulaşıldığını göstermek. Bu prova, [ders slaytının](https://github.com/mehmet-kahraman/okan-uni-ceng413/blob/main/Term%20Project/TermProject.pptx) 9. sayfasındaki örnek akışı izler.

## Hazırlık

- [TestDesk](https://ceng413-210212032.okan-uni.atptech.services/) yönetici hesabını sunumdan önce açın. Parola dosyalarını, ortam değişkenlerini ve özel anahtarları ekran paylaşımının dışında tutun.
- [GitHub deposunu](https://github.com/alperenozyuksel/sqs-term-project) ve [başarılı CI çalışmasını](https://github.com/alperenozyuksel/sqs-term-project/actions/runs/49002499872) ayrı sekmelerde hazır tutun.
- Kütüphane demosunda **Sprintlere göre** ve **Epic’lere göre** görünümlerini gösterin. Bir epic aynı iş alanındaki gereksinimleri toplar. Sprint belirli bir dönem için seçilen gereksinimleri toplar. Aynı epic birden çok sprintte görünebilir.
- **Ekip** ekranında Ahmet'in PM, Ayşe'nin BA, Mehmet ve Zeynep'in QA olduğunu gösterin. Canlı örnekte EP-01 arşivlidir. Yeni kayıtları ayrı bir prova projesinde oluşturun.

## Sıfırdan canlı akış

Örnek senaryoda kütüphane davranışını temsili olarak canlandırın. TestDesk hedef kütüphane yazılımını çalıştırmaz. QA uzmanı gözlemlediği sonucu kaydeder.

| Adım | İşlem                                                                                                                                                                                 | Göstereceğiniz sonuç                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 1    | **Yeni proje** ile “Kitap limiti provası” oluşturun. **Epic ekle** ile “Ödünç alma” başlığını yüksek öncelikle kaydedin.                                                              | Proje ağacında ilk dal oluşur.                                              |
| 2    | **Gereksinim ekle** ile “Öğrenci en fazla üç kitap ödünç alabilir” yazın. Kabul kriteri olarak “Üç aktif ödüncü olan öğrencinin dördüncü isteği reddedilir ve sayı üçte kalır” girin. | Gereksinim epic altında görünür.                                            |
| 3    | Gereksinime “Dördüncü kitabı alma” testini bağlayın. Aşağıdaki iki adımı sırayla ekleyin.                                                                                             | Beklenen sonuçlar test tanımında görünür.                                   |
| 4    | **Sprint oluştur** ile “Limit kontrolü” adlı bir sprint açın. Geçerli tarihler seçin, gereksinimi kapsama alın ve durumu **Aktif** yapın.                                             | Sprint panosunda tek gereksinim test bekler.                                |
| 5    | Aynı projeyi ikinci pencerede açın. **Sprint panosu** ekranında doğru sprinti seçin ve pencereyi görünür tutun.                                                                       | İlk penceredeki değişiklikleri izleyebilirsiniz.                            |
| 6    | İlk pencerede **Test çalıştır** ile başlayın. İlk adımı başarılı, ikinciyi başarısız kaydedin.                                                                                        | İkinci penceredeki gereksinim yaklaşık iki saniye içinde başarısız görünür. |
| 7    | İsterseniz ikinci adıma kişisel bilgi içermeyen bir PNG ekleyin. **Çalıştırmayı tamamla** düğmesine basın.                                                                            | İlk deneme kilitlenir.                                                      |
| 8    | **Yeniden çalıştır** ile aynı testi aynı sprintte iki başarılı adımla tamamlayın.                                                                                                     | Bu örnekte tek test olduğu için gereksinim doğrulanır.                      |
| 9    | **Geçmiş** üzerinden iki denemeyi açıp **Geçmişle karşılaştır** seçeneğini kullanın.                                                                                                  | İlk hatanın kaydı ve ikinci denemenin başarılı sonucu birlikte görülebilir. |

### Test adımlarına girilecek örnekler

| İşlem                                                    | Beklenen                           | İlk denemede gözlenen                 | İkinci denemede gözlenen              |
| -------------------------------------------------------- | ---------------------------------- | ------------------------------------- | ------------------------------------- |
| Öğrencinin aktif ödünç listesini aç.                     | Üç kitap görünür.                  | Üç kitap göründü.                     | Üç kitap göründü.                     |
| Müsait bir dördüncü kitap için ödünç alma isteği gönder. | İstek reddedilir, sayı üçte kalır. | İstek kabul edildi, sayı dörde çıktı. | Limit uyarısı çıktı, sayı üçte kaldı. |

**Hazır geçmiş örneği.** Kütüphane projesinde Sprint 3 kapsamındaki TC-27 için #3, #4 ve #5 numaralı denemeleri inceleyin. İlkinde dördüncü kitap verildi. İkincide işlem engellendi ancak uyarı çıkmadı. Üçüncüde kontroller geçti. Bu örnek, iş kuralının sağlanmasıyla kullanıcıya doğru mesajın gösterilmesinin ayrı kontroller olduğunu gösterir.

## Sözlü sorular için prova

| Soru                                       | Kendi cümlelerinizle açıklanacak nokta                                                                                                                   |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tek adım başarısız olunca ne olur?         | [domain.mjs](../domain.mjs) içinde `aggregate` önce başarısızlık arar. Sonucun görünmesi için çalıştırmanın kilitlenmesi gerekmez.                       |
| Aynı kaydı iki kişi değiştirirse ne olur?  | [store.mjs](../store.mjs) satırı kilitler. Eski `revision` taşıyan işlem 409 alır.                                                                       |
| QA neden gereksinimi değiştiremez?         | [auth.mjs](../auth.mjs) oturum ve proje rolünü denetler. Yetkisiz işlem 403 alır.                                                                        |
| Pod değişince ekran görüntüsü kaybolur mu? | [evidence.mjs](../evidence.mjs) dosyayı PostgreSQL'de saklar. Yeni pod aynı veritabanını okur.                                                           |
| 61 test varken neden 40 çalıştırma var?    | Bazı senaryolar hiç denenmedi, bazıları birkaç kez çalıştırıldı. Sonuç sayaçları her senaryoyu bir kez sayar.                                            |
| AI nerede hata yaptı?                      | [AI günlüğünden](AI-KULLANIM-GUNLUGU.md) bir hatayı seçin. Örneğin ilk durum hesabını, düzeltmeyi ve hatanın tekrarlanmasını engelleyen testi açıklayın. |

## Teslim kontrolü

- [ ] GitHub bağlantısının değerlendirici tarafından açılabildiğini kontrol edin.
- [ ] O'Learn'deki güncel ödev yönergesini, son tarihi ve sunum sırasını doğrulayın.
- [ ] İstenen alana GitHub bağlantısını ekleyin ve teslim kaydını kontrol edin.
- [ ] VibeHub'da canlı sürümü gösterin. Koddan seçilen bir işlevin girdisini, çıktısını ve hata durumunu açıklayın.

Bu liste hazırlık içindir. Teslim ve sunum ancak gerçekleştirildikten sonra işaretlenir.
