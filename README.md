# ARXİV · Səngər FPS

Azərbaycan dilində brauzer üçün 4-ə 4 komanda oyunu. Orijinal **Mərkəzi Kitabxana** xəritəsində oxu zalı, yan qalereyalar, pilləkənlər və kitab rəfləri arasında döyüş gedir. Silah, oyunçu və kitabxana modelləri Three.js ilə yaradılır.

![Oyunun giriş ekranı](public/cover.webp)

## Kompüterdə işə salmaq

Node.js 22 və ya daha yeni versiya lazımdır. [ZIP faylını yüklə](https://github.com/EmilAbdulxaliqov/point-blank-clone/archive/refs/heads/main.zip), arxivdən çıxar və `package.json` olan qovluqda terminal aç. Bu əmrləri ardıcıllıqla icra et.

```sh
npm ci
npm start
```

[Oyunu aç](http://localhost:3000). WebGL 2 dəstəyi olan masaüstü brauzer, klaviatura və siçan lazımdır. Serverin portunu `PORT` mühit dəyişəni ilə seçə bilərsən. Avtomatik sınaqları `npm test` işə salır.

## Xəritə və taktika

Hər iki komanda zalın əks uclarındakı yuxarı bazalarda oyuna başlayır. Düz qarşıdakı geniş pilləkənlər oxu zalına enir. Bazanın kənarından aşağı tullanmaq da mümkündür. Yuxarıda qalmaq üçün rəflərin arxasından sağ və ya sol qalereyaya keç. Göy oxlarla işarələnmiş yan pilləkənlər mərkəzi zalın üzərindəki **şüşəli körpüyə** aparır. Radar körpünü açıq mavi, pilləkənləri sarı göstərir. Şüşənin altı görünür, lakin güllələr şüşədən keçmir.

## 24 silah və döyüş vasitəsi

### Döyüşdən əvvəl

**Silah dəsti** düyməsinə bas. İlk dəfə birbaşa **Döyüşə başla** seçsən də əvvəlcə dəst menyusu açılacaq. Hər bölmədə istədiyin silahı seç. Dörd seçimi birlikdə təsdiqlə. Brauzer son dəstini yadda saxlayır.

| Düymə | Dəstdəki silah |
| --- | --- |
| **1** | Əsas silah |
| **2** | Tapança |
| **3** | Bıçaq və ya başqa yaxın döyüş silahı |
| **4** | Qumbara |

Döyüşdə **B** ilə dəsti dəyiş, **Q** ilə əvvəlki silaha qayıt. Ekranın aşağı hissəsində dəstini və seçdiyin silahı görəcəksən. Menyu açıq olanda döyüş davam edir. Dəyişiklikləri saxlamadan bağlasan, əvvəlki dəstin qalır.

### Güllə ehtiyatı

Sağ aşağıdakı **30 / 90** o deməkdir ki, daraqda 30, ehtiyatda 90 güllən var. Əsas silahlar bir dolu daraq və üç əlavə daraqlıq güllə ilə, tapançalar isə bir dolu daraq və iki əlavə daraqlıq güllə ilə başlayır. Məsələn, AWP **5 / 15**, Titan .44 **6 / 12** ilə başlayır.

**R** ilə darağı doldurursan. Ehtiyatdan yalnız çatışmayan güllələr çıxılır. Daraq boşalanda ehtiyat varsa, avtomatik doldurulur. Güllən qurtaranda başqa silaha keç. Hər silahın darağı və ehtiyatı ayrıca saxlanır. Silahı dəstdən çıxarıb yenidən seçəndə güllə sayı artmır. Bazada yenidən doğulanda ehtiyatın bərpa olunur.

Silah dəyişəndə yarımçıq doldurma dayanır. AWP ilə atəşdən sonra tapançanı çəkən kimi istifadə edə bilərsən. Yenidən AWP-yə qayıtmaq sürgünün hərəkətini tezləşdirmir.

| Əsas silah | Gövdəyə zərər | Daraq | Üstünlük |
| --- | --- | --- | --- |
| KAR-30 | 34 | 30 | Başdan bir vuruşla 100 zərər |
| AWP | 105 | 5 | Uzaq məsafə üçün optik nişangah |
| Şaxta | 24 | 18 | 1 saniyə ərzində hərəkət sürəti 15% azalır. Təkrar vuruş müddəti yeniləyir |
| Qasırğa | 18 | 36 | 15% sürətli hərəkət və yüksək atəş tempi |
| Tufan | 16 × 8 | 7 | Yaxın məsafədə güclü atəş, sağ kliklə daha az səpələnmə |
| Köz | 30 | 20 | Yanma 2 saniyədə əlavə 20 zərər verir |
| Nəbz | 25 | 22 | Hər uğurlu vuruş 9 can bərpa edir |
| İldırım | 43 | 12 | 5 metr daxilindəki ikinci rəqibə 22 zərər ötürür |

### Tapançalar, bıçaqlar və qumbaralar

Əlavə qısayol kimi **P**, **V** və **G** də müvafiq olaraq dəstdəki tapançanı, bıçağı və qumbaranı seçir.

| Tapança | Gövdəyə zərər | Daraq | Xüsusiyyəti |
| --- | --- | --- | --- |
| Atlas P9 | 32 | 17 | Daraq 0,92 saniyəyə dəyişir |
| Titan .44 | 69 | 6 | Ağır revolver |
| Kölgə | 37 | 12 | Səsboğucu, görünməyən güllə izi |
| Vektor | 16 | 24 | Sol düyməni basılı saxlayanda avtomatik atəş |
| Qoşa lülə | 21 × 5 | 2 | Yaxın məsafədə beş qırma |
| Prizma | 48 | 9 | Optik nişangah |

**Yaxın döyüşdə** sol kliklə zərbə vur, sağ kliklə silahı at. Karambit, Kunay, Xəncər, Tomahavk, Kukri və Tanto arasından seç. Hər birinin zərbə sürəti, məsafəsi və atılanda verdiyi zərər fərqlidir. Atış ehtiyatı bitəndə də yaxın döyüşə davam edə bilərsən.

**Qumbaranı** sol kliklə uzağa, sağ kliklə yaxına at. Partlayış mərkəzə yaxın rəqiblərə daha çox zərər verir. Dalğa rəqiblərin sürətini iki saniyəlik 15% azaldır. Vulkan iki saniyə ərzində əlavə 20 zərər verir. Şəfa sənin və komanda yoldaşlarının canını 45 vahidədək bərpa edir. Rəflər və divarlar partlayışın qarşısını alır.

Hər dəfə bazada oyuna qayıdanda **5 bıçaq atışı və 3 qumbara** alırsan. Hər qrupun ehtiyatı həmin qrupdakı bütün silahlar üçün ortaqdır.

### Nişan alma və səs

Bütün odlu silahlarda **sağ klik** nişangahı açır, ikinci sağ klik bağlayır. **Sol düyməni basılı saxlayanda** silah öz atəş tempinə uyğun fasiləsiz atır. AWP növbəti atəşi sürgü hərəkətini bitirəndə açır. Optikanın mərkəzi sabit qalır. Sarı nöqtə silahın hələ atəşə hazır olmadığını göstərir.

Silah dəsti menyusunda **Səsi dinlə** düyməsini sıxaraq silahları müqayisə edə bilərsən. Atəş və zərbə səsləri brauzerdə sintez olunur. Bıçaq, partlayış, parça və metal səsləri üçün yerli səs yazılarından da istifadə olunur. Çömbələrək yeriyəndə addımların daha zəif eşidilir. Qulaqlıqla atəşin istiqamətini eşitmək olur. Güllənin ağaca, metala, daşa və şüşəyə dəyməsi fərqli səslənir. Nişangahın yanında görünən rəqəm rəqibin itirdiyi canı göstərir.

## Performans

Sol aşağıdakı FPS göstəricisi saniyədə çəkilən kadrların sayını göstərir. **Ayarlar → Qrafika → Avtomatik** rejimi kadr sürəti azaldıqda 3D səhnənin ölçüsünü kiçildir. Menyu və nişangah kəskin qalır. Sabit aşağı ölçü üçün **Aşağı** seç. Brauzerdə aparat sürətləndirməsinin aktiv olduğuna əmin ol.

## Dostlarla oynamaq

1. Hamı eyni serverin ünvanını açmalıdır. Eyni Wi-Fi şəbəkəsində dostların server kompüterinin yerli IP ünvanını və portunu yaza bilərlər, məsələn `http://192.168.1.25:3000`.
2. **Özəl otaq → Otaq yarat** seç. Sol yuxarıda görünən altı simvolluq kodu paylaş. Kodu Esc menyusundan da kopyalamaq olur.
3. Digər oyunçular **Özəl otaq** bölməsində həmin kodu yazıb **Qoşul** düyməsini sıxırlar.

**Döyüşə başla** açıq otağa qoşur. Boş yerlərdə botlar oynayır. Son insan otaqdan çıxanda server otağı silir. Raund 30 xalda və ya 5 dəqiqədə bitir. Yeni raund 8 saniyə sonra başlayır.

## İnternetə yerləşdirmək

[Render ilə yerləşdirməni aç](https://render.com/deploy?repo=https://github.com/EmilAbdulxaliqov/point-blank-clone). Hesabında yerləşdirməni təsdiqlədikdən sonra xidmətin verdiyi HTTPS ünvanını dostlarınla paylaş. Pulsuz xidmət fəaliyyətsiz qaldıqda dayana bilər.

Alternativ olaraq Node.js və WebSocket dəstəyi olan serverdə `npm ci --omit=dev` və `npm start` əmrlərindən istifadə et. Docker üçün aşağıdakı əmrlər mövcuddur.

```sh
docker build -t arxiv-fps .
docker run --rm -p 3000:3000 arxiv-fps
```

Otaqlar bir Node.js prosesinin yaddaşında saxlanır. Bir instansiya işlət. Proksi istifadə edirsənsə, `/socket.io/` üçün WebSocket bağlantısına və HTTP sorğularına icazə ver. GitHub Pages kimi yalnız statik faylları təqdim edən xidmətlər oyun serverini işlətmir. Özəl otaq kodu dostlarla oyunu təşkil etmək üçündür. Bu versiyada hesab sistemi və daimi statistika yoxdur.

## İdarəetmə

| Düymə | Funksiya |
| --- | --- |
| W A S D | Hərəkət |
| Shift | Qaçış |
| Space | Tullanma |
| Ctrl və ya C | Basılı saxlayanda çömbəlmək |
| Sol klik | Atəş, basılı saxlayanda davamlı atəş |
| Sağ klik | Nişangahı açmaq və bağlamaq |
| B | Dəsti yığmaq və dəyişmək |
| 1 / 2 / 3 / 4 | Əsas silah / tapança / bıçaq / qumbara |
| P / V / G | Tapança / yaxın döyüş silahı / qumbara |
| Q | Əvvəlki silah |
| R | Darağı dəyişmək |
| Tab | Nəticələr |
| Esc | Menyu, səs, qrafika və həssaslıq |

Bəzi brauzerlərdə **Ctrl + W** vərəqi bağlayır. Çömbələrək irəli getmək üçün **C + W** istifadə et.

## Səs mənbələri

Aşağıdakı [CC0](https://creativecommons.org/publicdomain/zero/1.0/) səsləri mono, 44,1 kHz MP3 formatına çevrilib və `public/sfx` qovluğuna əlavə olunub.

- artisticdude — [RPG Sound Pack](https://opengameart.org/content/rpg-sound-pack). `battle` qovluğundan `swing.wav`, `swing2.wav`, `swing3.wav`, `sword-unsheathe2.wav`. `inventory` qovluğundan `cloth-heavy.wav`, `metal-small2.wav`, `metal-small3.wav`.
- rubberduck — [50 CC0 Sci-Fi SFX](https://opengameart.org/content/50-cc0-sci-fi-sfx). `explosion_01.ogg` və `explosion_02.ogg`.

## Texniki quruluş

- `server.js` HTTP fayllarını, Socket.IO bağlantılarını və otaqları idarə edir.
- `match.js` hərəkəti, botların marşrutunu, atəş sürətini, zərəri və xalları serverdə hesablayır.
- `combat.js` yaxın zərbələri, bıçaq və qumbara uçuşunu, partlayışları hesablayır.
- `public/audio.js` səs effektlərini və məsafəyə görə stereo səslənməni idarə edir.
- `public/world.js` xəritənin ölçülərini, toqquşma və atış hesablamalarını saxlayır.
- `public/models.js` və `public/scene.js` modelləri, materialları, kameranı və radarı yaradır.
- `public/arsenal.js` silah xüsusiyyətlərini, `public/loadout.js` silah seçimini idarə edir.
- `public/game.js` menyunu, idarəetməni, səsi və serverlə sinxronlaşmanı təmin edir.

Menyu üçün yaradılmış fon şəkli oyun səhnəsindən ayrıdır. Şriftlər Inter və Anton, kitabxanalar Three.js və Socket.IO-dur. Bu müstəqil layihədə orijinal xəritə və modellər istifadə olunur.
