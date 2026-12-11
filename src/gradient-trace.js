// Recover a common linear color gradient from opaque interiors of transparent
// artwork. Require strong evidence; never replace complex illustrations/photos
// with a guessed gradient. No raster embedding or external SVG resources.
const hex=c=>'#'+c.map(x=>Math.max(0,Math.min(255,Math.round(x))).toString(16).padStart(2,'0')).join('');
export function gradientArtwork(image){
 const {width:w,height:h,data:d}=image,n=w*h,step=Math.max(1,Math.floor(n/20000));
 const samples=[];let transparent=0,total=0,peak=0;
 for(let p=3;p<d.length;p+=4)peak=Math.max(peak,d[p]);
 if(peak<245)return null;
 for(let i=0;i<n;i+=step){total++;const p=i*4;if(d[p+3]<16)transparent++;if(d[p+3]<245)continue;
  samples.push([((i%w)+.5)/w,((Math.floor(i/w))+.5)/h,d[p],d[p+1],d[p+2]]);
 }
 if(samples.length<100||transparent/total<.08)return null;
 const mean=[0,0,0,0,0];for(const a of samples)for(let j=0;j<5;j++)mean[j]+=a[j]/samples.length;
 let xx=0,xy=0,yy=0;const xc=[0,0,0],yc=[0,0,0],vari=[0,0,0];
 for(const a of samples){const x=a[0]-mean[0],y=a[1]-mean[1];xx+=x*x;xy+=x*y;yy+=y*y;for(let k=0;k<3;k++){const c=a[k+2]-mean[k+2];xc[k]+=x*c;yc[k]+=y*c;vari[k]+=c*c;}}
 const determinant=xx*yy-xy*xy;if(determinant<1e-9)return null;
 const slopes=xc.map((c,k)=>[(c*yy-yc[k]*xy)/determinant,(yc[k]*xx-c*xy)/determinant]);
 const strongest=slopes.sort((a,b)=>Math.hypot(...b)-Math.hypot(...a))[0],len=Math.hypot(...strongest);
 if(len<65)return null;
 // Candidate directions include axes: clipped multi-stop gradients can have
 // curved color-vs-position functions even when their spatial direction is linear.
 const directions=[[strongest[0]/len,strongest[1]/len],[1,0],[0,1]];let best=null;
 for(const [dx,dy] of directions){
  let lo=Infinity,hi=-Infinity;for(const a of samples){const q=a[0]*dx+a[1]*dy;lo=Math.min(lo,q);hi=Math.max(hi,q);}
  const span=hi-lo;if(span<.1)continue;
  const bins=Array.from({length:24},()=>[0,0,0,0]);
  for(const a of samples){const j=Math.min(23,Math.max(0,Math.round((a[0]*dx+a[1]*dy-lo)/span*23)));for(let k=0;k<3;k++)bins[j][k]+=a[k+2];bins[j][3]++;}
  const colors=bins.map(b=>b[3]?b.slice(0,3).map(v=>v/b[3]):null);
  for(let j=0;j<24;j++)if(!colors[j]){let l=j-1,r=j+1;while(l>=0&&!colors[l])l--;while(r<24&&!colors[r])r++;if(l<0&&r>=24)break;colors[j]=l<0?colors[r]:r>=24?colors[l]:colors[l].map((v,k)=>v+(colors[r][k]-v)*(j-l)/(r-l));}
  let error=0,good=0;for(const a of samples){const u=Math.min(23,Math.max(0,(a[0]*dx+a[1]*dy-lo)/span*23)),j=Math.min(22,Math.floor(u)),f=u-j;let d2=0;for(let k=0;k<3;k++)d2+=(a[k+2]-colors[j][k]*(1-f)-colors[j+1][k]*f)**2;error+=d2;if(d2<25*25*3)good++;}
  const rmse=Math.sqrt(error/(samples.length*3)),variation=Math.sqrt(vari.reduce((a,b)=>a+b,0)/(samples.length*3));
  // Reject stepwise fills: large changes over a single bin are not smooth gradients.
  const jump=Math.max(...colors.slice(1).map((c,j)=>Math.hypot(...c.map((v,k)=>v-colors[j][k]))));
  if(rmse>Math.min(12,variation*.27)||good/samples.length<.97||variation<16||jump>95)continue;
  if(!best||rmse<best.rmse)best={dx,dy,lo,hi,colors,rmse};
 }
 if(!best)return null;
 const {dx,dy,lo,hi,colors}=best,fmt=x=>Number(x.toFixed(4));
 // Convert normalized coordinate gradient into user-space SVG coordinates.
 const gx=dx/w,gy=dy/h,den=gx*gx+gy*gy;
 const x1=fmt(lo*gx/den),y1=fmt(lo*gy/den),x2=fmt(hi*gx/den),y2=fmt(hi*gy/den);
 const stops=colors.map((c,i)=>({offset:fmt(i/23),color:hex(c)}));
 const coverage=new Uint8Array(n);for(let i=0;i<n;i++)coverage[i]=d[i*4+3];
 return {gradient:{x1,y1,x2,y2,stops},coverage};
}
export function gradientMarkup(g){return '<linearGradient id="chomp-gradient" gradientUnits="userSpaceOnUse" x1="'+g.x1+'" y1="'+g.y1+'" x2="'+g.x2+'" y2="'+g.y2+'">'+g.stops.map(s=>'<stop offset="'+s.offset+'" stop-color="'+s.color+'"/>').join('')+'</linearGradient>';}
