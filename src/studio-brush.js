export function smoothPoint(previous,next,amount=0){const w=1-Math.max(0,Math.min(90,amount))/100;return previous.map((v,i)=>v+(next[i]-v)*w);}
export function brushPadding(size,hardness=100){return size/2+Math.ceil(size*(1-hardness/100)/2);}
export function brushBlur(size,hardness=100){return size*(1-Math.max(0,Math.min(100,hardness))/100)/6;}
export function strokePath(ctx,points,size,color,hardness=100,tip='round'){
 if(!points?.length)return;ctx.save();ctx.strokeStyle=color;ctx.lineWidth=size;ctx.lineCap=tip==='square'?'square':'round';ctx.lineJoin=tip==='square'?'bevel':'round';const blur=brushBlur(size,hardness);if(blur>0)ctx.filter='blur('+blur+'px)';ctx.beginPath();ctx.moveTo(...points[0]);for(const pt of points.slice(1))ctx.lineTo(...pt);if(points.length===1)ctx.lineTo(points[0][0]+.01,points[0][1]);ctx.stroke();ctx.restore();
}
export function brushSvgPaths(points){return (points.length===1?[points[0],[points[0][0]+.01,points[0][1]]]:points).map(p=>p.join(',')).join(' ');}
