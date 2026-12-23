// Prints calendar.html to an A3 PDF (scales exactly to A4). Needs playwright.
const {chromium}=require('playwright'),path=require('path');(async()=>{const b=await chromium.launch(),p=await b.newPage();
await p.goto('file://'+path.join(__dirname,'calendar.html'));await p.evaluate(()=>document.fonts.ready);
const bad=await p.evaluate(()=>[...document.querySelectorAll('.d')].filter(c=>c.scrollHeight>c.clientHeight+1||c.scrollWidth>c.clientWidth+1).map(c=>c.innerText.slice(0,60)).concat([...document.querySelectorAll('section')].map((s,i)=>[i,s.scrollHeight-s.clientHeight]).filter(x=>x[1]>1).map(x=>'page '+x)));
console.log('overflow:',bad);await p.pdf({path:path.join(__dirname,'ELCOT-calendar-2027-A3.pdf'),preferCSSPageSize:true,printBackground:true});await b.close()})()
