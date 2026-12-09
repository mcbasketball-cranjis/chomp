import {parseVectorPath,serializeVectorPath,vectorPathBounds} from './vector-path.js';
const finite=v=>Number.isFinite(v)&&Math.abs(v)<=32768;
function invalid(){throw Error('Some SVG features are not supported by editable import.');}
function num(s,fallback=0){if(s==null||s==='')return fallback;const value=String(s).trim(),unit=value.match(/^(?:[-+]?(?:\d+\.?\d*|\.\d+))(px|pt|pc|in|cm|mm)$/i);const n=unit?Number(value.slice(0,-unit[1].length))*({px:1,pt:96/72,pc:16,in:96,cm:96/2.54,mm:96/25.4}[unit[1].toLowerCase()]):Number(value);if(!finite(n))invalid();return n;}
function list(s){const v=s.trim().split(/[\s,]+/).filter(Boolean).map(Number);if(!v.every(finite))invalid();return v;}
// SVG endpoint-parameterized elliptical arc -> cubic segments (at most 90° each).
function arc(x,y,rx,ry,rotation,large,sweep,ex,ey){
  rx=Math.abs(rx);ry=Math.abs(ry);if(x===ex&&y===ey)return [];if(!rx||!ry)return [{type:'L',values:[ex,ey]}];
  if(![0,1].includes(large)||![0,1].includes(sweep))invalid();
  const phi=rotation*Math.PI/180,cp=Math.cos(phi),sp=Math.sin(phi),dx=(x-ex)/2,dy=(y-ey)/2,u=cp*dx+sp*dy,v=-sp*dx+cp*dy;
  const factor=Math.sqrt(u*u/(rx*rx)+v*v/(ry*ry));if(factor>1){rx*=factor;ry*=factor;}
  const den=rx*rx*v*v+ry*ry*u*u,k=(large===sweep?-1:1)*Math.sqrt(Math.max(0,(rx*rx*ry*ry-den)/Math.max(den,1e-20)));
  const a=k*rx*v/ry,b=-k*ry*u/rx,cx=cp*a-sp*b+(x+ex)/2,cy=sp*a+cp*b+(y+ey)/2;
  const start=Math.atan2((v-b)/ry,(u-a)/rx),end=Math.atan2((-v-b)/ry,(-u-a)/rx);
  let delta=end-start;if(sweep&&delta<0)delta+=2*Math.PI;if(!sweep&&delta>0)delta-=2*Math.PI;
  const count=Math.max(1,Math.ceil(Math.abs(delta)/(Math.PI/2))),step=delta/count,out=[];
  const point=t=>[cx+rx*cp*Math.cos(t)-ry*sp*Math.sin(t),cy+rx*sp*Math.cos(t)+ry*cp*Math.sin(t)];
  const tangent=t=>[-rx*cp*Math.sin(t)-ry*sp*Math.cos(t),-rx*sp*Math.sin(t)+ry*cp*Math.cos(t)];
  for(let i=0;i<count;i++){const t=start+i*step,z=t+step,m=4/3*Math.tan(step/4),p=point(t),q=point(z),a=tangent(t),b=tangent(z);out.push({type:'C',values:[p[0]+m*a[0],p[1]+m*a[1],q[0]-m*b[0],q[1]-m*b[1],...(i===count-1?[ex,ey]:q)]});}
  return out;
}
export function normalizePath(d){
  if(typeof d!=='string'||d.length>500000)invalid();
  const t=d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)||[];
  if(t.join('')!==d.replace(/[\s,]/g,''))invalid();
  let i=0,cmd='',x=0,y=0,sx=0,sy=0,last='',cx=0,cy=0,qx=0,qy=0;const out=[];
  const read=()=>{const n=t[i++];if(n===undefined||!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(n)||!finite(Number(n)))invalid();return Number(n);};
  const emit=(type,values=[])=>{if(!values.every(finite)||out.length>=12000)invalid();out.push({type,values});};
  while(i<t.length){
    if(/^[a-zA-Z]$/.test(t[i]))cmd=t[i++];if(!cmd)invalid();
    const upper=cmd.toUpperCase(),rel=cmd!==upper,px=()=>read()+(rel?x:0),py=()=>read()+(rel?y:0);
    if(upper==='Z'){emit('Z');x=sx;y=sy;last='Z';cmd='';continue;}
    if(!['M','L','H','V','C','S','Q','T','A'].includes(upper))invalid();
    if(upper==='M'||upper==='L'){const nx=px(),ny=py();if(upper==='M'){sx=nx;sy=ny;}emit(upper,[nx,ny]);x=nx;y=ny;if(upper==='M')cmd=rel?'l':'L';}
    else if(upper==='H'){x=px();emit('L',[x,y]);}
    else if(upper==='V'){y=py();emit('L',[x,y]);}
    else if(upper==='C'||upper==='S'){const a=upper==='C'?[px(),py()]:['C','S'].includes(last)?[2*x-cx,2*y-cy]:[x,y],b=[px(),py()],end=[px(),py()];emit('C',[...a,...b,...end]);[cx,cy]=b;[x,y]=end;}
    else if(upper==='A'){const rx=read(),ry=read(),rotation=read(),large=read(),sweep=read(),ex=px(),ey=py();for(const c of arc(x,y,rx,ry,rotation,large,sweep,ex,ey))emit(c.type,c.values);x=ex;y=ey;}
    else{const q=upper==='Q'?[px(),py()]:['Q','T'].includes(last)?[2*x-qx,2*y-qy]:[x,y],end=[px(),py()];emit('C',[x+2*(q[0]-x)/3,y+2*(q[1]-y)/3,end[0]+2*(q[0]-end[0])/3,end[1]+2*(q[1]-end[1])/3,...end]);[qx,qy]=q;[x,y]=end;}
    last=upper;
  }
  const result=serializeVectorPath(out);parseVectorPath(result);return result;
}
function matrix(s){let m=new DOMMatrix();let rest=(s||'').trim();while(rest){const hit=rest.match(/^([a-zA-Z]+)\s*\(([^)]*)\)\s*,?\s*/);if(!hit)invalid();const a=list(hit[2]);switch(hit[1]){case 'matrix':if(a.length!==6)invalid();m=m.multiply(new DOMMatrix(a));break;case 'translate':if(a.length<1||a.length>2)invalid();m=m.translate(a[0],a[1]||0);break;case 'scale':if(a.length<1||a.length>2)invalid();m=m.scale(a[0],a[1]??a[0]);break;case 'rotate':if(a.length!==1&&a.length!==3)invalid();m=m.translate(a[1]||0,a[2]||0).rotate(a[0]).translate(-(a[1]||0),-(a[2]||0));break;default:invalid();}rest=rest.slice(hit[0].length);}return m;}
function color(s){s=s.trim().toLowerCase();if(s==='none')return null;if(!CSS.supports('color',s)||/var\(|currentcolor|inherit|transparent/.test(s))invalid();const c=document.createElement('canvas').getContext('2d');c.fillStyle='#000';c.fillStyle=s;if(/^#[\da-f]{6}$/i.test(c.fillStyle))return c.fillStyle;invalid();}
function shapePath(el){const a=n=>num(el.getAttribute(n)),tag=el.localName;
 if(tag==='path')return normalizePath(el.getAttribute('d'));
 if(tag==='rect'){const x=a('x'),y=a('y'),w=a('width'),h=a('height');if(w<=0||h<=0)invalid();const rx=Math.min(w/2,Math.max(0,num(el.getAttribute('rx'),a('ry')))),ry=Math.min(h/2,Math.max(0,num(el.getAttribute('ry'),rx)));if(!rx||!ry)return 'M'+x+' '+y+'L'+(x+w)+' '+y+'L'+(x+w)+' '+(y+h)+'L'+x+' '+(y+h)+'Z';return normalizePath('M'+(x+rx)+' '+y+'H'+(x+w-rx)+'A'+rx+' '+ry+' 0 0 1 '+(x+w)+' '+(y+ry)+'V'+(y+h-ry)+'A'+rx+' '+ry+' 0 0 1 '+(x+w-rx)+' '+(y+h)+'H'+(x+rx)+'A'+rx+' '+ry+' 0 0 1 '+x+' '+(y+h-ry)+'V'+(y+ry)+'A'+rx+' '+ry+' 0 0 1 '+(x+rx)+' '+y+'Z');}
 if(tag==='circle'||tag==='ellipse'){const x=a('cx'),y=a('cy'),rx=tag==='circle'?a('r'):a('rx'),ry=tag==='circle'?rx:a('ry'),k=.55228475;if(rx<=0||ry<=0)invalid();return serializeVectorPath([{type:'M',values:[x+rx,y]},{type:'C',values:[x+rx,y+k*ry,x+k*rx,y+ry,x,y+ry]},{type:'C',values:[x-k*rx,y+ry,x-rx,y+k*ry,x-rx,y]},{type:'C',values:[x-rx,y-k*ry,x-k*rx,y-ry,x,y-ry]},{type:'C',values:[x+k*rx,y-ry,x+rx,y-k*ry,x+rx,y]},{type:'Z',values:[]}]);}
 if(tag==='line')return 'M'+a('x1')+' '+a('y1')+'L'+a('x2')+' '+a('y2');
 if(tag==='polygon'||tag==='polyline'){const p=list(el.getAttribute('points')||'');if(p.length<4||p.length%2)invalid();return 'M'+p.slice(0,2).join(' ')+Array.from({length:p.length/2-1},(_,i)=>'L'+p.slice(i*2+2,i*2+4).join(' ')).join('')+(tag==='polygon'?'Z':'');}
 invalid();
}
export function importVectorSvg(source){
 if(typeof source!=='string'||source.length>2e6||/<!DOCTYPE|<!ENTITY/i.test(source))invalid();
 const doc=new DOMParser().parseFromString(source,'image/svg+xml'),root=doc.documentElement;if(root.localName!=='svg'||doc.querySelector('parsererror'))invalid();
 const vb=root.hasAttribute('viewBox')?list(root.getAttribute('viewBox')):[0,0,num(root.getAttribute('width'),512),num(root.getAttribute('height'),512)];if(vb.length!==4||vb[2]<=0||vb[3]<=0)invalid();
 const rw=num(root.getAttribute('width'),vb[2]),rh=num(root.getAttribute('height'),vb[3]);if(rw<=0||rh<=0)invalid();const fit=Math.min(1,4096/Math.max(rw,rh)),width=Math.max(1,Math.round(rw*fit)),height=Math.max(1,Math.round(rh*fit));
 const aspect=root.getAttribute('preserveAspectRatio');if(aspect&&aspect!=='xMidYMid meet'&&aspect!=='none')invalid();const sx=width/vb[2],sy=height/vb[3],s=Math.min(sx,sy),base=aspect==='none'?new DOMMatrix().scale(sx,sy).translate(-vb[0],-vb[1]):new DOMMatrix().translate((width-vb[2]*s)/2,(height-vb[3]*s)/2).scale(s).translate(-vb[0],-vb[1]);
 const layers=[],styles=['fill','stroke','stroke-width','fill-rule','opacity','fill-opacity','stroke-opacity','display','visibility','stroke-linecap','stroke-linejoin','stroke-dasharray','stroke-miterlimit','color'];
 const allowed=new Set([...styles,'id','style','transform','d','x','y','width','height','rx','ry','r','cx','cy','x1','x2','y1','y2','points','viewBox','preserveAspectRatio','version','xmlns','xmlns:xlink','data-chomp-shape','class','href','xlink:href','xml:space','xml:lang']);
 const refs=new Map();for(const el of root.querySelectorAll('[id]')){const id=el.getAttribute('id');if(refs.has(id))invalid();refs.set(id,el);}
 const visiting=new Set();
 function visit(el,prior,m,depth=0){
   if(depth>40||layers.length>=200)invalid();const tag=el.localName;if(['title','desc','metadata','defs'].includes(tag))return;if(!['svg','g','use','path','rect','circle','ellipse','line','polygon','polyline'].includes(tag)||tag==='svg'&&el!==root)invalid();
   for(const a of el.attributes){if(allowed.has(a.name)||a.namespaceURI==='http://www.w3.org/2000/xmlns/'||['http://www.inkscape.org/namespaces/inkscape','http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd'].includes(a.namespaceURI))continue;invalid();}
   const st={...prior};for(const k of styles)if(el.hasAttribute(k))st[k]=el.getAttribute(k);
   for(const pair of (el.getAttribute('style')||'').split(';').filter(Boolean)){const ix=pair.indexOf(':');if(ix<0)invalid();const k=pair.slice(0,ix).trim();if(!styles.includes(k))invalid();st[k]=pair.slice(ix+1).trim();}
   if(st.display==='none'||st.visibility==='hidden')return;
   const mat=m.multiply(matrix(el.getAttribute('transform')));
   if(tag==='use'){const href=el.getAttribute('href')||el.getAttributeNS('http://www.w3.org/1999/xlink','href');const target=href?.startsWith('#')&&refs.get(href.slice(1));if(!target||visiting.has(target)||num(st.opacity,1)!==1)invalid();visiting.add(target);try{visit(target,st,mat.translate(num(el.getAttribute('x')),num(el.getAttribute('y'))),depth+1);}finally{visiting.delete(target);}return;}
   if(tag==='svg'||tag==='g'){const alpha=num(st.opacity,1),children=[...el.children].filter(child=>!['title','desc','metadata','defs'].includes(child.localName));if(alpha!==1&&children.length!==1)invalid();for(const child of children)visit(child,st,mat,depth+1);return;}
   const resolveColor=value=>value==='currentColor'||value==='currentcolor'?st.color||'#000000':value;const fill=color(resolveColor(st.fill||'#000000')),stroke=color(resolveColor(st.stroke||'none')),sw=stroke?num(st['stroke-width'],1):0;const cap=st['stroke-linecap']||'butt',join=st['stroke-linejoin']||'round';if(sw&&(!['butt','round','square'].includes(cap)||join!=='round'))invalid();if(sw&&st['stroke-dasharray']&&!['none',''].includes(st['stroke-dasharray'].trim()))invalid();let opacity=num(st.opacity,1);const fa=num(st['fill-opacity'],1),sa=num(st['stroke-opacity'],1);if(fill&&stroke&&fa!==sa)invalid();opacity*=fill?fa:sa;if(opacity<0||opacity>1||sw<0)invalid();
   const scaleX=Math.hypot(mat.a,mat.b),scaleY=Math.hypot(mat.c,mat.d);if(sw&&(Math.abs(scaleX-scaleY)>.001||Math.abs(mat.a*mat.c+mat.b*mat.d)>.001))invalid();if(sw*scaleX>100)invalid();if(!fill&&!stroke)return;
   const commands=parseVectorPath(shapePath(el)).map(c=>{const values=[];for(let i=0;i<c.values.length;i+=2){const p=mat.transformPoint({x:c.values[i],y:c.values[i+1]});if(!finite(p.x)||!finite(p.y))invalid();values.push(p.x,p.y);}return {type:c.type,values};});
   const d=serializeVectorPath(commands),b=vectorPathBounds(d),w=Math.max(1,b.width),h=Math.max(1,b.height),local=serializeVectorPath(commands.map(c=>({type:c.type,values:c.values.map((v,i)=>v-(i%2?b.y:b.x))})));
   if(!['evenodd','nonzero'].includes(st['fill-rule']||'nonzero'))invalid();
   layers.push({type:'path',name:(el.getAttribute('id')||tag).slice(0,80),x:b.x,y:b.y,w,h,originalW:w,originalH:h,d:local,color:fill||'#000000',noFill:!fill,stroke:stroke||'#000000',strokeWidth:sw*scaleX,lineCap:cap,opacity,fillRule:st['fill-rule']||'nonzero'});
 }
 visit(root,{},base);if(!layers.length)invalid();return {width,height,layers};
}
