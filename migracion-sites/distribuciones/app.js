(function () {
  "use strict";
  const { models, limits, normalize, Sample, bound, clamp } = window.Probabilidad;
  const visual = window.ProbabilityScene;
  const $ = id => document.getElementById(id);
  const out = (id, content) => { $(id).textContent = content; };
  const maxSample = Number.MAX_SAFE_INTEGER;
  let batchRemaining = 0;
  let lastBatchDraw = 0;
  const options = new Map(), inputs = new Map();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sample = new Sample();
  const logo = new Image();
  logo.src = $("scene").ownerDocument.querySelector(".brand img").src;
  const state = { sample, logo, last: null, overlay: true, mode: "mass", probabilityFormat: "percent", duration: 430, reduced: reduced.matches };
  const event = { mode: "le", a: 0, b: 1 };
  state.event = event;
  const clock = { start: -1000, lastFrame: 0, lastDraw: 0, carry: 0, running: false, id: 0 };
  let queued = 0;
  const countFormat = new Intl.NumberFormat("es-ES",{maximumFractionDigits:0});

  function fmt(x, digits = 5) {
    if (!Number.isFinite(x)) return "—";
    if (Math.abs(x) < 1e-12) return "0";
    const abs = Math.abs(x);
    return abs < .001 || abs > 1e7 ? x.toExponential(2) : (+x.toPrecision(digits)).toString();
  }
  function pct(x) {
    if (!Number.isFinite(x)) return "—";
    if(state.probabilityFormat==="unit") return fmt(x,6);
    if(x>0 && x<.000001)return "<0.0001 %";
    return fmt(100*x,5)+" %";
  }
  const plot = new window.ProbabilityPlot($("plot"),$("hover"),queueDraw);

  function buildPicker() {
    for (const def of models) {
      const b = document.createElement("button");
      b.type="button";b.className="mode";b.setAttribute("aria-pressed","false");
      const mark=document.createElement("canvas");
      mark.width=28;mark.height=28;mark.setAttribute("aria-hidden","true");
      b.append(mark,def.name);
      visual.icon(mark,def.mark,false);
      $(["uniforme","normal","exponencial","triangular"].includes(def.id)?"continuous-list":"discrete-list").append(b);
      b.addEventListener("click",()=>choose(def,0,true));
      options.set(def.id,{button:b,mark});
    }
  }

  function labelField(field) {
    if (state.selection.visual === "cards") {
      const labels = {N:"Cartas en la baraja (N)", K:"Cartas VConce (K)", n:"Cartas por mano (n)"};
      return labels[field.key] || field.label;
    }
    if(field.key==="horizon"&&state.selection.unit)return field.label+" ("+state.selection.unit+")";
    return field.label;
  }

  function makeControls() {
    $("parameters").replaceChildren();inputs.clear();
    for (const field of state.definition.fields) {
      if(state.definition.id==="dados" && field.key==="s") continue;
      const label=document.createElement("label");
      label.className="slider";
      const top=document.createElement("span");
      const output=document.createElement("output");
      output.htmlFor="control-"+field.key;
      top.append(labelField(field),output);
      const input=document.createElement("input");
      input.id="control-"+field.key;input.type="range";
      label.htmlFor=input.id;
      label.append(top,input);
      $("parameters").append(label);
      inputs.set(field.key,{input,output});
      input.addEventListener("input",()=>{
        const next=field.values?field.values[input.valueAsNumber]:input.valueAsNumber;
        if(next===state.params[field.key])return;
        state.params=normalize(state.definition,{...state.params,[field.key]:next});
        configureControls();
        if(field.key==="horizon"){motion(false);return;}
        rebuild(false);
        setStatus("Muestra reiniciada al cambiar los parámetros.");
      });
    }
    configureControls();
  }

  function configureControls() {
    for (const field of state.definition.fields) {
      if(!inputs.has(field.key))continue;
      const {input,output}=inputs.get(field.key);
      const [min,max]=field.values?[0,field.values.length-1]:limits(field,state.params);
      input.min=min;input.max=max;input.step=field.step??1;
      input.value=field.values?field.values.indexOf(state.params[field.key]):state.params[field.key];
      const value=state.params[field.key];
      const shown=field.key==="p"?pct(value):fmt(value,5)+(field.unit?" "+field.unit:"");
      output.value=shown;input.setAttribute("aria-valuetext",shown);
      input.disabled=min===max || (field.key==="p" && state.selection.answers===true);
    }
  }

  function displayFormula(id, text, special = "") {
    const element=$(id);
    if(special==="sum"){
      element.innerHTML='<math aria-label="F de x es la suma de las probabilidades de los valores menores o iguales que x"><mi>F</mi><mo>(</mo><mi>x</mi><mo>)</mo><mo>=</mo><munder><mo>∑</mo><mrow><mi>j</mi><mo>≤</mo><mo>⌊</mo><mi>x</mi><mo>⌋</mo></mrow></munder><mi>P</mi><mo>(</mo><mi>X</mi><mo>=</mo><mi>j</mi><mo>)</mo></math>';
    }else if(special==="geo"){
      element.innerHTML='<math><mi>F</mi><mo>(</mo><mi>x</mi><mo>)</mo><mo>=</mo><mn>1</mn><mo>−</mo><msup><mrow><mo>(</mo><mn>1</mn><mo>−</mo><mi>p</mi><mo>)</mo></mrow><mrow><mo>⌊</mo><mi>x</mi><mo>⌋</mo></mrow></msup><mspace width=".65em"/><mo>(</mo><mi>x</mi><mo>≥</mo><mn>1</mn><mo>)</mo></math>';
    }else{
      element.textContent=text;
    }
  }

  function choose(def, index, reflect=false) {
    state.definition=def;
    state.selection=def.presets[index];
    state.params=normalize(def,{...state.selection.params, ...(def.id==="dados"?{operation:$("dice-operation").value}: {})});
    $("dice-operation").hidden=def.id!=="dados";
    $("dice-picker").hidden=def.id!=="dados";
    $("answers-field").hidden=state.selection.answers!==true;
    if(state.selection.answers){$("answers").value=state.params.answers||4;out("answers-value",$("answers").value);}
    syncDicePicker();
    const select=$("example");
    select.replaceChildren(...def.presets.map((config,i)=>new Option(config.label,String(i),false,index===i)));
    for(const item of models){
      const {button,mark}=options.get(item.id), active=item===def;
      button.setAttribute("aria-pressed",String(active));visual.icon(mark,item.mark,active);
    }
    out("kind",(["uniforme","normal","exponencial","triangular"].includes(def.id)?"Distribución continua":"Distribución discreta"));
    out("experiment-name",def.name);
    out("variable",state.selection.variable);
    out("description",state.selection.description);
    out("formula-label",def.id==="dados"||!["uniforme","normal","exponencial","triangular"].includes(def.id)?"Función de masa":"Función de densidad");
    displayFormula("formula-mass",def.notation.mass);
    displayFormula("formula-cdf",def.notation.cdf,def.id==="geometrica"?"geo":def.notation.cdf?"":"sum");
    out("formula-moments","E(X)="+def.notation.mean+"   ·   Var(X)="+def.notation.variance+"   ·   σ=√Var(X)");
    out("formula-note",def.notation.note+(!["uniforme","normal","exponencial","triangular"].includes(def.id)?"":" En general, F(x) es el área desde −∞ hasta x."));
    out("challenge",def.question);
    out("problem-text",def.problem);
    makeControls();
    rebuild(true);
    if(reflect&&location.protocol!=="file:")history.replaceState(null,"","#"+def.id);
  }

  function rebuild(resetEvent) {
    setRunning(false);
    batchRemaining=0;
    sample.reset();state.last=null;
    state.model=state.definition.build(state.params);
    const model=state.model;
    window.renderProbabilityFormula(state.definition,state.params,model);
    if(state.definition.id==="dados") {
      out("variable",operationLabels[state.params.operation]+" de las puntuaciones");
      out("description","Lanza dados equilibrados y aplica la operación seleccionada a sus puntuaciones. Los dados de diez caras se interpretan del 1 al 10. En las operaciones sucesivas se respeta el orden de lanzamiento.");
      out("formula-note",state.params.operation==="sum"?state.definition.notation.note:"Cada combinación ordenada de caras tiene la misma probabilidad. El cociente es entero y las divisiones y los restos se calculan de izquierda a derecha.");
    }
    if (resetEvent) {
      event.mode="le";
      $("event-mode").value=event.mode;
      state.mode="mass";
    }
    const [lo,hi]=model.range;
    const pad=model.discrete?1:(hi-lo)*.025;
    const step=model.discrete?1:Math.max(.001,10**Math.floor(Math.log10((hi-lo)/120)));
    state.threshold=[model.discrete?Math.floor(lo):+(lo-pad).toPrecision(6),model.discrete?Math.ceil(hi):+(hi+pad).toPrecision(6),step];
    event.a=model.discrete?Math.floor(model.mean):+(Math.round(model.mean/step)*step).toPrecision(7);
    event.b=model.discrete?event.a+1:+(event.a+Math.sqrt(model.variance)).toPrecision(7);
    syncEvent();
    $("mass-view").textContent=model.discrete?"Probabilidad":"Densidad";
    $("mass-view").setAttribute("aria-pressed",String(state.mode==="mass"));
    $("cdf-view").setAttribute("aria-pressed",String(state.mode==="cdf"));
    plot.setBase(model.range);
    out("parameter-note",state.definition.id==="dados"&&state.params.operation==="multiply" ? "El producto admite hasta 6 dados. Cambiar parámetros inicia una muestra nueva." : state.definition.id==="dados"&&["quotient","remainder"].includes(state.params.operation)?"Se opera de izquierda a derecha. Cambiar parámetros inicia una muestra nueva.":"Cambiar los parámetros de la distribución inicia una muestra nueva.");
    motion(false);draw();
  }

  function syncEvent() {
    const [min,max,step]=state.threshold;
    for(const key of ["a","b"]){
      $("event-"+key).value=event[key];
      $("event-"+key).step="any";
      const slider=$("range-"+key);
      slider.min=Math.min(min,event[key]);slider.max=Math.max(max,event[key]);slider.step=step;slider.value=event[key];
      slider.setAttribute("aria-valuetext",fmt(event[key],7));
    }
    $("event-b-label").hidden=event.mode!=="between";
    $("range-b").hidden=event.mode!=="between";
  }

  function probability(values) {
    const {a,b,mode}=event,m=state.model,n=sample.n;
    if(mode==="le")return [n?bound(values,a,true)/n:NaN,m.cdf(a)];
    if(mode==="gt")return [n?1-bound(values,a,true)/n:NaN,1-m.cdf(a)];
    if(mode==="eq")return [n?(bound(values,a,true)-bound(values,a))/n:NaN,m.discrete?m.pmf(a):0];
    if(a>b)return [n?0:NaN,0];
    const before=m.discrete?m.cdf(Math.ceil(a)-1):m.cdf(a);
    return [n?(bound(values,b,true)-bound(values,a))/n:NaN,clamp(m.cdf(b)-before,0,1)];
  }

  function stats() {
    const model=state.model,n=sample.n;
    const variance=sample.variance();
    const measures=[
      ["Media",n?sample.mean:NaN,model.mean],
      ["Desviación típica",Math.sqrt(variance),Math.sqrt(model.variance)],
      ["Varianza",variance,model.variance]
    ];
    for(let i=0;i<measures.length;i++){
      const [name,exp,theory]=measures[i];
      let node=$("stats").children[i];
      if(!node){
        node=document.createElement("div");node.className="stat";
        node.innerHTML='<h3></h3><div class="major"></div><div class="minor"></div>';
        node.children[0].textContent=name;
        $("stats").append(node);
      }
      node.children[1].textContent=fmt(exp);
      node.children[1].setAttribute("aria-label","Experimental: "+fmt(exp));
      node.children[2].textContent="Teoría "+fmt(theory);
    }
    out("count",countFormat.format(n));out("count-label",n===1?"repetición":"repeticiones");
    const [emp,expected]=probability(sample.sortedValues());
    out("event-empirical",pct(emp));out("event-theory",pct(expected));
    out("event-note",event.mode==="between"&&event.a>event.b?"El intervalo está vacío porque a>b."
      :!model.discrete&&event.mode==="eq"?"Con una distribución continua, la probabilidad exacta en un punto es cero."
      :!model.discrete&&event.mode==="between"?"En una distribución continua se obtiene el área del intervalo."
      :"La estimación experimental es la proporción de repeticiones que cumplen el suceso.");
    $("csv").disabled=!n;
    $("one").disabled=n>=maxSample;$("many").disabled=n>=maxSample;$("run").disabled=n>=maxSample;
    out("last",state.last?(state.definition.id==="dados"?operationLabels[state.params.operation]:"Último resultado")+" · "+fmt(state.last.value)+(state.selection.unit?" "+state.selection.unit:""):"Aún no hay resultados");
    const l=state.last;
    const details=l&&state.definition.id==="dados"&&l.outcomes?" · Caras: "+l.outcomes.join(", "):"";
    $("last").title=$("last").textContent+details;
    $("scene").setAttribute("aria-label",state.selection.label+(l?". Último resultado: "+fmt(l.value)+details:""));
    $("scene").title=$("last").title;
  }

  function draw() {
    const resolution=plot.draw(state),m=state.model;
    if(resolution){
      const text=state.mode==="cdf"?"F(x) acumula la probabilidad hasta x.":m.discrete
        ?resolution.group===1?"Altura de la barra: probabilidad de ese valor.":("Cada barra agrupa hasta "+resolution.group+" valores consecutivos.")
        :"El área de cada barra es la frecuencia relativa del intervalo.";
      const outside=resolution.outside?" · Fuera de la vista: "+countFormat.format(resolution.outside)+".":"";
      out("plot-note",text+outside+" Arrastra para desplazar y usa la rueda o los botones para ampliar.");
    }
    stats();
  }
  function queueDraw() {
    if(queued)return;
    queued=requestAnimationFrame(()=>{queued=0;draw();});
  }

  function addExperiments(n, animate=true) {
    const end=Math.min(n,maxSample-sample.n);
    if(end<=0)return;
    for(let i=0;i<end;i++) {
      const detail=i===end-1;
      const result=state.model.sample(Math.random,detail);
      sample.add(result.value);
      if(detail)state.last=result;
    }
    if(sample.n===maxSample){setRunning(false);setStatus("Límite de 50 000 repeticiones alcanzado.");}
    if(animate)motion(true);
    else motion(false);
    if(!batchRemaining || performance.now()-lastBatchDraw>180){lastBatchDraw=performance.now();queueDraw();}
  }

  function batch(n) {
    batchRemaining += n;
    setStatus((clock.running?"Simulando · ":"")+"Añadiendo "+countFormat.format(batchRemaining)+" repeticiones");
    batchChannel.port2.postMessage(null);
  }
  const batchChannel = new MessageChannel();
  batchChannel.port1.onmessage = () => {
    if(!batchRemaining)return;
    const count=Math.min(4000,batchRemaining);
    batchRemaining-=count;
    addExperiments(count,false);
    setStatus(batchRemaining ? (clock.running?"Simulando · ":"")+"Pendientes "+countFormat.format(batchRemaining) : clock.running?"Simulando":"");
    if(batchRemaining)batchChannel.port2.postMessage(null);
    else queueDraw();
  };

  function motion(animate) {
    clock.start=animate?performance.now():-1000;
    visual.draw($("scene"),state,animate?0:state.duration);
    if((animate||clock.running)&&!clock.id)clock.id=requestAnimationFrame(tick);
  }
  function tick(time) {
    clock.id=0;
    if(clock.running) {
      let speed=$("speed").valueAsNumber;
      clock.carry+=Math.min(.25,Math.max(0,(time-clock.lastFrame)/1000))*speed;
      clock.lastFrame=time;
      if(clock.carry>=1&&time-clock.lastDraw>=85){
        const n=Math.floor(clock.carry);clock.carry-=n;
        clock.lastDraw=time;
        addExperiments(n,false);
        clock.start=time;
        state.duration=speed<6?Math.min(480,800/speed):speed<20?130:85;
      }
    }
    visual.draw($("scene"),state,time-clock.start);
    if((clock.running||time-clock.start<state.duration)&&!clock.id)clock.id=requestAnimationFrame(tick);
  }
  function setStatus(text) {out("engine-status",text?" · "+text:"");}
  function setRunning(on) {
    clock.running=on&&sample.n<maxSample;
    $("run").setAttribute("aria-pressed",String(clock.running));
    $("run").innerHTML=clock.running?'<span aria-hidden="true">Ⅱ</span> Pausar':'<span aria-hidden="true">▶</span> Simular';
    if(!clock.running){state.duration=430;setStatus("");return;}
    clock.carry=1;
    clock.lastFrame=performance.now();clock.lastDraw=0;
    setStatus("Simulando");
    if(!clock.id)clock.id=requestAnimationFrame(tick);
  }

  $("controls").addEventListener("submit",e=>e.preventDefault());
  $("example").addEventListener("change",e=>choose(state.definition,Number(e.target.value)));
  $("speed").addEventListener("input",()=>out("speed-value",$("speed").value+" rep/s"));
  $("run").addEventListener("click",()=>setRunning(!clock.running));
  $("one").addEventListener("click",()=>{state.duration=330;addExperiments(100);});
  $("many").addEventListener("click",()=>batch(1000000));
  $("reset").addEventListener("click",()=>{batchRemaining=0;setRunning(false);sample.reset();state.last=null;motion(false);queueDraw();});
  $("overlay").addEventListener("change",e=>{state.overlay=e.target.checked;queueDraw();});
  for (const [id,name] of [["mass-view","mass"],["cdf-view","cdf"]])$(id).addEventListener("click",()=>{
    state.mode=name;
    $("mass-view").setAttribute("aria-pressed",String(name==="mass"));
    $("cdf-view").setAttribute("aria-pressed",String(name==="cdf"));
    $("hover").hidden=true;queueDraw();
  });
  $("zoom-out").addEventListener("click",()=>plot.zoom(1.24));
  $("zoom-in").addEventListener("click",()=>plot.zoom(.8));
  $("zoom-reset").addEventListener("click",()=>plot.reset());
  $("event-mode").addEventListener("change",e=>{event.mode=e.target.value;syncEvent();queueDraw();});
  for(const key of ["a","b"]){
    $("event-"+key).addEventListener("change",e=>{
      if(Number.isFinite(e.target.valueAsNumber)) event[key]=e.target.valueAsNumber;
      syncEvent();queueDraw();
    });
    $("range-"+key).addEventListener("input",e=>{
      event[key]=e.target.valueAsNumber;
      $("event-"+key).value=event[key];e.target.setAttribute("aria-valuetext",fmt(event[key],7));queueDraw();
    });
  }
  $("csv").addEventListener("click",()=>{
    const blob=new Blob(["repeticion,resultado\n",sample.items.map((v,i)=>(i+1)+","+v).join("\n")],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="muestra-"+state.definition.id+".csv";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  reduced.addEventListener("change",e=>{state.reduced=e.matches;motion(false);});
  new ResizeObserver(()=>{queueDraw();motion(false);}).observe($("experimento"));
  logo.addEventListener("load",()=>motion(false));
  const operationLabels={sum:"Suma",subtract:"Diferencia",max:"Mayor puntuación",multiply:"Producto",quotient:"Cociente entero",remainder:"Resto"};
  const diceOptions=[["d4",4,"4 caras"],["d6",6,"6 caras"],["d8",8,"8 caras"],["d10",10,"10 caras"],["vampire",10,"Vampiro"],["d20",20,"20 caras"]];
  function syncDicePicker() {
    if(!state.params)return;
    for(const button of $("dice-picker").children) {
      const active=Number(button.dataset.faces)===state.params.s && (button.dataset.die==="vampire")===!!state.params.vampire;
      button.setAttribute("aria-pressed",String(active));
    }
  }
  for(const [key,faces,label] of diceOptions) {
    const button=document.createElement("button");button.type="button";button.dataset.die=key;button.dataset.faces=faces;
    button.setAttribute("aria-label","Dado de "+label);
    const image=new Image();image.src="./media/dice/"+key+".webp";image.alt="";image.width=48;image.height=48;
    const caption=document.createElement("span");caption.textContent=label;
    button.append(image,caption);$("dice-picker").append(button);
    button.addEventListener("click",()=>{
      state.params=normalize(state.definition,{...state.params,s:faces,vampire:key==="vampire"});
      syncDicePicker();configureControls();rebuild(false);
    });
  }
  $("dice-operation").addEventListener("change",()=>{
    state.params=normalize(state.definition,{...state.params,operation:$("dice-operation").value});
    out("variable",operationLabels[state.params.operation]+" de las puntuaciones");
    configureControls();rebuild(false);
  });
  $("answers").addEventListener("input",()=>{
    const answers=$("answers").valueAsNumber;
    state.params={...state.params,answers,p:1/answers};
    out("answers-value",String(answers));configureControls();rebuild(false);
  });
  $("probability-format").addEventListener("change",()=>{
    state.probabilityFormat=$("probability-format").value;
    configureControls();draw();
  });
  buildPicker();
  const initial=models.find(m=>"#"+m.id===location.hash)||models[0];
  choose(initial,0);
  out("speed-value",$("speed").value+" rep/s");
  if(initial===models[0])addExperiments(120,false);
})();
