import { getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';
import { products } from '../../src/lib/site-data';
import { getNetlifyEnv } from '../../src/lib/netlify-runtime';

type Review = { id:string; text:string; verified:boolean; hidden:boolean; reported:boolean };
type Feedback = { likes:string[]; reviews:Record<string,Review> };
const slugs = new Set(products.map(p=>p.slug));
const reply = (body:unknown,status=200) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export default async function handler(req:Request) {
  const url=new URL(req.url), slug=url.searchParams.get('product') || '';
  if(!slugs.has(slug)) return reply({},404);
  const token=req.headers.get('x-feedback-device') || '';
  if(!/^[a-f0-9-]{36}$/i.test(token)) return reply({},400);
  const owner=createHash('sha256').update(slug+'|'+token).digest('hex');
  try {
    const store=getStore({name:'product-feedback',consistency:'strong'});
    let action='', text='', reviewId='';
    if(req.method==='POST'){
      if(req.headers.get('origin')!==url.origin) return reply({},403);
      const raw=await req.text();
      if(raw.length>2400) return reply({},413);
      let input;
      try {input=JSON.parse(raw)} catch {return reply({},400)}
      if(!input || typeof input!=='object') return reply({},400);
      action=input.action; text=typeof input.text==='string'?input.text.trim():''; reviewId=input.id;
      if(!['like','unlike','review','report','hide','verify'].includes(action)) return reply({},400);
      if(action==='review' && (!text || text.length>500)) return reply({},400);
      if(['hide','verify'].includes(action)){
        const secret=getNetlifyEnv('PRODUCT_REVIEW_MODERATOR_TOKEN');
        if(!secret || req.headers.get('authorization')!=='Bearer '+secret) return reply({},403);
      }
    } else if(req.method!=='GET') return reply({},405);
    for(let attempt=0;attempt<5;attempt++){
      const saved=await store.getWithMetadata(slug,{type:'json'});
      const state:Feedback=saved?.data ?? {likes:[],reviews:{}};
      const target=Object.values(state.reviews).find(r=>r.id===reviewId);
      if(action==='like' && !state.likes.includes(owner)) state.likes.push(owner);
      if(action==='unlike') state.likes=state.likes.filter(k=>k!==owner);
      if(action==='review'){
        const old=state.reviews[owner];
        if(old?.hidden) return reply({},403);
        if(old?.text!==text) state.reviews[owner]={id:old?.id??crypto.randomUUID(),text,verified:false,hidden:false,reported:old?.reported??false};
      }
      if(['report','hide','verify'].includes(action)){
        if(!target) return reply({},404);
        if(action==='report') target.reported=true;
        if(action==='hide') target.hidden=true;
        if(action==='verify') target.verified=true;
      }
      if(action && !(await store.setJSON(slug,state,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true})).modified) continue;
      return reply({likes:state.likes.length,liked:state.likes.includes(owner),reviews:Object.values(state.reviews).filter(r=>!r.hidden).reverse().map(({id,text,verified})=>({id,text,verified}))});
    }
    return reply({},409);
  }catch{return reply({},503)}
}
export const config={path:'/api/product-feedback',rateLimit:{windowSize:60,windowLimit:60,aggregateBy:['ip']}};
