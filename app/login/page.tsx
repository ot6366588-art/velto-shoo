"use client";
import { FormEvent, useState } from "react";
import { LockKeyhole, ArrowRight, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
export default function LoginPage() {
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [show,setShow]=useState(false);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setLoading(true);
    try{
      const response=await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Ошибка входа");
      window.location.href="/admin";
    }catch(err){setError(err instanceof Error?err.message:"Не удалось войти");}
    finally{setLoading(false);}
  }
  return <main className="login-page"><div className="login-card"><Link href="/" className="login-logo">VELTO<span>.</span>SHOP</Link><p className="admin-eyebrow">SECURE CONTROL CENTER</p><div className="login-icon"><LockKeyhole/></div><h1>С возвращением.</h1><p className="login-subtitle">Войдите в аккаунт администратора VELTO.SHOP.</p><form onSubmit={submit}><label>Email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@velto.shop"/></label><label>Пароль<div className="password-field"><input type={show?"text":"password"} autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Введите пароль"/><button type="button" onClick={()=>setShow(!show)}>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>{error&&<div className="login-error">{error}</div>}<button className="admin-primary login-submit" disabled={loading}>{loading?"Входим...":"Войти в панель"} <ArrowRight size={17}/></button></form><span className="login-foot">AUTHORIZED PERSONNEL ONLY · VELTO.SHOP</span></div></main>;
}