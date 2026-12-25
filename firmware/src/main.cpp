#include <Arduino.h>
#include <WiFi.h>
#include <WiFiUdp.h>
#include <driver/twai.h>
#include "control.h"
#if __has_include("secrets.h")
#include "secrets.h"
#elif !defined(TRAIN_PASS)
#define TRAIN_PASS ""
#endif
using namespace tren;
constexpr char ssid[]="Tren-45";
constexpr uint16_t port=4551;
WiFiUDP udp;
// The field unit requests its target and reports physical end switches, never motor PWM.
struct Packet {uint32_t nonce; uint8_t bits, version, response, reserved;};
static_assert(sizeof(Packet)==8,"protocol");
void joinNetwork(){
  if(strlen(TRAIN_PASS)<16 || strlen(TRAIN_PASS)>63)return;
  WiFi.mode(WIFI_STA); WiFi.setSleep(false);WiFi.begin(ssid,TRAIN_PASS);udp.begin(port);
}
#ifdef FIELD
constexpr int red=6, green=7, straightSwitch=0, divergeSwitch=1, gateSwitch=3;
uint32_t sent=0, lastRx=0, nonce=0;
bool pending=false, permit=false,branch=false;
// Point motor crank: about +/-16 degrees around the middle. Swap the two for a right-hand turnout.
constexpr int turnoutStraight=1680, turnoutBranch=1320;
void servo(int channel,int us){ledcWrite(channel,(uint32_t)us*16383/20000);}
void setup(){
  Serial.begin(115200);pinMode(red,OUTPUT);digitalWrite(red,HIGH);pinMode(green,OUTPUT);digitalWrite(green,LOW);
  for(int p:{straightSwitch,divergeSwitch,gateSwitch})pinMode(p,INPUT_PULLUP);
  ledcSetup(0,50,14);ledcSetup(1,50,14);ledcAttachPin(4,0);ledcAttachPin(5,1);
  // Wait for an unlocked controller before moving either servo after a reset.
  joinNetwork();
}
void loop(){
  uint32_t now=millis();
  bool straight=!digitalRead(straightSwitch),diverge=!digitalRead(divergeSwitch),down=!digitalRead(gateSwitch);
  if(WiFi.status()!=WL_CONNECTED || now-lastRx>=trainTimeout)permit=false;
  if(WiFi.status()==WL_CONNECTED && now-sent>=100){
    sent=now;nonce=esp_random();pending=true;
    Packet p{nonce,(uint8_t)(straight|(diverge<<1)|(down<<2)),2,0,0};
    udp.beginPacket(WiFi.gatewayIP(),port);udp.write((uint8_t*)&p,sizeof p);udp.endPacket();
  }
  if(udp.parsePacket()==sizeof(Packet) && udp.remoteIP()==WiFi.gatewayIP() && udp.remotePort()==port){
    Packet p{};udp.read((uint8_t*)&p,sizeof p);
    if(pending && p.nonce==nonce && p.version==2 && p.response==1 && now-sent<100){
      lastRx=now;pending=false;permit=(p.bits&4) && !(p.bits&8);
      if(!(p.bits&8)){
        branch=p.bits&1;servo(0,branch?turnoutBranch:turnoutStraight);servo(1,(p.bits&2)?1000:2000);
      }
    }
  }
  bool go=permit && down && (branch?diverge&&!straight:straight&&!diverge);
  digitalWrite(green,go);digitalWrite(red,!go);delay(2);
}
#else
bool canOK=false;
void beginBus(){
#if ROLE == 5
  twai_general_config_t general=TWAI_GENERAL_CONFIG_DEFAULT(GPIO_NUM_5,GPIO_NUM_6,TWAI_MODE_NORMAL);
#else
  twai_general_config_t general=TWAI_GENERAL_CONFIG_DEFAULT(GPIO_NUM_4,GPIO_NUM_5,TWAI_MODE_NORMAL);
#endif
  twai_timing_config_t timing=TWAI_TIMING_CONFIG_125KBITS();
  twai_filter_config_t filter=TWAI_FILTER_CONFIG_ACCEPT_ALL();
  canOK=twai_driver_install(&general,&timing,&filter)==ESP_OK && twai_start()==ESP_OK;
}
void transmit(uint32_t id,uint8_t a,uint8_t b,uint8_t c){
  if(!canOK)return;
  twai_message_t msg{};msg.identifier=id;msg.data_length_code=3;
  msg.data[0]=a;msg.data[1]=b;msg.data[2]=c;msg.ss=1;twai_transmit(&msg,0);
}
bool receive(twai_message_t &msg){
  return canOK && twai_receive(&msg,0)==ESP_OK && !msg.extd && !msg.rtr && msg.data_length_code==3;
}
#ifdef LOCO
#include <WebServer.h>
#include "panel.h"
WebServer web(80);
Controller ctl;
String token;
uint32_t sequence=0;
SemaphoreHandle_t guard;
uint8_t limits=0,sound=0;
bool camera=false, wave=false;
// Radar wagon: 19 directions, 10 degrees apart, in millimetres. 0 means nothing seen.
uint16_t sweep[19]{};
struct Node {uint8_t type;uint16_t value;uint32_t seen;};
Node nodes[32]{};
bool alive(const Node &n,uint32_t now){return n.type && now-n.seen<1600;}
// Normally closed physical traction-enable contact. Open during servicing/charging.
constexpr int enablePin=3, headlightPin=10, steamPin=1;
// 6 V N20 on a 2S pack: the 70% command limit keeps the average below 5.9 V at 8.4 V.
static_assert(maxPower==70,"recheck motor voltage");
void safety(void*){
  int applied=0;uint8_t step=0;
  for(;;){
    xSemaphoreTake(guard,portMAX_DELAY);
    ctl.tick(millis(),limits&1,limits&2,limits&4);
    if(digitalRead(enablePin))ctl.stop();
    const int target=ctl.power;const bool armed=!ctl.locked;
    if(ctl.locked){camera=false;sound=0;wave=false;}
    const bool puff=ctl.steam;
    xSemaphoreGive(guard);
    // Soft start only: every 20 ms by 1%. Stopping and slowing down stay immediate.
    applied=ramp(applied,target,++step%2==0);
    const int power=applied;
    digitalWrite(headlightPin,armed);digitalWrite(steamPin,puff);
    if(power<=0)ledcWrite(0,0);
    if(power>=0)ledcWrite(1,0);
    if(power)ledcWrite(power>0?0:1,abs(power)*255/100);
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}
void command(){
  if(!token.length()||web.header("X-Tren")!=token){web.send(403);return;}
  uint32_t n=web.arg("n").toInt();String action=web.arg("a"),value=web.arg("v");
  long v=value.toInt();
  if(action.length()!=1 || value!=String(v) || v< -maxPower || v>maxPower || (n<=sequence&&action!="X")){web.send(409);return;}
  sequence=max(sequence,n);
  const uint32_t now=millis();
  String list="[";bool speaker=false,cam=false,radar=false,tipper=false;
  for(unsigned i=1;i<32;i++){
    const Node &m=nodes[i];if(!alive(m,now))continue;
    speaker|=m.type==2;cam|=m.type==5;radar|=m.type==6;tipper|=m.type==7;
    if(list.length()>1)list+=",";
    list+="["+String(i)+","+String(m.type)+","+String(m.value)+"]";
  }
  list+="]";
  String echo="[";
  if(radar)for(int i=0;i<19;i++)echo+=(i?",":"")+String(sweep[i]);
  echo+="]";
  xSemaphoreTake(guard,portMAX_DELAY);
  if(!ctl.locked && action=="F" && speaker){sound=sound==255?1:sound+1;}
  else if(!ctl.locked && action=="C" && cam)camera=v==1;
  else if(!ctl.locked && action=="Z" && radar)wave=v==1;
  else if(action!="T" || tipper)ctl.apply(action[0],v,now);
  Controller state=ctl;bool live=camera&&!state.locked, waving=wave;
  xSemaphoreGive(guard);
  char out[320];snprintf(out,sizeof(out),"{\"online\":%d,\"lock\":%d,\"green\":%d,\"ready\":%d,\"branch\":%d,\"down\":%d,\"light\":%d,\"power\":%d,\"camera\":%d,\"enable\":%d,\"steam\":%d,\"wave\":%d,\"tip\":%d,\"level\":%d,\"nodes\":",state.trainOnline(now),state.locked,state.green,state.ready(now),state.branch,state.down,state.light,state.power,live,!digitalRead(enablePin),state.steam,waving,state.tip,state.level(now));
  web.send(200,"application/json",String(out)+list+",\"echo\":"+echo+"}");
}
void setup(){
  Serial.begin(115200);pinMode(enablePin,INPUT_PULLUP);pinMode(headlightPin,OUTPUT);digitalWrite(headlightPin,LOW);
  pinMode(steamPin,OUTPUT);digitalWrite(steamPin,LOW);
  for(int i=0;i<2;i++){ledcSetup(i,18000,8);ledcAttachPin(6+i,i);ledcWrite(i,0);}
  if(strlen(TRAIN_PASS)<16||strlen(TRAIN_PASS)>63){Serial.println("secrets.h gerekli");return;}
  beginBus();guard=xSemaphoreCreateMutex();
  if(!guard||xTaskCreate(safety,"safety",3072,nullptr,3,nullptr)!=pdPASS)abort();
  WiFi.mode(WIFI_AP);if(!WiFi.softAP(ssid,TRAIN_PASS,6,0,4))abort();
  udp.begin(port);const char* headers[]={"X-Tren"};web.collectHeaders(headers,1);
  web.on("/",HTTP_GET,[]{
    xSemaphoreTake(guard,portMAX_DELAY);ctl.stop();xSemaphoreGive(guard);
    token="";for(int i=0;i<5;i++)token+=String(esp_random(),HEX);sequence=0;
    String page(panel);page.replace("@TOKEN@",token);web.sendHeader("Cache-Control","no-store");web.send(200,"text/html; charset=utf-8",page);
  });
  web.on("/cmd",HTTP_POST,command);web.begin();Serial.println(WiFi.softAPIP());
}
void loop(){
  if(!guard){delay(100);return;}
  if(udp.parsePacket()==sizeof(Packet)){
    Packet p{};
    if(udp.read((uint8_t*)&p,sizeof p)==sizeof p && p.version==2 && !p.response){
      xSemaphoreTake(guard,portMAX_DELAY);limits=p.bits;ctl.lastTrain=millis();ctl.seen=true;
      p.bits=ctl.branch|(ctl.down<<1)|(ctl.green<<2)|(ctl.locked<<3);p.response=1;xSemaphoreGive(guard);
      udp.beginPacket(udp.remoteIP(),udp.remotePort());udp.write((uint8_t*)&p,sizeof p);udp.endPacket();
    }
  }
  twai_message_t msg{};
  if(receive(msg)){
    const uint16_t value=msg.data[1]|msg.data[2]<<8;
    if(msg.identifier>0x300 && msg.identifier<0x320 && msg.data[0]>=1 && msg.data[0]<=7)
      nodes[msg.identifier-0x300]={msg.data[0],value,millis()};
    if(msg.identifier>0x340 && msg.identifier<0x360 && msg.data[0]<19){
      sweep[msg.data[0]]=value;
      // A hand close to the radar blows the whistle, at most once every four seconds.
      static uint32_t blown=0;
      if(value && value<250 && millis()-blown>4000){
        xSemaphoreTake(guard,portMAX_DELAY);
        if(wave && !ctl.locked){sound=sound==255?1:sound+1;blown=millis();}
        xSemaphoreGive(guard);
      }
    }
  }
  static uint32_t sent=0;
  if(millis()-sent>=100){
    sent=millis();xSemaphoreTake(guard,portMAX_DELAY);
    uint8_t lamp=ctl.light,play=sound,view=camera,tip=ctl.tip;xSemaphoreGive(guard);
    transmit(0x241,lamp,play,view);transmit(0x242,tip,0,0);
  }
  web.handleClient();delay(1);
}
#else
#include "module.h"
#endif
#endif
