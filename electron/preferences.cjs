'use strict';
const defaults={defaultQuality:80,studioBrushSize:24,studioZoom:100,studioChecker:'checker',autoUpdateChecks:true,startupWorkspace:'compress'};
const validators={defaultQuality:v=>Number.isInteger(v)&&v>=1&&v<=100,studioBrushSize:v=>Number.isInteger(v)&&v>=1&&v<=200,studioZoom:v=>[50,75,100,125,150,200].includes(v),studioChecker:v=>['checker','light','dark'].includes(v),autoUpdateChecks:v=>typeof v==='boolean',startupWorkspace:v=>['compress','convert','vectorize','metadata','video','studio'].includes(v)};
function loadOptions(saved){return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,validators[k](saved?.[k])?saved[k]:v]));}
function validateOption(key,value){if(!Object.hasOwn(validators,key)||!validators[key](value))throw Error('Invalid preference.');return value;}
module.exports={defaults,loadOptions,validateOption};
