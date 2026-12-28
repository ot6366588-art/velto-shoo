/* VELTO — анимированный фон. Вставьте этот <script> в конец <body>. */
(()=>{
document.head.insertAdjacentHTML('beforeend',`<style>
html{background:#080f0c}body{background:transparent!important}
#vbg{position:fixed;left:0;top:0;width:100%;height:100vh;height:100lvh;z-index:-1;overflow:hidden;pointer-events:none;background:radial-gradient(90% 60% at 85% 0,#44695a,transparent 70%),linear-gradient(170deg,#17271f,#080f0c 70%)}
#vbg canvas{width:100%;height:100%;display:block}
#vbg .m{position:absolute;right:-1vw;top:0;writing-mode:vertical-rl;white-space:nowrap;font:800 min(24vw,150px)/1 Unbounded,system-ui,sans-serif;color:transparent;-webkit-text-stroke:1px #8cf0c41c;animation:vbm 70s linear infinite}
@keyframes vbm{to{transform:translateY(-50%)}}
@media(prefers-reduced-motion:reduce){#vbg .m{animation:none}}
</style>`);
const box=document.createElement('div');box.id='vbg';box.setAttribute('aria-hidden','true');
box.innerHTML='<canvas></canvas><div class="m">'+'VELTO\u00a0·\u00a0'.repeat(4)+'</div>';
document.body.prepend(box);
const cv=box.firstChild,gl=cv.getContext('webgl',{antialias:false,alpha:false,powerPreference:'low-power'});
if(!gl){cv.remove();return}
const FS=`precision highp float;
uniform vec2 R,M;uniform float T,S;uniform vec3 W;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return v;}
float ring(vec2 p,vec2 c,float r,float w){float d=abs(length(p-c)-r);return 1.-smoothstep(0.,w,d)+.3*exp(-d*70.);}
void main(){
 vec2 uv=gl_FragCoord.xy/R;float as=R.x/R.y,px=1./R.y,t=T;vec2 p=vec2(uv.x*as,uv.y);
 vec3 glow=vec3(.27,.41,.35),mint=vec3(.55,.94,.77);
 vec3 col=mix(vec3(.028,.055,.044),vec3(.085,.145,.115),uv.y*uv.y);
 vec2 q=vec2(fbm(p*1.7+t*.06),fbm(p*1.7+vec2(5.2,1.3)-t*.05));
 float f=fbm(p*1.3+2.4*q+vec2(0.,S*.25)+t*.035);
 col=mix(col,glow,smoothstep(.45,.85,f)*.55);
 col+=mint*pow(smoothstep(.4,.95,q.x*f*1.8),2.)*.17;
 col+=glow*exp(-length((uv-vec2(.92,1.02))*vec2(1.,1.4))*2.6)*(.75+.18*sin(t*.6));
 for(int k=0;k<2;k++){
  float o=float(k);
  float base=.27+o*.34+.05*sin(S*1.3+o*2.)+.085*sin(p.x*3.+t*.35+o*2.4)+.12*(n(vec2(p.x*1.8-t*.13,o*7.))-.5);
  float tw=sin(p.x*3.6-t*.5+o*1.9);
  float env=(.35+.65*smoothstep(-.3,.9,sin(p.x*2.+t*.25+o*3.)))*(.4+.6*abs(tw))*(1.-.45*o);
  for(int i=0;i<14;i++){
   float j=float(i)/13.-.5;
   float d=abs(uv.y-base-j*.13*tw-.01*sin(p.x*9.+t+j*6.));
   col+=mint*((1.-smoothstep(0.,px*1.7,d))*.25+.00014/(d+.004))*env*(1.-abs(j));
  }
 }
 col+=mint*(ring(p,vec2(as*.98,.93)+.02*vec2(sin(t*.3),cos(t*.23)),.25,px*1.6)*.11
  +ring(p,vec2(as*.8,.47)+.035*vec2(sin(t*.5),cos(t*.41)),.04,px*2.)*.3
  +ring(p,vec2(as*.1,.12)+.03*vec2(cos(t*.33),sin(t*.37)),.1,px*1.6)*.14);
 float sw=uv.x*.6+uv.y*.5-(fract(t/8.)*3.-.9);col+=mint*exp(-sw*sw*55.)*.075;
 vec2 m=p-vec2(M.x*as,M.y);col+=mint*exp(-dot(m,m)*24.)*.11;
 float age=t-W.z,rd=length(p-vec2(W.x*as,W.y))-age*.55;col+=mint*exp(-rd*rd*2600.)*exp(-age*1.9)*.4;
 col+=step(.87,fract((gl_FragCoord.x+gl_FragCoord.y)/(R.y/90.)))*.012;
 col*=1.-.3*pow(length(uv-.5)*1.25,2.);
 gl_FragColor=vec4(col+(h(gl_FragCoord.xy)-.5)/180.,1.);
}`;
const pr=gl.createProgram();
[[gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}'],[gl.FRAGMENT_SHADER,FS]].forEach(([type,src])=>{
 const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);gl.attachShader(pr,s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(s))});
gl.linkProgram(pr);
if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){cv.remove();return}
gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
const at=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0);
const U={};['R','M','T','S','W'].forEach(k=>U[k]=gl.getUniformLocation(pr,k));
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,t0=performance.now();
const time=()=>(performance.now()-t0)/1000+6;
let mx=.75,my=.8,tx=.75,ty=.8,tap=[0,0,-99],last=0;
const pos=e=>[e.clientX/innerWidth,1-e.clientY/cv.clientHeight];
addEventListener('pointermove',e=>[tx,ty]=pos(e),{passive:true});
addEventListener('pointerdown',e=>{[tx,ty]=pos(e);tap=[tx,ty,time()]},{passive:true});
function draw(){
 const d=Math.min(devicePixelRatio||1,1.5),w=cv.clientWidth*d|0,hh=cv.clientHeight*d|0;
 if(cv.width!==w||cv.height!==hh){cv.width=w;cv.height=hh;gl.viewport(0,0,w,hh)}
 mx+=(tx-mx)*.08;my+=(ty-my)*.08;
 gl.uniform2f(U.R,w,hh);gl.uniform2f(U.M,mx,my);gl.uniform1f(U.T,calm?12:time());
 gl.uniform1f(U.S,scrollY/innerHeight);gl.uniform3fv(U.W,tap);
 gl.drawArrays(gl.TRIANGLES,0,3)}
if(calm){draw();addEventListener('resize',draw)}
else(function loop(now){requestAnimationFrame(loop);if(now-last>31){last=now;draw()}})(100);
})();