#include "include/control.h"
#include <cassert>
int main(){
  using tren::ramp;
  assert(ramp(0,40,true)==1 && ramp(0,-40,true)==-1 && ramp(5,40,false)==5);
  assert(ramp(40,0,false)==0 && ramp(40,20,false)==20 && ramp(20,-20,true)==0 && ramp(40,40,true)==40);
  tren::Controller c;
  assert(!c.apply('A',1,0));c.seen=true;c.lastTrain=2000;
  assert(c.apply('A',1,2000));c.tick(2010,true,true,true);
  assert(!c.apply('G',1,2010));c.tick(2020,true,false,true);
  assert(c.apply('G',1,2021));assert(c.apply('P',40,2030));
  assert(!c.apply('P',-40,2031));assert(!c.apply('S',1,2040));
  c.tick(2050,true,false,false);assert(c.locked && !c.green && !c.power);
  c.apply('A',1,2051);assert(!c.apply('S',1,2052));
  c.lastTrain=3000;c.tick(3000,false,true,true);assert(c.locked);
  c.apply('A',1,3001);c.tick(3401,false,true,true);assert(c.locked);
  c.lastTrain=4000;c.apply('A',1,4001);assert(c.apply('S',1,4002));
  c.tick(4003,false,true,true);assert(!c.apply('G',1,4004));
  c.lastPhone=c.lastTrain=5600;c.tick(5600,false,true,true);assert(c.apply('G',1,5601));
  assert(c.apply('P',20,5602));c.apply('H',0,5603);assert(!c.power);
  assert(c.apply('M',1,5603) && c.steam);c.lastTrain=5700;c.tick(5700,false,true,true);assert(c.steam);
  c.lastPhone=c.lastTrain=5603+tren::steamTime;c.tick(c.lastPhone,false,true,true);assert(!c.steam && !c.locked);
  // Tipper: only at standstill, and no driving until the tub is level again.
  c.apply('X',0,130000);c.lastTrain=130000;assert(c.apply('A',1,130000));
  assert(c.apply('T',1,130001));assert(!c.apply('T',3,130002));
  c.lastPhone=c.lastTrain=130100;c.tick(130100,false,true,true);
  assert(c.apply('G',1,130101) && !c.apply('P',20,130102));
  assert(c.apply('T',0,130103) && !c.apply('P',20,130104));
  c.lastPhone=c.lastTrain=132700;c.tick(132700,false,true,true);
  assert(c.apply('P',20,132701) && !c.apply('T',2,132702));
  c.stop();assert(!c.tip);
  c.apply('X',0,5604);assert(!c.apply('P',20,5605));
}
