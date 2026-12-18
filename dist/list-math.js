// Same per-unit, VAT-inclusive quote for the register, preview and public page.
globalThis.obalListPrice = function (product, markup) {
 const {cost,netCostConfirmedValue,vatRate}=product;
 if(!Number.isFinite(cost)||cost<=0||netCostConfirmedValue!==cost||
    !Number.isFinite(vatRate)||vatRate<0||vatRate>100||
    !Number.isFinite(markup)||markup<0||markup>10000)return null;
 const cents=Math.round(cost*(100+markup)*(100+vatRate)/100+1e-7);
 return Number.isSafeInteger(cents)&&cents>0?cents/100:null;
};
