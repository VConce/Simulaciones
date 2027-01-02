(function () {
  "use strict";
  const pi = Math.PI;
  const TAU = 2 * pi;
  const colors = { ink: "#1c4544", white: "#fcfff5", green: "#246151", coral: "#b44d36", gold: "#f7c775", mint: "#9ac8b2" };
  const add = (a, b) => a.map((x, i) => x + b[i]);
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const mul = (a, s) => a.map(x => x * s);
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const cross = ([x,y,z], [a,b,c]) => [y*c-z*b, z*a-x*c, x*b-y*a];
  const unit = a => mul(a, 1 / Math.hypot(...a));

  function hull(vertices) {
    const faces = [], visited = new Set();
    for (let i = 0; i < vertices.length; i++) for (let j = i + 1; j < vertices.length; j++) {
      for (let k = j + 1; k < vertices.length; k++) {
        const n = cross(sub(vertices[j], vertices[i]), sub(vertices[k], vertices[i]));
        if (Math.hypot(...n) < 1e-7) continue;
        let normal = unit(n);
        let d = dot(normal, vertices[i]);
        if (d < 0) { normal = mul(normal, -1); d = -d; }
        const distances = vertices.map(v => dot(normal, v) - d);
        if (distances.some(x => x > 1e-6)) continue;
        const inds = distances.flatMap((x, ix) => Math.abs(x) < 1e-6 ? [ix] : []);
        const key = inds.join(",");
        if (visited.has(key)) continue;
        visited.add(key);
        const center = mul(inds.map(ix => vertices[ix]).reduce(add), 1 / inds.length);
        const a = unit(sub(vertices[inds[0]], center)), b = cross(normal, a);
        inds.sort((i1, i2) => {
          const angle = i3 => Math.atan2(dot(sub(vertices[i3], center), b), dot(sub(vertices[i3], center), a));
          return angle(i1) - angle(i2);
        });
        faces.push({ inds, normal, center, d });
      }
    }
    return faces;
  }

  const tetra = [[1,1,1], [1,-1,-1], [-1,1,-1], [-1,-1,1]];
  const cube = tetra.concat(tetra.map(v => mul(v,-1)));
  const octa = [[1,0,0], [0,1,0], [0,0,1], [-1,0,0], [0,-1,0], [0,0,-1]];
  const phi = (1 + Math.sqrt(5)) / 2;
  const icosa = [-1,1].flatMap(a => [-1,1].flatMap(b => [[0,a,b*phi], [b*phi,0,a], [a,b*phi,0]]));
  const antiprism = [-1,1].flatMap(z => Array.from({length:5}, (_,i) => {
    const a = TAU * (i + (z > 0 ? .5 : 0)) / 5;
    return [Math.cos(a), Math.sin(a), z * .45];
  }));
  const deca = hull(antiprism).map(f => mul(f.normal, 1 / f.d));
  const mesh = Object.fromEntries([[4,tetra],[6,cube],[8,octa],[10,deca],[20,icosa]].map(([s,v]) => {
    const scale = Math.max(...v.map(p => Math.hypot(...p)));
    const vertices = v.map(p => mul(p,1 / scale));
    return [s,{vertices,faces:hull(vertices)}];
  }));

  function rotate([x,y,z], pitch, yaw) {
    const p = Math.cos(pitch), q = Math.sin(pitch), c = Math.cos(yaw), d = Math.sin(yaw);
    const u = y*p-z*q, w = y*q+z*p;
    return [x*c+w*d, u, -x*d+w*c];
  }

  function rounded(ctx,x,y,w,h,r,fill,stroke) {
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
  }
  function disk(ctx,x,y,r,fill,stroke) {
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
  }
  function line(ctx,x,y,X,Y,stroke,w=1) {
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();
  }
  function text(ctx,content,x,y,size=13,color=colors.ink,weight=700,align="center") {
    ctx.fillStyle=color;ctx.font=weight+" "+size+"px DM Sans, Arial";ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillText(content,x,y);
  }
  function shadow(ctx,x,y,w,h=7) {
    ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,TAU);ctx.fillStyle="rgba(30,74,65,.15)";ctx.fill();
  }
  function pipLocations(value) {
    return [[0,0],[-.40,-.40],[.40,.40],[.40,-.40],[-.40,.40],[.40,0],[-.40,0]].filter((_,i) => {
      if (value === 1) return i === 0;
      if (value === 2) return i === 1 || i === 2;
      if (value === 3) return i <= 2;
      if (value === 4) return i >= 1 && i <= 4;
      if (value === 5) return i <= 4;
      return i >= 1;
    });
  }
  function die(ctx,x,y,size,s,value,pitch,yaw,rolling,tint) {
    const {vertices,faces} = mesh[s];
    const points = vertices.map(v => rotate(v,pitch,yaw));
    const toScreen = ([u,v,w]) => [x + size*u*(1+w*.17), y - size*v*(1+w*.17)];
    const visible = faces.map((f,id)=>({
      ...f,id, n:rotate(f.normal,pitch,yaw), p:rotate(f.center,pitch,yaw)
    })).filter(f=>f.n[2]>.035).sort((a,b)=>a.p[2]-b.p[2]);
    const front = visible.at(-1);
    const shift = value && front && !rolling ? (value-1-front.id+s) % s : 0;
    for(const f of visible) {
      const faceColor = tint ? [230,133,104] : [242,248,231];
      const light = .72 + .28 * Math.max(0,dot(f.n,[-.35,.55,.74]));
      ctx.beginPath();
      f.inds.forEach((i,j)=>{const p=toScreen(points[i]);if(j)ctx.lineTo(...p);else ctx.moveTo(...p);});
      ctx.closePath();ctx.fillStyle="rgb("+faceColor.map(v=>Math.round(v*light)).join(",")+")";ctx.fill();
      ctx.strokeStyle=tint?"#843e30":"#3f7462";ctx.lineWidth=.8;ctx.stroke();
      const label = 1 + (f.id + shift) % s;
      if (s===6 && f.n[2]>.24) {
        const a = mul(sub(points[f.inds[1]],points[f.inds[0]]),.5);
        const b = mul(sub(points[f.inds[3]],points[f.inds[0]]),.5);
        for(const [u,v] of pipLocations(label)) {
          const [px,py] = toScreen(add(add(f.p,mul(a,u)),mul(b,v)));
          disk(ctx,px,py,Math.max(1.1,size*.085*Math.sqrt(f.n[2])),tint?"#fff6e7":"#24584c");
        }
      } else if (s!==6 && f.n[2]>.38) {
        const [px,py]=toScreen(f.p);
        text(ctx,label,px,py,Math.max(6,size*.35*Math.sqrt(f.n[2])),tint?"#fff6e7":"#153b3b");
      }
    }
  }

  const diceImages = new Map(["d4","d6","d8","d10","vampire","d20"].map(key=>{
    const image=new Image();image.src="./media/dice/"+key+".webp";return [key,image];
  }));
  function dice(ctx,w,h,p,last,progress,running) {
    const count=Math.min(p.n,4), gap=Math.min(96,(w-16)/count), size=Math.min(82,gap*.95,h*.73);
    const key=p.vampire?"vampire":"d"+p.s;
    const image=diceImages.get(key);
    for(let i=0;i<count;i++) {
      const x=w/2+(i-(count-1)/2)*gap, y=h*.47;
      const turn=running?(1-progress)*Math.PI*3:0;
      ctx.save();ctx.translate(x,y-(running?8*Math.sin(progress*pi):0));ctx.rotate(turn);
      if(image?.complete&&image.naturalWidth)ctx.drawImage(image,-size/2,-size/2,size,size);
      ctx.restore();
      if(last?.outcomes)text(ctx,String(last.outcomes[i]),x,h*.86,14);
    }
    if(p.n>count)text(ctx,"Se muestran "+count+" de "+p.n+" dados",w/2,12,10);
  }
  function ball(ctx,x,y,r,red) {
    const g=ctx.createRadialGradient(x-r*.28,y-r*.37,1,x,y,r);
    g.addColorStop(0,red?"#ffac8d":"#fffef2");g.addColorStop(1,red?"#a53a2d":"#96b9ae");
    disk(ctx,x,y,r,g,red?"#8f392b":"#6e9c91");
  }
  function urn(ctx,w,h,p,last,progress) {
    const x=w*.36,y=h*.50;
    shadow(ctx,x,h*.82,49);
    ctx.beginPath();ctx.moveTo(x-57,y-35);ctx.lineTo(x-47,y+29);ctx.quadraticCurveTo(x,y+55,x+47,y+29);
    ctx.lineTo(x+57,y-35);ctx.closePath();ctx.fillStyle="#76b5a575";ctx.fill();ctx.strokeStyle="#407d73";ctx.lineWidth=2;ctx.stroke();
    const outcomes=last?.outcomes ?? [];
    const remaining=p.N-outcomes.length;
    const remainingRed=p.K-(last?.value??0);
    const cap=Math.min(30,remaining);
    const reds=remainingRed?Math.min(remainingRed===remaining?cap:cap-1,Math.max(1,Math.round(remainingRed*cap/remaining))):0;
    for(let i=0;i<cap;i++) {
      const row=Math.floor(i/8), col=i%8;
      const bx=x+(col-3.5)*10.5+(row%2)*3;
      ball(ctx,bx,y+26-row*13,6.4,i<reds);
    }
    ctx.beginPath();ctx.ellipse(x,y-35,57,9,0,0,TAU);ctx.fillStyle="#e0f1df9e";ctx.fill();ctx.strokeStyle="#38766a";ctx.stroke();
    const shown=outcomes.slice(0,8);
    const extraRed=outcomes.find(i=>i<p.K);
    if(extraRed!==undefined&&!shown.some(i=>i<p.K))shown[shown.length-1]=extraRed;
    const slots=shown.length;
    for(let i=0;i<slots;i++) {
      const bx=w*.68+(i%3)*16, by=y-16+Math.floor(i/3)*16-(1-progress)*12;
      ball(ctx,bx,by,7,shown[i]<p.K);
    }
    text(ctx,remainingRed+" de "+remaining+" rojas",x,h*.87,10);
    if(outcomes.length) text(ctx,"Extraídas: "+outcomes.length,w*.74,h*.75,10);
  }
  function card(ctx,x,y,number,target,angle=0,logo) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    rounded(ctx,-20,-30,40,60,5,target?"#a4402d":"#fffdf2",target?"#7e3024":"#87a99a");
    if(target){
      rounded(ctx,-14,-15,28,28,4,"#f8edde");
      if(logo?.complete&&logo.naturalWidth)ctx.drawImage(logo,-11,-12,22,22);
      else text(ctx,"V",0,-1,20,colors.coral);
      text(ctx,"VConce",0,21,7,"#fff6e1");
    } else {
      const ranks=["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
      const suit=["♠","♥","♣","♦"][Math.floor(number%52/13)];
      const ink=["♥","♦"].includes(suit)?"#a53a2d":"#214645";
      text(ctx,ranks[number%13],-11,-19,9,ink);
      text(ctx,suit,2,4,25,ink);
    }
    ctx.restore();
  }
  function cards(ctx,w,h,p,last,progress,logo) {
    const x=w*.25,y=h*.45;
    shadow(ctx,x,y+38,28);
    rounded(ctx,x-21,y-28,43,61,6,"#235d52","#173e3c");
    for(let i=0;i<4;i++)rounded(ctx,x-17+i*2,y-25+i*2,38,55,5,null,"#92c0a9");
    if(p.K>(last?.value??0))card(ctx,x-11,y-1,0,true,-.22,logo);
    const draws=(last?.outcomes ?? []).slice(0,4);
    const target=last?.outcomes?.find(i=>i<p.K);
    if(target!==undefined&&!draws.some(i=>i<p.K))draws[draws.length-1]=target;
    for(let i=0;i<draws.length;i++) card(ctx,w*.58+i*21,y+6-(1-progress)*16,draws[i],draws[i]<p.K,(i-1.5)*.15,logo);
    text(ctx,"Baraja: "+(p.N-(last?.outcomes?.length??0)),x,h*.84,10);
    text(ctx,last?"Mano: "+p.n+" cartas"+(p.n>4?" (vista parcial)":""):"Sin cartas extraídas",w*.7,h*.84,10);
  }
  function coins(ctx,w,h,last,kind,progress) {
    const sequence=last?.outcomes ?? [1,0,1];
    const visible=sequence.slice(0,7), gap=Math.min(30,(w-46)/Math.max(1,visible.length));
    const start=(w-(visible.length-1)*gap)/2;
    for(let i=0;i<visible.length;i++){
      const x=start+i*gap,y=h*.47+(i%2)*7, good=visible[i];
      const r=kind==="basket"?11:12;
      shadow(ctx,x,h*.68+3*(i%2),r);
      ctx.save();ctx.translate(x,y);ctx.scale(progress<1?Math.max(.2,Math.abs(Math.cos((1-progress)*4+i*.4))):1,1);
      disk(ctx,0,0,r,good?"#f6cf77":"#fff9df",good?"#936829":"#87a89a");
      disk(ctx,0,0,r-3,null,good?"#bb913f":"#b5c6ae");
      text(ctx,kind==="basket"?(good?"✓":"×"):kind==="quiz"?(good?"✓":"×"):(good?"C":"X"),0,0,12,good?"#6d4922":"#4a6660");
      ctx.restore();
    }
    if(kind==="basket") {
      line(ctx,w*.82,h*.24,w*.88,h*.24,"#3c7668",3);line(ctx,w*.86,h*.24,w*.86,h*.35,"#ab6948",2);
      line(ctx,w*.80,h*.30,w*.89,h*.30,"#a14a38",3);
    }
    text(ctx,kind==="basket"?"✓ canasta   ·   × fallo":kind==="quiz"?"✓ acierto   ·   × fallo":"C cara   ·   X cruz",w/2,h*.83,10);
  }
  function timeline(ctx,w,h,p,last,kind,progress) {
    const a=28,b=w-25,y=h*.56;
    line(ctx,a,y,b,y,"#357365",2);
    const marks=last?.outcomes ?? [];
    const count=Math.min(90,marks.length);
    for(let i=0;i<count;i++){
      const x=a+(b-a)*marks[i]/p.t;
      const up=y-22-(i%4)*9;
      line(ctx,x,y,x,up,"#79a995",1);
      disk(ctx,x,up,kind==="road"?4:3.5,i%3===0?"#c15b43":"#276a56");
    }
    for(let i=0;i<=4;i++) {
      const x=a+(b-a)*i/4;
      line(ctx,x,y,x,y+5,"#4e8173",1);
    }
    text(ctx,"0",a,y+15,10);
    text(ctx,p.t+" min",b,y+15,10);
    if(progress<1)line(ctx,a+(b-a)*progress,y-57,a+(b-a)*progress,y+4,"#b4563e",2);
  }
  function gauge(ctx,w,h,p,last,kind,model,progress,unit) {
    const value=last?.value;
    if(kind==="wheel") {
      const x=w/2,y=h*.43,r=Math.min(40,h*.32);
      shadow(ctx,x,y+r+4,r*.91);
      for(let i=0;i<12;i++){
        ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,r,i*TAU/12,(i+1)*TAU/12);
        ctx.fillStyle=i%2?"#e2bd68":"#4d8876";ctx.fill();
      }
      disk(ctx,x,y,r,null,"#34665a");disk(ctx,x,y,4,"#fff8da");
      const angle=(value===undefined?0:(value-p.a)/(p.b-p.a))*TAU+(1-progress)*TAU*1.4;
      line(ctx,x,y,x+Math.cos(angle)*r*.92,y+Math.sin(angle)*r*.92,"#a83626",3);
      return;
    }
    if(["clock","bus","factory"].includes(kind)) {
      const x=w*.38,y=h*.43,r=Math.min(40,h*.34);
      disk(ctx,x,y,r,"#fff9e7","#448270");
      for(let i=0;i<12;i++){
        const a=i*TAU/12;
        line(ctx,x+(r-7)*Math.cos(a),y+(r-7)*Math.sin(a),x+(r-3)*Math.cos(a),y+(r-3)*Math.sin(a),"#4e8274",1);
      }
      const span=p.horizon??(model.range[1]-model.range[0]);
      const a=((value??0)/span)*TAU*progress-pi/2;
      line(ctx,x,y,x+(r-10)*Math.cos(a),y+(r-10)*Math.sin(a),"#b44934",2.5);
      disk(ctx,x,y,3,"#b44934");
      rounded(ctx,w*.60,y-17,w*.32,34,6,"#255a52");
      text(ctx,value===undefined?"—":value.toFixed(1)+(unit?" "+unit:""),w*.76,y,13,colors.white);
      text(ctx,kind==="bus"?"ESPERA":kind==="factory"?"MEDIDA":"TIEMPO",w*.76,y+28,9);
      return;
    }
    const a=25,b=w-25,y=h*.49;
    rounded(ctx,a,y-14,b-a,30,4,"#eadcae","#998657");
    for(let i=0;i<=20;i++){
      const x=a+(b-a)*i/20;
      line(ctx,x,y-12,x,y+(i%5===0?3:-3),"#7d764d",1);
    }
    const [min,max]=model.range;
    if(value!==undefined){
      const x=a+(b-a)*Math.max(0,Math.min(1,(value-min)/(max-min)));
      line(ctx,x,y-31,x,y+20,"#ad4330",2);
      text(ctx,value.toFixed(2)+(unit?" "+unit:""),Math.max(a+20,Math.min(b-20,x)),y-37,11);
    }
    text(ctx,min.toFixed(1),a,y+26,9);text(ctx,max.toFixed(1),b,y+26,9);
  }

  function draw(canvas,state,elapsed) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(2,devicePixelRatio||1);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    const ctx=canvas.getContext("2d");
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
    const l=state.last, p=state.params, m=state.model, config=state.selection;
    const progress=state.reduced?1:Math.max(0,Math.min(1,elapsed/state.duration));
    // Subtle reference grid leaves the experimental objects as the focal point.
    for(let x=13;x<w;x+=15)for(let y=13;y<h-12;y+=15)disk(ctx,x,y,.6,"#79a48a54");
    if(config.visual==="dice") dice(ctx,w,h,p,l,progress,progress<1);
    else if(config.visual==="urn") urn(ctx,w,h,p,l,progress);
    else if(config.visual==="cards") cards(ctx,w,h,p,l,progress,state.logo);
    else if(["coin","basket","quiz","target"].includes(config.visual)) {
      if(config.visual==="target"){
        const n=Math.min(l?.value??3,4), outcomes=Array.from({length:n},(_,i)=>l?.value===i+1?6:1+i);
        dice(ctx,w,h,{s:6,n},{outcomes},progress,progress<1);
      } else coins(ctx,w,h,l,config.visual,progress);
    } else if(["timeline","phone","road"].includes(config.visual) && state.definition.id==="poisson") timeline(ctx,w,h,p,l,config.visual,progress);
    else gauge(ctx,w,h,p,l,config.visual==="road"?"clock":config.visual,m,progress,config.unit);
  }

  function icon(canvas, kind, active) {
    const ctx=canvas.getContext("2d"),ink=active?"#eaeed8":"#2b6b59";
    ctx.clearRect(0,0,28,28);ctx.lineWidth=2;
    if(kind==="dice"){
      rounded(ctx,4,4,20,20,5,null,ink);
      for(const [x,y] of [[9,9],[19,9],[14,14],[9,19],[19,19]]) disk(ctx,x,y,1.45,ink);
    } else if(kind==="coin"||kind==="target"||kind==="wheel"||kind==="clock"){
      disk(ctx,14,14,10,null,ink);
      if(kind==="clock"){
        line(ctx,14,14,14,8,ink,2);line(ctx,14,14,19,16,ink,2);
      } else disk(ctx,14,14,4,null,ink);
    } else if(kind==="urn"){
      ctx.beginPath();ctx.moveTo(4,7);ctx.lineTo(7,23);ctx.lineTo(21,23);ctx.lineTo(24,7);ctx.closePath();ctx.strokeStyle=ink;ctx.stroke();
      disk(ctx,12,18,2,ink);disk(ctx,17,15,2,ink);
    } else if(kind==="normal"){
      ctx.beginPath();ctx.moveTo(3,22);ctx.bezierCurveTo(9,22,9,6,14,6);ctx.bezierCurveTo(19,6,19,22,25,22);ctx.strokeStyle=ink;ctx.stroke();
    } else if(kind==="triangle"){
      ctx.beginPath();ctx.moveTo(3,22);ctx.lineTo(12,6);ctx.lineTo(25,22);ctx.closePath();ctx.strokeStyle=ink;ctx.stroke();
    } else {
      for(let i=0;i<4;i++)line(ctx,5+6*i,23,5+6*i,7+((i*7)%10),ink,2.5);
    }
  }
  window.ProbabilityScene={draw,icon};
})();
