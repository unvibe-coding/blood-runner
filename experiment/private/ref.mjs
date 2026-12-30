// Private JavaScript reference of SPEC.md. Only used to prove the tests can be passed. Never shown to the runs.
const DT=1/120,JV=560,GH=1200,GC=3600,GF=2200,MF=900,COY=.09,BUF=.12,FOOT=14,BH=44,SU=12,BUGH=26,BS=30,BV=460,IR=14,DY=-120,H=JV*JV/(2*GH);
const speedAt=d=>Math.min(340,190+d/200);
const PREV=12,BUFT=13,COYT=14,BNC=15,RNG=16,MADE=17;
export function makeRef(){
  const S=new Float64Array(320).fill(NaN);
  const rnd=()=>{let s=(S[RNG]+0x6D2B79F5)>>>0;S[RNG]=s;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const rr=(a,b)=>a+(b-a)*rnd();
  function make(i,a){ // pillar i after pillar a
    const A=32+8*a,B=32+8*i,ax1=S[A+1],at=S[A+2];
    const dA=S[7]+(ax1-S[2]),v=speedAt(dA),k=Math.min(1,dA/30000);
    const top=Math.min(140,Math.max(0,rr(at-(40+50*k),at+30+30*k))),rise=top-at;
    const air=JV/GH+Math.sqrt(2*(H-rise)/GF),reach=v*air,gap=reach*rr(.35+.15*k,.55+.2*k);
    const x0=ax1+gap,bug=S[MADE]>=2&&rnd()<.25+.35*k;S[MADE]++;
    let w=v*rr(1.3-.4*k,2-.6*k);if(bug)w=Math.max(w,1.5*v+60);
    const mn=x0+.6*v,mx=x0+w-.9*v;
    S.set([x0,x0+w,top,bug?1:0,bug?rr(mn,mx):0,rnd()<.5?-1:1,bug?mn:0,bug?mx:0],B);
    const arc=rnd()<.7,sx=ax1-(reach-gap)/2,tu=JV/GH;
    [.3,.45,.6,.75].forEach((f,j)=>{const t=f*air,h=t<tu?JV*t-GH*t*t/2:H-GF*(t-tu)**2/2;S.set(arc?[sx+v*t,at+h+BH/2,1]:[0,0,0],128+3*(4*i+j))});
  }
  const right=()=>{let b=0;for(let i=1;i<12;i++)if(S[33+8*i]>S[33+8*b])b=i;return b};
  const under=(p)=>S[2]+FOOT>S[p]&&S[2]-FOOT<S[p+1];
  function init(seed,wait){
    S.fill(0);S[1]=wait?0:1;S[5]=1;S[6]=190;S[RNG]=Math.imul(seed>>>0,2654435761)>>>0;
    S.set([-600,wait?700:420,0,0,0,1,0,0],32);
    for(let i=1;i<12;i++)make(i,i-1);
  }
  function step(held){
    S[10]=0;if(S[1]===2)return;
    S[0]+=DT;const press=held&&!S[PREV];S[PREV]=held?1:0;if(press)S[BUFT]=BUF;
    if(S[1]===0&&press)S[1]=1;
    if(S[BUFT]>0&&(S[5]||S[COYT]>0)){S[4]=JV;S[5]=0;S[10]+=1;S[BUFT]=0;S[COYT]=0;S[BNC]=0}
    const v=S[6]=speedAt(S[7]),m=v*DT,ox=S[2];
    if(S[1]===0){for(let i=0;i<12;i++){const p=32+8*i;if(under(p)&&S[5]&&S[p+2]===S[3])S[p+1]+=m;else for(const q of[0,1,4,6,7])S[p+q]+=m}for(let j=0;j<48;j++)S[128+3*j]+=m}
    S[2]+=m;
    for(let i=0;i<12;i++){const p=32+8*i;if(under(p)&&S[3]<S[p+2]-SU)S[2]=S[p]-FOOT}
    if(S[1]===1)S[7]+=S[2]-ox;
    if(S[5]){let ok=false;for(let i=0;i<12;i++){const p=32+8*i;if(under(p)&&S[p+2]===S[3])ok=true}if(!ok){S[5]=0;S[COYT]=COY}}
    if(!S[5]){
      const g=S[4]>0?(held||S[BNC]?GH:GC):GF;S[4]=Math.max(-MF,S[4]-g*DT);S[3]+=S[4]*DT;
      if(S[4]<=0)for(let i=0;i<12;i++){const p=32+8*i;if(under(p)&&S[3]<=S[p+2]&&S[3]>=S[p+2]-SU){S[3]=S[p+2];S[4]=0;S[5]=1;S[10]+=2;S[BNC]=0;S[COYT]=0;break}}
    }
    S[BUFT]=Math.max(0,S[BUFT]-DT);S[COYT]=Math.max(0,S[COYT]-DT);
    let dead=0;
    for(let i=0;i<12;i++){const p=32+8*i;if(S[p+3]!==1)continue;
      S[p+4]+=S[p+5]*BS*DT;if(S[p+4]>=S[p+7]){S[p+4]=S[p+7];S[p+5]=-1}else if(S[p+4]<=S[p+6]){S[p+4]=S[p+6];S[p+5]=1}
      const dx=Math.abs(S[2]-S[p+4]),t=S[p+2];
      if(S[3]<t+BUGH&&S[3]+BH>t){if(!S[5]&&S[4]<0&&S[3]>=t+BUGH-14&&dx<34){S[p+3]=2;S[4]=BV;S[10]+=8;S[BNC]=1}else if(dx<26)dead=2}
    }
    for(let j=0;j<48;j++){const q=128+3*j;if(S[q+2]===1&&Math.abs(S[2]-S[q])<FOOT+IR&&S[q+1]>S[3]-IR&&S[q+1]<S[3]+BH+IR){S[q+2]=2;S[8]++;if(!(S[10]&4))S[10]+=4}}
    if(!dead&&S[3]<DY)dead=1;
    if(dead){S[1]=2;S[11]=dead;S[10]+=16}
    S[9]=Math.floor(S[7]/10)+5*S[8];
    if(!dead)for(let i=0;i<12;i++)if(S[33+8*i]<S[2]-400)make(i,right());
  }
  return{init,step,get S(){return S}};
}
