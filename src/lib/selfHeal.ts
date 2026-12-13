/**
 * «خوددرمانی» صفحه بعد از آپلود.
 *
 * چند دقیقه بعد از هر آپلود، گیت‌هاب گاهی فایل ظاهر (CSS)، کدها یا آیکون‌ها را
 * خالی می‌فرستد و مرورگر (یا حافظه‌ی آفلاین سایت) همان نسخه‌ی خالی را نگه می‌دارد؛
 * نتیجه صفحه‌ی بی‌شکل، صفحه‌ی سفید یا آیکون شکسته است. این اسکریپت (که قبل از
 * هر چیز در <head> اجرا می‌شود):
 *   ۱. اگر آیکونی لود نشد، یک بار دیگر با آدرس تازه می‌گیردش.
 *   ۲. اگر بعد از لود، ظاهر سایت اعمال نشده بود (متغیر --canvas خالی است)، یا
 *      ۸ ثانیه بعد کدهای صفحه هنوز اجرا نشده بودند (نشانه‌ی data-ready را
 *      ClientBootstrap می‌گذارد)، حافظه‌ی آفلاین را پاک می‌کند، فایل‌های CSS و JS
 *      را بدون حافظه دوباره می‌گیرد و صفحه را یک بار (در هر ۲ دقیقه حداکثر یک بار)
 *      تازه می‌کند.
 */
export const SELF_HEAL_SCRIPT = `(function(){try{
window.addEventListener("error",function(e){var t=e.target;if(!t||t.tagName!=="IMG")return;var s=t.getAttribute("src")||"";if(s.indexOf("/icons/")<0||t.getAttribute("data-retried"))return;t.setAttribute("data-retried","1");t.src=s+(s.indexOf("?")<0?"?":"&")+"r="+Date.now();},true);
function heal(){try{var k="salonyar-heal",last=0;try{last=+sessionStorage.getItem(k)||0}catch(x){}if(Date.now()-last<120000)return;try{sessionStorage.setItem(k,String(Date.now()))}catch(x){}
var u=[];document.querySelectorAll('link[rel="stylesheet"][href],script[src]').forEach(function(n){u.push(n.href||n.src)});
var clear=window.caches?caches.keys().then(function(ks){return Promise.all(ks.map(function(c){return caches.delete(c)}))}).catch(function(){}):Promise.resolve();
var upd=(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations)?navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.update().catch(function(){})}))}).catch(function(){}):Promise.resolve();
Promise.all([clear,upd]).then(function(){return Promise.all(u.map(function(h){return fetch(h,{cache:"reload"}).catch(function(){})}))}).then(function(){location.reload()});}catch(x){}}
window.addEventListener("load",function(){try{var v=getComputedStyle(document.documentElement).getPropertyValue("--canvas");if(!v||!v.trim()){heal();return}setTimeout(function(){if(!document.documentElement.getAttribute("data-ready"))heal()},8000);}catch(x){}});
}catch(e){}})();`;
