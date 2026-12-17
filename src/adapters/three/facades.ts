import { STOREY } from '../../domain/building-kinds';
import { REACH } from '../../domain/tiles';
import { FOG, NOISE, SKY, TOWN } from './shaders';

/* position: the height is above the building's own ground. facing: the normal, then the piece times 8 plus the style.
   look: distance along the wall, the building's own random number, the height of its top, and the ground under it. */
export const BUILDING_VERTEX = /* glsl */ `attribute vec4 facing,look; uniform float uRise; varying vec3 vP,vNn,vW; varying vec3 vF;
  void main(){ vec4 w=modelMatrix*vec4(position,1.); float made=floor(facing.w+.5), piece=floor(made/8.); vF=vec3(w.y,piece,made-piece*8.); vW=vec3(look.x*${REACH.toFixed(1)},look.y,look.z*${REACH.toFixed(1)}); if(piece>3.5) vW-=vec3(1.,0.,1.);
    w.y=look.w*${REACH.toFixed(1)}-1.+w.y*max(uRise,.05); vP=w.xyz; vNn=normalize(facing.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`;

export const BUILDING_FRAGMENT = /* glsl */ `varying vec3 vP,vNn,vW,vF; ${NOISE} ${FOG} ${SKY} ${TOWN}
  float box(vec2 k,float x0,float x1,float y0,float y1){ return step(x0,k.x)*step(k.x,x1)*step(y0,k.y)*step(k.y,y1); }
  vec3 pickWall(float s){ return s<.16?vec3(.97,.93,.86):s<.3?vec3(.95,.84,.78):s<.42?vec3(.8,.89,.88):s<.54?vec3(.98,.89,.71):s<.64?vec3(.88,.84,.93):s<.74?vec3(.96,.77,.72):s<.86?vec3(.86,.87,.88):vec3(.93,.91,.88); }
  vec3 pickSign(float s){ return s<.2?vec3(.93,.36,.42):s<.4?vec3(.22,.62,.66):s<.58?vec3(.96,.72,.3):s<.76?vec3(.93,.48,.66):s<.9?vec3(.36,.48,.72):vec3(.42,.68,.45); }
  /* A room behind a window: follow the line of sight through the glass to whichever wall, floor or ceiling it meets
     first. k is where on the window, own the room's random number, on how brightly its lamp shines. */
  vec3 roomBehind(vec2 k,vec3 D,vec3 n,float own,vec3 lamp,float on,vec3 daylight){
    vec3 d=vec3(dot(D,vec3(-n.z,0.,n.x)),D.y,max(.04,-dot(D,n))); d.xy+=vec2(1e-4); vec3 to=vec3((step(0.,d.x)-k.x)/d.x,(step(0.,d.y)-k.y)/d.y,(1.1+fract(own*3.7))/d.z); float t=min(to.z,min(to.x,to.y)); vec3 h=vec3(k,0.)+d*t;
    vec3 paint=mix(vec3(.92,.84,.74),fract(own*9.1)<.4?vec3(.74,.82,.84):vec3(.9,.72,.66),fract(own*5.3)); float shade=t==to.z?1.:t==to.y?(d.y>0.?1.05:.42):.74;
    // something against the back wall, and a picture above it
    if(t==to.z){ float at=fract(h.x*1.5+own*4.); if(h.y<.34&&at>.3) paint=mix(vec3(.34,.24,.2),vec3(.3,.36,.5),fract(own*21.)); else if(h.y>.5&&h.y<.74&&at>.44&&at<.74) paint=vec3(.25,.3,.36)+.5*vec3(fract(own*17.),fract(own*23.),fract(own*29.)); }
    vec3 off=h-vec3(.5,.9,.6); return paint*shade*(lamp*on*3./(1.+1.9*dot(off,off))+daylight*(.34/(1.+h.z*1.6)))+lamp*on*.16; }
  void main(){ vec3 n=normalize(vNn), V=normalize(cameraPosition-vP), R=reflect(-V,n); float seed=vW.y, style=vF.z, piece=vF.y, y=vF.x;
    float fine=1.-smoothstep(.022,.085,uPx), tiny=1.-smoothstep(.006,.028,uPx);
    vec3 L=c_amb*(.6+.26*n.y)+c_sun*max(0.,dot(n,uDir))*.68*sunlit(vP,n)+townLight(vP.xz+n.xz*.3,y)*(1.-.6*max(0.,n.y)), tone=pickWall(fract(seed*7.3))*(.9+.14*fract(seed*13.1)), c=tone*L; float glow=0.;
    if(piece>4.5){ // timber decks and posts, and the hulls of ships: rust red below, a painted side, a white line and a worn deck
      vec3 h; if(style<.5) h=vec3(.56,.43,.31)*(.8+.3*vn(vec2(vP.x+vP.z,vP.y*3.)*9.))*(1.-.16*step(.9,fract((vP.x+vP.z*.2)*9.))*step(.5,n.y)*fine); else { float k=fract(seed*6.1); h=k<.4?vec3(.1,.17,.31):k<.7?vec3(.13,.15,.17):vec3(.1,.27,.24); h=mix(vec3(.5,.15,.11),h,step(.13,y)); h=mix(h,vec3(.93),step(.5,y)*step(y,.54)); if(n.y>.5) h=vec3(.42,.24,.19)*(.85+.25*vn(vP.xz*5.)); }
      c=h*L; }
    else if(piece>3.5){ // a landing circle with its letter
      vec2 k=vec2(vW.x,vW.z); float r=length(k); vec3 pad=mix(vec3(.5,.52,.56),vec3(.95,.86,.4),step(.8,r)*step(r,.92));
      float h=box(k,-.34,-.2,-.4,.4)+box(k,.2,.34,-.4,.4)+box(k,-.34,.34,-.07,.07); c=mix(pad,vec3(.97),min(1.,h))*L; }
    else if(piece>2.5){ c=mix(tone,vec3(.86),.5)*L*(y>.1?1.:.9); }
    else if(piece>1.5){ float t=fract(seed*5.7); vec3 tile=style>3.5?mix(vec3(.82,.84,.86),vec3(.6,.68,.72),step(.5,t)):t<.5?vec3(.8,.46,.35):t<.66?vec3(.7,.5,.42):t<.84?vec3(.56,.56,.6):vec3(.86,.83,.78);
      float row=abs(fract(vP.y*64.)-.5); c=tile*L*(1.02-.16*smoothstep(.3,.5,row)*tiny)*(.94+.1*vn(vP.xz*11.)); }
    else if(piece>.5){ float t=fract(seed*3.9); vec3 top=t<.45?vec3(.86,.86,.87):t<.7?vec3(.74,.74,.76):t<.88?vec3(.87,.82,.75):vec3(.66,.69,.72);
      c=top*L*(.93+.06*vn(vP.xz*1.3+seed*40.)+.08*vn(vP.xz*7.+seed*13.)*fine+.05*(vn(vP.xz*61.)-.5)*tiny); c*=1.-.04*smoothstep(.45,.85,vn(vP.xz*.6+seed*70.))*fine; vec2 seam=abs(fract(vP.xz*(style>3.5?2.1:3.3)+seed*9.)-.5); c*=1.-.07*step(.478,max(seam.x,seam.y))*fine; }
    else {
      vec2 q=vec2(vW.x,y)/${STOREY.toFixed(4)}; float floorNo=floor(q.y+.001), bay=floor(q.x); vec2 k=fract(q); float own=h21(vec2(bay,floorNo)+seed*91.), lit=step(mix(.5,.64,step(1.5,style)),own)*(.55+.45*fract(own*31.7)), span=vW.z/${STOREY.toFixed(4)};
      vec3 lamp=mix(vec3(1.,.8,.52),vec3(1.,.95,.86),fract(own*7.3)), pane=mix(vec3(.2,.27,.34)*L*1.3,skyAt(abs(R)),.4+.35*pow(1.-max(dot(n,V),0.),3.)); float window=0., cover=.25; vec3 wall=tone;
      if(style<.5){ // a house: a few windows, a door, pale trim
        float has=step(.42,h21(vec2(bay,seed*31.))); window=box(k,.3,.72,.34,.8)*has; float frame=box(k,.25,.77,.28,.86)*has-window; wall=mix(wall,vec3(.98),frame);
        float door=step(floorNo,.5)*step(.86,h21(vec2(bay,seed*57.)))*box(k,.36,.66,0.,.72); wall=mix(wall,pickSign(fract(seed*23.)),door); window*=1.-door; cover=.14; }
      else if(style<1.5){ // flats: slabs, with balconies on every other bay
        float balcony=step(.5,fract((bay+floor(seed*9.))*.5))*step(.5,floorNo); float gap=box(k,.06,.94,.1,.88), rail=box(k,.04,.96,.08,.4);
        window=mix(box(k,.22,.78,.3,.84),gap*(1.-rail),balcony); wall=mix(wall,vec3(.97,.97,.98)*.96,balcony*rail*.75); wall*=1.-.3*balcony*gap*(1.-rail); wall=mix(wall,vec3(.98),step(k.y,.08)*.6); cover=.42; }
      else if(style<2.5){ // a glass tower: panes, thin bars, and a darker band at each floor
        vec3 tint=fract(seed*17.)<.4?vec3(.55,.74,.8):fract(seed*17.)<.7?vec3(.5,.62,.8):vec3(.74,.68,.62); vec2 g=fract(vec2(q.x*2.,q.y)); float bar=max(step(g.x,.06),step(g.y,.07)), band=step(g.y,.26);
        float each=.9+.2*h21(floor(vec2(q.x*2.,q.y))+seed*7.); pane=mix(tint*L*.55,skyAt(abs(R)),.42+.4*pow(1.-max(dot(n,V),0.),3.))*each; pane=mix(pane,tint*L*.42,band*.6);
        wall=mix(tint,vec3(.9),.5); window=1.-bar; lit*=1.-band; cover=.88; }
      else if(style<3.5){ // shops: glass fronts with awnings below, ordinary windows above
        float street=step(floorNo,.5); vec3 brand=pickSign(fract(seed*29.+floor(bay*.34)*.37)); float awning=street*step(.7,k.y)*step(k.y,.96); window=mix(box(k,.22,.78,.3,.82),box(k,.06,.94,.08,.66),street);
        wall=mix(wall,brand*mix(1.,.82,step(.5,fract(q.x*4.))),awning); lit=max(lit,street); glow=awning*.35; cover=.34; }
      else { // a shed: ribbed metal, roller doors, a strip of high windows
        float door=step(floorNo,.9)*step(.66,h21(vec2(floor(q.x*.5),seed*41.))); vec2 d=vec2(fract(q.x*.5),q.y); float roller=door*box(d,.14,.86,0.,1.25);
        wall=mix(tone,vec3(.86,.87,.88),.5)*(.95+.07*step(.5,fract(vW.x*16.))*tiny); wall=mix(wall,vec3(.66,.69,.72)*(.92+.1*step(.5,fract(q.y*9.))*tiny),roller); window=box(vec2(k.x,span-q.y),.1,.9,.35,.72)*step(1.7,span); lit*=.5; cover=.1; }
      wall*=.98+.05*(vn(vec2(vW.x,y)*41.)-.5)*tiny-.05*smoothstep(.5,.9,vn(vec2(vW.x*6.,y*.6+seed*9.)))*fine; vec3 near=mix(wall*L,pane,window*.92), away=mix(tone*L,pane,cover*.8); near=mix(near,lamp*.92,window*lit*uNight*.8);
      if(tiny>0.&&window>.01){ float on=lit*uNight, drawn=step(.62,fract(own*41.))*step(abs(k.x-.5),.5)*smoothstep(.16,.2,abs(k.x-.5)); vec3 daylight=c_amb*.9+c_sun*.5; vec3 inside=roomBehind(k,-V,n,own,lamp,on,daylight); inside=mix(inside,mix(vec3(.9,.86,.8),lamp,.4*on)*(daylight*.5+lamp*on*.8),drawn*.85);
        float glass=.1+.62*pow(1.-max(dot(n,V),0.),3.)+.14*(1.-uNight); inside=mix(inside,skyAt(abs(R)),glass*(style>1.5&&style<2.5?1.25:1.)); inside*=1.-.3*step(abs(k.x-.5),.011)*step(style,3.5); near=mix(near,inside,window*tiny); }
      near+=wall*glow*uNight; // further off, single windows; from afar, only whole floors and corners that are lit more than others
      float farther=smoothstep(.1,.32,uPx), bunch=h21(floor(vec2(bay*.34,floorNo*.2))+seed*37.); vec3 room=mix(vec3(1.,.76,.46),vec3(.95,.96,1.),step(.72,fract(own*13.)));
      float single=lit*box(k,.16,.84,.24,.86)*min(1.,cover*1.5), many=cover*(.3+.35*bunch); away=mix(away,room,mix(single*.95,many,farther)*uNight);
      c=mix(away,near,fine);
      c*=.74+.26*smoothstep(0.,.45,y); c*=1.-.1*(1.-smoothstep(0.,.05,vW.z-y));
      // the tallest towers wear a band of light
      float crown=(1.-smoothstep(.05,.24,vW.z-y))*smoothstep(3.6,5.,vW.z)*step(.3,fract(seed*47.)); float hue=fract(seed*61.);
      c=mix(c,(hue<.35?vec3(1.,.36,.66):hue<.6?vec3(.36,.88,1.):hue<.8?vec3(.72,.5,1.):vec3(1.,.88,.66))*1.25,crown*uNight*.9); }
    // hotels and bars where the nights are lively: washed in colour from below, with neon along the roofline
    float fall=nightFall(); if(fall>.01&&piece<.5){ float lively=townAt(vP.xz).y, pick=fract(seed*61.), own=fract(seed*83.); vec3 neon=pick<.36?vec3(1.,.22,.56):pick<.64?vec3(.12,.82,1.):pick<.82?vec3(.62,.3,1.):vec3(1.,.56,.2);
      float joins=step(.42,own)*smoothstep(.12,.4,lively)*step(.5,style)*step(style,3.5)*(1.-step(3.6,vW.z)); c+=neon*joins*fall*(tone*(.36*exp(-y*1.3)+.06)); c=min(c,vec3(1.05));
      float under=vW.z-y, tube=max(0.,1.-abs(under-.075)/max(.016,uPx*.55))*min(1.,.016/max(.006,uPx*.4)), level=step(.72,own)*step(.6,vW.z)*max(0.,1.-abs(y-${(STOREY * 1.04).toFixed(3)})/max(.012,uPx*.5))*min(1.,.014/max(.006,uPx*.4));
      c=mix(c,neon*1.55,clamp(max(tube,level)*joins*fall,0.,1.)); }
    if(piece>.5) c*=1.-uNight*(.42+.06*fall);
    c=mix(c,vec3(dot(c,vec3(.35,.5,.15)))*vec3(.86,.9,.98),uFocus*.8);
    vec3 plain=mix(c_city,c_asph,.5)*(.86+.2*max(0.,n.y)+.1*dot(n,uDir)); c=mix(c,plain,uPlain);
    gl_FragColor=vec4(haze(c,vP),1.); }`;
