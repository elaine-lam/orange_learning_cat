'use strict';
(()=>{
const base='https://jakblehhypdsfvwhqblh.supabase.co', key='sb_publishable_dG6TIJ1mZXtKpauQeQtctA_BLO14UMG', sk='reading-cat-pwa-auth-v1', ownerKey='reading-cat-pwa-local-owner';
let session=null,ready=false,refreshing=null;
const read=()=>{try{return JSON.parse(localStorage.getItem(sk))}catch(e){return null}};
function remember(s){session={access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at||Math.floor(Date.now()/1000)+s.expires_in,user_id:s.user?.id||s.user_id||session?.user_id};if(!session.user_id||!session.access_token||!session.refresh_token)throw Error('Invalid login response');localStorage.setItem(sk,JSON.stringify(session));}
async function request(path,body,token){const r=await fetch(base+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),cache:'no-store'});if(!r.ok){const e=Error(r.status===401||r.status===403?'登入失效或未獲授權':'連線失敗 ('+r.status+')');e.status=r.status;throw e}return r.json()}
async function token(){if(!session)throw Error('請登入');if(session.expires_at>Date.now()/1000+60)return session.access_token;if(!refreshing){const work=async()=>{const latest=read();if(latest?.user_id===session.user_id&&latest.expires_at>Date.now()/1000+60){session=latest;return session.access_token}if(latest?.user_id===session.user_id)session=latest;remember(await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token}));return session.access_token};refreshing=(navigator.locks?navigator.locks.request(sk,work):work()).finally(()=>refreshing=null)}return refreshing;}
async function sync(events,after,revision){return request('/rest/v1/rpc/nihongo_pwa_sync',{p_after:after,p_revision:revision,p_events:events},await token())}
function showLogin(message=''){document.getElementById('login-panel').hidden=false;document.getElementById('login-message').textContent=message;}
async function start(boot){const form=document.getElementById('login-form');let started=false;const launch=async()=>{if(started)return;started=true;ready=true;document.getElementById('login-panel').hidden=true;document.querySelector('main').hidden=false;document.querySelector('nav').hidden=false;await boot()};
const authorize=async()=>{const localOwner=localStorage.getItem(ownerKey);if(localOwner&&localOwner!==session.user_id)throw Error('此裝置已有另一帳戶的練習資料，請用另一瀏覽器。');await sync([],0,'');localStorage.setItem(ownerKey,session.user_id);await launch()};
form.addEventListener('submit',async e=>{e.preventDefault();const btn=form.querySelector('button');btn.disabled=true;try{const f=new FormData(form);const s=await request('/auth/v1/token?grant_type=password',{email:String(f.get('email')),password:String(f.get('password'))});remember(s);form.reset();await authorize()}catch(err){localStorage.removeItem(sk);session=null;showLogin(err.message||'登入失敗')}finally{btn.disabled=false}});
document.getElementById('pwa-logout').addEventListener('click',async()=>{if(!confirm('登出？未同步紀錄仍保留在此裝置。再次登入同一帳戶可繼續同步。'))return;try{if(navigator.onLine&&session)await request('/auth/v1/logout?scope=local',{},await token())}catch(e){}localStorage.removeItem(sk);location.reload()});
session=read();if(session?.user_id){try{await authorize()}catch(err){if(!navigator.onLine&&localStorage.getItem(ownerKey)===session.user_id){await launch()}else{showLogin(err.message||'請重新登入')}}}else showLogin();
}
window.readingCatAuth={get ready(){return ready},sync,start};
if('serviceWorker'in navigator&&location.protocol==='https:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
})();
