"use client";

import { useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Bell, Box, ChartNoAxesCombined, ChevronDown, CircleHelp, CreditCard, LayoutDashboard, LogOut, Menu, Package, Plus, Search, Settings, ShoppingCart, Tags, Truck, Users, X } from "lucide-react";

const nav = [
  {label:"Обзор",icon:LayoutDashboard},{label:"Товары",icon:Package},{label:"Склад",icon:Box},{label:"Заказы",icon:ShoppingCart},{label:"Клиенты",icon:Users},{label:"Финансы",icon:CreditCard},{label:"Маркетинг",icon:Tags},{label:"Доставка",icon:Truck},{label:"Аналитика",icon:ChartNoAxesCombined},{label:"Настройки",icon:Settings}
];
const orders = [{id:"#VS-2048",name:"Александр К.",date:"Сегодня, 14:32",amount:"289 990 сум",status:"Новый"},{id:"#VS-2047",name:"Мадина Р.",date:"Сегодня, 13:18",amount:"169 990 сум",status:"В обработке"},{id:"#VS-2046",name:"Тимур А.",date:"Сегодня, 11:04",amount:"459 980 сум",status:"Отправлен"},{id:"#VS-2045",name:"Самира Б.",date:"Вчера, 19:42",amount:"89 990 сум",status:"Доставлен"}];

export default function AdminPage(){
  async function logout(){await fetch("/api/auth/logout",{method:"POST"});window.location.href="/login";}
  const [active,setActive]=useState("Обзор");
  const [mobile,setMobile]=useState(false);
  const [search,setSearch]=useState("");
  const [showNew,setShowNew]=useState(false);
  const [notice,setNotice]=useState("");
  return <main className="admin-shell">
    <aside className={mobile?"admin-sidebar mobile-visible":"admin-sidebar"}>
      <div className="admin-brand"><a href="/">VELTO<span>.</span>SHOP</a><small>CONTROL CENTER</small><button className="sidebar-close" onClick={()=>setMobile(false)}><X/></button></div>
      <div className="workspace-label">WORKSPACE</div><nav className="admin-nav">{nav.map(n=><button key={n.label} onClick={()=>{setActive(n.label);setMobile(false)}} className={active===n.label?"admin-nav-item selected":"admin-nav-item"}><n.icon size={18}/><span>{n.label}</span>{n.label==="Заказы"&&<i>4</i>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="support-card"><CircleHelp size={18}/><b>Нужна помощь?</b><span>Центр поддержки VELTO</span></div><button className="admin-nav-item" onClick={logout}><LogOut size={18}/><span>Выйти</span></button><div className="admin-user"><div className="user-avatar">V</div><div><b>Administrator</b><span>Owner access</span></div><ChevronDown size={16}/></div></div>
    </aside>
    {mobile&&<div className="admin-scrim" onClick={()=>setMobile(false)}/>} 
    <section className="admin-main">
      <header className="admin-topbar"><button className="admin-mobile-menu" onClick={()=>setMobile(true)}><Menu/></button><div className="breadcrumb">VELTO.SHOP <span>/</span> {active}</div><div className="topbar-actions"><label className="admin-search"><Search size={16}/><input placeholder="Поиск..." value={search} onChange={e=>setSearch(e.target.value)}/></label><button className="admin-bell" onClick={()=>setNotice("Уведомлений пока нет")}><Bell size={18}/><i/></button><div className="topbar-avatar">V</div></div></header>
      <div className="admin-content">
        {active==="Обзор"?<><div className="page-heading"><div><p className="admin-eyebrow">SATURDAY, DECEMBER 26, 2026</p><h1>Добро пожаловать 👋</h1><p>Вот что происходит в вашем магазине сегодня.</p></div><button className="admin-primary" onClick={()=>setShowNew(true)}><Plus size={17}/> Добавить товар</button></div>
        <div className="metric-grid">{[{label:"Общая выручка",value:"12 840 000",unit:"сум",change:"+12.8%",up:true,icon:CreditCard},{label:"Заказы",value:"48",unit:"заказов",change:"+8.2%",up:true,icon:ShoppingCart},{label:"Товары",value:"126",unit:"активных",change:"+4 новых",up:true,icon:Package},{label:"Клиенты",value:"1 284",unit:"покупателей",change:"−2.4%",up:false,icon:Users}].map(m=><article className="metric-card" key={m.label}><div className="metric-top"><span>{m.label}</span><m.icon size={18}/></div><div className="metric-value">{m.value}<small> {m.unit}</small></div><div className={m.up?"metric-change positive":"metric-change negative"}>{m.up?<ArrowUpRight size={14}/>:<ArrowDownRight size={14}/>} {m.change} <span>за неделю</span></div></article>)}</div>
        <div className="admin-panels"><section className="panel revenue-panel"><div className="panel-heading"><div><h2>Обзор продаж</h2><p>Динамика выручки за последние 7 дней</p></div><button className="period-select">Эта неделя <ChevronDown size={15}/></button></div><div className="chart-summary"><b>8 420 000 сум</b><span><ArrowUpRight size={15}/> 18.6%</span></div><div className="bar-chart">{[{d:"ПН",h:42},{d:"ВТ",h:66},{d:"СР",h:52},{d:"ЧТ",h:78},{d:"ПТ",h:58},{d:"СБ",h:94},{d:"ВС",h:70}].map((b,i)=><div className="bar-col" key={b.d}><div className="bar-track"><i style={{height:b.h+"%"}} className={i===5?"bar-highlight":""}/></div><span>{b.d}</span></div>)}</div></section>
        <section className="panel stock-panel"><div className="panel-heading"><div><h2>Состояние склада</h2><p>Остатки товаров</p></div><button className="text-action" onClick={()=>setActive("Склад")}>Все товары ↗</button></div><div className="stock-stat"><div className="stock-ring"><b>126</b><span>SKU</span></div><div className="stock-legend"><p><i className="dot green"/> В наличии <b>98</b></p><p><i className="dot yellow"/> Заканчиваются <b>18</b></p><p><i className="dot red"/> Нет в наличии <b>10</b></p></div></div></section></div>
        <section className="panel orders-panel"><div className="panel-heading"><div><h2>Последние заказы</h2><p>Отслеживайте новые покупки</p></div><button className="text-action" onClick={()=>setActive("Заказы")}>Все заказы ↗</button></div><div className="table-wrap"><table><thead><tr><th>ЗАКАЗ</th><th>КЛИЕНТ</th><th>ДАТА</th><th>СУММА</th><th>СТАТУС</th></tr></thead><tbody>{orders.filter(o=>(o.id+o.name).toLowerCase().includes(search.toLowerCase())).map(o=><tr key={o.id}><td className="order-id">{o.id}</td><td>{o.name}</td><td className="muted-cell">{o.date}</td><td>{o.amount}</td><td><span className={"status status-"+o.status}>{o.status}</span></td></tr>)}</tbody></table></div></section>
        </>:<div className="placeholder-page"><div className="placeholder-icon"><Activity size={26}/></div><p className="admin-eyebrow">VELTO MANAGEMENT</p><h1>{active}</h1><p>Раздел подготовлен в структуре панели. Подключим управление и данные на следующем этапе.</p><button className="admin-primary" onClick={()=>setActive("Обзор")}>Вернуться к обзору</button></div>}
      </div>
    </section>
    {showNew&&<div className="modal-backdrop" onClick={()=>setShowNew(false)}><div className="new-product-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setShowNew(false)}><X/></button><p className="admin-eyebrow">PRODUCT MANAGEMENT</p><h2>Новый товар</h2><label>Название товара<input placeholder="Например, Oversized Hoodie"/></label><label>Цена (UZS)<input placeholder="159990" inputMode="numeric"/></label><label>Категория<select defaultValue=""><option value="" disabled>Выберите категорию</option><option>Футболки</option><option>Джинсы</option><option>Худи</option><option>Аксессуары</option></select></label><button className="admin-primary modal-submit" onClick={()=>{setShowNew(false);setNotice("Форма товара подготовлена. Сохранение подключим к базе данных на следующем этапе.")}}>Продолжить</button></div></div>}
    {notice&&<div className="toast">{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}
  </main>
}