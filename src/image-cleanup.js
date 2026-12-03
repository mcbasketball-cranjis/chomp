// SPDX-License-Identifier: Apache-2.0
// Independent, local photographic noise reduction. No provenance detector or watermark-specific processing.
function isolatedSensorCorrection(data,i,stride,strength,neighbors,out) {
  // A sensor defect is an isolated extreme value surrounded by eight near-identical
  // opaque neighbors. Do not touch thin edges, texture, or semi-transparent pixels.
  if(data[i+3]!==255)return false;
  for(let k=0;k<8;k++)if(data[i+neighbors[k]+3]!==255)return false;
  for(let c=0;c<3;c++){
    let lo=255,hi=0,sum=0;
    for(let k=0;k<8;k++){
      const value=data[i+neighbors[k]+c];
      lo=Math.min(lo,value);hi=Math.max(hi,value);sum+=value;
    }
    if(hi-lo>8)return false;
    // Check all channels before changing any pixels.
  }
  let changed=false;
  for(let c=0;c<3;c++){
    let lo=255,hi=0,sum=0;
    for(let k=0;k<8;k++){const v=data[i+neighbors[k]+c];lo=Math.min(lo,v);hi=Math.max(hi,v);sum+=v;}
    if(data[i+c]>hi+48||data[i+c]<lo-48){
      const value=Math.round(data[i+c]+strength*(sum/8-data[i+c]));
      out[i+c]=value;changed=changed||value!==data[i+c];
    }
  }
  return changed;
}

export function cleanupImage(image, options = {}) {
  const {width:w,height:h,data}=image;
  const intensity=Number(options.strength ?? 40);
  if(!Number.isFinite(intensity))throw new TypeError('Invalid cleanup strength.');
  const strength=Math.max(0,Math.min(100,intensity))/100;
  if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||data.length!==w*h*4)throw new TypeError('Invalid image dimensions.');
  if(w*h>24_000_000)throw new Error('Image Cleanup supports up to 24 megapixels per image. Use a smaller source.');
  if(!strength||w<3||h<3)return {psnr:null,changedPixels:0,changedPercent:0};
  // Work on the immutable source to prevent order-dependent smoothing.
  const out=new Uint8ClampedArray(data);
  const blend=.55*strength, maxDelta=2+10*strength, edgeLimit=9+17*strength;
  const correctSensorSpots=options.correctSensorSpots===true;
  const stride=w*4, neighbors=[-stride-4,-stride,-stride+4,-4,4,stride-4,stride,stride+4];
  let squared=0;
  for(let y=1;y<h-1;y++){
    for(let x=1;x<w-1;x++){
      const i=(y*w+x)*4;
      if(data[i+3]!==255)continue;
      if(correctSensorSpots && isolatedSensorCorrection(data,i,stride,strength,neighbors,out)){
        for(let c=0;c<3;c++)squared+=(out[i+c]-data[i+c])**2;
        continue;
      }
      const n=i-w*4,s=i+w*4,e=i+4,a=i-4;
      if(data[n+3]!==255||data[s+3]!==255||data[e+3]!==255||data[a+3]!==255)continue;
      // Only treat neighborhoods with low variation across all color channels.
      // Texture, hard edges and alpha boundaries are left untouched.
      let smooth=true;
      for(let c=0;c<3;c++){
        const lo=Math.min(data[n+c],data[s+c],data[e+c],data[a+c]);
        const hi=Math.max(data[n+c],data[s+c],data[e+c],data[a+c]);
        if(hi-lo>edgeLimit||data[i+c]<lo-edgeLimit||data[i+c]>hi+edgeLimit){smooth=false;break;}
      }
      if(!smooth)continue;
      for(let c=0;c<3;c++){
        const mean=(data[n+c]+data[s+c]+data[e+c]+data[a+c])/4;
        const delta=Math.max(-maxDelta,Math.min(maxDelta,(mean-data[i+c])*blend));
        out[i+c]=Math.round(data[i+c]+delta);
        squared+=(out[i+c]-data[i+c])**2;
      }
    }
  }
  // Guard pixel-domain fidelity before encoding: a conservative 40 dB floor.
  // Recompute after rounding, since quantization can affect the bound.
  const samples=w*h*3, budget=samples*255**2/10000;
  if(squared>budget){
    const scale=Math.sqrt(budget/squared)*.8;
    squared=0;
    for(let i=0;i<data.length;i+=4)for(let c=0;c<3;c++){
      out[i+c]=Math.round(data[i+c]+(out[i+c]-data[i+c])*scale);
      squared+=(out[i+c]-data[i+c])**2;
    }
    if(squared>budget){return {psnr:null,changedPixels:0,changedPercent:0};}
  }
  let changedPixels=0;
  for(let i=0;i<data.length;i+=4)if(out[i]!==data[i]||out[i+1]!==data[i+1]||out[i+2]!==data[i+2])changedPixels++;
  data.set(out);
  return {psnr:squared?10*Math.log10(255**2/(squared/samples)):null,changedPixels,changedPercent:100*changedPixels/(w*h)};
}
