const STORAGE_KEY = "ojingwaCryptoTrackerTradesV1";
const $ = (id) => document.getElementById(id);
let trades = [];

const money = (n) => new Intl.NumberFormat("en-NG", {style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(n)||0);
const num = (n) => Number(n)||0;
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function loadTrades(){
  try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); trades = Array.isArray(saved) ? saved : []; }
  catch { trades = []; }
}
function saveTrades(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(trades)); }
function totals(){
  let invested=0, current=0, netBuy=0;
  const coinNet={};
  trades.forEach(t=>{
    const sign=t.type==="Buy"?1:-1, gross=num(t.amount), fee=gross*num(t.fee)/100;
    const quantity=(gross-fee)/Math.max(num(t.tradePrice),1e-12);
    if(t.type==="Buy"){invested+=gross+fee;netBuy+=gross+fee;coinNet[t.coin]=(coinNet[t.coin]||0)+gross+fee;}
    else {invested-=gross-fee;netBuy-=gross-fee;coinNet[t.coin]=(coinNet[t.coin]||0)-(gross-fee);}
    current += quantity * num(t.currentPrice) * sign;
  });
  const profit=current-invested;
  return {invested,current,profit,percent:invested?profit/Math.abs(invested)*100:0,coinNet,netBuy};
}
function render(){
  const s=totals();
  $("totalInvested").textContent=money(s.invested);
  $("currentValue").textContent=money(s.current);
  $("profitLoss").textContent=money(s.profit);
  $("profitLoss").style.color=s.profit>=0?"var(--green)":"var(--red)";
  $("profitPercent").textContent=`${s.percent.toFixed(2)}% overall`;
  $("tradeCount").textContent=trades.length;
  $("historyCount").textContent=`${trades.length} record${trades.length===1?"":"s"}`;
  const totalPositive=Object.values(s.coinNet).reduce((a,v)=>a+Math.max(0,v),0);
  const concentrated=Object.values(s.coinNet).some(v=>v>0 && totalPositive>0 && v/totalPositive>=.4);
  $("concentrationWarning").classList.toggle("hidden",!concentrated);
  const q=$("search").value.trim().toLowerCase(), f=$("filter").value;
  const filtered=[...trades].filter(t=>(f==="All"||t.type===f)&&(`${t.coin} ${t.type} ${t.date}`).toLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);
  if(!filtered.length){$("tradeList").innerHTML='<div class="empty-state"><span>◈</span><strong>No matching trades</strong><p>Add a trade or change your search.</p></div>';return;}
  $("tradeList").innerHTML=filtered.map(t=>`<article class="trade-item">
    <div class="coin-badge">${escapeHtml(t.coin)}</div>
    <div class="trade-main"><strong>${escapeHtml(t.type)} ${escapeHtml(t.coin)}</strong><p>${escapeHtml(t.date)} · ${num(t.fee).toFixed(2)}% fee · ${num(t.rate).toLocaleString("en-NG")} NGN/USDT</p></div>
    <div class="trade-value"><strong>${money(t.amount)}</strong><small class="${t.type.toLowerCase()}">${t.type==="Buy"?"Bought":"Sold"}</small></div>
    <button class="delete-btn" data-delete="${escapeHtml(t.id)}" aria-label="Delete trade">×</button>
  </article>`).join("");
}
$("tradeForm").addEventListener("submit",e=>{
  e.preventDefault();
  const trade={id:crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random(),coin:$("coin").value,type:$("type").value,amount:num($("amount").value),rate:num($("rate").value),tradePrice:num($("tradePrice").value),fee:num($("fee").value),currentPrice:num($("currentPrice").value),date:$("date").value,createdAt:Date.now()};
  if(!(trade.amount>0&&trade.rate>0&&trade.tradePrice>0&&trade.fee>=0&&trade.fee<=100)){alert("Please enter valid trade amounts, prices, rate and fee.");return;}
  trades.push(trade);saveTrades();e.target.reset();$("fee").value="0";$("date").value=new Date().toISOString().slice(0,10);render();
});
$("tradeList").addEventListener("click",e=>{
  const id=e.target.closest("[data-delete]")?.dataset.delete;
  if(!id)return;
  if(confirm("Delete this trade record?")){trades=trades.filter(t=>t.id!==id);saveTrades();render();}
});
$("search").addEventListener("input",render);$("filter").addEventListener("change",render);
$("exportBtn").addEventListener("click",()=>{
  const blob=new Blob([JSON.stringify({app:"Ojingwa Crypto Tracker",version:1,exportedAt:new Date().toISOString(),trades},null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="ojingwa-crypto-tracker-backup.json";a.click();URL.revokeObjectURL(url);$("backupStatus").textContent="Backup exported.";
});
$("importFile").addEventListener("change",async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    const data=JSON.parse(await file.text()), incoming=Array.isArray(data)?data:data.trades;
    if(!Array.isArray(incoming)||!incoming.every(t=>t&&["BTC","ETH","USDT","SOL"].includes(t.coin)&&["Buy","Sell"].includes(t.type)&&Number.isFinite(Number(t.amount))))throw new Error("Invalid backup format");
    if(!confirm(`Restore ${incoming.length} records? This replaces the records currently saved on this device.`))return;
    trades=incoming.map(t=>({...t,id:t.id||String(Date.now())+Math.random(),createdAt:t.createdAt||Date.now()}));saveTrades();render();$("backupStatus").textContent="Backup restored successfully.";
  }catch(err){$("backupStatus").textContent="Could not import file: "+err.message;}
  finally{e.target.value="";}
});
$("date").value=new Date().toISOString().slice(0,10);
loadTrades();render();
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(err=>console.warn("Service worker registration failed:",err)));}
