'use strict';
// Dependency-free local stdio adapter for MCP's 2025-11-25 handshake family.
// No HTTP listener, cloud credentials, raw image content or shell invocation.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),readline=require('node:readline');
const arg=key=>{const i=process.argv.indexOf(key);return i<0?null:process.argv[i+1];};
const executable=arg('--app'),configuredRoot=arg('--root');
const supported=['2024-11-05','2025-03-26','2025-06-18','2025-11-25'];
const basic={type:'string',description:'Absolute local path within the configured workspace.'},op=(values)=>({type:'string',enum:values});
const imageJob={type:'object',required:['op','input','output'],additionalProperties:false,properties:{op:op(['convert','web','vectorize','video']),input:basic,output:basic,format:op(['jpg','png','webp','avif','svg','ico','mp4','mkv','mov','webm','gif']),codec:op(['h264','hevc','av1','vp9','gif']),preset:op(['small','balanced','quality']),quality:{type:'number',minimum:1,maximum:100},maxEdge:{type:'integer',minimum:1,maximum:8192},maxBytes:{type:'integer',minimum:1024,maximum:67108864},detail:op(['simple','balanced','detailed']),traceMode:op(['auto','logo','artwork']),removeBackground:{type:'boolean'},bgTolerance:{type:'number',minimum:0,maximum:100},bgMode:op(['edges','all']),bgColor:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'}}};
const studioJob={type:'object',required:['op','input'],additionalProperties:false,properties:{op:op(['studio.create','studio.inspect','studio.edit','studio.export-svg','studio.export-raster']),input:basic,output:basic,format:op(['png','jpg','webp','ico']),width:{type:'integer',minimum:1,maximum:4096},height:{type:'integer',minimum:1,maximum:4096},quality:{type:'number',minimum:1,maximum:100},vector:{type:'boolean',description:'Trace raster artwork into editable paths when creating a project.'},detail:op(['simple','balanced','detailed']),traceMode:op(['auto','logo','artwork']),maxEdge:{type:'integer',minimum:1,maximum:4096},edits:{type:'array',maxItems:200,items:{type:'object',required:['layer','set'],additionalProperties:false,properties:{layer:{type:'integer',minimum:0,maximum:199},set:{type:'object',description:'Layer properties, e.g. x, y, w, h, rotation, opacity, hidden, color, adjust, gradient.'}}}}}};
const batchOptions=Object.fromEntries(Object.entries(imageJob.properties).filter(([key])=>!['input','output'].includes(key)));
const imageBatch={type:'object',required:['op','inputs','outputDir'],additionalProperties:false,properties:{...batchOptions,inputs:{type:'array',minItems:1,maxItems:100,items:basic},outputDir:basic}};
const tools=[
 {name:'chomp_convert',description:'Batch local image and video conversion, compression and real SVG tracing with Chomp. web defaults to WebP, 1600 px, quality 82. Outputs must be new paths. No image bytes in the response.',inputSchema:{type:'object',additionalProperties:false,properties:{jobs:{type:'array',minItems:1,maxItems:100,items:imageJob},batch:imageBatch},oneOf:[{required:['jobs']},{required:['batch']}]}},
 {name:'chomp_studio',description:'Create editable .chomp projects from images/SVG, inspect compact layer geometry, edit existing layers or export raster artwork or vector-only SVG. Outputs must be new paths.',inputSchema:{type:'object',required:['jobs'],additionalProperties:false,properties:{jobs:{type:'array',minItems:1,maxItems:100,items:studioJob}}}}
];
const within=(root,target)=>{const rel=path.relative(root,target);return rel===''||(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep));};
async function authorize(root,job,planned){if(!job||typeof job.input!=='string'||!path.isAbsolute(job.input))throw Error('Input must be an absolute path.');let source;try{source=await fs.realpath(job.input);}catch(e){if(e.code!=='ENOENT')throw e;const parent=await fs.realpath(path.dirname(path.resolve(job.input)));source=path.join(parent,path.basename(job.input));if(!planned.has(source))throw e;}if(!within(root,source))throw Error('Input outside allowed workspace.');if(job.output!==undefined){if(typeof job.output!=='string'||!path.isAbsolute(job.output))throw Error('Output must be an absolute path.');const parent=await fs.realpath(path.dirname(path.resolve(job.output)));if(!within(root,parent))throw Error('Output outside allowed workspace.');return {...job,input:source,output:path.join(parent,path.basename(job.output))};}return {...job,input:source};}
async function run(root,tool,args){
 const converter=tool===tools[0].name;let inputJobs=args?.jobs;
 if(converter&&args?.batch&&!args.jobs&&Object.keys(args).length===1){const {inputs,outputDir,...options}=args.batch;if(!Array.isArray(inputs)||inputs.length<1||inputs.length>100||typeof outputDir!=='string'||!path.isAbsolute(outputDir)||Object.keys(options).some(k=>!Object.hasOwn(batchOptions,k)))throw Error('Invalid batch.');const format=options.op==='vectorize'?'svg':options.format||(options.op==='web'?'webp':null);if(!['jpg','png','webp','avif','svg','ico','mp4','mkv','mov','webm','gif'].includes(format))throw Error('Choose a valid batch format.');inputJobs=inputs.map(input=>{if(typeof input!=='string'||!path.isAbsolute(input))throw Error('Use absolute input paths.');return {...options,input,output:path.join(outputDir,path.parse(input).name+'.'+format)};});}else if(!args||Object.keys(args).some(k=>k!=='jobs'))throw Error('Choose jobs or batch.');
 if(!Array.isArray(inputJobs)||inputJobs.length<1||inputJobs.length>100)throw Error('Provide 1–100 jobs.');
 const allowed=converter?imageJob.properties.op.enum:studioJob.properties.op.enum,planned=new Set(),jobs=[];
 for(const job of inputJobs){if(!allowed.includes(job?.op))throw Error('Unsupported tool operation.');const authorized=await authorize(root,job,planned);jobs.push(authorized);if(authorized.output)planned.add(authorized.output);}
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-mcp-'));try{
 const request=path.join(dir,'request.json'),result=path.join(dir,'result.json');await fs.writeFile(request,JSON.stringify({version:1,jobs}),{mode:0o600,flag:'wx'});
 const code=await new Promise((resolve,reject)=>{const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;delete env.NODE_OPTIONS;const child=spawn(executable,['--chomp-agent',request,result],{shell:false,stdio:'ignore',windowsHide:true,env});let timer=setTimeout(()=>{child.kill();reject(Error('Chomp timed out.'));},330000);child.once('error',e=>{clearTimeout(timer);reject(e);});child.once('exit',c=>{clearTimeout(timer);resolve(c);});});
 let receipt;try{const stat=await fs.stat(result);if(stat.size>1024*1024)throw Error('Result too large.');receipt=JSON.parse(await fs.readFile(result,'utf8'));}catch{throw Error('Chomp exited without a valid result (code '+code+'). Check the installed version and workspace.');}
 return receipt;
 }finally{await fs.rm(dir,{recursive:true,force:true});}
}
async function start(){
 if(!executable||!configuredRoot||!path.isAbsolute(executable)||!path.isAbsolute(configuredRoot))throw Error('Usage: node chomp-mcp.cjs --app ABSOLUTE_CHOMP_EXECUTABLE --root ABSOLUTE_WORKSPACE');
 const root=await fs.realpath(configuredRoot);if(!(await fs.stat(root)).isDirectory())throw Error('Workspace must be a directory.');
 const rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity});const send=(id,result)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,result})+'\n');const fail=(id,code,message)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,error:{code,message}})+'\n');
 let initialized=false;
 for await(const line of rl){let m;try{if(line.length>1048576){fail(null,-32600,'Request too large');continue;}m=JSON.parse(line);}catch{fail(null,-32700,'Parse error');continue;}if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string'){fail(m?.id??null,-32600,'Invalid request');continue;}if(m.id===undefined)continue;
 try{if(m.method==='initialize'){const version=supported.includes(m.params?.protocolVersion)?m.params.protocolVersion:'2025-11-25';initialized=true;send(m.id,{protocolVersion:version,capabilities:{tools:{}},serverInfo:{name:'chomp',version:'1.0.0'}});}
 else if(m.method==='ping')send(m.id,{});
 else if(!initialized)fail(m.id,-32002,'Initialize first');
 else if(m.method==='tools/list')send(m.id,{tools});
 else if(m.method==='tools/call'){const tool=m.params?.name;if(!tools.some(t=>t.name===tool)){fail(m.id,-32602,'Unknown Chomp tool');continue;}try{const result=await run(root,tool,m.params.arguments);send(m.id,{content:[{type:'text',text:JSON.stringify(result)}],isError:!result.ok});}catch(e){send(m.id,{content:[{type:'text',text:e.message}],isError:true});}}
 else fail(m.id,-32601,'Method not found');
 }catch(e){fail(m.id,-32603,e.message);}
 }
}
start().catch(e=>{process.stderr.write(e.message+'\n');process.exitCode=1;});
