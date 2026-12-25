import type { Model, ModelId } from './catalog';
import { PLAY_PARTS } from './playParts';

export const classicName = (model: Model) => model.assembly!.replace(/_montaj$/, '');

type Part = [file: string, label: string, quantity: number];
const wheels: Part = ['tekerlek_vagon', 'Kollu tekerlek Ø42', 4];
const play = (id: string): Part[] => [...PLAY_PARTS[id] as Part[], wheels];
const loco: Part = ['tabla_lok_tender', 'Lokomotif ve tender panoları', 1];
const windows: Part = ['tabla_gozlem_enerji', 'Gözlem ve Enerji panoları', 1];
const service: Part = ['tabla_ses_sarj_radar', 'Ses, Şarj ve Radar süsleri', 1];
export const classic: Record<ModelId, {note:string; parts:Part[]; plates:Part[]}> = {
  'bd-040': {
    note: 'Bakır renkli borular kazanın iki yanında, göstergeler kabinin içinde. Önce küçük BD 240 plakasında renk geçişini dene. N20 bojisi standart motor bojisinin yerine geçer. Buhar kazanı, baca ve su kapağı standart üçlünün yerine basılır.',
    parts: [['lok_plaka','BD 240 plakası',2],['lok_depo','Yan depo panosu',2],['lok_kilit','Ön kapak kilidi',1],
      ['lok_merdiven','Kabin merdiveni',2],['lok_kumanda','Gösterge paneli',1],
      ...[32,66,56].map((n):Part=>[`lok_boru_${n}`,`Kazan borusu · ${n} mm`,2]),
      ['tekerlek_lok','Kranklı kollu tekerlek Ø42',4],['tekerlek_on','Ön tekerlek Ø28',2],
      ['lok_kazan_buhar','Buhar kazanı, altı açık',1],['lok_baca_buhar','Delikli baca',1],['lok_su_kapagi','Kum domu, su kapağı',1],
      ['buhar_depo','Su deposu',1],['buhar_kapak','Depo kapağı ve buhar odası',1],['buhar_halka','Disk halkası',1],['lok_kabin','Kabin',1],
      ['lok_boji_n20','N20 motor bojisi',1],['n20_kapak','N20 motor kapağı',1],['n20_pinyon','N20 motor dişlisi',1],['n20_aks_disli','N20 aks dişlisi',2],['n20_ara_disli','Ara dişli',2]],
    plates:[loco,['tabla_lok_ek','Merdivenler ve göstergeler',1],['tabla_boru','Altı kazan borusu',1]]
  },
  'tender-160': {note:'Kömür dokusunu sökülebilir kapağın üstüne ortala. Pil bölmesini açabilmek için yalnızca kapağa yapıştır.', parts:[['tender_pano','Kanatlı teker panosu',2],['tender_komur','Kömür yükü',1],wheels], plates:[loco]},
  'yolcu-250': {note:'Sekiz pencereyi birlikte hizala. Kapıları gövdedeki sığ yuvalara oturt.', parts:[['yolcu_pano','Pencere panosu',2],['yolcu_kapi','Kapı',4],['yolcu_govde','Cam kanalı destekli gövde',1],wheels], plates:[['tabla_yolcu','Panolar ve kapılar',1]]},
  'enerji-250': {note:'Panoları havalandırma yarıklarına göre hizala. Gösterge açıklığı bir yüzde kullanılır.',parts:[['enerji_pano','Panjur panosu',2],['enerji_govde','Enerji gövdesi',1],wheels],plates:[windows]},
  'gozlem-250': {note:'Beş geniş pencereyi hizala. Balkon tarafındaki korkuluğu açık bırak.', parts:[['gozlem_pano','Pencere panosu',2],['gozlem_govde','Cam kanalı destekli gövde',1],wheels], plates:[windows]},
  'ses-250': {note:'Çerçeveleri hoparlör yarıklarına ortala. Amfi kızağını ayrı bas ve platforma sabitle.', parts:[['ses_cerceve','Hoparlör çerçevesi',4],['ses_kapi','Bagaj kapısı',4],['ses_govde','Ses gövdesi',1],['ses_kizak','Amfi kızağı',1],wheels],plates:[service]},
  'sarj-250': {note:'Kızağı platformun altına dört M3 × 10 vidayla tak. Üç pirinç şeridi uçlarındaki yarıklara bük, iki mıknatısı aynı kutup aşağı bakacak şekilde yapıştır.',parts:[['sarj_pano','Şimşek panosu',1],...PLAY_PARTS['sarj-250'] as Part[],wheels],plates:[service]},
  'radar-250': {note:'İki panoyu antenin sabit kaidesine tak. Ön TrenBus tutucusunu platform ucundan 9 mm içeride ortala. Kabloyu iki kapağın altından geçir. Döner tablanın hareketini kontrol et.',parts:[['radar_pano','Anten kaidesi panosu',2],['radar_kabin','Ön duvarı düzeltilmiş kabin',1],['radar_on_yuva','TrenBus ön yuva tutucusu',1],['radar_servo_kaide','Servolu radar kaidesi',1],['radar_servo_tabla','Döner tabla',1],['radar_sensor_canak','Sensörlü çanak',1],['radar_kablo_on','Ön kablo kapağı',1],['radar_kablo_arka','Arka kablo kapağı',1],wheels],plates:[service]},
  'bos-250': {note:'Önce küçük numuneyi bas ve gerçek LEGO parçasının en iyi oturduğu düğme çapını seç. Tabanı ortak 250 platformuna alttan dört M3 × 8 ile bağla. Önce kabloyu tabanın altındaki kanala yatır. Köşedeki prize ışık veya motor takabilirsin.', parts:[['oyun_lego_numune','Düğme çapı numunesi',1], ...play('bos-250')], plates:[]},
  'sise-250': {note:'Yuvaya önce boş bir şişe koyup dene. İnce şişelerde halkayı yuvaya indir, üst dudağından tutup çıkar. Dolu iki şişeyle tren ağırlaşır ve devrilme riski artar; yavaş sür, virajı elle kontrol et.', parts:[...play('sise-250'),['oyun_sise_ince_58','İnce şişe halkası Ø58, isteğe bağlı',2],['oyun_sise_ince_53','İnce kutu halkası Ø53, isteğe bağlı',2]], plates:[]},
  'damper-250': {note:'Kasayı arkada M4 × 16 vidayla as. Önde kasa dişlisinin milini ayaktan geçirip kare ucunu kasaya oturt, M3 × 25 vidayla çek. Dişlileri takmadan önce servoyu orta konuma getir, kasayı düz tut.', parts:play('damper-250'), plates:[]},
  'ikram-250': {note:'Kaseleri tepsiden ayır ve ayrı yıka. Baskı yüzeyi gıda için uygun sayılmaz; yiyeceği kağıt kapsül içinde koy.', parts:play('ikram-250'), plates:[]},
  'telefon-250': {note:'Telefonu yarığa yan yatırarak koy. İlk denemeyi telefon yerine aynı ağırlıkta bir kitapla yap.', parts:play('telefon-250'), plates:[]}
};
