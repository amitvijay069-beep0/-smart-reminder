/* Firebase web push background handler. Keep version aligned with app.js. */
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js');
// Replace this object with the SAME config as firebase-config.js (service workers cannot import ES modules here).
const firebaseConfig={apiKey:'AIzaSyBVfbySQFvH1mh-PXHHu60CJKCkAjOz5HY',authDomain:'smart-reminder-anurag.firebaseapp.com',projectId:'smart-reminder-anurag',storageBucket:'smart-reminder-anurag.firebasestorage.app',messagingSenderId:'7412938030',appId:'1:7412938030:web:60e314ebd98ca995f0b6bf'};
if(firebaseConfig.apiKey!=='AIzaSyBVfbySQFvH1mh-PXHHu60CJKCkAjOz5HY'){
 firebase.initializeApp(firebaseConfig);
 firebase.messaging().onBackgroundMessage(payload=>{
  const data=payload.data||{};
  self.registration.showNotification(data.title||'Smart Reminder',{body:data.body||'You have a reminder',tag:data.reminderId||'reminder',data:{url:self.registration.scope},vibrate:[250,100,250]});
 });
}
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{for(const c of list){if(c.url.startsWith(self.registration.scope))return c.focus()}return clients.openWindow(self.registration.scope)}))});
