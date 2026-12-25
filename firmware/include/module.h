#pragma once
static_assert(NODE_ID>=1 && NODE_ID<32,"TrenBus ID must be unique, 1..31");
static_assert(ROLE>=1 && ROLE<=7,"Unknown module");
uint32_t lastFrame=0;
bool enabled=false;
#if ROLE==2
// DFPlayer Mini: commands only. Audio comes from the owner's microSD.
void player(uint8_t op,uint16_t value){
  const uint16_t check=0-(0xff+6+op+(value>>8)+(value&255));
  uint8_t bytes[]={0x7e,0xff,6,op,0,(uint8_t)(value>>8),(uint8_t)value,(uint8_t)(check>>8),(uint8_t)check,0xef};
  Serial1.write(bytes,sizeof bytes);
}
#elif ROLE==6
// Radar wagon: 9 g servo turns a VL53L1X. Sweeps 180 degrees; J5 A = servo, B/C = I2C.
#include <Wire.h>
#include <VL53L1X.h>
VL53L1X eye;
bool eyeOK=false;
void aim(int step){ledcWrite(0,(uint32_t)(500+step*2000/18)*16383/20000);}
#elif ROLE==7
// Tipper wagon: metal-gear 9 g servo on J5 A, 30:21 gears. 930 us is about 84 degrees at the servo, 120 at the tub.
constexpr int tubLevel=1500, tubTravel=930;
int tubAt=tubLevel, tubGoal=tubLevel;
void tub(int us){ledcWrite(0,(uint32_t)us*16383/20000);}
#elif ROLE==5
#include <esp_camera.h>
#include <WebServer.h>
WebServer images(80);
bool cameraOK=false;
void startCamera(){
  camera_config_t cfg{};
  cfg.pin_pwdn=-1;cfg.pin_reset=-1;cfg.pin_xclk=10;
  cfg.pin_sccb_sda=40;cfg.pin_sccb_scl=39;
  cfg.pin_d0=15;cfg.pin_d1=17;cfg.pin_d2=18;cfg.pin_d3=16;
  cfg.pin_d4=14;cfg.pin_d5=12;cfg.pin_d6=11;cfg.pin_d7=48;
  cfg.pin_vsync=38;cfg.pin_href=47;cfg.pin_pclk=13;
  cfg.xclk_freq_hz=20000000;cfg.ledc_timer=LEDC_TIMER_0;cfg.ledc_channel=LEDC_CHANNEL_0;
  cfg.pixel_format=PIXFORMAT_JPEG;cfg.frame_size=FRAMESIZE_QVGA;cfg.jpeg_quality=14;
  cfg.fb_count=1;cfg.fb_location=CAMERA_FB_IN_PSRAM;
  cameraOK=esp_camera_init(&cfg)==ESP_OK;
  if(!cameraOK)return;
  joinNetwork();
  images.on("/frame.jpg",HTTP_GET,[]{
    if(!enabled || millis()-lastFrame>=600){images.send(403);return;}
    auto frame=esp_camera_fb_get();
    if(!frame){images.send(503);return;}
    images.sendHeader("Cache-Control","no-store");
    images.setContentLength(frame->len);images.send(200,"image/jpeg","");
    images.client().write(frame->buf,frame->len);esp_camera_fb_return(frame);
  });
  images.begin();
}
#endif

void setup(){
  Serial.begin(115200);beginBus();
#if ROLE==1
  pinMode(6,OUTPUT);digitalWrite(6,LOW);
#elif ROLE==2
  Serial1.begin(9600,SERIAL_8N1,7,6);delay(1800);player(6,10);
#elif ROLE==3
  analogSetPinAttenuation(0,ADC_11db);
#elif ROLE==4
  // Two optocouplers on the USB-C charger: LED output and USB 5 V. No output to the cells.
  pinMode(0,INPUT_PULLUP);pinMode(1,INPUT_PULLUP);
#elif ROLE==6
  ledcSetup(0,50,14);ledcAttachPin(6,0);aim(9);
  Wire.begin(0,1);Wire.setClock(400000);eye.setTimeout(80);
  eyeOK=eye.init();
  if(eyeOK){eye.setDistanceMode(VL53L1X::Short);eye.setMeasurementTimingBudget(33000);eye.setROISize(8,8);}
#elif ROLE==7
  ledcSetup(0,50,14);tub(tubLevel);ledcAttachPin(6,0);
#elif ROLE==5
  startCamera();
#endif
}
void loop(){
  twai_message_t msg{};
  if(receive(msg) && msg.identifier==0x241){
#if ROLE==1
    enabled=msg.data[0]==1;digitalWrite(6,enabled);
#elif ROLE==2
    static int previous=-1;
    const int next=msg.data[1];
    if(!next && enabled){player(0x16,0);enabled=false;}
    if(next && previous>=0 && next!=previous && millis()-lastFrame<600){player(0x12,1);enabled=true;}
    previous=next;
#elif ROLE==5
    enabled=msg.data[2]==1;
#endif
    lastFrame=millis();
  }
#if ROLE==7
  if(msg.identifier==0x242 && msg.data_length_code==3){
    tubGoal=msg.data[0]==1?tubLevel-tubTravel:msg.data[0]==2?tubLevel+tubTravel:tubLevel;
    lastFrame=millis();
  }
  // Lost locomotive: swing back to level. About two seconds for a full tip, never a jerk.
  if(millis()-lastFrame>=600)tubGoal=tubLevel;
  static uint32_t stepped=0;
  if(tubAt!=tubGoal && millis()-stepped>=20){
    stepped=millis();tubAt+=constrain(tubGoal-tubAt,-10,10);tub(tubAt);
  }
#endif
  if(enabled && millis()-lastFrame>=600){
    enabled=false;
#if ROLE==1
    digitalWrite(6,LOW);
#elif ROLE==2
    player(0x16,0);
#endif
  }
#if ROLE==6
  // Move, settle, measure once, report, next. The servo is never blocked by a slow reading.
  static int step=9,way=1;static uint32_t moved=0;static uint16_t nearest=0,best=0;
  if(eyeOK && millis()-moved>=90){
    const uint16_t mm=eye.readSingle();
    const uint16_t seen=!eye.timeoutOccurred() && eye.ranging_data.range_status==VL53L1X::RangeValid && mm<1300 ? mm : 0;
    transmit(0x340+NODE_ID,step,seen&255,seen>>8);
    if(seen && (!best || seen<best))best=seen;
    if(step+way<0 || step+way>18){way=-way;nearest=best;best=0;}
    step+=way;aim(step);moved=millis();
  }
#elif ROLE==4
  static uint32_t flips=0,window=0;static bool led=false,blinking=false;
  if(digitalRead(0)!=led){led=!led;flips++;}
  if(millis()-window>=3000){blinking=flips>=4;flips=0;window=millis();}
#endif
  static uint32_t sent=0;
  if(millis()-sent>=500){
    sent=millis();uint16_t value=enabled;
#if ROLE==3
    // 33k above / 10k below. Report terminal millivolts, not state of charge.
    uint32_t sum=0;for(int i=0;i<16;i++)sum+=analogReadMilliVolts(0);
    value=sum*43/160;
#elif ROLE==4
    // 0 USB yok, 1 şarj oluyor, 2 tamamlandı, 3 hata (LED yanıp sönüyor).
    value=digitalRead(1)?0:blinking?3:!digitalRead(0)?1:2;
#elif ROLE==7
    // 0 düz, 1 sol, 2 sağ, 3 hareket ediyor. Servo konumu ölçülmez.
    value=tubAt!=tubGoal?3:tubAt==tubLevel?0:tubAt<tubLevel?1:2;
#elif ROLE==6
    value=eyeOK?nearest:65535;
#elif ROLE==5
    value=cameraOK && WiFi.status()==WL_CONNECTED ? WiFi.localIP()[3] : 0;
#endif
    transmit(0x300+NODE_ID,ROLE,value&255,value>>8);
  }
#if ROLE==5
  if(cameraOK)images.handleClient();
#endif
  delay(2);
}
