/*
  Google Analytics 4 for artinu.in.

  One inline script, used by both kinds of page: the Next.js pages
  (src/app/layout.tsx) and the redesigned ones, which are served as whole
  documents outside that layout (src/redesign/serve.ts).

  - Runs on artinu.in only, so local work and Vercel previews are not counted.
  - Never runs on private screens. Some of their addresses carry secrets (the
    token in a password-reset or email-confirmation link), and Analytics records
    the full address. A visit that starts on one loads nothing from Google; the
    ga-disable switch, read each time Analytics sends, covers moving to one later.
  - A referrer from this site is sent without its query string, for the same reason.
  - Advertising features are off.
  - `qr_visit` estimates scans of the QR on a framed print: a phone or tablet
    opening a photograph's or photographer's page directly, with no page before
    it. A link opened from a chat app can look the same, so it is an estimate. An
    address with utm_medium=qr is always counted: use that on new plates, e.g.
    ?utm_source=sicilia-point&utm_medium=qr&utm_campaign=frame

  Moves between Next.js pages are counted by Analytics itself ("Page changes
  based on browser history events", on by default in the data stream).
*/
export const GA_MEASUREMENT_ID = 'G-WV4M30RWH5';

export const GA_SCRIPT = `(function(){
var id='${GA_MEASUREMENT_ID}',priv=/^\\/(account|auth|confirm-email-change|console|forgot-password|invoice|reset-password|signin\\/verify|space|studio|verify-email)(\\/|$)/;
if(!/^(www\\.)?artinu\\.in$/.test(location.hostname)||priv.test(location.pathname))return;
Object.defineProperty(window,'ga-disable-'+id,{configurable:true,get:function(){return priv.test(location.pathname)}});
var ref=document.referrer;
try{var u=new URL(ref);if(/(^|\\.)artinu\\.in$/.test(u.hostname))ref=u.origin+u.pathname}catch(e){}
window.dataLayer=window.dataLayer||[];
window.gtag=function(){window.dataLayer.push(arguments)};
gtag('js',new Date());
gtag('config',id,{page_referrer:ref,allow_google_signals:false,allow_ad_personalization_signals:false});
var nav=(performance.getEntriesByType('navigation')[0]||{}).type;
var direct=!ref||/^android-app:\\/\\/com\\.google\\.(android\\.googlequicksearchbox|ar\\.lens)/.test(ref);
var qr=/[?&]utm_medium=qr(&|$)/.test(location.search);
if((!nav||nav==='navigate')&&(qr||(direct&&!/[?&]utm_/.test(location.search)&&matchMedia('(pointer:coarse)').matches&&/^\\/(gallery|artists|community\\/p)\\/[^\\/]+\\/?$/.test(location.pathname))))gtag('event','qr_visit');
var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+id;document.head.appendChild(s);
})();`;
