(function () {
const { models } = window.Probabilidad;
const tex = {
  "dados": [
    "P(X=k)=s^{-n}[z^k](z+z^2+\\cdots+z^s)^n",
    "",
    "\\frac{n(s+1)}2",
    "\\frac{n(s^2-1)}{12}"
  ],
  "binomial": [
    "P(X=k)=\\binom nk p^k(1-p)^{n-k}",
    "",
    "np",
    "np(1-p)"
  ],
  "hipergeometrica": [
    "P(X=k)=\\frac{\\binom Kk\\binom{N-K}{n-k}}{\\binom Nn}",
    "",
    "\\frac{nK}N",
    "n\\frac KN\\left(1-\\frac KN\\right)\\frac{N-n}{N-1}"
  ],
  "geometrica": [
    "P(X=k)=(1-p)^{k-1}p",
    "F(x)=\\begin{cases}0&x<1\\\\1-(1-p)^{\\lfloor x\\rfloor}&x\\geq1\\end{cases}",
    "\\frac1p",
    "\\frac{1-p}{p^2}"
  ],
  "negbin": [
    "P(X=k)=\\binom{k-1}{r-1}p^r(1-p)^{k-r}",
    "",
    "\\frac rp",
    "\\frac{r(1-p)}{p^2}"
  ],
  "poisson": [
    "P(X=k)=e^{-\\lambda}\\frac{\\lambda^k}{k!},\\quad\\lambda=rt",
    "",
    "\\lambda",
    "\\lambda"
  ],
  "uniforme": [
    "f(x)=\\begin{cases}\\frac1{b-a}&a\\leq x\\leq b\\\\0&\\text{en otro caso}\\end{cases}",
    "F(x)=\\begin{cases}0&x<a\\\\\\frac{x-a}{b-a}&a\\leq x\\leq b\\\\1&x>b\\end{cases}",
    "\\frac{a+b}2",
    "\\frac{(b-a)^2}{12}"
  ],
  "normal": [
    "f(x)=\\frac1{\\sigma\\sqrt{2\\pi}}e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}",
    "F(x)=\\Phi\\left(\\frac{x-\\mu}{\\sigma}\\right)",
    "\\mu",
    "\\sigma^2"
  ],
  "exponencial": [
    "f(x)=\\begin{cases}\\lambda e^{-\\lambda x}&x\\geq0\\\\0&x<0\\end{cases}",
    "F(x)=\\begin{cases}0&x<0\\\\1-e^{-\\lambda x}&x\\geq0\\end{cases}",
    "\\frac1\\lambda",
    "\\frac1{\\lambda^2}"
  ],
  "triangular": [
    "f(x)=\\begin{cases}\\frac{2(x-a)}{(b-a)(c-a)}&a\\leq x<c\\\\\\frac2{b-a}&x=c\\\\\\frac{2(b-x)}{(b-a)(b-c)}&c<x\\leq b\\\\0&\\text{en otro caso}\\end{cases}",
    "F(x)=\\begin{cases}0&x\\leq a\\\\\\frac{(x-a)^2}{(b-a)(c-a)}&a<x<c\\\\\\frac{c-a}{b-a}&x=c\\\\1-\\frac{(b-x)^2}{(b-a)(b-c)}&c<x<b\\\\1&x\\geq b\\end{cases}",
    "\\frac{a+b+c}3",
    "\\frac{(b-a)^2+(c-a)^2+(b-c)^2}{36}"
  ]
};
const operations = {"subtract":"X=D_1-\\sum_{i=2}^nD_i","max":"X=\\max(D_1,\\ldots,D_n)","multiply":"X=\\prod_{i=1}^nD_i","quotient":"Q_1=D_1,\\quad Q_i=\\left\\lfloor Q_{i-1}/D_i\\right\\rfloor,\\quad X=Q_n","remainder":"R_1=D_1,\\quad R_i=R_{i-1}\\bmod D_i,\\quad X=R_n"};
function render(id, expression) {
  const element = document.getElementById(id);
  if (window.katex) window.katex.render(expression, element, {throwOnError:true, displayMode:true});
  else element.textContent = expression;
}
window.renderProbabilityFormula = function(def, params, model) {
  let [mass,cdf,mean,variance] = tex[def.id];
  if (def.id === "dados" && params.operation !== "sum") {
    mass = operations[params.operation] + ",\\quad P(X=k)=\\frac{\\#\\{\\boldsymbol d:X(\\boldsymbol d)=k\\}}{s^n}";
    mean = model.mean.toPrecision(6);
    variance = model.variance.toPrecision(6);
  }
  render("formula-mass", mass);
  render("formula-cdf", cdf || "F(x)=\\sum_{k\\leq\\lfloor x\\rfloor}P(X=k)");
  render("formula-moments", "\\mathrm E(X)=" + mean + ",\\qquad \\mathrm{Var}(X)=" + variance + ",\\qquad \\sigma=\\sqrt{\\mathrm{Var}(X)}");
};

const problems = {
  "dados": "Se lanzan dos dados equilibrados de seis caras. ¿Cuál es la probabilidad de que la suma sea 8? ¿Y de obtener un resultado mayor que 8? Repite el estudio escogiendo la mayor de las dos puntuaciones.",
  "binomial": "Un submarino lanza 8 torpedos en un ejercicio. Cada uno alcanza el blanco con probabilidad 0.3, de manera independiente. ¿Qué probabilidad hay de que acierten exactamente 2? ¿Y de que acierte al menos uno?",
  "hipergeometrica": "En una oposición hay 71 temas, de los que se extraen al azar 4, y el opositor debe escoger uno de esos 4 para desarrollar. Un opositor ha preparado 25 temas. ¿Cuál es la probabilidad de que le toque exactamente un tema de esos 4 que se haya estudiado? ¿Y 2? ¿Y que le toque alguno?",
  "geometrica": "Una jugadora encesta cada tiro con probabilidad 0.7, independientemente de los anteriores. ¿Qué probabilidad hay de que su primera canasta llegue en el tercer tiro? ¿Y de que necesite más de cuatro?",
  "negbin": "Una jugadora encesta con probabilidad 0.7 en cada tiro independiente. Necesita 5 canastas para superar una prueba. ¿Qué probabilidad hay de que lo consiga exactamente en el octavo tiro?",
  "poisson": "A una recepción llegan de media 2 llamadas por minuto, con tasa constante y llegadas independientes. ¿Cuál es la probabilidad de recibir exactamente 6 llamadas en 3 minutos? ¿Y más de 6?",
  "uniforme": "Un autobús pasa cada 12 minutos y llegas a la parada en un instante elegido uniformemente entre dos pasos. ¿Qué probabilidad hay de esperar entre 3 y 7 minutos? ¿Y de esperar menos de 2?",
  "normal": "Las puntuaciones de un test de inteligencia se modelan mediante una normal de media 100 y desviación típica 15. ¿Qué proporción obtiene entre 85 y 115 puntos? ¿Y más de 130?",
  "exponencial": "Las llamadas a una centralita siguen un proceso de Poisson con tasa 0.3 por minuto. ¿Qué probabilidad hay de esperar más de 5 minutos hasta la próxima llamada? ¿Y menos de 2?",
  "triangular": "El tiempo de una tarea se modela con una distribución triangular de mínimo 2 minutos, máximo 12 y moda 5. ¿Qué probabilidad hay de acabar antes de 6 minutos? ¿Cuál es la duración media?"
};
for (const def of models) def.problem=problems[def.id];
const example=(label,params,visual,variable,description,unit="")=>({label,params,visual,variable,description,unit});
const bin=models.find(m=>m.id==="binomial");
bin.presets[2]={...example("Preguntas de un test",{n:20,p:.25,answers:4},"quiz","Número de aciertos","Responde al azar preguntas independientes con una sola respuesta correcta. La probabilidad de éxito es 1 entre el número de respuestas."),answers:true};
bin.presets.push(
example("Torpedos lanzados por un submarino",{n:8,p:.3},"target","Torpedos que alcanzan el blanco","Modelo de un ejercicio con lanzamientos independientes y probabilidad de acierto constante."),
example("Piezas defectuosas",{n:30,p:.05},"quiz","Piezas defectuosas","Se inspeccionan piezas independientes de un proceso con una proporción estable de defectos."),
example("Semillas germinadas",{n:25,p:.85},"quiz","Semillas que germinan","Se modelan semillas independientes sometidas a condiciones homogéneas."),
example("Penaltis",{n:5,p:.75},"basket","Penaltis marcados","Modelo ideal de lanzamientos independientes con probabilidad de acierto fija."),
example("Respuestas a una encuesta",{n:40,p:.6},"quiz","Personas que responden sí","En un muestreo independiente, cada persona responde sí con la misma probabilidad."),
example("Paquetes entregados a tiempo",{n:20,p:.9},"quiz","Entregas puntuales","Se supone independencia entre entregas y una probabilidad constante de llegar a tiempo."),
example("Detección de una señal",{n:15,p:.8},"sensor","Señales detectadas","Cada ensayo presenta una señal y el detector responde correctamente con probabilidad fija.")
);
const normal=models.find(m=>m.id==="normal");
normal.presets.push(
example("Test de inteligencia",{mu:100,sigma:15},"normal","Puntuación en el test","Modelo ideal de una escala tipificada de media 100 y desviación típica 15.","puntos"),
example("Masa de envases",{mu:200,sigma:4},"factory","Masa del envase","Un proceso de llenado fluctúa alrededor de 200 g.","g"),
example("Tiempo de reacción",{mu:200,sigma:20},"clock","Tiempo de reacción","Aproximación normal para un grupo homogéneo y condiciones controladas.","ms"),
example("Notas de una prueba",{mu:6,sigma:1.5},"normal","Calificación","Aproximación en la zona central de las notas. La normal permite valores fuera de 0 a 10, por lo que conviene revisar sus colas.","puntos"),
example("Temperatura de un recinto",{mu:21,sigma:1},"sensor","Temperatura","Fluctuaciones en torno a una temperatura estable.","°C"),
example("Error de posicionamiento",{mu:0,sigma:3},"sensor","Error horizontal","Se idealiza un error de posición simétrico centrado en cero.","cm"),
example("Resistencia de componentes",{mu:100,sigma:5},"factory","Resistencia eléctrica","Componentes de un proceso estable presentan pequeñas diferencias respecto al valor nominal.","Ω")
);
models.find(m=>m.id==="hipergeometrica").presets.push(example("Temas de oposición",{N:71,K:25,n:4},"urn","Temas preparados entre los cuatro extraídos","Se extraen cuatro temas distintos de un temario de 71, del que se han preparado 25."));
})();

