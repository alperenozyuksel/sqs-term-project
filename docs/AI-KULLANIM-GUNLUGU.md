# AI kullanım günlüğü

[README](../README.md) · [Doğrulama kaydı](DOGRULAMA.md) · [Kod rehberi](KODU-ANLAMA.md)

TestDesk'i geliştirirken OpenAI Codex kullandım. İlk aşamada sunucuyu ve veritabanını nasıl kuracağımı adım adım sordum. İlk çalışan sürümden sonra kodun büyük bölümünü Codex'e yazdırdım. Uygulamayı kullandıkça değiştirmek istediğim yerleri ekran görüntüleriyle gösterdim.

## 11 Aralık 2026 · İlk projeyi kaydetmek

İlk hedefim, eklediğim bir projenin sunucuyu kapatıp tekrar açtığımda hâlâ listede görünmesiydi. Codex'in yönlendirmesiyle Node.js sunucusunu çalıştırdım, proje ekleme formunu hazırladım ve Docker'da PostgreSQL'i başlattım. Formdan proje ekleyip sunucuyu yeniden başlattım. Kaydın korunduğunu gördükten sonra [ilk commit'i](https://github.com/alperenozyuksel/sqs-term-project/commit/0ce1b93) attım.

Ardından Codex'ten proje, epic, gereksinim, sprint ve testler arasındaki ilişkileri kurmasını istedim. Codex ayrıca giriş ve yetki kontrollerini, otomatik testleri, Dockerfile'ı ve GitHub Actions iş akışını hazırladı.

### Test sonucu ne zaman değişmeli?

Codex'in hazırladığı ilk örnekte bütün adımlar başarılı olsa bile **Çalıştırmayı tamamla** düğmesine basana kadar test beklemede görünüyordu. Ders slaytındaki kurala göre son adım geçtiği anda sonuç da değişmeliydi.

Bu yüzden sonuç hesaplama ile kaydı kapatma işlemlerini ayırdık. Artık sonuç her adım kaydedildiğinde güncelleniyor. Tamamlama düğmesi ise kaydı sonraki değişikliklere kapatıyor. Codex bu davranışı kontrol eden bir [birim testi](../test/domain.test.mjs) ekledi.

## 12 Aralık 2026 · Arayüzü sadeleştirmek

İlk tasarımda proje ağacı uzun bir liste gibi görünüyordu. Bir gereksinimin hangi sprintte olduğunu ve kaç testinin başarısız kaldığını görmek için tek tek ayrıntıları açmam gerekiyordu. Proje ağacını ana ekrana aldırdım. Sol menüde yalnızca **Geçmiş** ve **Ekip** kalsın istedim.

Codex ağacı sprintlere veya epic'lere göre gruplama seçeneği ekledi. Sprint, epic ve gereksinim kartlarında başarılı, başarısız ve bekleyen test sayılarını ayrı ayrı göstermesini istedim. Tam ekran denemesinde **Daralt** düğmesinin panel dışında kaldığı da ortaya çıktı. Codex düğmeyi ağacın araç çubuğuna taşıdı.

Test uzmanının bir hatayı gösteren ekran görüntüsünü doğrudan ilgili adıma ekleyebilmesini istedim. Codex dosyaları PostgreSQL'de saklayacak şekilde uygulamayı güncelledi. Entegrasyon testlerinde sunucu yeniden başladıktan sonra dosyanın indirilebildiğini ve projeden çıkarılan kullanıcının dosyaya erişemediğini kontrol etti.

### Uygulama içindeki AI özelliklerini neden kaldırdım?

Başlangıçta [test senaryosu, öncelik ve sprint özeti önerileri](https://github.com/alperenozyuksel/sqs-term-project/commit/4e6d7ca) de eklettim. Bu özellikler için ayrı bir AI hizmeti kullanmak istemediğimden [önerileri ve sağlayıcı bağlantısını kaldırmaya](https://github.com/alperenozyuksel/sqs-term-project/commit/b151493) karar verdim. Canlı sürümde testleri QA uzmanı yürütüyor. TestDesk, girilen adım sonuçlarından test ve gereksinim durumlarını hesaplıyor.

## 12 Aralık 2026 · VibeHub'a yayınlamak

VibeHub bağlantısını MCP üzerinden kurdum. Commit, push, build ve deploy işlemlerini onayladım. Codex bu işlemleri yürüttü ve başarısız olan ilk iki build'in günlüklerini inceledi.

- **İlk build** yerel önizleme betiğindeki iki HTTP isteği yüzünden durdu. Codex [önizleme betiğini değiştirdi](https://github.com/alperenozyuksel/sqs-term-project/commit/0d95c86). Betik artık örnek kayıtları geçici veritabanı şemasında doğrudan oluşturuyor.
- **İkinci build** sırasında imaj taraması npm ile gelen paketlerde 22 yüksek ve 6 orta düzey bulgu bildirdi. Uygulama doğrudan Node.js ile çalıştığı için Codex npm'i bağımlılıkların kurulduğu aşamada tuttu ve [çalışan imajdan kaldırdı](https://github.com/alperenozyuksel/sqs-term-project/commit/2e762b8). Sonraki tarama geçti.

Uygulamayı internete açtığımda ilk yönetici hesabı henüz oluşturulmamıştı. Adrese ilk ulaşan kişinin yönetici olmasını önlemek için Codex [tek kullanımlık kurulum kodu](https://github.com/alperenozyuksel/sqs-term-project/commit/e8290a4) ekledi. Kendi yönetici hesabımı bu kodla oluşturdum.

### Kütüphane demosunu taşımak

Yereldeki test geçmişini de canlı uygulamaya taşımak istedim. Codex kayıtları karşılaştırınca başlangıç betiğinde 37 çalıştırma olduğunu, yerelde ise sonradan eklenen denemelerle birlikte 40 kayıt bulunduğunu gördük. Başlangıç verisini yeniden oluşturmak son üç denemeyi dışarıda bırakacaktı.

Codex bunun için [tek seferlik içe aktarma işlemini](https://github.com/alperenozyuksel/sqs-term-project/commit/61e0865) hazırladı. Aktarımdan sonra dört demo kullanıcısının rollerini, 40 çalıştırmayı ve ekran görüntüsünü yerel paketle karşılaştırdı. Canlıda oluşturduğum yönetici hesabı korundu.

Son olarak Codex'ten ders slaytını ve ders kaydının transkriptini çalışan sürümle karşılaştırmasını istedim. Yayın öncesinden kalan belgeleri güncelledi ve [sunum için bir örnek akış](SUNUM.md) hazırladı. Son uygulama sürümünde 25 birim testi ve 51 entegrasyon kontrolü geçti. Ayrıntıları [doğrulama kaydında](DOGRULAMA.md) topladık.
