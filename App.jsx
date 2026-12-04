import React, { useEffect, useMemo, useState } from "react";
import { supabase, configured, normalizePhone } from "./supabase";
import { ShoppingBag, Camera, ClipboardList, ShieldCheck, LogOut, Plus, Package, Users, Wallet, Search, Menu, X, CheckCircle, Clock, Truck, ImagePlus } from "lucide-react";

const CATEGORIES = ["Electronics", "Construction materials", "Machinery & tools", "Clothing & footwear", "Household goods", "Office supplies", "Agriculture", "Beauty & personal care", "Automotive", "Other"];
const STATUS = ["Submitted", "Quotation ready", "Awaiting payment", "Payment review", "Approved", "Purchasing", "In transit", "Ready for delivery", "Delivered", "Rejected"];

function money(n) { return `ETB ${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`; }
function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [mode, setMode] = useState("login");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState("home");
  const [orders, setOrders] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    if (!configured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session?.user) loadProfile(); else { setProfile(null); setOrders([]); } }, [session]);

  async function loadProfile() {
    const { data, error } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    if (error) setError(error.message);
    setProfile(data);
    loadOrders();
  }
  async function loadOrders() {
    const { data, error } = await supabase.from("orders").select("*, payments(*)").order("created_at", { ascending: false });
    if (error) setError(error.message); else setOrders(data || []);
  }
  async function authenticate(e) {
    e.preventDefault(); setError(""); setAuthBusy(true);
    try {
      const p = normalizePhone(phone);
      if (!/^\+?\d{8,15}$/.test(p)) throw new Error("Enter a valid phone number, including country code (for example +2519...).");
      if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
      if (mode === "signup") {
        if (password !== confirm) throw new Error("Passwords do not match.");
        const { data, error } = await supabase.auth.signUp({ phone: p, password });
        if (error) throw error;
        if (!data.session) setNotice("Account created. If phone confirmation is still enabled in Supabase, disable it in Authentication settings and try again.");
        else setNotice("Account created successfully.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ phone: p, password });
        if (error) throw error;
      }
    } catch (e) { setError(e.message || "Could not sign in."); }
    finally { setAuthBusy(false); }
  }
  async function logout() { await supabase.auth.signOut(); setPage("home"); }
  async function createOrder(form) {
    setBusy(true); setError(""); setNotice("");
    try {
      const { photo, ...details } = form;
      const payload = {
        customer_id: session.user.id, product_name: details.product_name,
        category: details.category, quantity: Number(details.quantity),
        order_type: details.order_type, product_url: details.product_url || null,
        description: details.description || null, status: "Submitted"
      };
      const { data: created, error } = await supabase.from("orders").insert(payload).select("id").single();
      if (error) throw error;
      if (photo) {
        const ext = photo.name.split(".").pop().toLowerCase();
        const path = `${session.user.id}/${created.id}/${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage.from("product-photos").upload(path, photo);
        if (uploadError) throw uploadError;
        const { error: updateError } = await supabase.from("orders").update({ photo_path: path }).eq("id", created.id);
        if (updateError) throw updateError;
      }
      setNotice("Your request has been submitted. Our team will review it and prepare a quotation.");
      setPage("orders"); await loadOrders();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function uploadPayment(orderId, file) {
    if (!file) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const ext = file.name.split(".").pop().toLowerCase();
      const path = `${session.user.id}/${orderId}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("payment-receipts").upload(path, file, { upsert: false });
      if (upErr) throw upErr;
      const { error: dbErr } = await supabase.from("payments").insert({ order_id: orderId, customer_id: session.user.id, receipt_path: path, status: "Pending review" });
      if (dbErr) throw dbErr;
      setNotice("Receipt uploaded. Payment is waiting for manual review.");
      await loadOrders();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function uploadProductPhoto(orderId, file) {
    if (!file) return;
    setBusy(true);
    try {
      const path = `${session.user.id}/${orderId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
      const { error } = await supabase.storage.from("product-photos").upload(path, file);
      if (error) throw error;
      await supabase.from("orders").update({ photo_path: path }).eq("id", orderId);
      setNotice("Product photo uploaded."); await loadOrders();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }

  if (!configured) return <SetupScreen />;
  if (!session) return <AuthScreen {...{mode,setMode,phone,setPhone,password,setPassword,confirm,setConfirm,authenticate,authBusy,error,notice}} />;

  const isAdmin = ["owner","admin","order_manager","finance","procurement","shipping","support"].includes(profile?.role);
  return <div className="app-shell">
    <header className="topbar">
      <button className="icon-btn mobile-only" onClick={() => setMobileNav(!mobileNav)}>{mobileNav ? <X/> : <Menu/>}</button>
      <div className="brand-mark">SB</div><div className="brand"><b>SourceBridge</b><small>International sourcing · Ethiopia</small></div>
      <div className="top-actions"><span className="user-phone">{session.user.phone}</span><button className="outline-btn" onClick={logout}><LogOut size={16}/> Sign out</button></div>
    </header>
    <div className="layout">
      <aside className={`sidebar ${mobileNav ? "show" : ""}`}>
        <div className="side-label">CUSTOMER</div>
        <NavButton active={page==="home"} onClick={()=>{setPage("home");setMobileNav(false)}} icon={<ShoppingBag/>}>Overview</NavButton>
        <NavButton active={page==="new"} onClick={()=>{setPage("new");setMobileNav(false)}} icon={<Plus/>}>Request a product</NavButton>
        <NavButton active={page==="orders"} onClick={()=>{setPage("orders");setMobileNav(false)}} icon={<ClipboardList/>}>My orders</NavButton>
        {isAdmin && <><div className="side-label admin-label">ADMINISTRATION</div>
          <NavButton active={page==="admin"} onClick={()=>{setPage("admin");setMobileNav(false)}} icon={<ShieldCheck/>}>Admin dashboard</NavButton>
        </>}
        <div className="sidebar-note"><ShieldCheck size={17}/><span>Your account is protected by secure sign-in.</span></div>
      </aside>
      <main className="main">
        {notice && <div className="alert success"><CheckCircle size={17}/>{notice}<button onClick={()=>setNotice("")}>×</button></div>}
        {error && <div className="alert danger">{error}<button onClick={()=>setError("")}>×</button></div>}
        {page==="home" && <Home profile={profile} orders={orders} setPage={setPage}/>}
        {page==="new" && <OrderForm onSubmit={createOrder} busy={busy}/>}
        {page==="orders" && <Orders orders={orders} uploadPayment={uploadPayment} uploadProductPhoto={uploadProductPhoto} busy={busy} refresh={loadOrders}/>}
        {page==="admin" && isAdmin && <Admin orders={orders} profile={profile} refresh={loadOrders}/>}
      </main>
    </div>
  </div>;
}

function SetupScreen() {
  return <div className="center-page"><div className="auth-card"><div className="brand-mark large">SB</div><h1>Connect your project database</h1><p>The app files are ready. Add your Supabase project URL and anon key in a <code>.env</code> file, then run the setup SQL included in the project.</p><ol><li>Create a free Supabase project.</li><li>Copy Project URL and anon/public key.</li><li>Create <code>.env</code> from <code>.env.example</code>.</li><li>Run <code>supabase/schema.sql</code> in the SQL Editor.</li></ol><p className="muted">See README.md for the complete setup guide.</p></div></div>;
}
function AuthScreen(p) {
  return <div className="auth-layout"><div className="auth-intro"><div className="brand-mark large">SB</div><span className="eyebrow">INTERNATIONAL SOURCING · ETHIOPIA</span><h1>Find what you need.<br/><em>We'll help source it.</em></h1><p>Request products from international suppliers, receive a quotation in Birr, and track your order in one place.</p><div className="feature-pills"><span>Photo-based requests</span><span>Individual & group orders</span><span>Manual payment review</span></div></div>
    <form className="auth-card" onSubmit={p.authenticate}><div className="tabs"><button type="button" className={p.mode==="login"?"selected":""} onClick={()=>p.setMode("login")}>Sign in</button><button type="button" className={p.mode==="signup"?"selected":""} onClick={()=>p.setMode("signup")}>Create account</button></div>
      <h2>{p.mode==="login"?"Welcome back":"Create your account"}</h2><p className="muted">Use your phone number and password.</p>
      <label>Phone number</label><input required value={p.phone} onChange={e=>p.setPhone(e.target.value)} placeholder="+2519XXXXXXXX" autoComplete="tel"/>
      <label>Password</label><input required type="password" minLength="8" value={p.password} onChange={e=>p.setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={p.mode==="login"?"current-password":"new-password"}/>
      {p.mode==="signup" && <><label>Confirm password</label><input required type="password" value={p.confirm} onChange={e=>p.setConfirm(e.target.value)} placeholder="Enter password again"/></>}
      {p.error && <div className="alert danger">{p.error}</div>}{p.notice && <div className="alert success">{p.notice}</div>}
      <button className="primary-btn full" disabled={p.authBusy}>{p.authBusy?"Please wait…":p.mode==="login"?"Sign in":"Create account"}</button>
      <p className="tiny muted">No SMS or email verification is requested by this interface. Passwords are handled by Supabase Auth, not stored in this app's database.</p>
    </form></div>;
}
function NavButton({active,onClick,icon,children}) { return <button className={`nav-button ${active?"active":""}`} onClick={onClick}>{React.cloneElement(icon,{size:18})}{children}</button>; }
function Home({profile,orders,setPage}) {
  const pending=orders.filter(o=>!["Delivered","Rejected"].includes(o.status)).length;
  return <><div className="page-heading"><div><span className="eyebrow">CUSTOMER SPACE</span><h1>Hello{profile?.full_name?`, ${profile.full_name}`:""}.</h1><p>What would you like us to source for you?</p></div><button className="primary-btn" onClick={()=>setPage("new")}><Plus size={17}/> New request</button></div>
    <div className="stat-grid"><Stat icon={<ClipboardList/>} label="Total requests" value={orders.length}/><Stat icon={<Clock/>} label="In progress" value={pending}/><Stat icon={<CheckCircle/>} label="Delivered" value={orders.filter(o=>o.status==="Delivered").length}/></div>
    <section className="section"><div className="section-title"><div><h2>Browse categories</h2><p>We can help source products across many categories.</p></div></div><div className="category-grid">{CATEGORIES.map((c,i)=><div className="category-card" key={c}><span className="category-icon">{["⌁","▦","⚙","◇","⌂","▤","✿","✧","◈","＋"][i]}</span><b>{c}</b></div>)}</div></section>
    <section className="section"><div className="section-title"><div><h2>Recent requests</h2><p>Your latest product requests.</p></div><button className="text-btn" onClick={()=>setPage("orders")}>View all</button></div>{orders.length?<OrdersTable orders={orders.slice(0,4)}/>:<Empty title="No requests yet" desc="Upload a product photo or paste a product link to get started."/>}</section>
  </>;
}
function Stat({icon,label,value}) {return <div className="stat-card"><span>{icon}</span><div><b>{value}</b><small>{label}</small></div></div>}
function OrderForm({onSubmit,busy}) {
  const [form,setForm]=useState({product_name:"",category:"Electronics",quantity:1,order_type:"Individual",product_url:"",description:""});
  const [photo,setPhoto]=useState(null);
  const [localError,setLocalError]=useState("");
  const change=(k,v)=>setForm(s=>({...s,[k]:v}));
  async function submit(e){e.preventDefault();setLocalError(""); if(!form.product_name.trim())return setLocalError("Please enter the product name."); await onSubmit({...form,photo});}
  return <><div className="page-heading"><div><span className="eyebrow">PRODUCT SOURCING</span><h1>Request a product</h1><p>Send us a photo, a shopping link, or both.</p></div></div>
    <form className="form-card" onSubmit={submit}><div className="form-section"><h3>Product details</h3><div className="field-grid"><div className="field wide"><label>Product name *</label><input required value={form.product_name} onChange={e=>change("product_name",e.target.value)} placeholder="What are you looking for?"/></div><div className="field"><label>Category *</label><select value={form.category} onChange={e=>change("category",e.target.value)}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></div><div className="field"><label>Quantity *</label><input type="number" min="1" required value={form.quantity} onChange={e=>change("quantity",e.target.value)}/></div><div className="field"><label>Order type *</label><select value={form.order_type} onChange={e=>change("order_type",e.target.value)}><option>Individual</option><option>Collective</option></select></div><div className="field"><label>Product link (optional)</label><input type="url" value={form.product_url} onChange={e=>change("product_url",e.target.value)} placeholder="https://..."/></div></div>
      <div className="field"><label>Product description / specifications</label><textarea rows="4" value={form.description} onChange={e=>change("description",e.target.value)} placeholder="Brand, size, color, model, preferred supplier, or other details…"/></div>
      <div className="field"><label>Product photo</label><label className="upload-box"><ImagePlus size={24}/><b>{photo?photo.name:"Choose a product photo"}</b><span>JPG, PNG or WEBP · You can also send the photo after submitting</span><input type="file" accept="image/*" onChange={e=>setPhoto(e.target.files?.[0]||null)}/></label></div>
      {localError&&<div className="alert danger">{localError}</div>}<div className="form-footer"><span className="muted tiny">Submitting a request does not mean your order is confirmed.</span><button className="primary-btn" disabled={busy}>{busy?"Submitting…":"Submit product request"}</button></div>
    </div></form></>;
}
function Orders({orders,uploadPayment,uploadProductPhoto,busy,refresh}) {
  return <><div className="page-heading"><div><span className="eyebrow">ORDER CENTER</span><h1>My orders</h1><p>Review quotations, upload receipts, and follow progress.</p></div></div>
    {!orders.length?<Empty title="No orders found" desc="Your submitted requests will appear here."/>:<div className="order-list">{orders.map(o=><div className="order-card" key={o.id}><div className="order-top"><div><span className="order-number">ORDER {String(o.id).slice(0,8).toUpperCase()}</span><h3>{o.product_name}</h3><span className="muted tiny">{o.category} · Qty {o.quantity} · {o.order_type}</span></div><Status status={o.status}/></div>{o.description&&<p className="order-desc">{o.description}</p>}{o.product_url&&<a href={o.product_url} target="_blank" rel="noreferrer">Open product link ↗</a>}
      {o.quoted_total!=null&&<div className="quote-line"><span>Quotation total</span><b>{money(o.quoted_total)}</b></div>}
      <div className="order-actions"><label className="mini-upload"><Camera size={15}/> Add product photo<input type="file" accept="image/*" onChange={e=>uploadProductPhoto(o.id,e.target.files?.[0])}/></label><label className="mini-upload"><Wallet size={15}/> Upload payment receipt<input type="file" accept="image/*,.pdf" onChange={e=>uploadPayment(o.id,e.target.files?.[0])}/></label></div>
      <div className="order-foot"><span>Submitted {new Date(o.created_at).toLocaleDateString()}</span>{o.payments?.length>0&&<span className="muted">Payment: {o.payments[0].status}</span>}</div>
    </div>)}</div>}</>;
}
function OrdersTable({orders}) {return <div className="table-wrap"><table><thead><tr><th>Product</th><th>Type</th><th>Date</th><th>Status</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td><b>{o.product_name}</b><small>{o.category}</small></td><td>{o.order_type}</td><td>{new Date(o.created_at).toLocaleDateString()}</td><td><Status status={o.status}/></td></tr>)}</tbody></table></div>}
function Status({status}) {return <span className={`status status-${String(status||"").toLowerCase().replaceAll(" ","-")}`}>{status}</span>}
function Empty({title,desc}) {return <div className="empty"><Package size={28}/><b>{title}</b><p>{desc}</p></div>}
function Admin({orders,profile,refresh}) {
  const [selected,setSelected]=useState("all");
  const [working,setWorking]=useState("");
  const [quote,setQuote]=useState({});
  const [err,setErr]=useState("");
  const [msg,setMsg]=useState("");
  const allowed = ["owner","admin","order_manager","finance","procurement","shipping"].includes(profile?.role);
  async function updateOrder(id,patch) {
    setWorking(id);setErr("");setMsg("");
    const {error}=await supabase.from("orders").update(patch).eq("id",id);
    if(error)setErr(error.message);else {setMsg("Order updated.");await refresh();}
    setWorking(""); 
  }
  const visible=orders.filter(o=>selected==="all" || o.status===selected);
  if(!allowed)return <div className="alert danger">You do not have permission to manage orders.</div>;
  return <><div className="page-heading"><div><span className="eyebrow">PRIVATE CONTROL CENTER</span><h1>Administration</h1><p>Review customer requests and manage order progress.</p></div><span className="role-chip">{profile.role.replaceAll("_"," ")}</span></div>
    {err&&<div className="alert danger">{err}</div>}{msg&&<div className="alert success">{msg}</div>}
    <div className="stat-grid"><Stat icon={<ClipboardList/>} label="All orders" value={orders.length}/><Stat icon={<Clock/>} label="Awaiting review" value={orders.filter(o=>o.status==="Submitted"||o.status==="Payment review").length}/><Stat icon={<CheckCircle/>} label="Delivered" value={orders.filter(o=>o.status==="Delivered").length}/></div>
    <div className="admin-toolbar"><div><h2>Order management</h2><p className="muted">Set a quotation and update order status.</p></div><select value={selected} onChange={e=>setSelected(e.target.value)}><option value="all">All statuses</option>{STATUS.map(s=><option key={s}>{s}</option>)}</select></div>
    <div className="admin-orders">{visible.map(o=><div className="admin-order" key={o.id}><div className="admin-order-head"><div><span className="order-number">#{String(o.id).slice(0,8)}</span><h3>{o.product_name}</h3><small>{o.category} · Qty {o.quantity} · {o.order_type}</small></div><Status status={o.status}/></div>
      <div className="admin-meta"><span>Customer: {o.customer_id.slice(0,8)}…</span>{o.product_url&&<a href={o.product_url} target="_blank" rel="noreferrer">Product link ↗</a>}</div>
      <div className="admin-controls"><div className="field"><label>Quotation total (ETB)</label><input type="number" min="0" step="0.01" value={quote[o.id]??o.quoted_total??""} onChange={e=>setQuote(s=>({...s,[o.id]:e.target.value}))} placeholder="Enter total price"/></div><button className="outline-btn" disabled={working===o.id||quote[o.id]==null&&o.quoted_total==null} onClick={()=>updateOrder(o.id,{quoted_total:Number(quote[o.id]??o.quoted_total),status:"Quotation ready"})}>Save quotation</button><div className="field"><label>Update status</label><select defaultValue={o.status} onChange={e=>updateOrder(o.id,{status:e.target.value})}>{STATUS.map(s=><option key={s}>{s}</option>)}</select></div></div>
      {o.payments?.map(pay=><div className="payment-row" key={pay.id}><span>Payment receipt · {pay.status}</span><button className="text-btn" onClick={async()=>{const {data}=await supabase.storage.from("payment-receipts").createSignedUrl(pay.receipt_path,120);if(data?.signedUrl)window.open(data.signedUrl,"_blank");}}>View receipt</button><button className="small-green" onClick={async()=>{await supabase.from("payments").update({status:"Approved"}).eq("id",pay.id);await updateOrder(o.id,{status:"Approved"});}}>Approve payment</button><button className="small-red" onClick={async()=>{await supabase.from("payments").update({status:"Rejected"}).eq("id",pay.id);await refresh();}}>Reject</button></div>)}
    </div>)}</div>
  </>;
}
export default App;