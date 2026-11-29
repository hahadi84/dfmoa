"use client";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
type Feedback = {likes:number;liked:boolean;reviews:{id:string;text:string;verified:boolean}[]};
async function request(slug:string, input?:object):Promise<Feedback>{
  let device=localStorage.getItem("dfmoa-feedback-device");
  if(!device){device=crypto.randomUUID();localStorage.setItem("dfmoa-feedback-device",device);}
  const r=await fetch("/api/product-feedback?product="+encodeURIComponent(slug),{method:input?"POST":"GET",headers:{"x-feedback-device":device,"Content-Type":"application/json"},body:input?JSON.stringify(input):undefined});
  if(!r.ok) throw Error();
  return r.json();
}
export function ProductFeedback({slug}:{slug:string}){
  const [target,setTarget]=useState<HTMLElement|null>(null);
  useEffect(()=>{setTarget(document.getElementById("product-like-action"))},[]);
  const [data,setData]=useState<Feedback|null>(null),[message,setMessage]=useState(""),[text,setText]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;request(slug).then(d=>{if(active)setData(d)}).catch(()=>{if(active)setMessage("후기를 불러오지 못했습니다.")});return()=>{active=false}},[slug]);
  async function send(input:object,success:string){
    setBusy(true);
    try{setData(await request(slug,input));setMessage(success)}catch{setMessage("저장하지 못했습니다. 잠시 후 다시 시도하세요.")}
    finally{setBusy(false)}
  }
  return <section className="surface-card"><h2>좋아요와 구매후기</h2>
    {target && createPortal(<button type="button" className="ghost-button" disabled={!data || busy} aria-pressed={data?.liked ?? false} title={data ? "공개 좋아요" : "좋아요 수를 불러오는 중이거나 연결할 수 없습니다"} onClick={()=>data && send({action:data.liked?"unlike":"like"},"")}>♡ 좋아요 {data?.likes ?? ""}</button>,target)}
    {data && <>
    <ul>{data.reviews.map(r=><li key={r.id}><strong>{r.verified?"구매 인증":"구매 미인증"}</strong><p style={{overflowWrap:"anywhere"}}>{r.text}</p><button disabled={busy} onClick={()=>send({action:"report",id:r.id},"신고를 접수했습니다.")}>신고</button></li>)}</ul>
    <form onSubmit={e=>{e.preventDefault();void send({action:"review",text},"후기를 저장했습니다.")}}>
    <label>공개 구매후기<textarea required maxLength={500} value={text} onChange={e=>setText(e.target.value)} placeholder="구매한 규격과 사용 소감을 남겨주세요." /></label>
    <p>연락처·주문번호는 제외해 주세요. 이 기기에서는 상품마다 후기 한 건을 작성하고 수정할 수 있습니다.</p>
    <button className="ghost-button" disabled={busy||!text.trim()}>후기 저장</button></form></>}
    <p role="status">{message}</p></section>;
}
