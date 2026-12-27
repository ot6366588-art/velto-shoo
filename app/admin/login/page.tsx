"use client";
import {useState} from "react";
import type {FormEvent} from "react";
import {useRouter} from "next/navigation";
import {LockKeyhole,ArrowRight} from "lucide-react";
export default function AdminLogin(){
 const [password,setPassword]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);const router=useRouter();
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const r=await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Ошибка входа");router.replace("/admin");router.refresh();}catch(e){setError(e instanceof Error?e.message:"Не удалось войти");}finally{setBusy(false);}}
 return <main className="velto-login"><form onSubmit={submit} className="vl-card"><div className="vl-logo">VELTO<span>.</span></div><div className="vl-caption">ADMIN CONTROL CENTER</div><div className="vl-rule"/><div className="vl-lock"><LockKeyhole size={21}/></div><h1>Вход в систему</h1><p>Защищённый доступ к управлению магазином.</p><label>ПАРОЛЬ АДМИНИСТРАТОРА<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Введите пароль" autoComplete="current-password" required/></label>{error&&<div className="vl-error">{error}</div>}<button disabled={busy}>{busy?"Проверяем…":"Войти в систему"} <ArrowRight size={16}/></button><small>VELTO.SHOP · PRIVATE ACCESS</small></form></main>;
}