// Only the current order, deposit and cash session are needed to confirm a sale.
// History remains authoritative in state plus its immutable history blocks.
export const emptyCheckoutCollections=['stockObservations','sales','movements','audit','orders','receipts','expenses','staff','staffPayments','staffFiles','requests','cheques','countSessions','cashApprovals','customerOrders','customerPayments','generalExpenses','transfers','supplierQuotes','priceHistory','returnCases','locationMoves','costReviews','alerts'];
export const prependCollections=['sales','movements','audit','alerts','locationMoves'];
export const updateCollections=['customerOrders','customerPayments'];
export function checkoutProjection(){
 const empty=JSON.stringify(Object.fromEntries(emptyCheckoutCollections.map(k=>[k,[]])));
 return `(s.payload - ARRAY['products',${emptyCheckoutCollections.map(k=>"'"+k+"'").join(',')}]) || '${empty}'::jsonb || jsonb_build_object(
 'cashSessions',COALESCE((SELECT jsonb_agg(v) FROM jsonb_array_elements(s.payload->'cashSessions') v WHERE v->>'userId'=$1 AND v->>'company'=$6),'[]'::jsonb),
 'customerOrders',COALESCE((SELECT jsonb_agg(v) FROM jsonb_array_elements(s.payload->'customerOrders') v WHERE v->>'id'=$5 AND v->>'company'=$6),'[]'::jsonb),
 'customerPayments',COALESCE((SELECT jsonb_agg(v) FROM jsonb_array_elements(s.payload->'customerPayments') v WHERE v->>'orderId'=$5 AND v->>'company'=$6),'[]'::jsonb))`;
}
export function compactAcknowledgement(payload){return {priceLists:payload.priceLists||[],products:payload.products,sales:payload.sales,customerOrders:payload.customerOrders,customerPayments:payload.customerPayments,alerts:payload.alerts};}
export function historyWriteExpression(changes,args){
 const fields=[];
 for(const [key,rows] of Object.entries(changes)){
  args.push(key,JSON.stringify(rows));const k='$'+(args.length-1),v='$'+args.length;
  if(prependCollections.includes(key))fields.push(`${k}::text,${v}::jsonb||COALESCE(s.payload->${k}::text,'[]'::jsonb)`);
  else if(updateCollections.includes(key))fields.push(`${k}::text,(SELECT COALESCE(jsonb_agg(COALESCE((SELECT n FROM jsonb_array_elements(${v}::jsonb) n WHERE n->>'id'=old->>'id'),old) ORDER BY ord),'[]'::jsonb) FROM jsonb_array_elements(s.payload->${k}::text) WITH ORDINALITY a(old,ord))`);
  else throw Error('Unexpected checkout collection: '+key);
 }
 return fields.length?`jsonb_build_object(${fields.join(',')})`:"'{}'::jsonb";
}
