# Tren

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Kullanıcının seçimi: Svelte 5 (SvelteKit değil), TypeScript, Tailwind, pnpm, svelte-spa-router ve GitHub Pages. Three.js 3D inceleme ve hat tasarımında, Anatomy etkileşimli teknik figürlerde kullanılır.

## Users

Kendi model demiryolunu üretmek isteyen kullanıcılar: lokomotif ve vagonları inceler, dosyaları indirir, hat kurar ve gereken basılı/satın alınacak parçaları hesaplar. Kullanıcı ilk prototipi şu an basamıyor; dijital tasarım ve inceleme devam edecek.

## Product Purpose

Tek bir trenin tanıtımından ziyade zamanla birçok lokomotif, vagon ve ray modülünü barındıran açık kaynak model kütüphanesi ve atölye. Başarı: gerçek model, montaj ve dosyaların bulunabilirliği; tasarlanan hattın parça listesiyle ilişkilendirilmesi.

## Capabilities and Constraints

- 45 mm açıklıklı tamamen plastik ray, bataryalı 2-4-0 lokomotif: iki akslı arka motor bojisi ve tek akslı ön döner araba; raylardan elektrik alınmaz. Motor, silindirler ve kollar birlikte döner.
- Referans fotoğraf yönü: lokomotif yan depolu tank görünümünde (kısa baca, pencere çerçeveleri); tüm 250 vagonlarda her uçta tek aks, toplam dört tekerlek. Lokomotifin önce seçilmiş döner yürüyen takımı korunur; BR80'nin birebir kopyası değil.
- 200 mm düz ray, R750 / 15° viraj; parametrik SolidCraft CAD, STL/3MF/STEP.
- Lokomotif, tender, ortak 250 vagon şasisi (kanca ve halka dahil), altı 250 vagonun gövdeleri ve şarj istasyonu tutucusu CAD prototipi olarak mevcut. Fiziksel baskı ve çalışma doğrulaması yok.
- Statik site: dosya indirme, yerel model inceleme, tarayıcıda hat tasarımı. Hesap, ödeme veya bulut kayıt servisi yok.
- Vagonlar arası aksesuar elektriği ve aydınlatma planlanıyor; mekanik kablo geçişi hazırlanıyor. Aksesuar gerilimi, konektör ve akım sınırı henüz seçilmedi.
- Şarj istasyonunun mekaniği (döner kollar, lama tutucusu) CAD'de; elektronik kontrol, şarj devresi ve emniyet davranışları plan aşamasında, çalışan donanım gibi sunulmaz.

## Brand Commitments

Kullanıcı önceki turuncu afiş/uzun tanıtım sayfasını reddetti. 4 Kasım 2026'da açık mavi-gri atölye, solda dar menü, büyük Anatomy figürü, sağda parça listesi ve model kataloğu yönünü açıkça onayladı. Paylaştığı Nexblok referansı yerleşim ve yoğunluk için; LEGO markası/ürünleri kopyalanmaz. Anatomy figürleri korunur ve görsel dilin merkezindedir.

## Evidence on Hand

`cad/parts.json`, gerçek CAD çıktıları ve ölçümler; `site/figures/` içinde dokuz etkileşimli Anatomy figürü. `cad/renders/` içinde gerçek model renderları. Test edilmemiş prototipleri üretime hazır veya güvenli çalışan sistem diye sunmamak gerekir.

## Product Principles

1. Önce model ve montaj, sonra tanıtım metni.
2. Sayılar CAD'den; doğrulanmayan özellikler açıkça prototip/plan.
3. Çoklu model kataloğu ve ortak parça standardı büyümeye hazır olmalı.
4. Kanca ve halka (lokomotif–tender arasında çeki kolu) yük taşır; elektrik ara kablosu ayrı servis payıyla yönlendirilir.

## Revizyon · 5 Kasım 2026

- Ad **Tren** (repo adı), logo Lucide `train-track`; site, README ve favicon'da aynı.
- Palet maviden sıcak kum/krem + işaret sarısına çevrildi (kullanıcı isteği).
- Standart vagon 250 × 90 mm; altı vagon tipi (yolcu, enerji, radar, şarj, ses, gözlem). Hepsi TrenBus (BAT+, CAN-H, CAN-L, GND) kullanır: `docs/standart.md`. (Bu revizyondaki T45 kuplörü 6 Kasım'da çeki kolu + ara kabloyla, uzun çeki kolu da 7 Kasım'da kanca + düşen halkayla değiştirildi.)
- Yeni vagonların çizimleri hazır; CAD dosyaları üretilene kadar "CAD sırada" olarak işaretlenir ve indirme/3D sunulmaz. (6 Kasım: altısının da CAD'i üretildi.)

## Revizyon · 6 Kasım 2026

- Şarj 250 yan cebinden kapı gibi açılan üst (+) / alt (−) iki kolla istasyondaki iki pirinç lamaya basar (kullanıcı fikri); kapalıyken kollar gövdeden taşmaz. Alt pabuçlar ve çatı kolu kaldırıldı.
- Hat tasarlayıcısında araçlar gerçek pivotlarına oturur ve bağlantı ölçüsüyle dizilir. (Ara adımda gövdesi gelmeyen vagonlar taslak gövdeyle gösterildi; Faz 4c'de hepsi gerçek montaja geçti.)
- Vagonlar arası T45 otomatik kuplörü bırakıldı (kullanıcı: "fazla küçükçe"); araçlar tek parça çeki koluyla, TrenBus 4 pinli ara kabloyla bağlanır.
- Uzun (116 mm) çeki kolu bırakıldı (kullanıcı: "upuzun çubuk çıkmış, pek güzel olmamış"); 250 vagonlar ve tender arkası kısa kanca + düşen halkayla bağlanır.
- Altı 250 vagonun gövdeleri CAD'e alındı (Faz 4c); hat tasarlayıcısında artık hepsi gerçek montajla görünür.
