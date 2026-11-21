/* Size operational tables from their actual position, including wrapped filters. */
let tableLayoutFrame=0;
function fitOperationalTable(){
 tableLayoutFrame=0;
 const content=document.querySelector('#content');
 const wrap=content?.querySelector('.stock-data .table-wrap');
 if(!wrap)return;
 const pager=content.querySelector('.stock-pagination');
 const checkout=content.querySelector('.replen-checkout');
 const reserved=(pager?.getBoundingClientRect().height||0)+(checkout?checkout.getBoundingClientRect().height+16:0)+24;
 const height=Math.max(240,window.innerHeight-Math.max(0,wrap.getBoundingClientRect().top)-reserved);
 wrap.style.height=height+'px';
 wrap.style.maxHeight='none';
}
function queueTableLayout(){if(!tableLayoutFrame)tableLayoutFrame=requestAnimationFrame(fitOperationalTable)}
new MutationObserver(queueTableLayout).observe(document.querySelector('#app'),{childList:true,subtree:true});
new ResizeObserver(queueTableLayout).observe(document.querySelector('#app'));
window.addEventListener('resize',queueTableLayout);
queueTableLayout();
