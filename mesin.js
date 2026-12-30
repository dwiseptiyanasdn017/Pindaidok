/* Mesin pemindai: deteksi halaman, meluruskan, dan filter. Tanpa pustaka luar.
   Berkas ini dipakai dua kali: sebagai <script> di halaman, dan sebagai Web Worker supaya layar tidak beku.

   Deteksi:
   Kertas dicari sebagai satu daerah utuh yang dibatasi tepi terkuat (watershed), bukan sebagai bentuk bersudut empat,
   jadi lipatan, tepi melengkung, dan sudut terlipat tidak memutus deteksi. */
const Deteksi=(()=>{
const blur=(a,w,h)=>{ // binomial 1-2-1
  const t=new Float32Array(w*h), o=new Float32Array(w*h);
  for(let y=0;y<h;y++){ const r=y*w; t[r]=(3*a[r]+a[r+1])/4; for(let x=1;x<w-1;x++) t[r+x]=(a[r+x-1]+2*a[r+x]+a[r+x+1])/4; t[r+w-1]=(3*a[r+w-1]+a[r+w-2])/4; }
  for(let x=0;x<w;x++){ o[x]=(3*t[x]+t[x+w])/4; const e=(h-1)*w+x; o[e]=(3*t[e]+t[e-w])/4; }
  for(let y=1;y<h-1;y++){ const r=y*w; for(let x=0;x<w;x++) o[r+x]=(t[r+x-w]+2*t[r+x]+t[r+x+w])/4; }
  return o; };
const morf=(a,w,h,r,max)=>{ // maksimum/minimum kotak (2r+1), dikerjakan sebagai r kali kotak 3×3
  let s=a, d=new Float32Array(w*h), e=new Float32Array(w*h);
  for(let p=0;p<r;p++){
    for(let y=0;y<h;y++){ const o=y*w; let l=s[o], c=l; for(let x=0;x<w;x++){ const n=x<w-1?s[o+x+1]:c; d[o+x]=max?(l>c?(l>n?l:n):(c>n?c:n)):(l<c?(l<n?l:n):(c<n?c:n)); l=c; c=n; } }
    for(let y=0;y<h;y++){ const o=y*w, u=y?o-w:o, v=y<h-1?o+w:o; for(let x=0;x<w;x++){ const l=d[u+x],c=d[o+x],n=d[v+x]; e[o+x]=max?(l>c?(l>n?l:n):(c>n?c:n)):(l<c?(l<n?l:n):(c<n?c:n)); } }
    if(s===a) s=new Float32Array(w*h); const t=s; s=e; e=t; }
  return s; };
function peta(px,w,h){
  const n=w*h, L=new Float32Array(n), A=new Float32Array(n), B=new Float32Array(n);
  for(let i=0,k=0;i<n;i++,k+=4){ const r=px[k],g=px[k+1],b=px[k+2], l=(r+2*g+b)/4; L[i]=l; const s=128/(l+40); A[i]=(r-g)*s; B[i]=((r+g)/2-b)*s; }
  const l=blur(L,w,h), R=Math.max(2,Math.round(Math.max(w,h)/107)); const a=blur(blur(A,w,h),w,h), b=blur(blur(B,w,h),w,h);
  const c=blur(morf(morf(l,w,h,R,true),w,h,R,false),w,h);   // tulisan hilang, kertas tersisa
  const G=new Float32Array(n);
  const gr=(f,i)=>{ const dx=(f[i+1]-f[i-1])*2+f[i+1-w]-f[i-1-w]+f[i+1+w]-f[i-1+w], dy=(f[i+w]-f[i-w])*2+f[i+w-1]-f[i-w-1]+f[i+w+1]-f[i-w+1]; return Math.sqrt(dx*dx+dy*dy)/4; };
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const i=y*w+x, t=c[i]+30; const g=gr(c,i)*120/t, k=gr(a,i)+gr(b,i); G[i]=g+1.2*k; }
  return {G,w,h};
}
/* Watershed bertanda dengan antrean ember: daerah kertas dan latar tumbuh dari tandanya, bertemu di tepi terkuat */
function daerah(G,w,h,lab){ // lab: 1=kertas 2=latar 0=belum; diisi di tempat
  const n=w*h, NB=256, head=new Int32Array(NB).fill(-1), tail=new Int32Array(NB), next=new Int32Array(n), inq=new Uint8Array(n), Q=new Uint8Array(n), D=[-1,1,-w,w];
  for(let i=0;i<n;i++){ const v=G[i]*3; Q[i]=v>255?255:v; if(lab[i]) inq[i]=1; }
  // bingkai gambar selalu latar, jadi tetangga piksel di antrean tidak pernah keluar batas
  const push=(i,l)=>{ inq[i]=1; next[i]=-1; if(head[l]<0) head[l]=i; else next[tail[l]]=i; tail[l]=i; };
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const i=y*w+x; if(!lab[i]&&(lab[i-1]||lab[i+1]||lab[i-w]||lab[i+w])) push(i,Q[i]); }
  for(let cur=0;cur<NB;){ const i=head[cur]; if(i<0){ cur++; continue; } head[cur]=next[i];
    let l=2,bg=1e9; for(let k=0;k<4;k++){ const j=i+D[k]; if(lab[j]){ const d=Math.abs(G[j]-G[i]); if(d<bg){bg=d;l=lab[j];} } } lab[i]=l;
    for(let k=0;k<4;k++){ const j=i+D[k]; if(!inq[j]) push(j,Q[j]>cur?Q[j]:cur); } }
  return lab;
}
const silang=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
function lambung(P){ P.sort((a,b)=>a[0]-b[0]||a[1]-b[1]); const L=[],U=[]; for(const p of P){ while(L.length>1&&silang(L[L.length-2],L[L.length-1],p)<=0)L.pop(); L.push(p);} for(let i=P.length-1;i>=0;i--){ const p=P[i]; while(U.length>1&&silang(U[U.length-2],U[U.length-1],p)<=0)U.pop(); U.push(p);} L.pop();U.pop(); return L.concat(U); }
const luas=P=>{ let s=0; for(let i=0;i<P.length;i++){ const a=P[i],b=P[(i+1)%P.length]; s+=a[0]*b[1]-b[0]*a[1]; } return Math.abs(s)/2; };
const potong=(a,b,c,d)=>{ const r=[b[0]-a[0],b[1]-a[1]], s=[d[0]-c[0],d[1]-c[1]], k=r[0]*s[1]-r[1]*s[0]; if(Math.abs(k)<1e-9) return null; const t=((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/k; return [a[0]+t*r[0],a[1]+t*r[1]]; };
/* Segi empat terkecil dari lambung: sisi terpendek dihapus dengan memanjangkan sisi tetangganya (sudut terlipat ikut pulih) */
function segiempat(H){
  let P=H.slice();
  while(P.length>4){ let bi=-1,bc=1e18,bp=null; const n=P.length;
    for(let i=0;i<n;i++){ const a=P[(i+n-1)%n],b=P[i],c=P[(i+1)%n],d=P[(i+2)%n]; const x=potong(a,b,d,c); if(!x) continue;
      const t1=(x[0]-b[0])*(b[0]-a[0])+(x[1]-b[1])*(b[1]-a[1]), t2=(x[0]-c[0])*(c[0]-d[0])+(x[1]-c[1])*(c[1]-d[1]); if(t1<0||t2<0) continue;
      const k=Math.abs(silang(b,c,x))/2; if(k<bc){bc=k;bi=i;bp=x;} }
    if(bi<0) return null; const j=(bi+1)%n; P[bi]=bp; P.splice(j,1); }
  return P.length===4?P:null;
}
function sudutOk(P){ for(let i=0;i<4;i++){ const p=P[i],a=P[(i+3)%4],b=P[(i+1)%4], u=[a[0]-p[0],a[1]-p[1]],v=[b[0]-p[0],b[1]-p[1]], c=(u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v)+1e-9); if(Math.abs(c)>.55) return false; } return true; }
function nilai(m,lab,w,h){ // m: peta; lab==1 daerah kertas → {P,skor}
  const {G}=m, pts=[]; let ar=0;
  for(let y=0;y<h;y++){ let a=-1,b=-1; for(let x=0;x<w;x++) if(lab[y*w+x]===1){ ar++; if(a<0)a=x; b=x; } if(a>=0){ pts.push([a,y]); if(b!==a) pts.push([b,y]); } }
  if(ar<.08*w*h||ar>.96*w*h) return null;
  const H=lambung(pts); if(H.length<4) return null; const P=segiempat(H); if(!P||!sudutOk(P)) return null;
  const aq=luas(P); if(aq>1.05*w*h) return null; const isi=ar/aq, ah=luas(H), cemb=ar/ah;
  // dukungan tepi: kekuatan gradien sepanjang batas daerah, dinilai per sisi
  const s=[0,0,0,0], c=[0,0,0,0], beda=[0,0,0,0]; 
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const i=y*w+x; if(lab[i]!==1||(lab[i-1]===1&&lab[i+1]===1&&lab[i-w]===1&&lab[i+w]===1)) continue;
    let bd=1e9,bk=0; for(let k=0;k<4;k++){ const a=P[k],b=P[(k+1)%4],d=Math.abs(silang(a,b,[x,y]))/(Math.hypot(b[0]-a[0],b[1]-a[1])+1e-9); if(d<bd){bd=d;bk=k;} }
    const g=Math.max(G[i],G[i-1],G[i+1],G[i-w],G[i+w]); s[bk]+=Math.min(1,g/14); c[bk]++; }
  let mn=1,av=0; for(let k=0;k<4;k++){ const v=c[k]?s[k]/c[k]:0; mn=Math.min(mn,v); av+=v/4; }
  return {P,isi,cemb,av,mn,ar:ar/(w*h),skor:av*.6+mn*.4+1.6*(Math.min(isi,1)-.9)+.8*(cemb-.95)+.4*Math.min(.5,ar/(w*h))};
}
/* Buka morfologi daerah: tonjolan tipis (benda lain yang menempel di tepi kertas) dilepas, lalu ambil bagian yang memuat pusat */
function rapikan(lab,w,h,r){
  const n=w*h, f=new Float32Array(n); for(let i=0;i<n;i++) f[i]=lab[i]===1?1:0;
  const o=morf(morf(f,w,h,r,false),w,h,r,true), id=new Uint8Array(n); let s=-1,bd=1e9;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(o[y*w+x]){ const d=(x-w/2)**2+(y-h/2)**2; if(d<bd){bd=d;s=y*w+x;} }
  if(s<0) return null; const q=new Int32Array(n); let a=0,b=0; q[b++]=s; id[s]=1;
  while(a<b){ const i=q[a++],x=i%w; if(x>0&&o[i-1]&&!id[i-1]){id[i-1]=1;q[b++]=i-1;} if(x<w-1&&o[i+1]&&!id[i+1]){id[i+1]=1;q[b++]=i+1;} if(i>=w&&o[i-w]&&!id[i-w]){id[i-w]=1;q[b++]=i-w;} if(i<n-w&&o[i+w]&&!id[i+w]){id[i+w]=1;q[b++]=i+w;} }
  return id;
}
/* Garis batas berurutan (penelusuran Moore) */
function batas(id,w,h){
  let s=-1; for(let i=0;i<w*h;i++) if(id[i]){s=i;break;} if(s<0) return null;
  const D=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]], P=[]; let x=s%w,y=(s/w)|0,d=0; const x0=x,y0=y;
  for(let it=0;it<8*(w+h);it++){ P.push([x,y]); let k=0; for(;k<8;k++){ const e=(d+6+k)%8,X=x+D[e][0],Y=y+D[e][1]; if(X>=0&&Y>=0&&X<w&&Y<h&&id[Y*w+X]){ x=X;y=Y;d=e;break; } } if(k===8) break; if(x===x0&&y===y0) break; }
  return P;
}
const RASIO=.78;
const garis=(K,a,b)=>{ // garis kuadrat terkecil titik K[a..b] (melingkar)
  const n=K.length; let sx=0,sy=0,c=0; for(let i=a;i<=b;i++){ const p=K[((i%n)+n)%n]; sx+=p[0];sy+=p[1];c++; } sx/=c;sy/=c; let xx=0,xy=0,yy=0;
  for(let i=a;i<=b;i++){ const p=K[((i%n)+n)%n],u=p[0]-sx,v=p[1]-sy; xx+=u*u;xy+=u*v;yy+=v*v; } const t=.5*Math.atan2(2*xy,xx-yy); return {x:sx,y:sy,dx:Math.cos(t),dy:Math.sin(t)}; };
const temu=(g,k)=>potong([g.x,g.y],[g.x+g.dx,g.y+g.dy],[k.x,k.y],[k.x+k.dx,k.y+k.dy]);
/* Lengkung satu sisi a→b: simpangan garis batas dari garis lurus di 9 titik, dibagi panjang sisi (+ = ke luar halaman). null = lurus. */
const N_TEPI=9;
function lengkung(K,a,b,ia,ib,na,nb){
  const n=K.length, L=Math.hypot(b[0]-a[0],b[1]-a[1]), ux=(b[0]-a[0])/L, uy=(b[1]-a[1])/L, v=new Array(N_TEPI).fill(0); let maks=0;
  const m=((ib-ia)%n+n)%n||1, H=Array.from({length:N_TEPI},()=>[]);
  for(let j=0;j<=m;j++){ const p=K[(ia+j)%n], x=p[0]-a[0], y=p[1]-a[1], t=(x*ux+y*uy)/L*(N_TEPI+1)-1, i=Math.round(t); if(i>=0&&i<N_TEPI&&Math.abs(t-i)<.4) H[i].push((x*uy-y*ux)/L); }
  for(let i=0;i<N_TEPI;i++){ const u=(i+1)/(N_TEPI+1); if((!na&&u<.32)||(!nb&&u>.68)||!H[i].length) continue; H[i].sort((p,q)=>p-q); v[i]=H[i][H[i].length>>1]; }
  const o=v.map((x,i)=>{ const p=i?v[i-1]:0,q=i<N_TEPI-1?v[i+1]:0; return (p+2*x+q)/4; }).map(x=>Math.max(-.12,Math.min(.12,x))); for(const x of o) maks=Math.max(maks,Math.abs(x));
  return maks*L<Math.max(1.6,.008*L)?null:o.map(x=>+x.toFixed(4));
}
/* Empat sudut kertas pada garis batasnya. Q: segi empat kasar dari lambung. */
function sudutKertas(K,Q){
  const n=K.length, arm=Math.max(6,Math.round(n*.035)), out=[], idx=[], asli=[];
  const belok=i=>{ const a=K[(i-arm+n)%n],p=K[i],b=K[(i+arm)%n]; return Math.abs(Math.atan2(silang(a,p,b),(p[0]-a[0])*(b[0]-p[0])+(p[1]-a[1])*(b[1]-p[1])))*180/Math.PI; };
  const T=K.map((_,i)=>belok(i));
  for(let k=0;k<4;k++){ const q=Q[k], sisi=Math.min(Math.hypot(Q[(k+1)%4][0]-q[0],Q[(k+1)%4][1]-q[1]),Math.hypot(Q[(k+3)%4][0]-q[0],Q[(k+3)%4][1]-q[1]));
    let bi=-1,bs=-1e9,ni=0,nd=1e9; for(let i=0;i<n;i++){ const d=Math.hypot(K[i][0]-q[0],K[i][1]-q[1]); if(d<nd){nd=d;ni=i;} if(d<.3*sisi){ const s=T[i]-90*d/sisi; if(s>bs){bs=s;bi=i;} } }
    const qa=Q[(k+3)%4],qb=Q[(k+1)%4], E=Math.abs(Math.atan2(silang(qa,q,qb),(q[0]-qa[0])*(qb[0]-q[0])+(q[1]-qa[1])*(qb[1]-q[1])))*180/Math.PI;
    if(bi>=0&&T[bi]>RASIO*E){ // sudut nyata: potongan dua garis setempat
      const e=Math.max(2,Math.round(arm*.2)), x=temu(garis(K,bi-arm,bi-e),garis(K,bi+e,bi+arm)); const p=x&&Math.hypot(x[0]-K[bi][0],x[1]-K[bi][1])<arm*.5?x:K[bi]; out.push([p[0],p[1]]); idx.push(bi); asli.push(true); }
    else { // sudut terlipat atau membulat: perpanjang kedua sisi di luar bagian yang terpotong
      let a=ni,b=ni; const dekat=i=>{ const p=K[((i%n)+n)%n]; return p; };
      const L=Math.round(n*.1); const cari=(dir)=>{ let best=null; for(let m=Math.round(n*.02);m<n*.12;m+=2){ const g=dir<0?garis(K,ni-m-L,ni-m):garis(K,ni+m,ni+m+L); let r=0; for(let j=0;j<=L;j+=3){ const p=dekat(dir<0?ni-m-j:ni+m+j); r+=Math.abs((p[0]-g.x)*g.dy-(p[1]-g.y)*g.dx); } r=r/(L/3)+m*.012; if(!best||r<best.r) best={r,g}; } return best.g; };
      const x=temu(cari(-1),cari(1)); const p=x&&Math.hypot(x[0]-q[0],x[1]-q[1])<.2*sisi?x:q; out.push([p[0],p[1]]); idx.push(ni); asli.push(false); }
  }
  let k0=0; for(let k=1;k<4;k++) if(out[k][0]+out[k][1]<out[k0][0]+out[k0][1]) k0=k;
  const P=[0,1,2,3].map(k=>out[(k+k0)%4]), I=[0,1,2,3].map(k=>idx[(k+k0)%4]), nyata=[0,1,2,3].map(k=>asli[(k+k0)%4]);
  return {P,tepi:P.map((p,k)=>lengkung(K,p,P[(k+1)%4],I[k],I[(k+1)%4],nyata[k],nyata[(k+1)%4]))};
}
function semua(px,w,h,bibit){
  const m=peta(px,w,h), n=w*h, out=[];
  for(const [rx,ry,cx,cy] of bibit||BIBIT){
    const t=new Uint8Array(n); for(let x=0;x<w;x++){t[x]=2;t[n-1-x]=2;} for(let y=0;y<h;y++){t[y*w]=2;t[y*w+w-1]=2;}
    for(let y=Math.round(h*(cy-ry));y<h*(cy+ry);y++) for(let x=Math.round(w*(cx-rx));x<w*(cx+rx);x++) t[y*w+x]=1;
    const id=rapikan(daerah(m.G,w,h,t),w,h,Math.max(2,Math.round(Math.max(w,h)/64))); if(!id) continue;
    const r=nilai(m,id,w,h); if(!r) continue; const s=sudutKertas(batas(id,w,h),r.P); if(luas(s.P)>.5*luas(r.P)&&sudutOk(s.P)) r.P=s.P, r.tepi=s.tepi; out.push(r); }
  return out;
}
function cari(px,w,h,bibit){ let b=null; for(const r of semua(px,w,h,bibit)) if(!b||r.skor>b.skor) b=r; return b; }
const BIBIT=[[.12,.12,.5,.5],[.27,.27,.5,.5],[.06,.33,.5,.5]];   // bentuk tanda kertas di tengah gambar: kecil, besar, memanjang
/* Geser sudut ke tepi sebenarnya memakai gambar yang lebih besar (k = perbandingan ukuran). */
function haluskan(px,w,h,r,k){
  const P=r.P.map(p=>[(p[0]+.5)*k-.5,(p[1]+.5)*k-.5]), N=28, R=Math.ceil(2.2*k), G=[];
  const lum=(x,y)=>{ x=x<0?0:x>w-1?w-1:x|0; y=y<0?0:y>h-1?h-1:y|0; const i=(y*w+x)*4; return px[i]+2*px[i+1]+px[i+2]; };
  for(let s=0;s<4;s++){ const a=P[s],b=P[(s+1)%4],L=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/L,uy=(b[1]-a[1])/L,nx=uy,ny=-ux,D=[];
    for(let j=0;j<N;j++){ const u=.06+.88*j/(N-1), t=r.tepi&&r.tepi[s]?simpang(r.tepi[s],u)*L:0, cx=a[0]+ux*L*u+nx*t, cy=a[1]+uy*L*u+ny*t, V=[];
      for(let d=-R-2;d<=R+2;d++){ let v=0; for(let q=-3;q<=3;q++) v+=lum(cx+nx*d+ux*q+.5,cy+ny*d+uy*q+.5); V.push(v/28); }
      let bd=0,bg=0; for(let i=2;i<V.length-2;i++){ const g=Math.abs(V[i+1]+V[i+2]-V[i-1]-V[i-2])*(1-.35*Math.abs(i-R-2)/R); if(g>bg){bg=g;bd=i-R-2;} } if(bg>7) D.push([u,bd]); }
    let A=0,B=0; if(D.length>=N*.4){ const m=D.map(d=>d[1]).sort((x,y)=>x-y)[D.length>>1], I=D.filter(d=>Math.abs(d[1]-m)<=Math.max(1.5,.7*k)); let su=0,sd=0,uu=0,ud=0; for(const [u,d] of I){su+=u;sd+=d;} su/=I.length;sd/=I.length; for(const [u,d] of I){uu+=(u-su)**2;ud+=(u-su)*(d-sd);} const g=I.length>N*.4&&uu>.3?ud/uu:0; A=sd-g*su; B=A+g; }
    G.push([[a[0]+nx*A,a[1]+ny*A],[b[0]+nx*B,b[1]+ny*B]]); }
  const o=P.map((p,s)=>{ const x=potong(...G[(s+3)%4],...G[s]); return x&&Math.hypot(x[0]-p[0],x[1]-p[1])<3.2*k?x:p; });
  return {...r,P:o};
}
/* simpangan tepi pada u (0..1), dari 9 titik; ujungnya 0 */
function simpang(e,u){ const t=u*(e.length+1), i=Math.min(e.length,Math.max(0,Math.floor(t))), f=t-i, a=i?e[i-1]:0, b=i<e.length?e[i]:0; return a+(b-a)*f; }
return {cari,semua,haluskan,simpang};
})();

const Mesin=(()=>{
const MAKS=2400, UKUR_FOTO=256;
const kanvas=(w,h)=>{ w=Math.max(1,Math.round(w)); h=Math.max(1,Math.round(h)); if(typeof document==='undefined') return new OffscreenCanvas(w,h); const c=document.createElement('canvas'); c.width=w; c.height=h; return c; };
const keBlob=(c,type,quality)=>c.convertToBlob?c.convertToBlob({type,quality}):new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('Gagal membuat gambar')),type,quality));
const baca=(src,w,h,halus)=>{ const c=kanvas(w,h), x=c.getContext('2d',{willReadFrequently:true}); if(halus) x.imageSmoothingQuality='medium'; x.drawImage(src,0,0,c.width,c.height); return x.getImageData(0,0,c.width,c.height); };

/* ---- Meluruskan (homografi + lengkung tepi) ---- */
function solve(A,b){ // eliminasi Gauss
  const n=b.length;
  for(let i=0;i<n;i++){ let p=i; for(let r=i+1;r<n;r++) if(Math.abs(A[r][i])>Math.abs(A[p][i])) p=r; [A[i],A[p]]=[A[p],A[i]]; [b[i],b[p]]=[b[p],b[i]];
    for(let r=i+1;r<n;r++){ const f=A[r][i]/A[i][i]; for(let c=i;c<n;c++) A[r][c]-=f*A[i][c]; b[r]-=f*b[i]; } }
  const x=new Array(n).fill(0); for(let i=n-1;i>=0;i--){ let s=b[i]; for(let c=i+1;c<n;c++) s-=A[i][c]*x[c]; x[i]=s/A[i][i]; } return x;
}
function homography(dst,src){ const A=[],b=[]; for(let i=0;i<4;i++){ const {x,y}=dst[i],{x:u,y:v}=src[i]; A.push([x,y,1,0,0,0,-x*u,-y*u]); b.push(u); A.push([0,0,0,x,y,1,-x*v,-y*v]); b.push(v); } return solve(A,b); }
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function outSize(c,maxSide){ const W=Math.max(dist(c[0],c[1]),dist(c[3],c[2])), H=Math.max(dist(c[0],c[3]),dist(c[1],c[2])), s=Math.min(1,maxSide/Math.max(W,H)); return [Math.max(8,Math.round(W*s)),Math.max(8,Math.round(H*s))]; }
/* Simpangan (dx,dy) sepanjang satu sisi untuk tiap piksel keluaran. titik(i) = letak piksel ke-i pada garis lurus a→b */
function geser(e,a,b,n,titik){ const X=new Float32Array(n), Y=new Float32Array(n); if(!e) return [X,Y]; const lx=b.x-a.x, ly=b.y-a.y, q=lx*lx+ly*ly;
  for(let i=0;i<n;i++){ const [x,y]=titik(i), u=Math.max(0,Math.min(1,((x-a.x)*lx+(y-a.y)*ly)/q)), o=Deteksi.simpang(e,u); X[i]=ly*o; Y[i]=-lx*o; } return [X,Y]; }
function warp(srcData,corners,maxSide,tepi){
  const [W,H]=outSize(corners,maxSide), [a,b,c,d,e,f,g,h]=homography([{x:0,y:0},{x:W,y:0},{x:W,y:H},{x:0,y:H}],corners);
  const out=new ImageData(W,H), o=out.data, s=srcData.data, sw=srcData.width, sh=srcData.height, mu=sw-1.001, mv=sh-1.001, sb=sw*4;
  const peta=(x,y)=>{ const n=g*x+h*y+1; return [(a*x+b*y+c)/n,(d*x+e*y+f)/n]; }, L=tepi&&tepi.some(Boolean);
  const T=L&&geser(tepi[0],corners[0],corners[1],W,i=>peta(i+.5,0)), R=L&&geser(tepi[1],corners[1],corners[2],H,i=>peta(W,i+.5)), B=L&&geser(tepi[2],corners[2],corners[3],W,i=>peta(i+.5,H)), K=L&&geser(tepi[3],corners[3],corners[0],H,i=>peta(0,i+.5));
  let k=0;
  for(let y=0;y<H;y++){
    const yy=y+0.5, t=yy/H;
    for(let x=0;x<W;x++){
      const xx=x+0.5, den=g*xx+h*yy+1;
      let u=(a*xx+b*yy+c)/den-0.5, v=(d*xx+e*yy+f)/den-0.5;
      if(L){ const q=xx/W; u+=(1-t)*T[0][x]+t*B[0][x]+(1-q)*K[0][y]+q*R[0][y]; v+=(1-t)*T[1][x]+t*B[1][x]+(1-q)*K[1][y]+q*R[1][y]; }
      if(u<0) u=0; else if(u>mu) u=mu;
      if(v<0) v=0; else if(v>mv) v=mv;
      const x0=u|0, y0=v|0, fx=u-x0, fy=v-y0, i00=(y0*sw+x0)*4, i01=i00+sb;
      const w00=(1-fx)*(1-fy), w10=fx*(1-fy), w01=(1-fx)*fy, w11=fx*fy;
      o[k]  =s[i00]*w00+s[i00+4]*w10+s[i01]*w01+s[i01+4]*w11;
      o[k+1]=s[i00+1]*w00+s[i00+5]*w10+s[i01+1]*w01+s[i01+5]*w11;
      o[k+2]=s[i00+2]*w00+s[i00+6]*w10+s[i01+2]*w01+s[i01+6]*w11;
      o[k+3]=255; k+=4;
    }
  }
  return out;
}

/* ---- Filter dokumen ----
   Perkiraan warna kertas (latar) per blok: nilai maksimum blok lalu dihaluskan. Membuang bayangan & cahaya tidak rata. */
function backgroundMap(L,W,H){
  const s=Math.max(8,Math.round(Math.min(W,H)/36)), gw=Math.ceil(W/s), gh=Math.ceil(H/s); let g=new Float32Array(gw*gh);
  for(let y=0,i=0;y<H;y++){ const gy=((y/s)|0)*gw; for(let gx=0;gx<gw;gx++){ const e=Math.min(W,(gx+1)*s); let m=g[gy+gx]; for(let x=gx*s;x<e;x++,i++) if(L[i]>m) m=L[i]; g[gy+gx]=m; } }
  for(let pass=0;pass<2;pass++){ const t=new Float32Array(gw*gh);
    for(let y=0;y<gh;y++) for(let x=0;x<gw;x++){ let sum=0,n=0; for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const yy=y+dy,xx=x+dx; if(yy>=0&&yy<gh&&xx>=0&&xx<gw){ sum+=g[yy*gw+xx]; n++; } } t[y*gw+x]=sum/n; }
    g=t; }
  return {g,gw,gh,s};
}
/* Latar satu baris penuh: interpolasi tegak sekali per baris, lalu mendatar per piksel */
function barisLatar(bm,W){
  const {g,gw,gh,s}=bm, X0=new Int32Array(W), X1=new Int32Array(W), FX=new Float64Array(W), G=new Float64Array(gw), out=new Float64Array(W);
  for(let x=0;x<W;x++){ let gx=(x+0.5)/s-0.5; if(gx<0)gx=0; if(gx>gw-1)gx=gw-1; X0[x]=gx|0; X1[x]=Math.min(X0[x]+1,gw-1); FX[x]=gx-X0[x]; }
  return y=>{ let gy=(y+0.5)/s-0.5; if(gy<0)gy=0; if(gy>gh-1)gy=gh-1; const y0=gy|0, y1=Math.min(y0+1,gh-1), fy=gy-y0, a=y0*gw, b=y1*gw;
    for(let i=0;i<gw;i++) G[i]=g[a+i]*(1-fy)+g[b+i]*fy;
    for(let x=0;x<W;x++){ const f=FX[x], v=G[X0[x]]*(1-f)+G[X1[x]]*f; out[x]=v<60?60:v; } return out; };
}
function applyFilter(img,f){
  if(f==='asli') return img;
  const W=img.width, H=img.height, d=img.data, N=W*H, L=new Float32Array(N);
  for(let i=0,k=0;i<N;i++,k+=4) L[i]=0.299*d[k]+0.587*d[k+1]+0.114*d[k+2];
  const latar=barisLatar(backgroundMap(L,W,H),W);
  // Penyeimbang putih: rata-rata warna piksel kertas dibuat netral (menghilangkan rona kuning/biru)
  const COLOR={tajam:{lo:56,s:1.25,w:1.13},cerah:{lo:72,s:1.7,w:1.14},bersih:{lo:0,s:1.08,w:1.1},tinta:{lo:0,s:1,w:1.16}}[f];
  let gr=1,gg0=1,gb=1;
  if(COLOR){ let sr=0,sg=0,sb=0,n=0;
    for(let y=0;y<H;y+=4){ const bg=latar(y); for(let x=0;x<W;x+=4){ const i=y*W+x,k=i*4; if(L[i]>0.85*bg[x]){ sr+=d[k]; sg+=d[k+1]; sb+=d[k+2]; n++; } } }
    if(n>50){ sr/=n; sg/=n; sb/=n; const m=(sr+sg+sb)/3; gr=m/sr; gg0=m/sg; gb=m/sb; } }
  const curve=(v,lo)=>{ v=(v-lo)*255/(255-lo); return v<0?0:v>255?255:v; };
  // Filter satu warna: v = kecerahan setelah kertas dibuat putih (0–255)
  const tone={
    abu:   v=>curve(v*1.12,56),
    hp:    v=>curve(v,48)<190?0:255,
    halus: v=>{ let t=(v-150)/65; t=t<0?0:t>1?1:t; return 255*t*t*(3-2*t); },      // tepi huruf tetap halus
    pensil:v=>{ let k=(255-v)/255-0.09; k=k<0?0:k*3; return 255*(1-(k>1?1:k)); },   // goresan tipis digelapkan
    tinta: v=>curve(v,90)
  }[f];
  if(!COLOR){ for(let y=0,i=0,k=0;y<H;y++){ const bg=latar(y); for(let x=0;x<W;x++,i++,k+=4){ const v=L[i]*(255/bg[x]); d[k]=d[k+1]=d[k+2]=tone(v>255?255:v); } } return img; }
  const {lo,s:S,w}=COLOR, z=255/(255-lo), tinta=f==='tinta';
  for(let y=0,k=0;y<H;y++){ const bg=latar(y);
    for(let x=0;x<W;x++,k+=4){
      const q=255/bg[x]*w; let r=(d[k]*gr*q-lo)*z, g=(d[k+1]*gg0*q-lo)*z, b=(d[k+2]*gb*q-lo)*z;
      r=r<0?0:r>255?255:r; g=g<0?0:g>255?255:g; b=b<0?0:b>255?255:b;
      if(tinta){ // piksel berwarna didorong ke putih, tinta hitam tetap
        const mx=Math.max(r,g,b), c=mx-Math.min(r,g,b); d[k]=d[k+1]=d[k+2]=tone(Math.min(255,mx+(c>25?(c-25)*2.2:0))); continue; }
      const l=0.299*r+0.587*g+0.114*b; d[k]=l+(r-l)*S; d[k+1]=l+(g-l)*S; d[k+2]=l+(b-l)*S;   // Uint8ClampedArray membatasi 0–255
    } }
  return img;
}
function rotateCanvas(src,rot){ rot=((rot%4)+4)%4; if(!rot) return src; const sw=src.width,sh=src.height,c=rot%2?kanvas(sh,sw):kanvas(sw,sh),x=c.getContext('2d'); x.translate(c.width/2,c.height/2); x.rotate(rot*Math.PI/2); x.drawImage(src,-sw/2,-sh/2); return c; }
function imageDataToCanvas(id){ const c=kanvas(id.width,id.height); c.getContext('2d').putImageData(id,0,0); return c; }

/* ---- Pekerjaan (dipanggil dari halaman, biasanya di dalam Worker) ----
   Letak sudut selalu dalam piksel gambar sumber; kunci menandai gambar mana yang sedang dipegang. */
let S=null;   // {kunci, data} gambar sumber terakhir
const pakai=k=>{ if(!S||S.kunci!==k) throw new Error('sumber hilang'); return S.data; };
function deteksiFoto(src,w,h,data){
  const k=Math.min(1,UKUR_FOTO/Math.max(w,h)), kecil=baca(src,w*k,h*k,true), r=Deteksi.cari(kecil.data,kecil.width,kecil.height); if(!r||r.skor<.6) return null;
  const k2=Math.min(1,1000/Math.max(w,h)), g=k2<1?baca(src,w*k2,h*k2,true):data, z=Deteksi.haluskan(g.data,g.width,g.height,r,g.width/kecil.width), f=w/g.width;
  return {skor:r.skor, tepi:r.tepi&&r.tepi.some(Boolean)?r.tepi:null, corners:z.P.map(p=>({x:Math.max(0,Math.min(w,(p[0]+.5)*f)),y:Math.max(0,Math.min(h,(p[1]+.5)*f))}))};
}
async function hasilkan(data,o){ const id=warp(data,o.corners,MAKS,o.tepi); applyFilter(id,o.filter); return keBlob(rotateCanvas(imageDataToCanvas(id),o.rot||0),'image/jpeg',0.9); }
const KERJA={
  lihat({px,w,h}){ const r=Deteksi.cari(new Uint8ClampedArray(px),w,h); return r?{skor:r.skor, tepi:r.tepi&&r.tepi.some(Boolean)?r.tepi:null, P:r.P.map(p=>({x:(p[0]+.5)/w,y:(p[1]+.5)/h}))}:null; },
  /* Buka foto, kecilkan, cari halaman. langsung={filter} → sekalian menghasilkan halaman jadi. kamera = hasil deteksi langsung sebagai cadangan. */
  async impor({kunci,blob,bmp,kamera,langsung}){
    if(!bmp) bmp=await createImageBitmap(blob,{imageOrientation:'from-image'});
    const sc=Math.min(1,MAKS/Math.max(bmp.width,bmp.height)), w=Math.round(bmp.width*sc), h=Math.round(bmp.height*sc);
    const c=kanvas(w,h), x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='medium'; x.drawImage(bmp,0,0,w,h); if(bmp.close) bmp.close();
    const data=x.getImageData(0,0,w,h); let r=deteksiFoto(c,w,h,data);
    if(kamera&&(!r||r.skor<.85)&&Math.abs(w/h-kamera.rasio)<.03) r={skor:kamera.skor,tepi:kamera.tepi,corners:kamera.P.map(p=>({x:p.x*w,y:p.y*h}))};
    const hal={w,h,found:!!r,corners:r?r.corners:[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}],tepi:r?r.tepi:null};
    const asli=()=>blob&&sc===1&&blob.type==='image/jpeg'?blob:keBlob(c,'image/jpeg',0.92);
    if(langsung) return {...hal,orig:await asli(),out:await hasilkan(data,{...hal,...langsung})};
    S={kunci,data,asli}; return {...hal,gambar:c.transferToImageBitmap?await createImageBitmap(c):c};
  },
  async asli({kunci}){ pakai(kunci); return S.asli(); },
  async muat({kunci,blob,w,h}){ const b=await createImageBitmap(blob,{imageOrientation:'from-image'}); S={kunci,data:baca(b,w,h)}; b.close(); return true; },
  pratinjau({kunci,corners,tepi,maks}){ return warp(pakai(kunci),corners,maks,tepi); },
  cari({kunci}){ const d=pakai(kunci); return deteksiFoto(imageDataToCanvas(d),d.width,d.height,d); },
  proses(o){ return hasilkan(pakai(o.kunci),o); },
  async ulang({blob,w,h,...o}){ const b=await createImageBitmap(blob,{imageOrientation:'from-image'}), d=baca(b,w,h); b.close(); return hasilkan(d,o); },   // ganti filter halaman yang sudah tersimpan
  lepas(){ S=null; }
};
/* Pemanggil: satu Worker, atau di utas utama bila Worker/OffscreenCanvas tidak ada */
function buka(alamat){
  let w=null, id=0; const tunggu=new Map(), sini=(t,o)=>new Promise(r=>r(KERJA[t](o)));
  try{ if(typeof OffscreenCanvas!=='undefined'&&new OffscreenCanvas(1,1).getContext('2d')&&OffscreenCanvas.prototype.convertToBlob) w=new Worker(alamat); }catch(e){ w=null; }
  if(w){ w.onmessage=e=>{ const p=tunggu.get(e.data.id); if(!p) return; tunggu.delete(e.data.id); e.data.galat?p.rej(new Error(e.data.galat)):p.res(e.data.hasil); };
    w.onerror=()=>{ w=null; for(const p of tunggu.values()) p.rej(new Error('Pengolah gambar berhenti')); tunggu.clear(); }; }
  return (t,o={},pindah=[])=>w?new Promise((res,rej)=>{ tunggu.set(++id,{res,rej}); w.postMessage({id,t,o},pindah); }):sini(t,o);
}
return {warp,applyFilter,rotateCanvas,imageDataToCanvas,backgroundMap,KERJA,buka};
})();

if(typeof document==='undefined'&&typeof WorkerGlobalScope!=='undefined') self.onmessage=async e=>{
  const {id,t,o}=e.data;
  try{ const hasil=await Mesin.KERJA[t](o), pindah=[]; if(hasil&&hasil.gambar&&hasil.gambar.close) pindah.push(hasil.gambar); if(hasil instanceof ImageData) pindah.push(hasil.data.buffer); self.postMessage({id,hasil},pindah); }
  catch(g){ self.postMessage({id,galat:String(g&&g.message||g)}); }
};
if(typeof module!=='undefined') module.exports={Deteksi,Mesin};
