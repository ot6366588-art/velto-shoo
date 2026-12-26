"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowRight, Check, ChevronDown, Heart, Menu, Search, ShoppingBag, SlidersHorizontal, X } from "lucide-react";

type Product = { id:number; name:string; category:string; price:number; oldPrice?:number; tag?:string; tone:string; code:string; };
const products: Product[] = [
  { id:1, name:"Oversized Essential Tee", category:"Футболки", price:89990, oldPrice:119990, tag:"Bestseller", tone:"sand", code:"01" },
  { id:2, name:"Y2K Baggy Denim", category:"Джинсы", price:169990, tag:"New drop", tone:"denim", code:"02" },
  { id:3, name:"Urban Puffer Jacket", category:"Верхняя одежда", price:259990, oldPrice:319990, tone:"black", code:"03" },
  { id:4, name:"Everyday Street Hoodie", category:"Худи", price:189990, tone:"stone", code:"04" },
  { id:5, name:"Minimal Crossbody Bag", category:"Аксессуары", price:99990, tag:"Limited", tone:"olive", code:"05" },
  { id:6, name:"Wide Fit Cargo Pants", category:"Брюки", price:149990, tone:"cargo", code:"06" },
];
const money = (n:number) => new Intl.NumberFormat("ru-RU").format(n) + " сум";

export default function Storefront() {
  const [category,setCategory] = useState("Все");
  const [query,setQuery] = useState("");
  const [cart,setCart] = useState<number[]>([]);
  const [liked,setLiked] = useState<number[]>([]);
  const [cartOpen,setCartOpen] = useState(false);
  const [mobileOpen,setMobileOpen] = useState(false);
  const categories = ["Все","Футболки","Джинсы","Худи","Верхняя одежда","Брюки","Аксессуары"];
  const visible = useMemo(() => products.filter(p => (category === "Все" || p.category === category) && p.name.toLowerCase().includes(query.toLowerCase())),[category,query]);
  const cartProducts = products.filter(p => cart.includes(p.id));
  const total = cartProducts.reduce((sum,p) => sum + p.price,0);
  const toggleLike = (id:number) => setLiked(v => v.includes(id) ? v.filter(x=>x!==id) : [...v,id]);

  return <main className="store">
    <div className="announcement">NEW YEAR DROP 2027 <span>—</span> СКИДКА 20% ПО ПРОМОКОДУ <b>NEWYEAR2027</b></div>
    <header className="store-header">
      <button className="icon-btn mobile-menu" onClick={()=>setMobileOpen(!mobileOpen)} aria-label="Меню">{mobileOpen?<X/>:<Menu/>}</button>
      <a className="wordmark" href="#">VELTO<span>.</span>SHOP</a>
      <nav className={mobileOpen?"nav-links open":"nav-links"}>
        <a href="#catalog" onClick={()=>setMobileOpen(false)}>Каталог</a><a href="#new" onClick={()=>setMobileOpen(false)}>Новинки</a><a href="#about" onClick={()=>setMobileOpen(false)}>О бренде</a>
      </nav>
      <div className="header-actions">
        <label className="search-box"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск"/></label>
        <button className="icon-btn bag-btn" onClick={()=>setCartOpen(true)} aria-label="Корзина"><ShoppingBag size={20}/><i>{cart.length}</i></button>
      </div>
    </header>

    <section className="hero" id="new">
      <div className="hero-copy"><p className="eyebrow">COLLECTION / 2027</p><h1>WEAR<br/><em>YOUR</em><br/>IDENTITY.</h1><p className="hero-desc">Одежда для тех, кто не подстраивается.<br/>Твой стиль. Твои правила.</p><a className="button button-light" href="#catalog">Смотреть коллекцию <ArrowRight size={17}/></a><span className="hero-index">01 — 06 / NEW SEASON</span></div>
      <div className="hero-art"><div className="hero-shape shape-one"/><div className="hero-shape shape-two"/><div className="hero-stamp">V<br/>S</div><div className="hero-art-caption">BUILT DIFFERENT<br/>EST. 2026</div><div className="hero-number">2027</div></div>
      <div className="hero-vertical">BUKHARA · UZBEKISTAN</div>
    </section>

    <section className="ticker"><div>NO RULES. JUST STYLE. ✳ VELTO.SHOP ✳ NO RULES. JUST STYLE. ✳ VELTO.SHOP ✳</div></section>

    <section className="catalog-section" id="catalog">
      <div className="section-top"><div><p className="eyebrow dark-eyebrow">CURATED FOR YOU / 2027</p><h2>THE <em>DROP</em><span>.</span></h2></div><p className="section-note">Подборка вещей, которые<br/>говорят за тебя.</p></div>
      <div className="catalog-tools"><div className="category-list">{categories.map(c=><button key={c} className={category===c?"category active":"category"} onClick={()=>setCategory(c)}>{c}</button>)}</div><span className="product-count"><SlidersHorizontal size={15}/> {visible.length} ITEMS</span></div>
      <div className="product-grid">{visible.map(p=><article className="product-card" key={p.id}>
        <div className={"product-visual "+p.tone}><span className="product-code">VS / {p.code}</span><span className="product-graphic">{p.code}</span>{p.tag&&<span className="product-tag">{p.tag}</span>}<button className={"like-btn "+(liked.includes(p.id)?"liked":"")} onClick={()=>toggleLike(p.id)} aria-label="В избранное"><Heart size={18} fill={liked.includes(p.id)?"currentColor":"none"}/></button><button className="quick-add" onClick={()=>setCart(v=>v.includes(p.id)?v:[...v,p.id])}>{cart.includes(p.id)?"Добавлено ✓":"Добавить в корзину +"}</button></div>
        <div className="product-info"><div><h3>{p.name}</h3><p>{p.category}</p></div><div className="price">{p.oldPrice&&<del>{money(p.oldPrice)}</del>}<b>{money(p.price)}</b></div></div>
      </article>)}</div>
      {visible.length===0&&<div className="empty-state">Ничего не найдено. Попробуйте изменить запрос.</div>}
    </section>

    <section className="promo-band" id="about"><div className="promo-outline">V</div><div><p className="eyebrow">MORE THAN CLOTHES</p><h2>MAKE IT<br/><em>YOUR</em> OWN.</h2><p>VELTO — это не просто одежда. Это твой способ заявить о себе.</p></div><a href="#catalog" className="round-arrow"><ArrowDown/></a></section>
    <footer className="store-footer"><a className="wordmark" href="#">VELTO<span>.</span>SHOP</a><span>BUKHARA, UZBEKISTAN</span><span>© 2026 VELTO.SHOP</span><a href="/admin" className="admin-link">ADMIN ↗</a></footer>

    {cartOpen&&<div className="drawer-backdrop" onClick={()=>setCartOpen(false)}><aside className="cart-drawer" onClick={e=>e.stopPropagation()}><div className="drawer-head"><h2>ТВОЯ КОРЗИНА <span>({cart.length})</span></h2><button className="icon-btn" onClick={()=>setCartOpen(false)}><X/></button></div>{cartProducts.length? <><div className="cart-lines">{cartProducts.map(p=><div className="cart-line" key={p.id}><div className={"cart-thumb "+p.tone}>{p.code}</div><div><b>{p.name}</b><p>{money(p.price)}</p></div><button onClick={()=>setCart(v=>v.filter(x=>x!==p.id))}>Убрать</button></div>)}</div><div className="cart-total"><span>Итого</span><b>{money(total)}</b></div><button className="button button-dark checkout" onClick={()=>alert("Оформление заказа подключим на следующем этапе.")}>Оформить заказ <ArrowRight size={17}/></button></>:<div className="cart-empty"><ShoppingBag size={35}/><p>Корзина пока пуста</p><button onClick={()=>setCartOpen(false)}>Перейти к покупкам</button></div>}</aside></div>}
  </main>;
}