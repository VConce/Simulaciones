'use strict';
// Render static case formulas once; updates of the simulation keep the same markup.
const tex=String.raw;
const mathCases={
 point:{formula:tex`E_r=\frac{Q}{4\pi\varepsilon_0 r^2}`,charge:tex`Toda la carga: \(Q_{\mathrm{int}}=Q\).`,reason:tex`En una esfera centrada, \(\vec E\) es radial y su módulo es constante: \(\Phi=E_r\,4\pi r^2\).`,question:tex`Si duplicas \(r\), ¿se reduce también el flujo?`},
 line:{formula:tex`E_r=\frac{\lambda}{2\pi\varepsilon_0 r}`,charge:tex`\(Q_{\mathrm{int}}=\lambda h\). Aquí \(h=2\,\mathrm m\).`,reason:tex`El campo es radial, constante en el lateral y tangente a las tapas: \(\Phi=E_r\,2\pi rh\). Las tapas aportan cero.`,question:tex`Si duplicas \(r\), ¿qué ocurre con \(E\) y con \(Q_{\mathrm{int}}\)?`,answer:tex`\(E\) se divide entre dos. La longitud encerrada \(h\) no cambia, por lo que \(Q_{\mathrm{int}}\) y el flujo permanecen constantes.`},
 finite:{formula:tex`E_r(P)=\frac{\lambda L}{4\pi\varepsilon_0 r\sqrt{r^2+L^2/4}}`,charge:tex`\(Q_{\mathrm{int}}=\lambda\min(L,h)\), con \(h=2\,\mathrm m\).`,reason:tex`Gauss sigue siendo válido, pero \(E\) varía a lo largo del lateral y hay flujo por las tapas. No podemos sustituir la integral por \(E(P)\,2\pi rh\). La fórmula de \(P\) se obtiene integrando Coulomb en la mediatriz.`,answer:tex`Cerca del centro, si \(r\ll L\), \(E\approx\lambda/(2\pi\varepsilon_0 r)\). Lejos, si \(r\gg L\), \(E\approx kQ/r^2\), con \(Q=\lambda L\). Las tapas del cilindro finito no tienen, en general, flujo nulo.`},
 plane:{formula:tex`E_n=\frac{\sigma}{2\varepsilon_0}`,charge:tex`\(Q_{\mathrm{int}}=\sigma A\). \(A=\pi a^2\), con \(a=1\,\mathrm m\).`,reason:tex`Lámina ideal no conductora. \(\vec E\) es perpendicular al plano, igual en ambos lados. La pastilla cruza el plano: \(\Phi=2E_nA\); el lateral no contribuye.`,question:tex`Al alejar las tapas del plano, ¿disminuye \(E\)?`,answer:tex`No en el modelo de plano infinito: \(E\) no depende de la distancia. En una lámina finita esta aproximación deja de servir lejos de sus bordes o a grandes distancias.`},
 solid:{formula:tex`E_r=\begin{cases}\dfrac{Qr}{4\pi\varepsilon_0R^3},&r<R\\[6pt]\dfrac{Q}{4\pi\varepsilon_0r^2},&r\ge R\end{cases}`,charge:tex`Densidad volumétrica uniforme: \(Q_{\mathrm{int}}=Q(r/R)^3\) dentro; \(Q_{\mathrm{int}}=Q\) fuera.`,reason:tex`Esfera aislante de radio \(R=1\,\mathrm m\). \(\Phi=E_r\,4\pi r^2\). La carga encerrada crece como el volumen; dentro, \(E\) crece linealmente.`,answer:tex`En \(r=R\). Dentro crece proporcionalmente a \(r\); fuera decrece como \(1/r^2\). El campo es continuo en \(R\).`},
 shell:{formula:tex`E_r=\begin{cases}0,&r<R\\[6pt]\dfrac{Q}{4\pi\varepsilon_0r^2},&r>R\end{cases}`,charge:tex`Carga uniforme sobre una superficie de radio \(R=1\,\mathrm m\). \(Q_{\mathrm{int}}=0\) dentro; \(Q_{\mathrm{int}}=Q\) fuera.`,reason:tex`Gauss y la simetría esférica dan campo nulo dentro. En la capa ideal el campo presenta un salto; no se asigna un valor único en \(r=R\).`,question:tex`¿Basta con \(Q_{\mathrm{int}}=0\) para afirmar que \(E=0\)?`,answer:tex`No. Aquí se necesita además la simetría esférica para sacar \(E\) de la integral. En general, flujo nulo puede coexistir con campo no nulo.`},
 conductor:{formula:tex`E_r=\begin{cases}0,&r<R\\[6pt]\dfrac{Q}{4\pi\varepsilon_0r^2},&r>R\end{cases}`,charge:tex`Esfera conductora aislada, sin campos externos: toda la carga reside en su superficie, \(R=1\,\mathrm m\).`,reason:tex`Dentro del metal \(E=0\) en equilibrio electrostático. Fuera, la simetría esférica permite usar \(\Phi=E_r\,4\pi r^2\). Justo fuera: \(E_r=\sigma/\varepsilon_0\).`,question:tex`¿Por qué fuera aparece \(\sigma/\varepsilon_0\), y en la lámina \(\sigma/(2\varepsilon_0)\)?`},
 cylinder:{formula:tex`E_r=\begin{cases}\dfrac{\rho r}{2\varepsilon_0},&r<R\\[6pt]\dfrac{\rho R^2}{2\varepsilon_0 r},&r\ge R\end{cases}`,charge:tex`Aislante uniforme, \(R=1\,\mathrm m\). \(Q_{\mathrm{int}}=\rho\pi h\min(r^2,R^2)\); \(h=2\,\mathrm m\).`,reason:tex`El flujo por las tapas es cero. En el lateral \(\Phi=E_r\,2\pi rh\). Dentro, la carga encerrada crece como \(r^2\) y \(E\) crece como \(r\).`,answer:tex`A una línea con \(\lambda=\rho\pi R^2\). Cada metro contiene esa misma cantidad de carga; el campo exterior coincide.`}
};
for(const [key,content] of Object.entries(mathCases)){
 Object.assign(cases[key],content);
 cases[key].formula=katex.renderToString(content.formula,{displayMode:true,throwOnError:true,trust:false});
}
katex.render(tex`\Phi=\oiint_S\vec E\cdot\mathrm d\vec S=\frac{Q_{\mathrm{int}}}{\varepsilon_0}`,$('gaussLaw'),{throwOnError:true,trust:false});
const typeset=root=>renderMathInElement(root,{delimiters:[{left:'\\(',right:'\\)',display:false}],throwOnError:true,trust:false});
const selectWithPlainText=select;
select=function(key){selectWithPlainText(key);for(const id of ['steps','question','answer'])typeset($(id));};
typeset(document.querySelector('footer'));
document.querySelector('.metric:nth-of-type(2) span').innerHTML=tex`Flujo neto · \(Q_{\mathrm{int}}/\varepsilon_0\)`;
typeset(document.querySelector('.results'));
const narrowMenu=matchMedia('(max-width:700px)');
function adaptMenu(){ $('settingsPanel').open=!narrowMenu.matches; }
narrowMenu.addEventListener('change',adaptMenu);adaptMenu();
select(current);
