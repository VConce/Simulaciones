(function () {
  "use strict";
  const { bound, clamp } = window.Probabilidad;
  const sampleColor = "#c25640", sampleFill = "#df8069";
  const theoryColor = "#286957", theoryFill = "#c8e4d9";
  const number = (x, digits = 3) => !Number.isFinite(x) ? "—" : (Math.abs(x) < 1e-12 ? 0 : +x.toPrecision(digits)).toString();

  function niceStep(interval, minimum = 0) {
    const power = 10 ** Math.floor(Math.log10(Math.max(interval, 1e-12)));
    const base = interval / power;
    return Math.max(minimum, power * (base <= 1 ? 1 : base <= 2 ? 2 : base <= 2.5 ? 2.5 : base <= 5 ? 5 : 10));
  }

  function selected(x, event) {
    if (event.mode === "eq") return Math.abs(x - event.a) < 1e-10;
    if (event.mode === "le") return x <= event.a;
    if (event.mode === "gt") return x > event.a;
    return x >= event.a && x <= event.b;
  }

  class Plot {
    constructor(canvas, tooltip, redraw) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.tooltip = tooltip;
      this.redraw = redraw;
      this.pointers = new Map();
      this.base = [0, 1];
      this.span = this.base.slice();
      canvas.addEventListener("wheel", e => {
        if (!this.drawn) return;
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const origin = clamp((e.clientX-rect.left-this.drawn.left)/this.drawn.innerW,0,1);
        this.zoom(e.deltaY < 0 ? .82 : 1.22, origin);
      },{passive:false});
      canvas.addEventListener("pointerdown", e => {
        if (!this.drawn || (e.pointerType === "mouse" && e.button !== 0)) return;
        this.pointers.set(e.pointerId,e.clientX);
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor="grabbing";
        this.tooltip.hidden=true;
      });
      canvas.addEventListener("pointermove", e => {
        if (!this.pointers.has(e.pointerId)) {this.read(e);return;}
        const width=this.drawn.innerW;
        const before=this.pointers.get(e.pointerId), after=e.clientX;
        this.pointers.set(e.pointerId,after);
        if(this.pointers.size===2){
          const other=[...this.pointers.entries()].find(([id])=>id!==e.pointerId)[1];
          const rect=canvas.getBoundingClientRect();
          const origin=clamp(((other+before)/2-rect.left-this.drawn.left)/width,0,1);
          this.zoom(Math.max(12,Math.abs(other-before))/Math.max(12,Math.abs(other-after)),origin,false);
          this.move((before-after)/2/width);
        } else if(this.pointers.size===1)this.move((before-after)/width);
      });
      for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,e=>{
        this.pointers.delete(e.pointerId);
        if(!this.pointers.size)canvas.style.cursor="crosshair";
      });
      canvas.addEventListener("pointerleave",()=>{this.tooltip.hidden=true;});
    }
    setBase(range) {this.base=range.slice();this.reset(false);}
    reset(render=true) {this.span=this.base.slice();if(render)this.redraw();}
    zoom(factor, origin=.5, render=true){
      const [lo,hi]=this.span;
      const widest=(this.base[1]-this.base[0])*20;
      const shortest=Math.max(this.discrete?1.7:0,(this.base[1]-this.base[0])/160);
      const width=clamp((hi-lo)*factor, shortest,widest), anchor=lo+origin*(hi-lo);
      this.span=[anchor-origin*width,anchor+(1-origin)*width];
      if(render)this.redraw();
    }
    move(ratio) {
      const [lo,hi]=this.span, offset=ratio*(hi-lo);
      this.span=[lo+offset,hi+offset];
      this.redraw();
    }
    read(e) {
      if(!this.drawn || e.pointerType==="touch")return;
      const g=this.drawn,r=this.canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      if(x<g.left||x>g.left+g.innerW||y<g.top||y>g.baseline){this.tooltip.hidden=true;return;}
      const value=g.lo+(x-g.left)/g.innerW*(g.hi-g.lo);
      const s=g.state, d=s.model.discrete, position=d?Math.round(value):value;
      let observed, theoretical, label;
      if(s.mode==="cdf"){
        theoretical=s.model.cdf(position);
        observed=s.sample.n?bound(g.values,position,true)/s.sample.n:NaN;
        label="X ≤ "+number(position);
      }else{
        const bar=g.bars.find(b=>value>=b.a&&value<=b.b);
        if(!bar){this.tooltip.hidden=true;return;}
        theoretical=d?bar.expected:s.model.pdf(position);
        observed=s.sample.n?bar.observed:NaN;
        label=d?(bar.hi===bar.lo?"X = "+bar.lo:bar.lo+" ≤ X ≤ "+bar.hi):number(bar.a)+" a "+number(bar.b);
      }
      const asProbability=(s.mode==="cdf"||s.model.discrete)&&s.probabilityFormat==="percent";
      const show=value=>number(asProbability?100*value:value,4)+(asProbability?" %":"");
      this.tooltip.textContent=label+" · Exp.: "+show(observed)+(s.overlay?" · Teor.: "+show(theoretical):"");
      this.tooltip.style.left=Math.min(g.width-163,Math.max(4,x+8))+"px";
      this.tooltip.style.top=Math.max(3,y-44)+"px";this.tooltip.hidden=false;
    }
    draw(state) {
      const {canvas,ctx}=this;
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(!width||!height)return null;
      const scale=Math.min(2,devicePixelRatio||1);
      if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)){
        canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
      }
      ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,width,height);
      ctx.font="11px DM Sans, Arial";ctx.lineJoin="round";
      const model=state.model, discrete=model.discrete, cdf=state.mode==="cdf", total=state.sample.n;
      const values=state.sample.sortedValues();
      this.discrete=discrete;
      const [lo,hi]=this.span;
      const left=width<425?39:49,top=39,baseline=height-35,innerW=width-left-13,innerH=baseline-top;
      const sx=x=>left+(x-lo)/(hi-lo)*innerW;
      const bars=[];
      let group=1;
      if(!cdf){
        if(discrete){
          group=Math.max(1,Math.ceil((hi-lo)/Math.max(10,Math.floor(innerW/9))));
          const first=Math.max(model.lo, Math.floor((lo+.5-model.lo)/group)*group+model.lo);
          const last=Math.min(model.hi,Math.ceil(hi+.5));
          for(let i=first;i<=last;i+=group){
            const end=Math.min(model.hi,i+group-1);
            const exp=group===1?model.pmf(i):model.cdf(end)-model.cdf(i-1);
            let obs=0;
            if(total)obs=(bound(values,end,true)-bound(values,i))/total;
            bars.push({a:i-.5,b:end+.5,expected:exp,observed:obs,lo:i,hi:end});
          }
        }else{
          const resolution=niceStep((this.base[1]-this.base[0])/28);
          const bin=Math.max(resolution/16,niceStep((hi-lo)/Math.max(14,innerW/16)));
          let first=Math.floor(lo/bin)*bin;
          if(Number.isFinite(model.lo))first=Math.max(first,model.lo);
          for(let i=0;i<180;i++){
            const a=first+i*bin;
            if(a>=hi||a>=model.hi)break;
            const b=Math.min(a+bin,model.hi);
            const obs=total?(bound(values,b)-bound(values,a))/(total*(b-a)):0;
            bars.push({a,b,observed:obs});
          }
        }
      }
      let modelCurve=[];
      if(state.overlay && (!discrete || cdf)){
        if(discrete&&hi-lo<innerW*1.5){
          modelCurve.push([lo,model.cdf(lo)]);
          for(let k=Math.floor(lo)+1;k<=hi;k++) modelCurve.push([k,model.cdf(k-1)],[k,model.cdf(k)]);
          modelCurve.push([hi,model.cdf(hi)]);
        }else{
          const positions=Array.from({length:181},(_,i)=>lo+(hi-lo)*i/180);
          if(!cdf) for(const v of [model.lo,model.hi])if(v>lo&&v<hi)positions.push(v-1e-9,v,v+1e-9);
          positions.sort((a,b)=>a-b);
          modelCurve=positions.map(x=>[x,cdf?model.cdf(x):model.pdf(x)]);
        }
      }
      const maxObs=Math.max(0,...bars.map(b=>b.observed));
      const maxModel=state.overlay?Math.max(0,...bars.map(b=>b.expected||0),...modelCurve.map(([,y])=>y)):0;
      const stepY=cdf?.25:niceStep(Math.max(1e-6,maxObs,maxModel)/4);
      const upper=cdf?1:(maxObs||maxModel?Math.ceil(Math.max(maxObs,maxModel)*1.07/stepY)*stepY:stepY*4);
      const sy=y=>baseline-y/upper*innerH;
      function path(points) {
        ctx.beginPath();
        points.forEach(([x,y],i)=>{if(i===0)ctx.moveTo(sx(x),sy(y));else ctx.lineTo(sx(x),sy(y));});
      }
      const axisText=cdf?"Probabilidad acumulada":discrete?(group===1?"Probabilidad":"Probabilidad por grupo"):"Densidad";
      ctx.textAlign="left";ctx.textBaseline="middle";ctx.fillStyle="#3e5d58";
      ctx.fillText(axisText,left,13);
      const legend = [[sampleColor,"Experimento"],...(state.overlay?[[theoryColor,"Teoría"]]:[])];
      const legendWidth=legend.reduce((sum,[,str])=>sum+ctx.measureText(str).width+25,0);
      let legendX=width-legendWidth-3;
      for(const [color,str] of legend){
        const y=legendX>left+ctx.measureText(axisText).width+12?13:28;
        ctx.fillStyle=color;ctx.fillRect(legendX,y-3,8,6);
        ctx.fillText(str,legendX+12,y);legendX+=ctx.measureText(str).width+25;
      }
      ctx.textAlign="right";ctx.strokeStyle="#e0e8df";ctx.lineWidth=1;
      for(let i=0;i<=Math.round(upper/stepY);i++){
        const val=i*stepY,y=sy(val);
        ctx.beginPath();ctx.moveTo(left,y+.5);ctx.lineTo(width-13,y+.5);ctx.stroke();
        ctx.fillStyle="#526b64";
        ctx.fillText((cdf||discrete)&&state.probabilityFormat==="percent"?number(val*100)+"%":number(val,2),left-5,y);
      }
      ctx.save();
      ctx.beginPath();ctx.rect(left,top,innerW,innerH+.5);ctx.clip();
      if(modelCurve.length){
        path(modelCurve);ctx.lineTo(sx(modelCurve.at(-1)[0]),baseline);ctx.lineTo(sx(modelCurve[0][0]),baseline);
        ctx.closePath();ctx.fillStyle="#c8e4d985";ctx.fill();
      }
      if(!cdf)for(const b of bars){
        const x1=sx(b.a),x2=sx(b.b),w=x2-x1;
        const on=selected((b.a+b.b)/2,state.event);
        if(discrete&&state.overlay&&b.expected>0){
          ctx.fillStyle=theoryFill;ctx.fillRect(x1+w*.055,sy(b.expected),w*.89,baseline-sy(b.expected));
          ctx.fillStyle=theoryColor;ctx.fillRect(x1+w*.055,sy(b.expected),w*.89,1.2);
        }
        if(b.observed>0){
          ctx.fillStyle=on?sampleColor:sampleFill;
          const inset=discrete?.23:.035;
          ctx.fillRect(x1+w*inset,sy(b.observed),Math.max(1,w*(1-2*inset)),baseline-sy(b.observed));
        }
      }
      if(cdf&&total){
        const empirical=x=>bound(values,x,true)/total;
        const empiricalPoints=[[lo,empirical(lo)]];
        const start=bound(values,lo,true),end=bound(values,hi,true);
        if(end-start<=innerW*2){
          let i=start;
          while(i<end){
            const x=values[i],next=bound(values,x,true);
            empiricalPoints.push([x,i/total],[x,next/total]);i=next;
          }
        }else{
          for(let i=1;i<innerW;i++){const x=lo+(hi-lo)*i/innerW;empiricalPoints.push([x,empirical(x)]);}
        }
        empiricalPoints.push([hi,empirical(hi)]);
        path(empiricalPoints);ctx.strokeStyle=sampleColor;ctx.lineWidth=2.3;ctx.stroke();
      }
      if(modelCurve.length){path(modelCurve);ctx.strokeStyle=theoryColor;ctx.lineWidth=2;ctx.stroke();}
      ctx.strokeStyle="#9b4334";ctx.lineWidth=1;ctx.setLineDash([4,4]);
      const thresholds=state.event.mode==="between"?[state.event.a,state.event.b]:[state.event.a];
      for(const x of thresholds)if(x>=lo&&x<=hi){ctx.beginPath();ctx.moveTo(sx(x),top);ctx.lineTo(sx(x),baseline);ctx.stroke();}
      ctx.setLineDash([]);ctx.restore();
      ctx.strokeStyle="#607f75";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,top);ctx.lineTo(left,baseline);ctx.lineTo(width-13,baseline);ctx.stroke();
      const unitStep=niceStep((hi-lo)/Math.max(4,Math.floor(innerW/59)),discrete?1:0);
      const tick=discrete?Math.ceil(unitStep):unitStep;
      ctx.textAlign="center";ctx.fillStyle="#3e5d58";
      for(let i=Math.ceil(lo/tick);i<=Math.floor(hi/tick);i++){
        const val=i*tick,x=sx(val);
        ctx.fillRect(x,baseline,1,4);ctx.fillText(number(val,5),x,baseline+14);
      }
      ctx.textAlign="right";ctx.fillText(state.selection.unit?"X ("+state.selection.unit+")":"X",width-14,height-4);
      const outside=bound(values,lo)+total-bound(values,hi,true);
      this.drawn={lo,hi,left,top,baseline,innerW,width,bars,state,values};
      return {group,outside};
    }
  }
  window.ProbabilityPlot=Plot;
})();
