'use strict';
const ENDPOINT='https://pajic.it/api/contact/inquiry';
const CATEGORIES=['Bug report','Feature request','General feedback'];
function feedbackPayload(input,info){
 const {category,name,email,message,includeVersion}=input||{};
 if(!CATEGORIES.includes(category)||typeof name!=='string'||!name.trim()||name.length>160||typeof email!=='string'||email.length>240||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())||typeof message!=='string'||message.trim().length<10||message.length>3000)throw Error('Enter your name, a valid email and at least 10 characters of feedback.');
 return {profile:'individual',area:'studios',topic:'general',name:name.trim(),email:email.trim(),contact_method:'Email',subject:'[Chomp] '+category,message:message.trim()+(includeVersion===true?'\n\nChomp '+info.version+' • '+info.platform+' '+info.arch:''),source_path:'/chomp/desktop/feedback',website:''};
}
function createFeedbackService({fetcher=globalThis.fetch,info}){
 let active=false,last=0;
 return async input=>{
  const payload=feedbackPayload(input,info);
  if(active||Date.now()-last<3000)throw Error('Please wait before submitting again.');
  active=true;
  try{
   const response=await fetcher(ENDPOINT,{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(15000)});
   if(response.status===429)throw Error('Too many submissions. Please try again later.');
   if(!response.ok)throw Error('Feedback could not be submitted. Please try again.');
   const result=await response.json();
   if(result.ok!==true||typeof result.id!=='string'||!/^inq_[a-z0-9_]+$/i.test(result.id))throw Error('Feedback receipt was not confirmed. Please try again.');
   last=Date.now();return {id:result.id};
  }catch(error){if(error.name==='TimeoutError'||error.name==='AbortError'||error instanceof TypeError)throw Error('Could not reach support. Your message has not been cleared; try again.');throw error;}
  finally{active=false;}
 };
}
module.exports={feedbackPayload,createFeedbackService,ENDPOINT};
