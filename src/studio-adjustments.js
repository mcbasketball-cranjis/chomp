// Non-destructive, bounded color pipeline. Preserve source alpha and apply only
// advanced adjustments here; the legacy Canvas filters remain separate.
export const fields=[
 ['exposure','Exposure (EV)',-3,3,.05,0],['temperature','Temperature',-100,100,1,0],['tint','Tint',-100,100,1,0],['shadows','Shadows',-100,100,1,0],['highlights','Highlights',-100,100,1,0],['blackPoint','Black point',0,95,1,0],['whitePoint','White point',160,255,1,255],['gamma','Midtones / gamma',.25,3,.05,1],['vibrance','Vibrance',-100,100,1,0],['red','Red balance',-100,100,1,0],['green','Green balance',-100,100,1,0],['blue','Blue balance',-100,100,1,0],['fade','Fade',0,100,1,0],['invert','Invert',0,100,1,0]
];
export const legacyFields=[['brightness','Brightness',0,200,1,100],['contrast','Contrast',0,200,1,100],['saturation','Saturation',0,200,1,100],['blur','Gaussian blur',0,20,.1,0],['sepia','Sepia',0,100,1,0]];
export const adjustmentFields=[...fields,...legacyFields];
export const ranges=Object.freeze(Object.fromEntries(adjustmentFields.map(([key,,min,max])=>[key,[min,max]])));
export function normalizedAdjustments(a={}){return Object.fromEntries(adjustmentFields.map(([key,,min,max,,initial])=>[key,Number.isFinite(a[key])?Math.min(max,Math.max(min,a[key])):initial]));}
export function hasAdvanced(a={}){return fields.some(([key,,,,,initial])=>a[key]!==undefined&&a[key]!==initial);}
export const looks=Object.freeze({neutral:{},warm:{temperature:24,tint:5,fade:12,contrast:108,saturation:112},cool:{temperature:-26,tint:-6,shadows:16,highlights:-16,contrast:115,saturation:88},mono:{saturation:0,contrast:118,shadows:8},fade:{fade:35,contrast:92,saturation:82,highlights:-12},vivid:{vibrance:35,contrast:112,saturation:110}});
const limit=x=>Math.max(0,Math.min(255,x));
export function adjustPixels(data,adjustments){const a=normalizedAdjustments(adjustments);if(!hasAdvanced(a))return data;const exposure=Math.pow(2,a.exposure),white=a.whitePoint,black=a.blackPoint,gamma=1/a.gamma;const lut=new Float32Array(256);for(let x=0;x<256;x++){let n=Math.max(0,Math.min(1,(x*exposure-black)/(white-black)));lut[x]=Math.pow(n,gamma)*255;}
 const temp=a.temperature*.48,tint=a.tint*.36,rr=a.red*.65+temp+tint*.5,gg=a.green*.65-tint,bb=a.blue*.65-temp+tint*.5;const fade=a.fade*.0035,invert=a.invert/100;
 for(let i=0;i<data.length;i+=4){if(!data[i+3])continue;let r=lut[data[i]],g=lut[data[i+1]],b=lut[data[i+2]],l=(.2126*r+.7152*g+.0722*b)/255;const shift=(a.shadows*(1-l)*(1-l)*(1-l)*.65+a.highlights*l*l*l*.65);r+=shift+rr;g+=shift+gg;b+=shift+bb;const lum=.2126*r+.7152*g+.0722*b,sat=Math.min(1,(Math.max(r,g,b)-Math.min(r,g,b))/255),v=1+a.vibrance/100*(1-sat)*.85;r=lum+(r-lum)*v;g=lum+(g-lum)*v;b=lum+(b-lum)*v;const fr=limit(r*(1-fade)+255*fade*.45),fg=limit(g*(1-fade)+255*fade*.45),fb=limit(b*(1-fade)+255*fade*.45);data[i]=limit(fr*(1-invert)+(255-fr)*invert);data[i+1]=limit(fg*(1-invert)+(255-fg)*invert);data[i+2]=limit(fb*(1-invert)+(255-fb)*invert);}
 return data;}
export function histogram(data){const bins=new Uint32Array(256);let total=0;for(let i=0;i<data.length;i+=4){if(!data[i+3])continue;bins[Math.round(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])]++;total++;}return {bins,total};}
export function autoLevels(data){const {bins,total}=histogram(data);if(!total)return {};let lo=0,hi=255,n=0;const target=total*.01;while(lo<255&&n+bins[lo]<target)n+=bins[lo++];n=0;while(hi>0&&n+bins[hi]<target)n+=bins[hi--];if(hi-lo<12)return {};return {blackPoint:Math.min(95,lo),whitePoint:Math.max(160,hi)};}
