const path=require('node:path');
function documentSelection(paths,{metadataOnly=false,extractPdf=false}={}){
 const onlyPdf=paths.length>0&&paths.every(p=>path.extname(p).toLowerCase()==='.pdf');
 const onlyEps=paths.length>0&&paths.every(p=>['.eps','.ai'].includes(path.extname(p).toLowerCase()));
 return {metadataOnly:metadataOnly&&!onlyPdf&&!onlyEps,extractPdf:!metadataOnly&&extractPdf||onlyPdf,onlyPdf,onlyEps};
}
module.exports={documentSelection};
