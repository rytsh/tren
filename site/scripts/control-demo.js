// Offline demonstration only. Shadow fetch inside the sandboxed firmware preview.
const fetch = (()=>{
  const state={online:1,enable:1,lock:1,branch:0,green:0,ready:1,down:1,power:0,light:0,camera:0,steam:0,wave:0,tip:0,level:1,
    nodes:[[1,1,0],[2,2,0],[3,3,7620],[4,3,7470],[5,4,1],[6,5,20],[7,6,430],[8,7,0]]};
  let deadline=0, tipped=0;
  return async (_,options)=>{
    const action=options.body.get('a'), value=Number(options.body.get('v'));
    if(action==='A') state.lock=0;
    if(action==='X') Object.assign(state,{lock:1,power:0,green:0,light:0,camera:0,steam:0,wave:0,tip:0});
    if(!state.lock){
      if((action==='S'||action==='B')&&!state.green){
        state[action==='S'?'branch':'down']=value;
        deadline=Date.now()+1500;
      }
      state.ready=state.down && Date.now()>=deadline;
      if(action==='R') state.green=0;
      if(action==='G' && state.ready) state.green=1;
      if(action==='L') state.light=value;
      if(action==='C') state.camera=value;
      if(action==='M') state.steam=value;
      if(action==='Z') state.wave=value;
      if(action==='T' && !state.power && value!==state.tip){state.tip=value;tipped=Date.now();}
      if(action==='P' && state.green && state.level) state.power=value;
      if(!state.green||action==='H') state.power=0;
    }
    const turning=Date.now()-tipped<2000;
    state.level=!state.tip && !turning;
    state.nodes[7][2]=turning?3:state.tip;
    state.nodes[0][2]=state.light;
    const t=Date.now()/900;
    state.echo=Array.from({length:19},(_,i)=>i>2&&i<6?Math.round(620+40*Math.sin(t+i)):Math.abs(i-13)<2?Math.round(360+140*Math.sin(t)):0);
    state.nodes[6][2]=Math.min(...state.echo.filter(Boolean));
    return {ok:true,json:async()=>({...state})};
  };
})();
