import React, {useState, useEffect} from 'react';
import {getSupabaseClient} from './lib/supabase';
import Admin from './Admin';
import TrackOrder from './TrackOrder';
import {ArrowRight, Menu as MenuIcon, X, Phone, Mail, MapPin, Clock, MessageCircle, Instagram, Facebook, LockKeyhole} from 'lucide-react';
const dishes=[
{name:'Beef Wellington',type:'BRITISH CLASSIC',price:'₦38,000',desc:'Tender beef fillet, mushroom duxelles and golden puff pastry, served with a red-wine jus.',image:'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=1000&q=85'},
{name:'Lobster Thermidor',type:'FROM THE SEA',price:'₦42,000',desc:'Lobster in a delicate mustard, cream and white-wine sauce, finished with a golden gratin.',image:'https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=1000&q=85'},
{name:'Black Truffle Risotto',type:'CHEF’S SIGNATURE',price:'₦29,000',desc:'Carnaroli rice, aged Parmigiano Reggiano, butter and freshly shaved black truffle.',image:'https://images.unsplash.com/photo-1476124369491-e7addf5db371?auto=format&fit=crop&w=1000&q=85'},
{name:'Duck à l’Orange',type:'FRENCH CLASSIC',price:'₦34,000',desc:'Roasted duck with crisp skin, orange gastrique and seasonal vegetables.',image:'https://images.unsplash.com/photo-1518492104633-130d0cc84637?auto=format&fit=crop&w=1000&q=85'},
{name:'Wagyu Ribeye Steak',type:'THE ROYALE CUT',price:'₦55,000',desc:'Beautifully marbled ribeye, expertly seared and rested, with roasted garlic butter.',image:'https://images.unsplash.com/photo-1600891964599-f61ba0e24092?auto=format&fit=crop&w=1000&q=85'}
];
const nav=[['Home','/'],['Our Story','/story'],['Menu','/menu'],['Gallery','/gallery'],['Home Delivery','/delivery'],['Reservations','/reservations'],['Contact','/contact']];
function Header(){const [open,setOpen]=useState(false);return <header className="header"><a className="brand" href="/"><span className="brand-mark">MR</span><span>MAISON <b>ROYALE</b><small>AN EXPERIENCE BEYOND DINING</small></span></a><div className="nav-dropdown"><button className="dropdown-trigger" type="button" aria-expanded={open} aria-controls="site-navigation" onClick={()=>setOpen(v=>!v)}><span>EXPLORE</span>{open?<X size={17}/>:<MenuIcon size={18}/>}</button>{open&&<nav className="dropdown-panel" id="site-navigation">{nav.map(([n,u])=><a href={u} key={u} onClick={()=>setOpen(false)}>{n}<ArrowRight size={14}/></a>)}<a className="dropdown-reserve" href="/reservations" onClick={()=>setOpen(false)}>Reserve a Table</a></nav>}</div></header>}
function Footer(){return <><footer className="footer"><div className="footer-top"><a className="brand footer-brand" href="/"><span className="brand-mark">MR</span><span>MAISON <b>ROYALE</b><small>AN EXPERIENCE BEYOND DINING</small></span></a><p>Good food. Beautiful moments.<br/>A table set for you.</p><div className="socials"><a href="/gallery" aria-label="Instagram gallery" title="Instagram"><Instagram/></a><a href="https://www.facebook.com/profile.php?id=100057232959863" target="_blank" rel="noopener noreferrer" aria-label="Follow Maison Royale on Facebook" title="Follow us on Facebook"><Facebook/><span>Follow us on Facebook</span></a><a href="/admin" aria-label="Staff and admin login" title="Staff and admin login" style={{display:"inline-flex",alignItems:"center",gap:"7px",fontSize:"12px",letterSpacing:"0.04em",textDecoration:"none",opacity:0.85}}><LockKeyhole size={16}/><span>Staff / Admin</span></a></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} Maison Royale. Website concept.</span><span>Crafted with care.</span></div></footer><a className="whatsapp-float" href="https://wa.me/2349155043651?text=Hello%20Maison%20Royale%2C%20I%27d%20like%20to%20make%20an%20enquiry." target="_blank" rel="noreferrer"><MessageCircle size={22}/><span>Chat on WhatsApp</span></a></>}
function Page({eyebrow,title,copy,children}){return <><Header/><main className="inner-page"><section className="page-hero"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{copy}</p></section>{children}</main><Footer/></>}
const additionalDishes=[["Truffle Parmesan Fries","SIDES","₦9,500","Crisp fries with parmesan and truffle oil."],["Crispy Calamari","STARTERS","₦16,000","Lightly fried calamari with lemon aioli."],["Prawn Cocktail","STARTERS","₦18,500","Chilled prawns with classic cocktail sauce."],["Bruschetta Classica","STARTERS","₦11,000","Toasted bread, tomato, basil and olive oil."],["Chicken Satay","STARTERS","₦15,500","Grilled chicken skewers with peanut sauce."],["French Onion Soup","SOUPS","₦13,000","Slow-cooked onions, rich broth and cheese crouton."],["Cream of Mushroom Soup","SOUPS","₦12,500","Silky mushroom soup finished with cream."],["Caesar Salad","SALADS","₦15,000","Romaine, parmesan, croutons and classic dressing."],["Greek Village Salad","SALADS","₦14,000","Tomato, cucumber, olives and feta."],["Grilled Chicken Breast","MAINS","₦26,000","Herb-marinated chicken with seasonal vegetables."],["Lamb Shank","MAINS","₦39,000","Slow-braised lamb with mashed potatoes."],["BBQ Pork Ribs","MAINS","₦32,000","Tender ribs with smoky barbecue glaze."],["Herb-Crusted Salmon","SEAFOOD","₦36,000","Roasted salmon with lemon butter and greens."],["Garlic Butter Prawns","SEAFOOD","₦31,000","Sautéed prawns, garlic and parsley."],["Pan-Seared Sea Bass","SEAFOOD","₦34,000","Sea bass with citrus beurre blanc."],["Seafood Linguine","PASTA","₦29,000","Linguine with prawns, calamari and tomato."],["Penne Alfredo","PASTA","₦22,000","Penne in a creamy parmesan sauce."],["Spaghetti Bolognese","PASTA","₦23,000","Spaghetti with slow-simmered beef ragù."],["Pesto Tagliatelle","PASTA","₦24,000","Fresh herbs, basil pesto and parmesan."],["Wild Mushroom Pasta","PASTA","₦25,000","Mushrooms and herbs in a light cream sauce."],["Chicken Cordon Bleu","MAINS","₦30,000","Chicken breast with cheese and herbs, crumbed and baked."],["Beef Medallions","MAINS","₦37,000","Tender beef medallions with peppercorn sauce."],["Vegetable Ratatouille","VEGETARIAN","₦19,000","A Provençal vegetable medley."],["Margherita Pizza","PIZZA","₦20,000","Tomato, mozzarella and fresh basil."],["Four Cheese Pizza","PIZZA","₦25,000","Four cheeses on a crisp pizza base."],["Classic Tiramisu","DESSERTS","₦12,000","Coffee-soaked layers with mascarpone cream."],["Crème Brûlée","DESSERTS","₦11,500","Vanilla custard with a crisp caramel top."],["Chocolate Fondant","DESSERTS","₦13,500","Warm chocolate cake with a soft centre."],["New York Cheesecake","DESSERTS","₦12,500","Baked cheesecake with berry compote."],["Seasonal Fruit Platter","DESSERTS","₦10,000","A refreshing selection of seasonal fruit."]];
const additionalDishImages=['https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1558030006-450675393462?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1558030006-450675393462?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1563379091339-03246963d96c?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1556761223-4c4282c73f77?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1476124369491-e7addf5db371?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1600891964599-f61ba0e24092?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1558030006-450675393462?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1565299507177-b0ac66763828?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=80'];
const nigerianDishes=[
["Jollof Rice & Grilled Chicken","NIGERIAN FAVOURITES","₦8,500","Smoky Nigerian jollof rice served with seasoned grilled chicken."],
["Fried Rice & Fresh Salad","NIGERIAN FAVOURITES","₦9,000","Colourful Nigerian fried rice served with a generous portion of fresh vegetable salad."],
["Goat Meat Pepper Soup","PEPPER SOUP","₦8,000","A warming, aromatic broth with tender goat meat and traditional spices."],
["Chicken Pepper Soup","PEPPER SOUP","₦6,500","Light, spicy broth with tender chicken and fragrant local herbs."],
["Ofada Rice & Ayamase Sauce","NIGERIAN FAVOURITES","₦11,500","Local Ofada rice with rich green pepper sauce and assorted meats."],
["Egusi Soup & Pounded Yam","NIGERIAN FAVOURITES","₦10,500","Melon-seed soup with leafy greens, served with smooth pounded yam."],
["Efo Riro & Eba","NIGERIAN FAVOURITES","₦9,500","Rich spinach stew with assorted meat, served with fresh eba."],
["Yam Porridge","NIGERIAN FAVOURITES","₦7,500","Soft yam cooked in a savoury palm-oil sauce with vegetables and fish."],
["Beans & Fried Plantain","NIGERIAN FAVOURITES","₦7,000","Well-seasoned beans served with ripe fried plantain."],
["White Rice, Stew & Beef","NIGERIAN FAVOURITES","₦8,000","Fluffy white rice served with rich tomato vegetable stew and tender beef."],
["Maison Garden Salad","SALADS & LIGHT MEALS","₦7,500","A colourful fresh salad of crisp cabbage, carrots, avocado, tomatoes and onions."]
];
const nigerianDishImages=[
"https://commons.wikimedia.org/wiki/Special:FilePath/A_Nigeria_Jollof_Rice_with_chicken.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/Nigerian_Fried_Rice.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/Chevon_pepper_soup.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/Chicken_pepper_soup.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/Ofada_Rice.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/Plates_of_Egusi_Soup_with_vegetables_and_wrapped_Pounded_Yam.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/Eba_and_Efo_riro_%28Vegetable_Soup%29_with_Fish.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/Asaro_Yam_porridge.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/Beans_porridge_and_fried_plantain.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/White_Nigeria_rice_with_vegetable_stew.jpg?width=1000",
"https://commons.wikimedia.org/wiki/Special:FilePath/Garden_salad.jpg?width=1000"
];
const menuImageByName = Object.fromEntries([
  ...additionalDishes.map(([name], index) => [name, additionalDishImages[index]]),
  ...nigerianDishes.map(([name], index) => [name, nigerianDishImages[index]])
].filter(([, image]) => Boolean(image)));
const MENU_IMAGE_FALLBACK = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1000&q=80';
const signatureImages = {
  'Beef Wellington':'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=1000&q=85',
  'Lobster Thermidor':'https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=1000&q=85',
  'Black Truffle Risotto':'https://images.unsplash.com/photo-1476124369491-e7addf5db371?auto=format&fit=crop&w=1000&q=85',
  'Duck à l’Orange':'https://images.unsplash.com/photo-1518492104633-130d0cc84637?auto=format&fit=crop&w=1000&q=85',
  'Wagyu Ribeye Steak':'https://images.unsplash.com/photo-1600891964599-f61ba0e24092?auto=format&fit=crop&w=1000&q=85'
};
function formatMenuPrice(priceMinor){
  return new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(Number(priceMinor||0)/100);
}
function Menu(){
  const [categories,setCategories]=useState([]);
  const [items,setItems]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    (async()=>{
      try{
        const supabase=getSupabaseClient();
        const [{data:categoryRows,error:categoryError},{data:itemRows,error:itemError}]=await Promise.all([
          supabase.from('menu_categories').select('id,name,sort_order').eq('is_active',true).order('sort_order'),
          supabase.from('menu_items').select('id,category_id,name,description,image_url,price_minor,sort_order').eq('is_available',true).order('sort_order').order('name')
        ]);
        if(categoryError) throw categoryError;
        if(itemError) throw itemError;
        if(active){setCategories(categoryRows||[]);setItems(itemRows||[]);}
      }catch(err){if(active)setError(err?.message||'The menu could not be loaded. Please try again later.');}
      finally{if(active)setLoading(false);}
    })();
    return ()=>{active=false;};
  },[]);
  return <Page eyebrow="THE MAISON ROYALE MENU" title={<>A world of flavour,<br/><em>served with distinction.</em></>} copy="Explore our menu of signature selections, international favourites and Nigerian classics.">
    <section className="section full-menu">
      {loading&&<p className="menu-note">Loading the Maison Royale menu…</p>}
      {error&&<p className="menu-note" role="alert">We couldn't load the menu at the moment. {error}</p>}
      {!loading&&!error&&items.length===0&&<p className="menu-note">Our menu is being updated. Please check back shortly.</p>}
      {!loading&&!error&&categories.map(category=>{
        const categoryItems=items.filter(item=>item.category_id===category.id);
        if(!categoryItems.length)return null;
        return <div className="additional-menu" key={category.id}>
          <p className="menu-category-title">{category.name==='Signature Dishes'?'THE SIGNATURE COLLECTION':category.name}</p>
          <div className={category.name==='Signature Dishes'?'dish-grid':'additional-dish-grid'}>
            {categoryItems.map((item,index)=><article className={category.name==='Signature Dishes'?'dish':'additional-dish'} key={item.id}>
              <div className={category.name==='Signature Dishes'?'dish-image':'additional-dish-image'}>
                <img src={item.image_url||signatureImages[item.name]||menuImageByName[item.name]||MENU_IMAGE_FALLBACK} alt={item.name} loading="lazy"/>
                {category.name==='Signature Dishes'&&<span>{String(index+1).padStart(2,'0')}</span>}
              </div>
              <div className={category.name==='Signature Dishes'?'dish-meta':'additional-dish-top'}>
                <span>{category.name}</span><b>{formatMenuPrice(item.price_minor)}</b>
              </div>
              <h3>{item.name}</h3><p>{item.description||''}</p><a className="button gold menu-order-button" href={`/delivery?item=${encodeURIComponent(item.id)}`}>Order Now <ArrowRight size={14}/></a>
            </article>)}
          </div>
        </div>;
      })}
      <p className="menu-note">Menu and prices are managed by Maison Royale and may be updated by the restaurant.</p>
      <a className="button gold" href="/delivery">Order for Home Delivery <ArrowRight size={16}/></a>
    </section>
  </Page>;
}
function Story(){return <Page eyebrow="OUR STORY" title={<>Hospitality is an art.<br/><em>Every detail matters.</em></>} copy="A destination imagined for memorable dining, thoughtful cooking and gracious hospitality."><section className="section story-page-grid"><img src="https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1200&q=85" alt="Elegant restaurant dining room"/><div><p className="eyebrow dark">THE MAISON PHILOSOPHY</p><h2>Made for moments<br/><em>worth remembering.</em></h2><p>Exceptional dining is more than what arrives at the table. It is the welcome, the atmosphere, the care behind every plate and the people gathered around it.</p><p>Our concept brings together continental inspiration, carefully considered ingredients and warm service to create occasions that feel special without ever feeling hurried.</p></div></section></Page>}
function Gallery(){const photos=[['An intimate dining setting','https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1000&q=85'],['The art of the table','https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1000&q=85'],['A taste of elegance','https://images.unsplash.com/photo-1600891964599-f61ba0e24092?auto=format&fit=crop&w=1000&q=85']];return <Page eyebrow="THE GALLERY" title={<>A feast for<br/><em>the senses.</em></>} copy="A glimpse into the atmosphere, craft and details of Maison Royale."><section className="section gallery-grid">{photos.map(([label,url])=><figure key={label}><img src={url} alt={label} onError={e=>{e.currentTarget.onerror=null;e.currentTarget.src='https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1000&q=85';}}/><figcaption>{label}</figcaption></figure>)}</section></Page>}
function Reservations(){async function submitReservation(e){
  e.preventDefault();
  const form=e.currentTarget;
  const data=new FormData(form);
  const v=k=>String(data.get(k)||'').trim();
  const channel=e.nativeEvent?.submitter?.value||'whatsapp';
  if(channel==='email'&&!v('email')){form.querySelector('[name="email"]').setCustomValidity('Please enter an email address to send this request by email.');form.querySelector('[name="email"]').reportValidity();form.querySelector('[name="email"]').setCustomValidity('');return;}
  const payload={name:v('name'),phone:v('phone'),email:v('email'),date:v('date'),time:v('time'),guests:Number(v('guests')),occasion:v('occasion'),requests:v('requests')};
  try{
    const response=await fetch('/api/reservations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Unable to save your reservation request.');
    const lines=['Hello Maison Royale, I have submitted a reservation request.','Reference: '+result.reservationNumber,'Name: '+v('name'),'Date: '+v('date'),'Time: '+v('time'),'Guests: '+v('guests'),'Please confirm availability.'];
    const message=lines.join('\n');
    alert('Reservation request #'+result.reservationNumber+' has been saved. It is pending until the restaurant confirms it.');
    if(channel==='email')window.location.href='mailto:percorinex@gmail.com?subject='+encodeURIComponent('Reservation request #'+result.reservationNumber)+'&body='+encodeURIComponent(message);
    else if(channel==='sms')window.location.href='sms:09155043651?body='+encodeURIComponent(message);
    else window.location.href='https://wa.me/2349155043651?text='+encodeURIComponent(message);
  }catch(error){alert(error.message||'We could not save your request. Please try again.');}
}return <Page eyebrow="RESERVATIONS" title={<>Your table<br/><em>awaits.</em></>} copy="Share your details and preferred dining arrangements. Choose how you would like to send your reservation request to our team."><section className="section reservation-page"><div><p className="eyebrow dark">PLAN YOUR VISIT</p><h2>Make room for<br/><em>something special.</em></h2><p>Complete the form with your contact details and preferred reservation information. Our team will check availability and respond to you.</p><div className="reservation-details"><h3>Reservation enquiries</h3><p><b>Phone</b><br/>09155043651</p><p><b>Email</b><br/>percorinex@gmail.com</p><p><b>Opening hours</b><br/>To be confirmed</p><p><b>Location</b><br/>To be confirmed</p></div></div><form className="reservation-form" onSubmit={submitReservation}><h3>Request a reservation</h3><p>Fields marked * are required.</p><div className="form-grid"><label className="wide">Full name *<input name="name" required autoComplete="name" placeholder="Your full name"/></label><label>Phone number *<input name="phone" type="tel" required autoComplete="tel" placeholder="e.g. 08012345678"/></label><label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com"/></label><label>Preferred date *<input name="date" type="date" required/></label><label>Preferred time *<select name="time" required defaultValue=""><option value="" disabled>Select a time</option><option>12:00 noon</option><option>1:00 pm</option><option>2:00 pm</option><option>3:00 pm</option><option>4:00 pm</option><option>5:00 pm</option><option>6:00 pm</option><option>7:00 pm</option><option>8:00 pm</option><option>9:00 pm</option></select></label><label>Number of guests *<select name="guests" required defaultValue=""><option value="" disabled>Select guests</option>{Array.from({length:50},(_,i)=><option key={i+1} value={i+1}>{i+1} {i===0?'guest':'guests'}</option>)}</select></label><label>Occasion (optional)<select name="occasion" defaultValue=""><option value="">Select an occasion</option><option>Casual dining</option><option>Birthday</option><option>Anniversary</option><option>Business meeting</option><option>Family gathering</option><option>Other celebration</option></select></label><label className="wide">Special requests (optional)<textarea name="requests" rows="3" placeholder="Dietary requirements, seating preference or other requests"/></label></div><p className="reservation-send-label">SEND YOUR REQUEST USING</p><div className="reservation-actions"><button className="button whatsapp-submit" type="submit" value="whatsapp">WhatsApp <MessageCircle size={16}/></button><button className="button gold" type="submit" value="sms">SMS <Phone size={16}/></button><button className="button outline" type="submit" value="email">Email <Mail size={16}/></button></div><small className="form-hint">This opens your chosen app with the reservation details pre-filled. Nothing is sent automatically. Your table is not confirmed until Maison Royale replies and confirms availability.</small></form></section></Page>}
function Delivery(){
  const [categories,setCategories]=useState([]);
  const [menuItems,setMenuItems]=useState([]);
  const [menuLoading,setMenuLoading]=useState(true);
  const [menuError,setMenuError]=useState('');
  const [orderLines,setOrderLines]=useState(()=>[{category:"",item:new URLSearchParams(window.location.search).get('item')||"",qty:1}]);
  useEffect(()=>{
    let active=true;
    (async()=>{
      try{
        const supabase=getSupabaseClient();
        const [{data:categoryRows,error:categoryError},{data:itemRows,error:itemError}]=await Promise.all([
          supabase.from('menu_categories').select('id,name,sort_order').eq('is_active',true).order('sort_order'),
          supabase.from('menu_items').select('id,category_id,name,price_minor').eq('is_available',true).order('name')
        ]);
        if(categoryError) throw categoryError;
        if(itemError) throw itemError;
        if(active){
          const availableCategories=categoryRows||[];
          const availableItems=itemRows||[];
          setCategories(availableCategories);
          setMenuItems(availableItems);
          const requestedItemId=new URLSearchParams(window.location.search).get('item');
          if(requestedItemId){
            const selectedItem=availableItems.find(item=>item.id===requestedItemId);
            if(selectedItem){
              setOrderLines(current=>current.map((line,index)=>index===0?{...line,category:selectedItem.category_id,item:selectedItem.id}:line));
            }
          }
        }
      }catch(err){if(active)setMenuError(err?.message||'Unable to load the menu.');}
      finally{if(active)setMenuLoading(false);}
    })();
    return ()=>{active=false;};
  },[]);
  function updateOrderLine(index,field,value){
    setOrderLines(current=>current.map((line,i)=>i===index?{...line,[field]:value,...(field==="category"?{item:""}:{})}:line));
  }
  function submitOrder(e){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const v=k=>String(form.get(k)||'').trim();
    const items=orderLines.map(line=>({id:String(line.item||''),quantity:Number(line.qty)}));
    if(items.some(item=>!item.id||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>50)){
      alert('Please choose a valid dish and quantity for every meal row.');return;
    }
    const payload={name:v('name'),phone:v('phone'),email:v('email'),address:v('address'),area:v('area'),landmark:v('landmark'),date:v('date'),time:v('time'),payment:v('payment'),instructions:v('instructions'),items};
    fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      .then(async response=>{const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to save your order request.');return result;})
      .then(result=>{
        alert('Your order has been sent to Maison Royale. Order reference: #'+result.orderNumber+'. The restaurant will review it and confirm availability, delivery fee and payment arrangements.');
        window.location.href=result.trackingUrl;
      })
      .catch(error=>alert(error.message||'We could not save your order request. Please try again or contact the restaurant on WhatsApp.'));
  }
  return <Page eyebrow="MAISON ROYALE · HOME DELIVERY" title={<>Fine dining,<br/><em>delivered to you.</em></>} copy="Tell us what you would like, where to deliver it and how to reach you. Our team will review your request and confirm the order details.">
    <section className="section delivery-layout">
      <div className="delivery-intro"><p className="eyebrow dark">AT YOUR DOORSTEP</p><h2>Make yourself<br/><em>comfortable.</em></h2><p>Complete the form with your contact details, delivery address and chosen dishes. Select a category, choose each meal and set its quantity.</p><div className="delivery-contact"><b>Need help with your order?</b><a href="https://wa.me/2349155043651">Chat with Maison Royale on WhatsApp</a><span>09155043651</span></div></div>
      <form className="delivery-form" onSubmit={submitOrder}>
        <h2>Place your order</h2><p className="delivery-form-intro">Fields marked * are required.</p>
        {menuLoading&&<p className="menu-note">Loading available meals…</p>}
        {menuError&&<p className="menu-note" role="alert">The menu could not be loaded: {menuError}</p>}
        {!menuLoading&&!menuError&&menuItems.length===0&&<p className="menu-note">There are currently no available meals to order.</p>}
        <div className="form-grid">
          <label>Full name *<input name="name" required autoComplete="name" placeholder="Your full name"/></label>
          <label>Phone number *<input name="phone" type="tel" required autoComplete="tel" placeholder="e.g. 08012345678"/></label>
          <label className="wide">Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com"/></label>
          <label className="wide">Delivery address *<textarea name="address" required rows="2" placeholder="House number, street and building"/></label>
          <label>Area / City *<input name="area" required placeholder="e.g. Ikeja, Lagos"/></label>
          <label>Nearby landmark<input name="landmark" placeholder="A nearby landmark"/></label>
        </div>
        <div className="order-builder">
          <div className="order-builder-heading"><div><p className="order-kicker">YOUR SELECTION</p><h3>Choose your meals</h3></div><span>{orderLines.length} {orderLines.length===1?'item':'items'}</span></div>
          {orderLines.map((line,index)=><div className="order-line" key={index}>
            <div className="order-line-title"><b>Meal {index+1}</b>{orderLines.length>1&&<button type="button" className="remove-meal" onClick={()=>setOrderLines(current=>current.filter((_,i)=>i!==index))}>Remove</button>}</div>
            <label>Food category *<select required value={line.category} disabled={menuLoading||!!menuError} onChange={e=>updateOrderLine(index,"category",e.target.value)}><option value="">Choose a category</option>{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label>Food selection *<select required value={line.item} disabled={!line.category||menuLoading||!!menuError} onChange={e=>updateOrderLine(index,"item",e.target.value)}><option value="">{line.category?"Choose a dish":"Choose a category first"}</option>{menuItems.filter(item=>item.category_id===line.category).map(item=><option key={item.id} value={item.id}>{item.name} — {formatMenuPrice(item.price_minor)}</option>)}</select></label>
            <label className="quantity-label">Quantity *<input type="number" min="1" max="50" step="1" required value={line.qty} onChange={e=>updateOrderLine(index,"qty",e.target.value)}/></label>
          </div>)}
          <button className="add-meal" type="button" onClick={()=>setOrderLines(current=>[...current,{category:"",item:"",qty:1}])}>+ Add another meal</button>
        </div>
        <div className="form-grid">
          <label>Preferred delivery date<input name="date" type="date"/></label>
          <label>Preferred time<select name="time"><option value="">Flexible</option><option>12:00–14:00</option><option>14:00–16:00</option><option>16:00–18:00</option><option>18:00–20:00</option><option>20:00–22:00</option></select></label>
          <label className="wide">Payment preference *<select name="payment" required><option value="">Choose a preference</option><option>Bank transfer (details after confirmation)</option><option>Pay on delivery (subject to confirmation)</option><option>Card / POS (subject to availability)</option></select></label>
          <label className="wide">Special instructions<textarea name="instructions" rows="3" placeholder="Allergies, directions, gate instructions or other requests"/></label>
        </div>
        <button className="button gold submit" type="submit" disabled={menuLoading||!!menuError||menuItems.length===0}>Send order to Maison Royale <ArrowRight size={16}/></button>
        <small className="form-hint">Your order and itemised subtotal are saved securely. The restaurant must confirm availability, delivery fee and final total; no payment is collected here.</small>
      </form>
    </section>
  </Page>;
}
function Contact(){return <Page eyebrow="GET IN TOUCH" title={<>We would love<br/><em>to welcome you.</em></>} copy="For enquiries, celebrations and reservation requests, our team is just a message away."><section className="section contact-page"><a href="tel:09155043651"><Phone/><span><b>Call us</b><br/>09155043651</span></a><a href="mailto:percorinex@gmail.com"><Mail/><span><b>Email</b><br/>percorinex@gmail.com</span></a><a href="https://wa.me/2349155043651"><MessageCircle/><span><b>WhatsApp</b><br/>Start a conversation</span></a><a className="messenger-button" href="https://www.facebook.com/messages/t/100057232959863" target="_blank" rel="noopener noreferrer"><Facebook/><span><b>Message us on Facebook</b><br/>Open Messenger</span></a><div><MapPin/><span><b>Visit us</b><br/>Location to be confirmed</span></div></section></Page>}
function Home(){return <><Header/><main><section className="hero" id="home"><div className="hero-shade"/><div className="hero-content"><p className="eyebrow"><span/>THE ART OF FINE DINING<span/></p><h1>Where every<br/><em>moment</em> is savoured.</h1><p className="hero-copy">A thoughtful celebration of exceptional flavours, warm hospitality and the pleasure of being together.</p><div className="hero-actions"><a className="button gold" href="/menu">Explore the Menu <ArrowRight size={16}/></a><a className="text-link" href="/story">Discover Maison Royale</a></div></div><div className="hero-note"><span>01 / 03</span><span className="note-line"/><span>AN INVITATION TO INDULGE</span></div></section><section className="intro section"><div className="intro-image"><img src="https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1100&q=85" alt="Elegant fine dining table setting"/></div><div className="intro-copy"><p className="eyebrow dark">A PLACE TO BELONG</p><h2>More than a meal.<br/><em>A lasting memory.</em></h2><p>At Maison Royale, dining is an art shaped by detail. From thoughtfully selected ingredients to gracious service, every element comes together to create an occasion worth remembering.</p><a className="under-link" href="/story">Discover our story <ArrowRight size={16}/></a></div></section><section className="menu-section section"><div className="section-heading"><div><p className="eyebrow">A TASTE OF ROYALE</p><h2>Our <em>signature</em> selections</h2></div><p>Seasonal inspiration. Distinctive flavours.<br/>Beautifully brought together.</p></div><div className="dish-grid">{dishes.map((d,i)=><article className="dish" key={d.name}><div className="dish-image"><img src={d.image} alt={d.name}/><span>0{i+1}</span></div><div className="dish-meta"><span>{d.type}</span><b>{d.price}</b></div><h3>{d.name}</h3><p>{d.desc}</p></article>)}</div><a className="button outline" href="/menu">View Full Menu <ArrowRight size={16}/></a></section><section className="experience"><div className="experience-content"><p className="eyebrow">THE MAISON DIFFERENCE</p><h2>Every detail.<br/><em>Considered.</em></h2><p>From the first welcome to the final course, we believe the finest experiences are made of thoughtful details, genuine warmth and a sense of occasion.</p></div></section><section className="reserve section"><div className="reserve-copy"><p className="eyebrow dark">YOUR TABLE AWAITS</p><h2>Make it a<br/><em>special occasion.</em></h2><p>For reservation enquiries, contact our team.</p><div className="contact-list"><a href="tel:09155043651"><Phone size={17}/>09155043651</a><a href="mailto:percorinex@gmail.com"><Mail size={17}/>percorinex@gmail.com</a><span><Clock size={17}/>Opening hours to be confirmed</span><span><MapPin size={17}/>Location to be confirmed</span></div><a className="button gold" href="/reservations">Reservations <ArrowRight size={16}/></a></div></section></main><Footer/></>}

function ConnectionTest(){
  const [status,setStatus]=useState('checking');
  const [detail,setDetail]=useState('Connecting securely to the Maison Royale database…');
  useEffect(()=>{
    let active=true;
    (async()=>{
      try{
        const supabase=getSupabaseClient();
        const {error}=await supabase.from('restaurants').select('id').limit(1);
        if(error) throw error;
        if(active){
          setStatus('connected');
          setDetail('The website reached Supabase and the restaurants table responded. Database row visibility is controlled by security policies.');
        }
      }catch(error){
        if(active){
          setStatus('error');
          setDetail(error?.message||'The connection could not be verified.');
        }
      }
    })();
    return ()=>{active=false;};
  },[]);
  const success=status==='connected';
  return <main style={{minHeight:'100vh',background:'#f5f1e8',color:'#211f1b',display:'grid',placeItems:'center',padding:'28px',fontFamily:'inherit'}}>
    <section style={{width:'100%',maxWidth:'620px',background:'#fff',padding:'32px',border:'1px solid #ded6c7',borderRadius:'8px',boxSizing:'border-box'}}>
      <p style={{letterSpacing:'3px',fontSize:'11px',color:'#927747'}}>MAISON ROYALE · SYSTEM CHECK</p>
      <h1 style={{fontFamily:'Georgia,serif',fontWeight:400,fontSize:'clamp(30px,6vw,44px)',margin:'12px 0'}}>Database <em>connection</em></h1>
      <h2 style={{fontSize:'18px',marginTop:'28px'}}>{status==='checking'?'Checking connection…':success?'Supabase connection successful':'Connection check failed'}</h2>
      <p style={{lineHeight:1.7}}>{detail}</p>
      <p style={{fontSize:'13px',lineHeight:1.7,color:'#625d54'}}><b>Security note:</b> This test uses only the browser-safe publishable key. It does not expose the service-role key or write customer data.</p>
      <a href="/" style={{display:'inline-block',marginTop:'14px',padding:'13px 18px',background:'#b8955b',color:'#17130d',textDecoration:'none'}}>Return to Maison Royale →</a>
    </section>
  </main>;
}

export default function App(){const path=window.location.pathname.replace(/\/+$/,'')||'/';if(path==='/menu')return <Menu/>;if(path==='/story')return <Story/>;if(path==='/gallery')return <Gallery/>;if(path==='/reservations')return <Reservations/>;if(path==='/contact')return <Contact/>;if(path==='/delivery')return <Delivery/>;if(path==='/connection-test')return <ConnectionTest/>;if(path==='/admin')return <Admin/>;if(path==='/track-order')return <TrackOrder/>;return <Home/>;}
