#pragma once
#include <stdint.h>

namespace tren {
constexpr uint32_t phoneTimeout=650, trainTimeout=400, settleTime=1500;
constexpr uint32_t steamTime=120000, tipTime=2500;
constexpr int maxPower=70;
inline int ramp(int from,int to,bool due){
  if(!to || from*to<0) return 0;
  const int a=from<0?-from:from, b=to<0?-to:to;
  if(b<=a || !due) return b<=a ? to : from;
  return to>0 ? a+1 : -(a+1);
}
struct Controller {
  bool branch=false, down=true, green=false, light=false, steam=false, locked=true;
  int power=0;
  // Tipper wagon: 0 level, 1 left, 2 right.
  int tip=0;
  uint32_t lastTip=0;
  uint32_t changed=0, lastPhone=0, lastTrain=0;
  uint32_t lastMotion=0, steamSince=0;
  bool moving=false;
  bool seen=false, confirmed=false;
  bool trainOnline(uint32_t now) const { return seen && now-lastTrain < trainTimeout; }
  bool ready(uint32_t now) const { return down && confirmed && now-changed>=settleTime && trainOnline(now); }
  bool level(uint32_t now) const { return !tip && (!lastTip || now-lastTip>=tipTime); }
  void stop() { tip=0; power=0; green=false; locked=true; light=false; steam=false; }
  void tick(uint32_t now, bool straightLimit, bool branchLimit, bool gateLimit) {
    confirmed=(branch ? branchLimit && !straightLimit : straightLimit && !branchLimit) && gateLimit;
    if (now-lastPhone>=phoneTimeout || !trainOnline(now) || (green && !ready(now))) stop();
    // The disc must not run dry: one puff session is limited, then it has to be asked for again.
    if (tip) lastTip=now;
    if (steam && now-steamSince>=steamTime) steam=false;
  }
  bool apply(char action, int value, uint32_t now) {
    if(action=='X'){stop();return true;}
    if(action=='A' && trainOnline(now)){stop();locked=false;lastPhone=now;return true;}
    if(locked) return false;
    switch(action){
      case 'H': power=0;break;
      case 'S': case 'B':
        if(power || green || (moving && now-lastMotion<settleTime) || (value!=0 && value!=1)) return false;
        if(action=='S') branch=value; else down=value;
        changed=now;confirmed=false;break;
      case 'G': if(!ready(now)) return false;green=true;break;
      case 'R': green=false;power=0;break;
      case 'L': light=value==1;break;
      case 'M': if(value==1 && !steam) steamSince=now; steam=value==1;break;
      case 'T':
        if(power || (moving && now-lastMotion<settleTime) || value<0 || value>2) return false;
        if(value!=tip) lastTip=now;
        tip=value;break;
      case 'P':
        if(value && (!level(now) || !green || !ready(now) || value>maxPower || value< -maxPower || power*value<0)) return false;
        power=value;if(power){lastMotion=now;moving=true;}break;
      default: return false;
    }
    lastPhone=now;return true;
  }
};
}
