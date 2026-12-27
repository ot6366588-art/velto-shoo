"use client";
import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, ArrowRight } from "lucide-react";
export default function AdminLogin() {
  const [password,setPassword]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const router=useRouter();
  async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const r=await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});if(!r.ok)throw new Error((await r.json()).error||"Ошибка входа");router.replace("/admin");router.refresh()}catch(err){setError(err instanceof Error?err.message:"Не удалось войти")}finally{setBusy(false)}}
  return <main style={{minHeight:"100vh",background:"#11110f",color:"#f3f1eb",display:"grid",placeItems:"center",padding:24}}><form onSubmit={submit} style={{width:"min(100%,380px)"}}><div style={{font:"800 38px Manrope",letterSpacing:-3}}>VELTO.</div><div style={{fontSize:9,letterSpacing:3,color:"#92928a",marginTop:8}}>ADMIN ACCESS</div><div style={{height:1,background:"#ffffff22",margin:"32px 0"}}/><LockKeyhole size={22} color="#c6f36b"/><h1 style={{font:"700 28px Manrope",letterSpacing:-1,margin:"15px 0 8px"}}>Вход в систему</h1><p style={{fontSize:12,color:"#99998f",lineHeight:1.7}}>Защищённый доступ к управлению магазином.</p><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Пароль администратора" autoComplete="current-password" style={{width:"100%",background:"#20201c",border:"1px solid #ffffff28",color:"#fff",padding:16,marginTop:22,outline:"none"}}/>{error&&<p style={{fontSize:11,color:"#ff8f8f"}}>{error}</p>}<button disabled={busy} style={{width:"100%",padding:16,background:"#c6f36b",border:0,fontSize:10,letterSpacing:1.4,fontWeight:800,textTransform:"uppercase",marginTop:12,display:"flex",justifyContent:"center",gap:12,alignItems:"center"}}>{busy?"Проверяем...":"Войти в VELTO ADMIN"} <ArrowRight size={15}/></button></form></main>
}