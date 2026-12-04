# Takım için anlatım — Recycling Collection Planner

Bu belge sadece takım için. Jüri sorduğunda projeyi baştan sona kendi cümlelerimizle
anlatabilelim diye yazıldı. Sayıların hepsi depodaki koddan, testlerden ve
`experiment/results.csv` dosyasından geliyor.

## 1. Hangi problemi, kimin için çözüyoruz?

Kampüste geri dönüşüm konteynerlerini toplayan **tek bir kamyon** var. Kamyon depodan çıkıyor,
seçilen konteynerleri alıyor ve depoya dönüp bir kez boşaltıyor. İki sınırı var:
**ağırlık** (ör. 50 kg) ve **süre** (ör. 35 dk). Her konteynerin bir doluluk oranı, bir yükü (kg)
ve depodan gidiş-dönüş süresi var. Süreler toplanıyor (depo → site → depo, her site ayrı bir
"kol"). Bir konteyner ya tamamen alınır ya hiç alınmaz. **%85 ve üzeri dolu olan konteyner
acildir.**

**Kullanıcı:** depodaki sevk sorumlusu (dispatcher). Saniyeler içinde şunu bilmek istiyor:
*kamyon nereye gitsin, dolu bir konteyner neden bekliyor, bir şey değişince (sınır, doluluk,
toplanan site, arıza) ne değişir?*

Tablo sırasıyla toplamak kötü sonuç verebiliyor. Örnek: 45 kg / 35 dk ile sırayla gidersek
A+D (1 acil) çıkıyor, bizim planlayıcı B+C (2 acil) buluyor. Projenin özü bu.

## 2. Ekranlar: her sekme ve her panel

Adres: `python run.py` → http://127.0.0.1:8000. Üstteki başlıkta (header):

- **Sekmeler:** One vehicle, Two vehicles, Compare, Case checks (yanında "12/12" rozeti).
- **Yeşil nokta:** planlayıcı API'si çalışıyor. Kırmızıysa sunucu kapalı.
- **Present:** sunum modu (aşağıda, bölüm 2.5). Klavyede `P` tuşu da açar.
- **Detailed view:** sade görünüm ↔ ayrıntılı görünüm. Ayrıntılıda tüm açıklama satırları,
  formüller ve rota tablosu açılır. Tarayıcı bu seçimi hatırlar.
- **Reset to starting data:** her şeyi `data/sites.json` ve `data/limits.json`'daki başlangıç
  verisine döndürür. Sunumdan önce mutlaka basın.

Altta: **Classic view** (`/classic`, ilk sade HTML/JS arayüzümüz) ve **API docs** (`/docs`).

### 2.1 One vehicle (tek araç)

**Sol sütun — Shift inputs (vardiya girdileri):**
- **Scenario:** hazır durumlar. Başlangıç verisi, jürinin 4 kontrol koşusu (J1–J4), iki
  karşılaştırma vardiyası (45/35 ve "eşit"). Seçince altında kılavuzun beklediği sonuç ve
  **"Matches the case guide"** (kılavuzla aynı) kutusu çıkar. Girdileri değiştirirsek kutu
  "girdiler değişti" der ve **Reload** düğmesi çıkar.
- **J4 adımları:** "Mark A collected", "Set the time limit to 30 min", "Set the weight limit to
  25 kg". Her biri tek tıkla gerçek işlemi yapar.
- **Truck capacity / Time available:** ağırlık ve süre sınırı.
- **Containers (konteyner tablosu):** her hücre düzenlenebilir, plan yazarken güncellenir.
  Kırmızı doluluk = acil. **Add site** satır ekler, × siler.
- **Collected:** toplandı diye işaretlenen siteler. Kilitlidir, yükü ve süresi koşuda kalır,
  **Undo** geri alır.
- **Hatalı girdi:** alan kırmızı olur, üstte "Showing last valid result (saat) — fix: Site C
  (row 3) fill %" yazar ve son geçerli sonuç ekranda kalır. API alanı `sites[2].fill_pct`
  diye adlandırır. Kılavuz bunu istiyor: hangi alanın düzeltileceğini söyle, son sonucu tut.

**Orta — Dispatch plan (cevap):**
- **Başlık cümlesi:** "Send the truck to A, then B." Cevap önce gelir.
- **Read aloud:** cümleyi tarayıcının kendi sesiyle okur. İnternet ve dış servis yok; bilgisayarda
  kurulu ses yoksa düğme hiç görünmez.
- **Üç sayı:** Urgent collected (ör. 2 of 3), Load (50 / 50 kg), Time (35 / 35 min). Çubuklar
  site site bölünmüş; üzerine gelince hangi parçanın hangi siteden geldiği görünür.
- **Bekleyen siteler:** her biri tek satır ("C Residence hall waits: urgent, but not enough room
  or time left (needs 25 kg, 15 min)"). **Why?** açılınca üç bilgi verir:
  1. Mevcut plana eklenirse hangi sınırı aşar (ör. A+B+C: 75 > 50 kg ve 50 > 35 dk).
  2. Acil siteyse, sadece planın acil siteleriyle aynı kontrol.
  3. Bu siteyi içeren en iyi plan ve hangi kritere göre kaybettiği.
  Tek başına bile sığmayan site için tek satır yazar ("does not fit even on its own").

**Sağ — Depot map (depo haritası):** Coğrafi değil, **şematik**. Ortada depo, her site bir
"kol". Kol uzunluğu = gidiş-dönüş dakikası, daire büyüklüğü = yük, kırmızı halka = acil.
Planlanan siteler yeşil ve sıra numaralı, bekleyenler beyaz, toplananlar siyah. Halkalar 5/10/15/20
dk çizgileri. Haritada bir siteye gelince tablodaki satırı da vurgulanır.

**Run progress (koşu ilerlemesi):** Depot → 1. durak → 2. durak → Unload. Her durakta
**Mark collected**. Toplanan site kilitlenir, kalan siteler kalan sınırlarla yeniden planlanır.
Yeni sınır, harcanandan düşükse kırmızı **"New trips are blocked"** bandı aşımı gösterir
(ör. 30 kg yüklü, sınır 25 → 5 kg fazla) ve yeni sefer verilmez.

**Calculation details (hesap ayrıntısı):** "30 + 20 = 50 kg, 15 + 20 = 35 min" formülleri ve
rota tablosu. Her sayının hangi satırdan geldiği burada görülür.

**Operation log (işlem kaydı):** her girdi değişikliği, toplama, senaryo yükleme. Önceki → sonraki
plan, acil sayısı, kg, dk. Tarayıcıda saklanır, **Clear log** temizler.

### 2.2 Two vehicles (iki araç)

- **Sol:** senaryo (kılavuz test vardiyası, arıza sonrası hali, iki kendi örneğimiz), **Vehicles**
  (V1 ve V2'nin kg ve dk sınırları; ikisi depodan birlikte çıkar), konteyner tablosu, toplananlar
  (hangi aracın topladığıyla). Arıza adımı: "Apply the breakdown: V1 has collected A; V2's time
  limit drops to 25 min".
- **Cevap:** her araç için bir cümle ("V1 goes to A." / "V2 goes to B, then C.").
- **Dört sayı:** Urgent collected, Weight, Total trip time, Not served.
- **Servis edilmeyen siteler:** her biri için neden ve Why?.
- **Harita:** V1 düz yeşil, V2 kesikli mavi.
- **Run progress:** her araç için ayrı. Toplanan site o aracın geçmişinde kalır.
- **Compare with sequential planning:** ortak (joint) plan ile "önce V2'nin en iyi seferi, sonra
  kalanlardan V1" planını yan yana koyar ve farkı yaratan siteyi adıyla söyler.

### 2.3 Compare (karşılaştırma)

Kılavuzun "basit kuralı" (baseline: A, B, C, D sırasıyla git, iki sınır da izin veriyorsa al)
ile planlayıcı yan yana. Üç kart **planlayıcının değerini** büyük gösterir, altında baseline
değerini ve yanında API'nin hesapladığı farkı yazar ("+1 urgent vs baseline" ya da "same as
baseline"). Altta baseline'ın adım adım izi (hangi siteyi neden aldı veya atladı) ve
planlayıcının paneli var. Senaryolar: 45/35 (planlayıcı kazanır), 50/35 (eşit), "One vehicle
sekmesindeki girdiler".

### 2.4 Case checks (kılavuz kontrolleri)

Kılavuzdaki her beklenen sonuç API'ye **şimdi** gönderilir ve beklenenle karşılaştırılır: 7 tek
araç (J1, J2, J3, J4'ün iki adımı ve iki karşılaştırma), 4 iki araç (test vardiyası, arıza, iki kendi örnek), 1 deney
özeti (C 12/12, A 7/12, B 5/12). Satırdaki **Load**, o durumu ilgili sekmede açar. **Run again**
tekrar çalıştırır. Diğer sekmelerdeki düzenlemeler bu kontrolleri etkilemez.

### 2.5 Present (sunum modu)

`P` veya **Present** ile 11 adımlık bir tur başlar. → / Space / PageDown ileri, ← / PageUp geri,
Esc çıkış; sunum kumandaları (clicker) da bu tuşları gönderir. Her adım **gerçek işlemi** yapar
(normal arayüz durumu ve API ile; sonuç koda yazılmamıştır), ilgili bölgeyi aydınlatır, gerisini
karartır ve altta "Step n / 11" ile kısa bir açıklama gösterir. Açıklamadaki sayılar da canlı
sonuçtan okunur. Adımlar:

1. J1'i yükle, başlığı göster.
2. Üç sayı.
3. Harita.
4. C için Why?.
5. Süre 30 → A+D.
6. A toplandı.
7. Ağırlık 25 → 5 kg aşım, sefer yok.
8. İki araç test vardiyası.
9. Arıza → V2 C+D.
10. Kendi örneğimizde ortak ve sıralı planlama karşılaştırması.
11. Case checks 12/12.

Geri tuşu bir önceki adımın girdilerini geri koyup yeniden hesaplatır. Turda bildirimler (toast)
kapalıdır ve çıkınca ayrıntılı görünüm seçimi geri gelir. Yedek video da bu turla çekilebilir.

## 3. Algoritma — basit anlatım (A–D örneğiyle)

Başlangıç verisi:

| Site | Doluluk | Yük | Gidiş-dönüş |
|---|---|---|---|
| A Building 1 | 90 % (acil) | 30 kg | 15 dk |
| B Cafeteria | 95 % (acil) | 20 kg | 20 dk |
| C Residence hall | 88 % (acil) | 25 kg | 15 dk |
| D Building 2 | 60 % | 10 kg | 10 dk |

**Fikir:** her siteyi "al" ya da "alma" diye ayırırız. 4 site için 2⁴ = 16 kombinasyon var.
Hepsini deneriz (tam arama). Sınırı aşan kombinasyonu atarız. Kalanları kılavuzun sırasıyla
sıralarız:
1. en çok acil site,
2. sonra en çok ağırlık,
3. sonra en kısa süre,
4. hâlâ eşitse alfabetik ilk site listesi.

**50 kg / 35 dk (J1):**
- Sığanlar: A+B (50 kg, 35 dk, 2 acil), B+C (45 kg, 35 dk, 2 acil), A+D, B+D, C+D (1'er acil) ve tekliler.
- A+C sığmaz (55 kg).
- 2 acilde A+B ile B+C berabere. Ağırlıkta 50 > 45 olduğu için **A+B** kazanır.
- C neden bekliyor? A+B'ye eklenirse 75 > 50 kg ve 50 > 35 dk olur, iki sınır birden aşılır. Kılavuz da tam bunu bekliyor.

**50 kg / 30 dk (J2):**
- A+B artık 35 dk sürdüğü için sığmaz. B+C de 35 dk, o da sığmaz.
- En iyisi **A+D**: 1 acil, 40 kg, 25 dk.

**9 dk (J3):** her site tek başına 10 dk veya daha uzun. Hiçbir sefer sığmıyor, toplamlar 0,
önceki plan temizlenir.

**Yeniden planlama (J4):**
- 50/35'te A+B seçildi, A toplandı. A'nın 30 kg ve 15 dk'sı koşuda **kalır**.
- Süre 30'a inince kalan: 20 kg ve 15 dk. D sığar (10 kg, 10 dk), koşu A+D = 40 kg, 25 dk.
- Ağırlık 25'e inince: yüklü 30 kg > 25 kg, **5 kg aşım**, yeni site verilmez.

**Baseline (basit kural), 45 kg / 35 dk:**
- A al (30 kg).
- B: 50 > 45, atla.
- C: 55 > 45, atla.
- D al. Sonuç **A+D**, 1 acil.
- Planlayıcı **B+C** buluyor: 45 kg, 35 dk, 2 acil.

**Neden tam arama?** Kılavuz kesin sonuç ve kesin eşitlik bozma istiyor. 16 sitede 2¹⁶ kombinasyon
yaklaşık 90 ms sürüyor, kampüs ölçeği için yeterli. Sınır: tek araçta en fazla 16, iki araçta en
fazla 12 site. Sayılar `Decimal`, yani 0,1 + 0,2 kg tam olarak 0,3 kg sınırına sığar.

## 4. İki araç ve arıza

Her site için üç seçenek var: alınmaz / V1 alır / V2 alır. 4 site için 3⁴ = 81 atama; hepsi
denenir, her site en fazla bir araca gider. Filo sıralaması: en çok acil → en çok ağırlık →
en kısa **toplam** sefer süresi. Eşitlikte kılavuz "herhangi biri" diyor; biz sabit bir kural
koyduk (bölüm 6).

**Test vardiyası:** V1 30 kg / 20 dk, V2 45 kg / 35 dk.
- **V1: A** (30 kg, 15 dk).
- **V2: B+C** (45 kg, 35 dk).
- Toplam 3 acil, 75 kg.

**Arıza:** V1 A'yı topladı (geçmişte kalır), V2'nin süresi 25 dk'ya düştü.
- V1'de yer kalmadı (30/30 kg).
- V2 için B+C (35 dk) ve B+D (30 dk) artık sığmaz. En iyisi **C+D**: 35 kg, 25 dk.
- Vardiya toplamı: A + C = 2 acil, 30 + 35 = 65 kg.

**Neden ortak (joint) plan?** Kendi örneğimizde (`own-urgent`: V1 40 kg / 10 dk, V2 50 kg / 40 dk)
önce V2 kendi en iyisini alırsa (E+F) V1'e sadece H kalıyor. **G (acil) hiç toplanmıyor**:
2 acil, 55 kg. Ortak planda V1 E, V2 F+G: 3 acil, 70 kg.

## 5. Karşılaştırmalı deney

- **Soru:** iki seferi ayrı ayrı planlamak ne zaman acil siteyi dışarıda bırakır?
- **Modlar:**
  - **A**, ID sırasıyla her siteyi yeri olan ilk araca verir.
  - **B**, önce V2'nin en iyi seferini, sonra kalanlardan V1'inkini planlar.
  - **C**, ortak tam plandır.
- **Vardiyalar:**
  - **S1** ağırlık sınırlı.
  - **S2** süre sınırlı.
  - **S3** iki araç tam dolu.
  - **S4** hiçbir aracın alamayacağı iki site var (55 kg'lık B ve 45 dk'lık G).
  - Her biri 5–8 site.
- **Koşular:**
  - **R1**: orijinal sınırlar.
  - **R2**: V2'nin süresi −5 dk.
  - **R3**: orijinal C planının ilk tamamlanan seferi kaydedilir (V1'in seferindeki ID sırasına göre ilk site), sonra aynı −5 dk uygulanır.
  - 4 × 3 = 12 koşu, her biri 3 modla.
- **Referans:** `experiment/reference.py` planlayıcıyı import etmiyor. 3ⁿ atamanın hepsini kendisi
  sayıyor; toplamlar, sınır ihlalleri ve çift atamalar onun kontrolünden geliyor.

**Sonuç:** C 12/12, A 7/12, B 5/12; ihlal 0, çift atama 0. Optimal koşu sayısına göre sıralı
planlama (B), saf ID sırasından (A) daha kötü. Ama toplam kaybedilen acil site sayısında A daha
kötü (5'e 3).

- **S3** (eşitlik yok, en sağlam örnek): V2 tek başına A+B+E alıyor. Böylece V1'i tam dolduracak
  A+B gidiyor. V1'e C ve D kalıyor (50 kg > 40 kg); V1 D'yi alıyor ve **C (30 kg) hiç
  toplanmıyor**: 90 yerine 70 kg. R3'te V1 A'yı zaten toplamış olduğu için V2 B+D+E alıyor ve C
  yine dışarıda. Üç koşuda da 70'e karşı 90 kg.
- **S1:** V2, V1'in taşıyabileceği tek acil site olan A'yı alıyor; 3 yerine 2 acil çıkıyor. Bu
  sonuç V2'nin kendi planındaki bir eşitliğe bağlı (A+B ile C+D berabere). Raporda bunu açıkça
  yazdık.

Tekrar çalıştırmak için: `python -m experiment.run_experiment` → `experiment/results.csv` ve `REPORT.md`.

## 6. Önemli kararlar ve nedenleri

- **"Hangi sınır engelliyor" ifadesi:**
  - Kılavuzun J2'si "A+C ağırlık sınırını aşar" diyor, oysa mevcut plana (A+D) C eklenirse iki sınır birden aşılıyor.
  - Bu yüzden Why? önce **gerçek durumu** söylüyor: "mevcut plan A+D'ye C eklenirse … aşar".
  - Sonra **sadece acil sitelerle** kontrolü veriyor ("A+C ağırlığı aşar"), yani kılavuzun ifadesini.
  - İkisi de doğru; jüri hangisini sorarsa gösterebiliriz.
- **Eşitlik bozma (iki araç):**
  - Kılavuz eşit planlardan herhangi birini kabul ediyor.
  - Alfabetik kuralda V2'nin, iki aracın da alabileceği bir siteyi aldığını, V1'in ise boş kaldığını gördük. Bir sevk sorumlusuna bu yanlış görünür.
  - Yeni sıra: daha çok site V1'de → sonra V2'de → V1'in ID listesi → V2'nin ID listesi. Aynı girdi hep aynı planı verir.
- **R3 tanımı:**
  - Kılavuz R3'teki seferin hangi C planından alınacağını söylemiyor.
  - Koçumuzun bağımsız hesabı B için 4/12, bizimki 5/12 verdi. Sayıyı sessizce düzeltmedik; farkın bu tanımdan geldiğini bulduk.
  - Kaptan **orijinal (R1) planı** seçti: araçlar depodan orijinal planla çıkıyor, kılavuzun arıza testi de böyle; EdTech'teki eş deney de "original mode C plan" diyor.
  - `--r3-plan R2` ile koçun 4/12'si de birebir çıkıyor.
- **React + `/classic`:**
  - İlk arayüz düz HTML/JS idi; doğruydu ama yoğundu.
  - React sürümünün derlenmiş hali depoya konuldu (`frontend/dist`), böylece jüriye sadece Python yetiyor.
  - Eski arayüz `/classic`'te yedek olarak duruyor; hiçbir özellik kaybolmadı.
- **Önce cevap (answer-first):**
  - v1'de yeni gelen biri cevabı bulmak için tablo okumak zorundaydı.
  - v2'de en üstte cümle var, sonra üç sayı, sonra bekleyenler ve harita. Ayrıntılar istenince açılıyor.
  - Gerçek bir kampüs haritası çizmedik, çünkü modelde koordinat yok; uydurma harita yanıltıcı olurdu.
- **ElevenLabs kaldırıldı:**
  - Yanlışlıkla bu projeye bir sesli okuma proxy'si ve Railway yayını eklenmişti (commit aa65266).
  - ElevenLabs, organizatörlerin izin verdiği AI araçları listesinde yok, ücretli servis zorunlu olamaz, jüri de localhost'ta çalıştırıyor.
  - `git revert` ile geri aldık; geçmiş silinmedi. Yerine sadece tarayıcının kendi sesiyle çalışan **Read aloud** kaldı.
- **Sesli komut yok, sunum modu var:**
  - Uygulama içi yapay zekâ puanlanmıyor ve salonda tarayıcının ses tanıma özelliği internet istiyor, yani risk yüksek.
  - Telefonla kumanda Wi-Fi'ye bağımlı. Klavye/clicker ile çalışan sunum modu daha güvenli.
- **Diğer:**
  - Veri ile mantık ayrı (`data/*.json`).
  - API durumsuz: her çağrı baştan hesaplar.
  - Testleri önce yazdık: jüri koşuları önce kırmızı test, sonra kod (commit `8497d47` → `792772f`).

## 7. Depoda ne nerede?

```
backend/        models.py   girdi doğrulama, Decimal, alan adlı hatalar
                planner.py  tek araç: tam arama, baseline, yeniden planlama, açıklamalar
                fleet.py    iki araç: joint (C), sıralı (B), ID sırası (A), arıza
                main.py     FastAPI uç noktaları + arayüzleri sunar
data/           sites.json, limits.json, fleet.json   (jüri bunları düzenleyebilir)
frontend-react/ React kaynak kodu (src/views = sekmeler, src/lib = durum, API, sunum modu)
frontend/dist/  React'in derlenmiş hali (depoda; / adresinde sunulur)
frontend/       ilk düz arayüz (/classic)
experiment/     shifts/S1–S4.json, reference.py, run_experiment.py, results.csv, REPORT.md
tests/          113 pytest testi
docs/           kılavuz, gereksinimler, PROJECT_BRIEF (.md + .pdf), slaytlar (slides/ + FARAD_slides.pdf),
                PITCH_SCRIPT.md, AI_LOG_TO_SAVE.md, img/ (gerçek ekran görüntüleri), tools/build_docs.py
memory/         STATE.md (durum), AI_LOG_LOCAL.md (AI log'un yerel kopyası)
run.py          tek komutla sunucuyu başlatır ve tarayıcıyı açar
```

## 8. Nasıl çalıştırılır, demo sırasında bir şey bozulursa

**Çalıştırma:**
- `pip install -r requirements.txt`, sonra `python run.py`. Tarayıcı kendisi açılır (http://127.0.0.1:8000).
- 8000 meşgulse bir sonraki boş port kullanılır; adres terminalde yazar.
- İnternet gerekmez: font ve tüm dosyalar yerelde.
- Testler: `python -m pytest` (113 test). Sadece jüri koşuları için: `python -m pytest -k control_run -v`.

**Kurtarma:**
- **Kırmızı nokta / "Planner offline":** sunucu kapanmış. Terminalde `python run.py`, sonra sayfayı yenileyin.
- **Ekranda garip eski değerler:** **Reset to starting data**. Hâlâ garipse F12 → Application → Local
  Storage → `farad.collection-planner.v2` silinip sayfa yenilenir.
- **Sunum modu takıldı:** Esc ile çıkın, aynı adımı elle yapın (senaryo seç, sınırı yaz, Mark
  collected). `P` ile tur baştan başlar; ← bir adım geri alır.
- **React arayüzü açılmıyor:** http://127.0.0.1:8000/classic; aynı API ve aynı sonuçlar.
- **Port meşgul ya da çift sunucu:** terminaldeki adresi kullanın veya `python run.py --port 9000`.
- **Bir sayı beklenenden farklı:** Case checks sekmesine geçin; 12/12 değilse hangi satırın tuttuğu
  ve tutmadığı orada görünür. Girdiler değişmişse senaryonun yanındaki **Reload**'a basın.
- **Read aloud görünmüyor:** bilgisayarda kurulu ses yok. Önemli değil, özellik isteğe bağlı.
- **Bilgisayar tamamen çökerse:** yedek video (≤ 3 dk) ve PDF slaytlar. Kod GitHub'da:
  github.com/FARADTechnologies/ITFEST-Copilot.
