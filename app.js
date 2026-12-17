import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {getAuth,signInAnonymously,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {getFirestore,collection,doc,addDoc,updateDoc,deleteDoc,onSnapshot,serverTimestamp,setDoc} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import {getMessaging,getToken,onMessage,isSupported} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging.js';
import {firebaseConfig,vapidKey} from './firebase-config.js';
const $=id=>document.getElementById(id);const configured=!firebaseConfig.apiKey.includes('REPLACE');
let auth,db,user,items=[],editing=null,unsubscribe=null,messaging=null,sw=null;
const icons={Personal:'📝',Birthday:'🎂',Work:'💼',Bills:'💳',Other:'🔔'};
const toast=s=>{const t=$('toast');t.textContent=s;t.style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.style.display='none',4500)};
const format=d=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(d);
const pad=n=>String(n).padStart(2,'0');
function localParts(d){return {date:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,time:`${pad(d.getHours())}:${pad(d.getMinutes())}`}}
function render(){const now=Date.now();const pending=items.filter(x=>!x.completed).sort((a,b)=>a.dueAt?.toMillis()-b.dueAt?.toMillis());$('summary').textContent=`${pending.length} upcoming reminder${pending.length===1?'':'s'}`;$('today').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});for(const [id,arr] of [['upcomingList',pending],['completedList',items.filter(x=>x.completed)]]){const el=$(id);el.replaceChildren();if(!arr.length){const empty=document.createElement('p');empty.className='empty';empty.textContent=id==='upcomingList'?'No reminders yet. Add your first one!':'No completed reminders.';el.append(empty)}for(const r of arr){const box=document.createElement('article');box.className='item';const symbol=document.createElement('span');symbol.className='symbol';symbol.textContent=icons[r.category]||'🔔';const body=document.createElement('div');body.className='details';const title=document.createElement('strong');title.textContent=r.title;const meta=document.createElement('p');meta.textContent=`${r.dueAt?.toDate?format(r.dueAt.toDate()):'Saving…'} • ${r.repeat||'none'}${r.dueAt?.toMillis()<now&&!r.completed?' • Overdue':''}`;const notes=document.createElement('p');notes.textContent=r.notes||'';const buttons=document.createElement('div');buttons.className='itemactions';for(const [label,action] of [['Edit','edit'],[r.completed?'Reopen':'Done', 'done'],['Delete','delete']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',()=>act(action,r));buttons.append(b)}body.append(title,meta,notes,buttons);box.append(symbol,body);el.append(box)}}}
async function act(action,r){if(!user)return;try{const ref=doc(db,'users',user.uid,'reminders',r.id);if(action==='edit')return openEditor(r);if(action==='done')await updateDoc(ref,{completed:!r.completed,updatedAt:serverTimestamp()});if(action==='delete'&&confirm(`Delete "${r.title}"?`))await deleteDoc(ref)}catch(e){toast(e.message)}}
function openEditor(r=null){editing=r?.id||null;$('dialogTitle').textContent=r?'Edit reminder':'New reminder';$('title').value=r?.title||'';$('notes').value=r?.notes||'';$('category').value=r?.category||'Personal';$('repeat').value=r?.repeat||'none';const parts=localParts(r?.dueAt?.toDate()||new Date(Date.now()+3600000));$('date').value=parts.date;$('time').value=parts.time;$('editor').showModal()}
$('reminderForm').addEventListener('submit',async e=>{e.preventDefault();if(!user)return toast('Please connect to Firebase first.');const date=new Date(`${$('date').value}T${$('time').value}:00`);if(!Number.isFinite(date.getTime())||date.getTime()<=Date.now())return toast('Choose a future date and time.');const data={title:$('title').value.trim(),notes:$('notes').value.trim(),category:$('category').value,repeat:$('repeat').value,dueAt:date,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,completed:false,updatedAt:serverTimestamp()};if(!data.title)return toast('Enter a title.');try{if(editing)await updateDoc(doc(db,'users',user.uid,'reminders',editing),data);else await addDoc(collection(db,'users',user.uid,'reminders'),{...data,createdAt:serverTimestamp()});$('editor').close();toast('Reminder saved!')}catch(err){toast(err.message)}});
$('newBtn').onclick=()=>openEditor();$('close').onclick=$('cancel').onclick=()=>$('editor').close();
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));for(const id of ['upcoming','completed','settings'])$(id).hidden=b.dataset.tab!==id});
const theme=localStorage.getItem('smart-theme')||'light';document.body.dataset.theme=theme;$('theme').value=theme;$('theme').onchange=e=>{document.body.dataset.theme=e.target.value;localStorage.setItem('smart-theme',e.target.value)};
for(const id of ['sound','vibration']){$(id).checked=localStorage.getItem('smart-'+id)==='true';$(id).onchange=()=>localStorage.setItem('smart-'+id,$(id).checked)}
function alertInApp(title){toast(`🔔 ${title}`);if($('vibration').checked&&navigator.vibrate)navigator.vibrate([250,100,250]);if($('sound').checked){try{const ctx=new (window.AudioContext||window.webkitAudioContext)();const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=850;g.gain.setValueAtTime(.0001,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.12,ctx.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.5);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+.52);o.onended=()=>ctx.close()}catch{}}}
$('test').onclick=()=>alertInApp('This is a test reminder');
async function enableNotifications(){
 if(!('Notification' in window)||!('serviceWorker' in navigator))return toast('System notifications are not supported here.');
 try{
  const permission=await Notification.requestPermission();
  if(permission!=='granted')return toast('Allow notifications in Chrome site settings.');
  sw=sw||await navigator.serviceWorker.register('./firebase-messaging-sw.js');
  toast('Notifications allowed! Keep this app open for scheduled alerts.');
  // Cloud Messaging registration is optional on the free, open-app-only version.
  if(user&&await isSupported()){
   try{messaging=messaging||getMessaging();const token=await getToken(messaging,{vapidKey,serviceWorkerRegistration:sw});
    if(token)await setDoc(doc(db,'users',user.uid,'tokens',token),{token,updatedAt:serverTimestamp()});
   }catch(err){console.warn('Optional push registration:',err)}
  }
 }catch(err){toast(`Notification permission error: ${err.message}`)}
}
// Free Spark-plan reminder timer: only operates while this page is active.
// Store fired occurrences locally so reloading does not repeat the same alert.
const firedPrefix='smart-reminder-fired:';
let checking=false;
function nextOccurrence(date,repeat){
 const d=new Date(date);
 if(repeat==='daily')d.setDate(d.getDate()+1);
 else if(repeat==='weekly')d.setDate(d.getDate()+7);
 else if(repeat==='monthly')d.setMonth(d.getMonth()+1);
 else if(repeat==='yearly')d.setFullYear(d.getFullYear()+1);
 else return null;
 return d;
}
async function notifyDue(r){
 const title=r.title||'Smart Reminder';
 alertInApp(title);
 if('Notification' in window&&Notification.permission==='granted'&&'serviceWorker' in navigator){
  try{
   const reg=sw||await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Service worker not ready')),2000))]);
   await reg.showNotification(`🔔 ${title}`,{
    body:r.notes||'Your reminder is due',
    tag:`reminder-${r.id}-${r.dueAt.toMillis()}`,
    vibrate:$('vibration').checked?[250,100,250]:[],
    data:{url:location.href}
   });
  }catch(err){console.warn('System notification unavailable:',err)}
 }
}
async function checkDueReminders(){
 if(checking||!user||!navigator.onLine||document.visibilityState!=='visible')return;
 checking=true;
 try{
  const now=Date.now();
  for(const r of items){
   if(r.completed||!r.dueAt?.toMillis)continue;
   const due=r.dueAt.toMillis();
   // Don't fire very old reminders when reopening the site.
   if(due>now||now-due>120000)continue;
   const key=`${firedPrefix}${user.uid}:${r.id}:${due}`;
   if(localStorage.getItem(key))continue;
   localStorage.setItem(key,String(now));
   // Do not block the timer on browser notification delivery.
   void notifyDue(r).catch(err=>console.warn('Alert error:',err));
   try{
    const ref=doc(db,'users',user.uid,'reminders',r.id);
    if(r.repeat&&r.repeat!=='none'){
     let next=new Date(due),count=0;
     do{next=nextOccurrence(next,r.repeat);count++}while(next&&next.getTime()<=now&&count<10000);
     if(next&&next.getTime()>now)await updateDoc(ref,{dueAt:next,updatedAt:serverTimestamp()});
    }else await updateDoc(ref,{completed:true,updatedAt:serverTimestamp()});
   }catch(err){console.warn('Could not update reminder after alert:',err)}
  }
 }finally{checking=false}
}
// A precise one-shot timer for the next reminder, plus a safety interval.
let nextAlarmTimer=null;
function scheduleNextAlarm(){
 if(nextAlarmTimer!==null)clearTimeout(nextAlarmTimer);
 nextAlarmTimer=null;
 if(!user||!navigator.onLine||document.visibilityState!=='visible')return;
 const now=Date.now();
 const future=items.filter(r=>!r.completed&&r.dueAt?.toMillis&&r.dueAt.toMillis()>now)
   .map(r=>r.dueAt.toMillis()).sort((a,b)=>a-b);
 if(future.length){
  // Add a small margin so the clock has crossed the scheduled second.
  const delay=Math.min(2147483647,Math.max(0,future[0]-now+100));
  nextAlarmTimer=setTimeout(()=>{checkDueReminders().finally(scheduleNextAlarm)},delay);
 }
}
setInterval(()=>{checkDueReminders().finally(scheduleNextAlarm)},5000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkDueReminders().finally(scheduleNextAlarm)});
$('permission').onclick=enableNotifications;
async function start(){if(!configured){$('connection').textContent='Setup needed';toast('Edit firebase-config.js before publishing.');return}try{const app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);onAuthStateChanged(auth,async u=>{if(!u){try{await signInAnonymously(auth)}catch(e){toast(`Login error: ${e.message}`)}return}user=u;$('account').textContent=`This device has anonymous user ID ${u.uid.slice(0,10)}… Reminders do not sync across devices.`;if(unsubscribe)unsubscribe();unsubscribe=onSnapshot(collection(db,'users',u.uid,'reminders'),snapshot=>{items=snapshot.docs.map(d=>({id:d.id,...d.data()}));render();$('connection').textContent='Online';checkDueReminders().finally(scheduleNextAlarm)},err=>{toast(err.message);$('connection').textContent='Connection error'});if(await isSupported()){messaging=getMessaging(app);onMessage(messaging,payload=>alertInApp(payload.data?.title||'Reminder'));}});if('serviceWorker'in navigator)sw=await navigator.serviceWorker.register('./firebase-messaging-sw.js')}catch(e){$('connection').textContent='Setup error';toast(e.message)}}
window.addEventListener('online',()=>{$('connection').textContent='Connecting…';checkDueReminders().finally(scheduleNextAlarm)});window.addEventListener('focus',()=>checkDueReminders().finally(scheduleNextAlarm));window.addEventListener('offline',()=>{$('connection').textContent='Offline';toast('Internet is required for this app.')});render();start();
