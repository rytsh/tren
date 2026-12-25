import { decode, encode, rebuild, type Piece, type PieceKind, type Pose } from './track';

/** A planning turnout occupies two consecutive straight slots. The diverging leg
 * follows two 15° arcs, clearing the straight centreline by 100.48 mm. */
export interface Turnout {
  at: number;
  side: 'left' | 'right';
  tail: PieceKind[];
}

export function writeBranches(branches: Turnout[], active: number) {
  return branches.map((b,i)=>`${b.at}${b.side==='left'?'A':'B'}${active===i?'!':''}${encode(b.tail)}`).join('.');
}

export function readBranches(main: PieceKind[], text: string) {
  const branches:Turnout[]=[];
  let active=-1, size=main.length;
  for (const token of text.slice(0,4096).split('.')) {
    const match = /^(\d{1,3})(A|B)(!?)([SLRTKIGD]*)$/.exec(token);
    if (!match) continue;
    const at = Number(match[1]);
    if (main[at]!=='straight' || main[at+1]!=='straight' || branches.some(b=>Math.abs(b.at-at)<2)) continue;
    const tail=decode(match[4]);
    if (size+tail.length>500) continue;
    size+=tail.length;
    if(match[3]) active=branches.length;
    branches.push({at,side:match[2]==='A'?'left':'right',tail});
  }
  return {branches,active};
}

export function network(kinds: PieceKind[], branches: Turnout[], active: number, origin?: Pose) {
  const main=rebuild(kinds,origin);
  const all:Piece[]=[...main];
  const slots=new Set<number>();
  const legs=branches.map((b,i)=>{
    const curve=b.side==='left'?'curveLeft':'curveRight';
    const leg=rebuild([curve,curve,...b.tail],main[b.at].start);
    main[b.at].slide=`${b.side==='left'?'sol':'sag'}${active===i?1:0}`;
    for(let j=0;j<2;j++) {
      slots.add(b.at+j);
      main[b.at+j].turnout=active!==i;
      leg[j].turnout=active===i;
    }
    for(const piece of leg){piece.id=all.length;all.push(piece);}
    leg[leg.length-1].sidingEnd=true;
    return leg;
  });
  const route=active<0 ? main : [...main.slice(0,branches[active].at),...legs[active]];
  const stock=all.filter(p=>p.turnout===undefined);
  return {main,legs,all,route,slots,stock,modules:stock.length+branches.length};
}
