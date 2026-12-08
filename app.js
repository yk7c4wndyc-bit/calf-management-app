
'use strict';
const key='calf-paddock-v1';
const shedBackupKey=key+'-before-shed-reset';
const shedGridSizes={Coarse:[16,10],Medium:[24,15],Fine:[40,25],'Extra fine':[64,40]};
let shedGridSize='Medium';
const defaults={version:1,zones:[
 {id:'yard',name:'Arrival yard',kind:'Yard'},{id:'pen1',name:'Pen 1',kind:'Pen'},{id:'pen2',name:'Pen 2',kind:'Pen'},
 {id:'north',name:'North paddock',kind:'Paddock'},{id:'south',name:'South paddock',kind:'Paddock'},{id:'sick',name:'Sick pen',kind:'Pen'}
],groups:[],calves:[],moves:[]};
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id=()=>crypto.randomUUID();
const today=()=>new Date().toLocaleDateString('sv-SE');
const by=(rows,key)=>rows.find(row=>row.id===key);
let penHoldTimer=null,penHoldStart=null,penHoldTriggered=false,calfDrag=null,penMultiAdd=false;
let penMoveId=null,penMoveDrag=null,clusterMoveIds=[],clusterMoveDrag=null;
let storageLoadFailed=false;
let data=structuredClone(defaults),tab='Map',editing=false,query='',drag,mapPage='farm',draft,shedPlacement,shedDrag;
try {const saved=localStorage.getItem(key);if(saved)data=JSON.parse(saved)} catch {storageLoadFailed=true;say('Saved records could not be loaded. They have been left untouched. Use Records to restore a backup.');}
cleanShedLocations(data);
mapPage=farmHome();
function cleanShedLocations(records){
 records.zones=records.zones.filter(zone=>zone.id!=='sick'||zone.kind!=='Pen'||records.groups.some(group=>group.zone===zone.id));
}
function farmHome(){return data.shedOutline||data.zones.some(z=>z.separateImage)?'overview':'farm'}
const shedFootprint=()=>({
 id:'shed-footprint',name:'Shed',
 shape:mapPage==='overview'&&data.shedHeightScale===2?data.shedOutline?.map(([x,y])=>[x,y*2]):data.shedOutline
});
function say(message){$('status').textContent=message}
function commit(change,message){
 const next=structuredClone(data);
 change(next);
 cleanShedLocations(next);
 try{localStorage.setItem(key,JSON.stringify(next))}catch{say('Could not save. Check your browser storage.');return false}
 data=next;render();say(message);return true;
}
function button(label,action,value='',primary=false){return '<button type="button" data-action="'+esc(action)+'" data-id="'+esc(value)+'"'+(primary?' class="primary"':'')+'>'+esc(label)+'</button>'}
function option(value,label,selected){return '<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>'}
function field(label,html){return '<label>'+esc(label)+html+'</label>'}
function input(name,value='',props=''){return '<input name="'+name+'" value="'+esc(value)+'" '+props+'>'}
function select(name,options){return '<select name="'+name+'">'+options+'</select>'}
function outstanding(c){return c.health.filter(h=>h.follow && !h.done)}
function due(h){return h.follow<=today()}
function groupCalves(g){return data.calves.filter(c=>c.group===g && !c.weaned&&!c.deathDate)}
function groupHeadcount(g){return g.headcount??groupCalves(g.id).length}
function addDays(date,days){
 const value=new Date(date+'T00:00:00Z');
 value.setUTCDate(value.getUTCDate()+days);
 return value.toISOString().slice(0,10);
}
function vaccinationWindow(g){
 if(!g.firstVaccinated||g.vaccinated>g.firstVaccinated)return null;
 return [addDays(g.firstVaccinated,28),addDays(g.firstVaccinated,42)];
}
function vaccinationStart(g){return g.vaccinationDue||vaccinationWindow(g)?.[0]||''}
function vaccinationDue(g){const start=vaccinationStart(g);return Boolean(start&&start<=today())}
function vaccinationLabel(g){
 const window=vaccinationWindow(g);
 if(g.vaccinationDue)return g.vaccinationDue;
 return window?window.join(' to '):'';
}
function vaccinationStatus(g){
 const window=vaccinationWindow(g);
 if(!g.vaccinationDue&&window&&today()>window[1])return 'Vaccination window passed';
 return vaccinationDue(g)?'Vaccination due':'Vaccination scheduled';
}
let simpleStart=null,simpleDraw=false;
const SC=48,SR=78;
let simpleDrag=null,simpleIgnoreClick=false;
function simpleFree(box,skip){const [a,b,r,d]=box;return a>=0&&b>=0&&r<=SC&&d<=SR&&!data.zones.some(p=>p.id!==skip&&mapFor(p)==='shed'&&p.shape&&(()=>{const [l,t,x,y]=simpleBox(p);return a<x&&r>l&&b<y&&d>t})());}
function simpleDuplicate(z){const [x,y,r,b]=simpleBox(z),w=r-x,h=b-y;let pos=null;for(let j=0;j<=SR-h;j++)for(let i=0;i<=SC-w;i++)if(simpleFree([i,j,i+w,j+h])&&(!pos||Math.abs(i-x)+Math.abs(j-y)<Math.abs(pos[0]-x)+Math.abs(pos[1]-y)))pos=[i,j];if(!pos){say('No room for another pen.');return;}const n=Array.from({length:data.zones.length+1},(_,i)=>i+1).find(n=>!data.zones.some(p=>p.name.toLowerCase()===('Pen '+n).toLowerCase()));commit(d=>d.zones.push({id:id(),kind:'Pen',name:'Pen '+n,shape:simpleShape(...pos,w,h)}),'Copy created. Drag it into position.');}

function simpleBox(z){const xs=z.shape.map(p=>p[0]),ys=z.shape.map(p=>p[1]);return [Math.round(Math.min(...xs)*SC/1000),Math.round(Math.min(...ys)*SR/1000),Math.round(Math.max(...xs)*SC/1000),Math.round(Math.max(...ys)*SR/1000)]}
function simpleShape(x,y,w,h){return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([a,b])=>[a*1000/SC,b*1000/SR])}
function simplePenForm(z,box){
 const [x,y,right,bottom]=box;
 const number=Array.from({length:data.zones.length+1},(_,i)=>i+1).find(n=>!data.zones.some(p=>p.name==='Pen '+n));
 const num=(name,v,min,max)=>field(name,input(name,v,'type="number" required step="1" min="'+min+'" max="'+max+'"'));
 show(z?'Edit pen':'New pen',field('Name',input('name',z?.name??('Pen '+number),'required maxlength="60"'))+num('x',x,0,SC-1)+num('y',y,0,SR-1)+num('width',right-x,1,SC)+num('height',bottom-y,1,SR),v=>{
 const a=Number(v.x),b=Number(v.y),w=Number(v.width),h=Number(v.height),name=v.name.trim();
 if(!name||![a,b,w,h].every(Number.isInteger)||a<0||b<0||w<1||h<1||a+w>SC||b+h>SR)return error('Keep the pen inside the grid.');
 if(data.zones.some(p=>p.id!==z?.id&&p.kind==='Pen'&&p.name.toLowerCase()===name.toLowerCase()))return error('Choose a unique pen name.');
 if(data.zones.some(p=>p.id!==z?.id&&mapFor(p)==='shed'&&p.shape&&(()=>{const [l,t,r,d]=simpleBox(p);return a<r&&a+w>l&&b<d&&b+h>t})()))return error('Pens cannot overlap.');
 return commit(d=>{const shape=simpleShape(a,b,w,h);if(z)Object.assign(by(d.zones,z.id),{name,shape});else d.zones.push({id:id(),kind:'Pen',name,shape})},'Pen saved.');
 });
}
function renderSimpleShed(view){
 const zones=data.zones.filter(z=>mapFor(z)==='shed'), pens=zones.filter(z=>z.shape);
 const oldScroll=$('simple-shed-scroll')?.scrollTop??0;
 view.innerHTML='<h2>Shed pens</h2><div class="actions map-tabs">'+mapTabs([[farmHome(),'Paddocks & yards'],['shed','Shed pens']],'shed')+'</div><div class="actions">'+button(editing?'Done editing':'Edit layout','simple-edit','',true)+(editing?button(simpleDraw?'Cancel drawing':'Add pen','simple-draw'):button('Add group','group'))+'</div><p class="hint">'+(editing?(simpleDraw?(simpleStart?'Tap the opposite corner.':'Tap the first corner of the new pen.'):'Drag pens to snap them into place. Tap to edit, or use Duplicate below.'):'Tap or hold a pen to manage calves.')+'</p>'+
 (editing?'<div id="simple-shed-scroll" style="overflow:auto;max-height:70vh;overscroll-behavior:contain"><div id="board" class="board shed-grid" data-map="shed" style="--aspect:'+(SC/SR)+';--grid-width:2.0833333%;--grid-height:'+(100/SR)+';min-width:0;touch-action:auto"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">'+pens.map(z=>'<polygon style="touch-action:none;cursor:grab" data-zone="'+esc(z.id)+'" points="'+pointsAttr(z.shape)+'"/>').join('')+(simpleStart?'<circle cx="'+(simpleStart[0]*1000/SC)+'" cy="'+(simpleStart[1]*1000/SR)+'" r="9" fill="#24553b"/>':'')+'</svg>'+pens.map(z=>'<div class="label" style="'+position(labelPoint(z.shape))+'">'+esc(z.name)+'</div>').join('')+'</div></div>':'<div id="simple-shed-scroll" style="overflow:auto;max-height:70vh;overscroll-behavior:contain">'+drawBoard(zones,null,SC/SR)+'</div>')+
 (editing?pens.map(z=>'<div class="card row"><strong>'+esc(z.name)+'</strong><div>'+button('Edit','simple-pen',z.id)+button('Duplicate','simple-duplicate',z.id)+button('Delete','simple-delete',z.id)+'</div></div>').join(''):'');
 const scroll=$('simple-shed-scroll');if(scroll)scroll.scrollTop=oldScroll;
}
document.addEventListener('click',e=>{
 if(tab!=='Map'||mapPage!=='shed')return;
 if(simpleIgnoreClick){simpleIgnoreClick=false;e.preventDefault();e.stopImmediatePropagation();return;}
 const b=e.target.closest('[data-action]'),a=b?.dataset.action,k=b?.dataset.id;
 if(a==='simple-edit'){editing=!editing;simpleStart=null;simpleDraw=false;render()}
 else if(a==='simple-draw'){simpleDraw=!simpleDraw;simpleStart=null;render()}
 else if(a==='simple-pen'){const z=by(data.zones,k);if(z?.shape)simplePenForm(z,simpleBox(z))}
 else if(a==='simple-duplicate'){const z=by(data.zones,k);if(z?.shape)simpleDuplicate(z)}
 else if(a==='simple-delete'){const z=by(data.zones,k);if(z)show('Delete '+z.name+'?','<p>Calves in this pen will become ungrouped.</p>',()=>commit(d=>{const groups=new Set(d.groups.filter(g=>g.zone===k).map(g=>g.id));for(const c of d.calves)if(groups.has(c.group))c.group='';d.groups=d.groups.filter(g=>!groups.has(g.id));d.zones=d.zones.filter(p=>p.id!==k);if(d.layout)delete d.layout[k];delete d.lastCalfRangeAssignment},'Pen deleted.'),'Delete pen')}
 else if(!b&&editing&&e.target.closest('#board')){
 const board=$('board'),rect=board.getBoundingClientRect();
 const p=[Math.max(0,Math.min(SC,Math.round((e.clientX-rect.left)*SC/rect.width))),Math.max(0,Math.min(SR,Math.round((e.clientY-rect.top)*SR/rect.height)))];
 if(simpleDraw){if(!simpleStart){simpleStart=p;render()}else{const [x,y]=simpleStart;simpleStart=null;simpleDraw=false;render();if(x!==p[0]&&y!==p[1])simplePenForm(null,[Math.min(x,p[0]),Math.min(y,p[1]),Math.max(x,p[0]),Math.max(y,p[1])]);else say('Choose two corners with a nonzero width and height.');}}
 else{const z=by(data.zones,e.target.closest('[data-zone]')?.dataset.zone);if(z?.shape)simplePenForm(z,simpleBox(z))}
 }else if(!b&&!editing&&!penHoldTriggered){const z=by(data.zones,e.target.closest('#board [data-zone]')?.dataset.zone);if(z?.kind==='Pen')penCalfPicker(z.id);else return;}
 else return;
 e.preventDefault();e.stopImmediatePropagation();
},true);
document.addEventListener('pointerdown',e=>{if(tab!=='Map'||mapPage!=='shed'||!editing||simpleDraw||!e.isPrimary)return;const poly=e.target.closest('#board polygon[data-zone]');if(!poly)return;const z=by(data.zones,poly.dataset.zone);if(!z?.shape)return;simpleIgnoreClick=false;simpleDrag={poly,z,box:simpleBox(z),rect:$('board').getBoundingClientRect(),x:e.clientX,y:e.clientY,pointer:e.pointerId};poly.setPointerCapture?.(e.pointerId);},true);
document.addEventListener('pointermove',e=>{const d=simpleDrag;if(!d||d.pointer!==e.pointerId)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.moved&&Math.hypot(dx,dy)<5)return;d.moved=true;e.preventDefault();const [x,y,r,b]=d.box,w=r-x,h=b-y,a=Math.max(0,Math.min(SC-w,x+Math.round(dx*SC/d.rect.width))),t=Math.max(0,Math.min(SR-h,y+Math.round(dy*SR/d.rect.height)));d.target=[a,t,a+w,t+h];d.poly.setAttribute('points',pointsAttr(simpleShape(a,t,w,h)));d.poly.style.stroke=simpleFree(d.target,d.z.id)?'#24553b':'#c22';},true);
function simpleFinish(e){const d=simpleDrag;if(!d||d.pointer!==e.pointerId)return;simpleDrag=null;if(!d.moved)return;simpleIgnoreClick=true;setTimeout(()=>simpleIgnoreClick=false,350);if(e.type==='pointercancel'||!d.target||!simpleFree(d.target,d.z.id)){render();say('Pen stays in its original position.');return;}const [x,y,r,b]=d.target;commit(v=>by(v.zones,d.z.id).shape=simpleShape(x,y,r-x,b-y),'Pen moved.');}
document.addEventListener('pointerup',simpleFinish,true);document.addEventListener('pointercancel',simpleFinish,true);
function render(){
 $('nav').innerHTML=['Map','Calves','Follow-ups','Records'].map(name=>'<button data-action="tab" data-id="'+name+'" aria-pressed="'+(name===tab)+'">'+name+'</button>').join('');
 const view=$('view');
 if(tab==='Map'&&mapPage==='shed'){renderSimpleShed(view);return;}
 if(tab==='Map'){
  const count=data.calves.flatMap(outstanding).filter(due).length+data.groups.filter(vaccinationDue).length;
  const home=farmHome();
  const overview=mapPage==='overview';
  const farmZones=data.zones.filter(z=>z.kind!=='Pen');
  const zones=overview?overviewZones(farmZones):data.zones.filter(z=>mapFor(z)===mapPage);
  const section=mapPage==='shed'?'shed':home;
  const farmAreas=[['overview','Overview'],['farm','Main paddocks map'],...farmZones.filter(z=>z.separateImage).map(z=>[mapFor(z),z.name])];
  const locationRows=mapPage==='farm'?data.zones.filter(z=>z.kind!=='Pen'):zones;
  const image=mapPage==='shed'?null:data.images?.[mapPage];
  const unplaced=zones.filter(z=>!z.shape);
  view.innerHTML=farmRecoverySummary()+'<div class="stats"><span>'+data.groups.length+' groups</span><span>'+(data.groups.reduce((total,g)=>total+groupHeadcount(g),0)+data.calves.filter(c=>!c.group&&!c.weaned&&!c.deathDate).length)+' active calves</span><span>'+count+' checks due</span></div><h2>Farm map</h2><div class="actions map-tabs">'+mapTabs([[home,'Paddocks & yards'],['shed','Shed pens']],section)+'</div>'+
   (section!=='shed'&&home==='overview'?'<div class="actions map-tabs" role="group" aria-label="Paddocks and yards maps">'+mapTabs(farmAreas,mapPage)+'</div>':'')+
   '<p class="hint">'+(editing?(overview?'Drag a paddock or shed to move it. Drag its corner to resize. Changes save when you release.':mapPage==='shed'?'Add a pen, then tap grid intersections to draw its corners.':'Draw or edit an outline for each location. You can add a reference image to this view.') :'Drag a group onto a pen or paddock, or tap it and choose a destination from any map. In the shed, press and hold a pen to find and add an existing calf.')+'</p><div class="actions">'+button('Add group','group','',true)+button(editing?'Done editing':'Edit layout','layout')+(editing&&!overview?button(mapPage==='shed'?'Add pen':'Add location','zone')+(mapPage==='shed'?button(data.shedOutline?'Edit shed outline':'Draw shed outline','outline','shed-footprint')+(zones.length||data.shedOutline||data.images?.shed?button('Reset shed layout','reset-shed'):'')+button('Fix pen numbering','fix-pen-numbering')+(data.shedNumberingUndo?button('Undo numbering change','undo-pen-numbering'):'')+button('Align selected pens','align-selected-shed-pens')+(button('Move pen cluster','move-pen-cluster'))+(clusterMoveIds.length?button('Cancel moving cluster','cancel-move-cluster'):'')+(data.shedClusterMoveBefore?button('Undo last cluster move','undo-cluster-move'):'')+(penMoveId?button('Cancel moving pen','cancel-move-pen'):'')+(data.shedPenMoveBefore?button('Undo last pen move','undo-move-pen'):'')+(data.shedPenShapesBeforeSquare?button('Undo pen alignment','undo-square-shed-pens'):''):'')+(mapPage==='shed'?'':button(image?'Replace reference image':'Add reference image','image')+(image?button('Remove image','remove-image'):'')):'')+'</div>'+
   (overview?'<p class="hint">North is up · Distances are schematic</p>':'')+
   (section==='shed'||overview||editing||image||zones.some(z=>z.shape)?drawBoard(zones,image,overview?1.25:undefined):'')+
   (editing&&!overview?'<h3>Locations</h3>'+
    locationRows.map(z=>'<div class="card row"><strong>'+esc(z.name)+'</strong><div>'+
    (mapFor(z)===mapPage?button('Edit details','zone',z.id)+(mapPage==='shed'&&z.kind==='Pen'&&(z.strawStorage||numberedShedPen(z))?button(z.strawStorage?'Restore pen':'Change to straw','toggle-straw',z.id):'')+(mapPage==='shed'&&z.kind==='Pen'&&z.shape?button(penMoveId===z.id?'Moving — drag on map':'Move pen','move-shed-pen',z.id):'')+button(z.shape?'Edit outline':'Draw outline','outline',z.id)+(!draft&&mapPage==='farm'&&!z.shape?button('Add separate image','separate-image',z.id):''):button('Open map','map-page',mapFor(z)))+
    '</div></div>').join(''):'')+
   (unplaced.length?'<h3>'+ (zones.some(z=>z.shape)?'Locations without outlines':'Locations')+'</h3><div class="map">'+unplaced.map(z=>'<section class="zone" data-zone="'+esc(z.id)+'" data-kind="'+esc(z.kind)+'"><small>'+esc(z.kind)+'</small><h3>'+esc(z.name)+'</h3>'+groupButtons(z)+'</section>').join('')+'</div>':'');
 }else if(tab==='Calves'){
  view.innerHTML='<h2>Calf register</h2><div class="actions">'+button('Add calf','calf','',true)+button('Assign calf range','assign-range')+(data.lastCalfRangeAssignment?button('Undo last range assignment','undo-range'):'')+button('Import daily note','import-calves')+button('2026 register details','register-details')+'</div>'+registerSummary()+'<input class="search" id="search" placeholder="Search ear tags" aria-label="Search ear tags" value="'+esc(query)+'"><div id="calf-list"></div>';renderCalves();
 }else if(tab==='Follow-ups'){
  const tasks=data.calves.flatMap(c=>outstanding(c).map(h=>({c,h}))).sort((a,b)=>a.h.follow.localeCompare(b.h.follow));
  const vaccinations=data.groups.filter(vaccinationStart).sort((a,b)=>vaccinationStart(a).localeCompare(vaccinationStart(b)));
  const groupTasks=vaccinations.map(g=>'<article class="card"><div class="row"><strong>'+esc(groupType(g)+' Group '+groupNumber(g)+' · '+g.name)+'</strong>'+button('Open group','open-group',g.id)+'</div><p class="'+(vaccinationDue(g)?'alert':'')+'">'+esc(vaccinationStatus(g)+' · '+vaccinationLabel(g))+'</p></article>').join('');
  view.innerHTML='<h2>Health follow-ups</h2><p class="hint">Due and upcoming calf checks and group vaccinations.</p>'+(groupTasks+tasks.map(({c,h})=>'<article class="card"><div class="row"><strong>Tag '+esc(c.tag)+'</strong>'+button('Open calf','open-calf',c.id)+'</div><p class="'+(due(h)?'alert':'')+'">'+(due(h)?'Due · ':'Scheduled · ')+esc(h.follow)+'</p><p>'+esc(h.note)+'</p>'+button('Mark checked','checked',c.id+'|'+h.id)+'</article>').join('')||'<p class="hint">No open follow-ups.</p>');
 }else{
  view.innerHTML='<h2>Records and backup</h2><p class="hint">Records live in this browser. Export a backup to keep a copy or transfer to another device.</p><div class="actions">'+button('Export backup','export','',true)+button('Restore backup','restore')+(localStorage.getItem(shedBackupKey)?button('Export pre-reset shed backup','export-shed-backup'):'')+button('Recover paddocks and groups','recover-farm')+'</div>'+farmRecoverySummary()+registerSummary()+'<h2>Deceased calves ('+data.calves.filter(c=>c.deathDate).length+')</h2>'+(data.calves.filter(c=>c.deathDate).sort((a,b)=>b.deathDate.localeCompare(a.deathDate)).map(c=>'<article class="card row"><div><strong>Tag '+esc(c.tag)+'</strong><p>'+esc(c.deathDate+' · '+(c.deathCause||'Cause not recorded'))+'</p></div>'+button('Edit record','edit-death',c.id)+'</article>').join('')||'<p class="hint">No deceased calves recorded.</p>')+'<h2>Group moves</h2>'+(data.moves.map((move,index)=>({move,index})).reverse().map(({move:m,index})=>'<article class="card"><strong>'+esc(m.group)+'</strong><p>'+esc(m.from)+' → '+esc(m.to)+' · '+m.count+' calves</p><small>'+esc(new Date(m.at).toLocaleString('en-AU'))+'</small><div class="actions">'+button('Delete move','delete-move',index)+'</div></article>').join('')||'<p class="hint">No group moves recorded.</p>');
 }
}
function mapTabs(pages,active){
 return pages.map(([page,name])=>'<button type="button" data-action="map-page" data-id="'+esc(page)+'" aria-pressed="'+(page===active)+'">'+esc(name)+'</button>').join('');
}
function mapFor(z){return z.mapArea??(z.separateImage?'location:'+z.id:z.kind==='Pen'?'shed':'farm')}
const groupTypes=['Dairy','Beef','Mixed'];
function groupType(g){
 return g.type??(/\bbeef\b/i.test(g.name)?'Beef':'Dairy');
}
function typeField(type){
 return field('Calf type',select('type',groupTypes.map(t=>option(t,t,type)).join('')));
}
function calfIcon(type){
 if(type==='Mixed')return calfIcon('Beef')+calfIcon('Dairy');
 const markings=type==='Dairy'?'<path fill="#fff" d="M9 8h5l2 3-2 5H9l-2-3zm9 0h5l1 3-3 3-4-2z"/>':'';
 return '<svg class="calf-icon" viewBox="0 0 32 24" aria-hidden="true"><path fill="#171c19" d="M6 9 4 6 2 7l3 5 1 5 2 1v5h3l1-5h7l1 5h3l1-7 4-1 3-3-1-4-3-1-1-3-3 2-2 3H6z"/>'+markings+'<circle cx="27" cy="10" r=".85" fill="#fff"/></svg>';
}
function groupNumber(g){
 const type=groupType(g);
 return data.groups.filter(group=>groupType(group)===type).indexOf(g)+1;
}
function groupButtons(z){
 if(z.strawStorage)return '';
 return data.groups.filter(g=>g.zone===z.id).map(g=>{
  const calves=groupCalves(g.id),checks=calves.flatMap(outstanding).filter(due).length;
  const type=groupType(g);
  const number=groupNumber(g);
  const vaccineAlert=vaccinationDue(g);
  const details=type+' Group '+number+' · '+g.name+' · '+groupHeadcount(g)+' calves'+(checks?' · '+checks+' checks due':'')+(vaccineAlert?' · '+vaccinationStatus(g):'');
  const calfChips=tab==='Map'&&mapPage==='shed'&&!editing?calves.map(c=>'<button type="button" class="calf-drag-chip" data-calf-drag="'+esc(c.id)+'" data-action="open-calf" data-id="'+esc(c.id)+'" title="Drag calf '+esc(c.tag)+' to dead calf bucket">'+esc(c.tag)+'</button>').join(''):'';
  return '<button type="button" class="group" data-action="open-group" data-group="'+esc(g.id)+'" data-id="'+esc(g.id)+'" title="'+esc(details)+'" aria-label="'+esc(details)+'">'+calfIcon(type)+'<span>'+number+'</span>'+(vaccineAlert?'<span class="alert" aria-hidden="true">!</span>':'')+'</button>'+calfChips;
 }).join('');
}
function pointsAttr(points){return points.map(([x,y])=>x+','+y).join(' ')}
function position([x,y]){return 'left:'+(x/10)+'%;top:'+(y/10)+'%'}
function labelPoint(shape){
 let area=0,centerX=0,centerY=0;
 shape.forEach(([x1,y1],i)=>{
  const [x2,y2]=shape[(i+1)%shape.length];
  const cross=x1*y2-x2*y1;
  area+=cross;
  centerX+=(x1+x2)*cross;
  centerY+=(y1+y2)*cross;
 });
 const centroid=area?[centerX/(3*area),centerY/(3*area)]:null;
 const ys=shape.map(p=>p[1]), min=Math.min(...ys),max=Math.max(...ys);
 const rows=[.5,.25,.75,.1,.9].map(fraction=>min+(max-min)*fraction);
 if(centroid)rows.unshift(centroid[1]);
 let best=[shape[0][0],shape[0][1]],width=0;
 for(const y of rows){
  const crossings=[];
  shape.forEach(([x1,y1],i)=>{
   const [x2,y2]=shape[(i+1)%shape.length];
   if((y1>y)!==(y2>y))crossings.push(x1+(x2-x1)*(y-y1)/(y2-y1));
  });
  crossings.sort((a,b)=>a-b);
  for(let i=0;i+1<crossings.length;i+=2){
   if(y===centroid?.[1]&&centroid[0]>crossings[i]&&centroid[0]<crossings[i+1])return centroid;
   const span=crossings[i+1]-crossings[i];
   if(span>width){width=span;best=[crossings[i]+span/2,y]}
  }
 }
 return best;
}
function overviewZones(zones){
 const main=zones.filter(z=>mapFor(z)==='farm');
 const separate=zones.filter(z=>z.separateImage);
 const south=separate.find(z=>z.id==='south'||z.name.trim().toLowerCase()==='south paddock');
 const calf=separate.find(z=>z.name.trim().toLowerCase()==='calf paddock')??separate.find(z=>z!==south)??south;
 const southZones=south?zones.filter(z=>mapFor(z)===mapFor(south)):[];
 if(southZones.length>1){
  const southern=fitOutlines(southZones,mapFor(south),[25,385,650,585]);
  const areas=southern.filter(z=>z.shape).map(z=>outlineArea(z.shape)).sort((a,b)=>a-b);
  const typicalArea=areas[Math.floor(areas.length/2)];
  const northern=fitOutlines(main,'farm',[105,45,470,270]).map(z=>{
   if(z.id!=='north'||!z.shape||!typicalArea)return z;
   const scale=Math.min(1,Math.sqrt(typicalArea/(outlineArea(z.shape))));
   const [cx,cy]=labelPoint(z.shape);
   return {...z,shape:z.shape.map(([x,y])=>[cx+(x-cx)*scale+40,cy+(y-cy)*scale-25])};
  });
  const right=separate.filter(z=>z!==south&&z!==calf);
  const northOutline=by(northern,'north')?.shape;
  const northY=northOutline?labelPoint(northOutline)[1]:150;
  const calfY=(northY+700)/2;
  const calfPage=calf&&calf!==south?mapFor(calf):null;
  const calfZones=calfPage?fitOutlines(zones.filter(z=>mapFor(z)===calfPage),calfPage,[650,calfY-190,285,290]):[];
  const height=390/Math.max(1,right.length);
  return [...northern,...southern,...calfZones,...right.flatMap((z,i)=>{
   const page=mapFor(z);
   return fitOutlines(zones.filter(location=>mapFor(location)===page),page,[695,575+i*height,280,height*.96]);
  })];
 }
 const others=separate.filter(z=>z!==calf);
 const columns=Math.min(3,others.length);
 return [
  ...fitOutlines(main,'farm',[25,40,515,others.length?505:560]).map(z=>
   z.id==='north'&&z.shape?{...z,shape:z.shape.map(([x,y])=>[x+40,y-25])}:z
  ),
  ...fitOutlines(calf?zones.filter(z=>mapFor(z)===mapFor(calf)):[],calf&&mapFor(calf),[545,others.length?500:525,430,others.length?240:420]),
  ...others.flatMap((z,i)=>{
   const width=930/columns;
   const height=210/Math.ceil(others.length/columns);
   return fitOutlines(zones.filter(location=>mapFor(location)===mapFor(z)),mapFor(z),[35+i%columns*width,755+Math.floor(i/columns)*height,width-15,height*.92]);
  })
 ];
}
function outlineArea(shape){
 return Math.abs(shape.reduce((sum,[x,y],i)=>{
  const [nextX,nextY]=shape[(i+1)%shape.length];
  return sum+x*nextY-y*nextX;
 },0))/2;
}
function fitOutlines(zones,page,[left,top,width,height]){
 const points=zones.flatMap(z=>z.shape??[]);
 if(!points.length)return zones;
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const minX=Math.min(...xs),minY=Math.min(...ys);
 const spanX=Math.max(...xs)-minX,spanY=Math.max(...ys)-minY;
 const aspect=(data.images?.[page]?.ratio??1.6)/1.25;
 const scale=Math.min(width/(spanX*aspect||1),height/(spanY||1));
 const x0=left+(width-spanX*aspect*scale)/2;
 const y0=top+(height-spanY*scale)/2;
 return zones.map(z=>z.shape?{...z,shape:z.shape.map(([x,y])=>[x0+(x-minX)*aspect*scale,y0+(y-minY)*scale])}:z);
}

function median(nums){const a=nums.slice().sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2}
function alignedShedShapes(pens){
 const boxes=pens.map(p=>{const xs=p.shape.map(v=>v[0]),ys=p.shape.map(v=>v[1]);return {id:p.id,l:Math.min(...xs),r:Math.max(...xs),t:Math.min(...ys),b:Math.max(...ys)}});
 const rows=[];
 for(const p of boxes.slice().sort((a,b)=>(a.t+a.b)-(b.t+b.b))){
  const y=(p.t+p.b)/2,h=p.b-p.t;
  let row=rows.find(row=>Math.abs(y-median(row.map(q=>(q.t+q.b)/2)))<=Math.max(15,Math.min(h,median(row.map(q=>q.b-q.t)))*.38));
  if(!row){row=[];rows.push(row)}row.push(p);
 }
 for(const row of rows)if(row.length>1){const top=median(row.map(p=>p.t)),bottom=median(row.map(p=>p.b));for(const p of row){p.t=top;p.b=bottom}}
 const edges=boxes.flatMap(p=>[{p,k:'l',v:p.l},{p,k:'r',v:p.r}]).sort((a,b)=>a.v-b.v),clusters=[];
 for(const e of edges){let cluster=clusters.find(c=>Math.abs(median(c.map(v=>v.v))-e.v)<=15);if(!cluster){cluster=[];clusters.push(cluster)}cluster.push(e)}
 for(const c of clusters)if(c.length>1){const x=median(c.map(e=>e.v));for(const e of c)e.p[e.k]=x}
 return boxes.filter(p=>p.r>p.l+3&&p.b>p.t+3).map(p=>({id:p.id,shape:[[p.l,p.t],[p.r,p.t],[p.r,p.b],[p.l,p.b]]}));
}
function numberedShedPen(zone){
 return zone.kind==='Pen'&&mapFor(zone)==='shed'&&(zone.strawOrder!=null||/^(?:Pen\s*)?\d+$/i.test(zone.name.trim()));
}
function renumberShedPens(records){
 const pens=records.zones.filter(numberedShedPen);
 for(const pen of pens)if(pen.strawOrder==null)pen.strawOrder=Number(pen.name.match(/\d+/)[0]);
 pens.sort((a,b)=>a.strawOrder-b.strawOrder);
 let number=1;
 for(const pen of pens)pen.name=pen.strawStorage?'Straw':'Pen '+number++;
}

function savePenNumberingUndo(records){
 records.shedNumberingUndo=records.zones.filter(numberedShedPen).map(({id,name,strawOrder,strawStorage})=>({id,name,strawOrder,strawStorage}));
}
function fixPenNumberingForm(){
 const pens=data.zones.filter(numberedShedPen).sort((a,b)=>(a.strawOrder??Number(a.name.match(/\d+/)?.[0]))-(b.strawOrder??Number(b.name.match(/\d+/)?.[0])));
 if(!pens.length){say('No numbered pens to fix.');return}
 const fields=pens.map((pen,i)=>{
  const preview=pen.shape?'<svg viewBox="0 0 1000 1000" width="52" height="40" aria-hidden="true" style="background:#e6ebdc;vertical-align:middle"><polygon fill="#375946" points="'+pointsAttr(pen.shape)+'"/></svg> ':'';
  return '<div class="pen-order-row">'+preview+field(pen.name,input('order-'+pen.id,i+1,'required type="number" min="1" max="'+pens.length+'" step="1"'))+'</div>';
 }).join('');
 show('Fix pen numbering','<p>Set the order of the pens and straw areas. Use each position once. Straw areas keep their place in the order and are skipped when assigning pen numbers.</p>'+fields,values=>{
  const order=pens.map(pen=>Number(values['order-'+pen.id]));
  if(new Set(order).size!==pens.length||order.some(n=>!Number.isInteger(n)||n<1||n>pens.length))return error('Use each position from 1 to '+pens.length+' once.');
  return commit(records=>{
   savePenNumberingUndo(records);
   pens.forEach((pen,i)=>{by(records.zones,pen.id).strawOrder=order[i]});
   renumberShedPens(records);
  },'Pen numbering updated.');
 },'Save numbering');
}

function shedFrame(outlines,aspect){
 const points=outlines.flat();
 if(!points.length)return [0,0,1000,1000];
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 const height=Math.min(1000,Math.max(120,(bottom-top)*1.26));
 const width=Math.min(1000,Math.max(120,(right-left)*1.26,height*.75/aspect));
 const x=Math.max(0,Math.min(1000-width,(left+right-width)/2));
 const y=Math.max(0,Math.min(1000-height,(top+bottom-height)/2));
 return [x,y,width,height];
}
function drawBoard(zones,image,aspect=image?.ratio??1.6){
 const footprint=shedFootprint();
 const shed=mapPage==='shed';
 const heightScale=shed?(data.shedHeightScale??1):1;
 aspect/=heightScale;
 const overview=mapPage==='overview';
 const active=draft&&(shed&&draft.id===footprint.id?footprint:by(zones,draft.id));
 const shedMarker=overview&&fitOutlines([footprint],'shed',[760,45,190,140])[0];
 const baseShed=shedMarker?.shape??(overview?[[760,45],[950,45],[950,185],[760,185]]:null);
 const baseLabel=baseShed?labelPoint(baseShed):[855,115];
 const offset=shedPlacement??data.shedPosition??[0,0];
 const movePoint=([x,y])=>[x+offset[0],y+offset[1]];
 const rawShell=baseShed?.map(movePoint)??(shed&&active?.id!==footprint.id?footprint.shape:null);
 const shell=overview?layoutShape('shed',rawShell):rawShell;
 const visible=zones.filter(z=>z.shape&&z.id!==active?.id).map(z=>overview?{...z,shape:layoutShape(z.id,z.shape)}:z);
 const focused=shed&&!data.simpleShedV2&&!editing&&!draft&&Boolean(shell||visible.length);
 const [x,y,width,height]=focused?shedFrame([shell??[],...visible.map(z=>z.shape)],aspect):[0,0,1000,1000];
 const frameAspect=aspect*width/height;
 const framePoint=([px,py])=>[(px-x)*1000/width,(py-y)*1000/height];
 const [columns,baseRows]=shed&&data.simpleShedV2?[SC,SR]:shedGridSizes[shedGridSize];
 const rows=shed&&data.simpleShedV2?SR:baseRows*heightScale;
 const gridControl=shed&&editing?'<div class="actions">'+field('Grid spacing', '<select id="shed-grid-size">'+Object.keys(shedGridSizes).map(size=>option(size,size,shedGridSize)).join('')+'</select>')+(!draft&&heightScale===1?button('Extend grid down','extend-shed-grid'):'')+'</div>':'';
 const imageStyle=focused?' style="left:'+(-100*x/width)+'%;top:'+(-100*y/height)+'%;width:'+(100000/width)+'%;height:'+(100000/height)+'%"':'';
 const toolbar=clusterMoveIds.length&&!active?'<p class="hint"><strong>Move cluster:</strong> drag any highlighted pen to move the whole selected cluster. The spacing, shapes and calf records are preserved.</p>':penMoveId&&!active?'<p class="hint"><strong>Move pen:</strong> touch and drag the highlighted pen outline to its correct position. Its shape and calves will stay unchanged. Tap Cancel moving pen to stop.</p>':active?'<p class="hint"><strong>'+esc(active.name)+'</strong> · '+(draft.vertex==null?'Tap the map to add corners, or tap a corner to move or remove it.':'Tap the new position for corner '+(draft.vertex+1)+'.')+'</p><div class="actions">'+button('Save outline','save-outline','',true)+button('Undo last corner','undo-point')+(draft.vertex==null?'':button('Remove selected corner','remove-point'))+button('Redraw','redraw')+button('Cancel','cancel-outline')+'</div>':'';
 const calfPaddock=shed&&!editing&&!draft?data.zones.find(z=>z.kind==='Paddock'&&z.name.trim().toLowerCase()==='calf paddock'):null;
 const paddockDrop=calfPaddock?'<div class="shed-north-area"><div class="north-caption">NORTH · OUTSIDE SHED</div><section class="calf-paddock-drop zone" data-zone="'+esc(calfPaddock.id)+'" data-kind="Paddock" aria-label="Calf Paddock · drop group here"><strong>Calf Paddock</strong><small>Drop groups here</small>'+groupButtons(calfPaddock)+'</section></div>':'';
 const deadBucket=shed&&!editing&&!draft?'<div class="dead-bucket-row"><section class="dead-bucket" id="dead-calf-bucket" aria-label="Deceased calf bucket"><span aria-hidden="true">🪣</span><strong>Dead calves</strong><small>Drop individual calf here</small></section></div>':'';
  return toolbar+gridControl+paddockDrop+deadBucket+'<div class="board'+(active?' drawing':'')+(focused?' focused-shed':'')+(shed&&(data.simpleShedV2||editing||!visible.length)?' shed-grid':'')+'" id="board" data-map="'+mapPage+'" style="--aspect:'+frameAspect+';--grid-width:'+(100/columns)+'%;--grid-height:'+(100/rows)+'%">'+(image?'<img alt="" src="'+esc(image.src)+'"'+imageStyle+'>':'')+
 '<svg viewBox="'+[x,y,width,height].join(' ')+'" preserveAspectRatio="none" aria-hidden="true">'+(shell?'<polygon class="shed-footprint"'+(overview?' id="overview-shed"':'')+' points="'+pointsAttr(shell)+'"/>':'')+visible.map(z=>'<polygon data-zone="'+esc(z.id)+'"'+(penMoveId===z.id||clusterMoveIds.includes(z.id)?' class="move-pen-target"':z.strawStorage?' class="straw-zone"':'')+' points="'+pointsAttr(z.shape)+'"/>').join('')+
 (active?'<'+(draft.points.length>=3?'polygon':'polyline')+' class="draft'+(active.id===footprint.id?' shed-outline-draft':'')+'" points="'+pointsAttr(draft.points)+'"/>':'')+'</svg>'+
 (overview?'<div class="label shed-link" style="'+position(labelPoint(shell))+'">'+(editing?'<button type="button" data-layout-move="shed">Move shed</button>':button('Shed','map-page','shed'))+'</div>':'')+
 visible.map(z=>'<div class="label" data-zone="'+esc(z.id)+'" style="'+position(framePoint(labelPoint(z.shape)))+'"><span class="zone-name">'+esc(z.strawStorage?'STRAW':z.name)+'</span>'+(!draft?groupButtons(z):'')+'</div>').join('')+
 (overview&&editing?[...visible,{id:'shed',shape:shell}].filter(z=>z.shape).map(z=>layoutHandles(z)).join(''):'')+
 (active?draft.points.map((p,i)=>'<button type="button" class="vertex" data-action="vertex" data-id="'+i+'" aria-label="Move corner '+(i+1)+'" aria-pressed="'+(draft.vertex===i)+'" style="'+position(p)+'">'+'</button>').join(''):'')+'</div>';
}
// Cluster drag moves the original outlines as one rigid block.
document.addEventListener('pointerdown',e=>{
 if(!clusterMoveIds.length||!editing||mapPage!=='shed'||!e.isPrimary)return;
 const polygon=e.target.closest('#board polygon[data-zone]');
 if(!polygon||!clusterMoveIds.includes(polygon.dataset.zone))return;
 const board=$('board');if(!board)return;
 const originals=clusterMoveIds.map(id=>by(data.zones,id)).filter(z=>z&&Array.isArray(z.shape)).map(z=>({id:z.id,shape:structuredClone(z.shape)}));
 if(!originals.length)return;
 e.preventDefault();e.stopPropagation();
 const rect=board.getBoundingClientRect(),vb=board.querySelector('svg').viewBox.baseVal;
 const points=originals.flatMap(p=>p.shape);
 clusterMoveDrag={pointer:e.pointerId,x:e.clientX,y:e.clientY,rect,vw:vb.width,vh:vb.height,originals,
 minX:Math.min(...points.map(p=>p[0])),maxX:Math.max(...points.map(p=>p[0])),
 minY:Math.min(...points.map(p=>p[1])),maxY:Math.max(...points.map(p=>p[1]))};
 polygon.setPointerCapture?.(e.pointerId);
},{capture:true});
document.addEventListener('pointermove',e=>{
 const d=clusterMoveDrag;if(!d||e.pointerId!==d.pointer)return;
 e.preventDefault();
 const dx=Math.max(-d.minX,Math.min(1000-d.maxX,(e.clientX-d.x)*d.vw/d.rect.width));
 const dy=Math.max(-d.minY,Math.min(1000-d.maxY,(e.clientY-d.y)*d.vh/d.rect.height));
 d.dx=dx;d.dy=dy;
 for(const p of d.originals){
  const poly=[...document.querySelectorAll('#board polygon[data-zone]')].find(el=>el.dataset.zone===p.id);
  if(poly)poly.setAttribute('transform','translate('+dx+' '+dy+')');
  const label=[...document.querySelectorAll('#board .label[data-zone]')].find(el=>el.dataset.zone===p.id);
  if(label)label.style.transform='translate('+dx*d.rect.width/d.vw+'px,'+dy*d.rect.height/d.vh+'px)';
 }
},{capture:true});
function finishClusterMove(e){
 const d=clusterMoveDrag;if(!d||e.pointerId!==d.pointer)return;
 clusterMoveDrag=null;
 if(e.type==='pointercancel'){render();return}
 const dx=Math.round(d.dx||0),dy=Math.round(d.dy||0);
 if(!dx&&!dy){render();return}
 clusterMoveIds=[];
 commit(records=>{
  records.shedClusterMoveBefore=d.originals;
  for(const old of d.originals){const pen=by(records.zones,old.id);if(pen)pen.shape=old.shape.map(([x,y])=>[x+dx,y+dy]);}
 },'Pen cluster moved. Relative pen positions preserved; Undo last cluster move is available.');
}
document.addEventListener('pointerup',finishClusterMove,true);
document.addEventListener('pointercancel',finishClusterMove,true);
// In Move Pen mode, translate the complete outline; do not move its corners separately.
document.addEventListener('pointerdown',e=>{
 if(!penMoveId||!editing||mapPage!=='shed'||!e.isPrimary)return;
 const polygon=e.target.closest('polygon[data-zone]');
 if(!polygon||polygon.dataset.zone!==penMoveId)return;
 const board=$('board'),pen=by(data.zones,penMoveId);
 if(!board||!pen||!Array.isArray(pen.shape))return;
 e.preventDefault();e.stopPropagation();
 const bounds=board.getBoundingClientRect();
 const xs=pen.shape.map(p=>p[0]),ys=pen.shape.map(p=>p[1]);
 penMoveDrag={id:pen.id,pointer:e.pointerId,x:e.clientX,y:e.clientY,bounds,polygon,original:structuredClone(pen.shape),
  minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};
 polygon.setPointerCapture?.(e.pointerId);
},{capture:true});
document.addEventListener('pointermove',e=>{
 const d=penMoveDrag;if(!d||e.pointerId!==d.pointer)return;
 e.preventDefault();
 const dx=Math.max(-d.minX,Math.min(1000-d.maxX,((e.clientX-d.x)/d.bounds.width)*1000));
 const dy=Math.max(-d.minY,Math.min(1000-d.maxY,((e.clientY-d.y)/d.bounds.height)*1000));
 d.dx=dx;d.dy=dy;
 d.polygon.setAttribute('transform','translate('+dx+' '+dy+')');
 const label=[...document.querySelectorAll('#board .label[data-zone]')].find(el=>el.dataset.zone===d.id);
 if(label)label.style.transform='translate('+dx*d.bounds.width/1000+'px,'+dy*d.bounds.height/1000+'px)';
},{capture:true});
function finishPenMove(e){
 const d=penMoveDrag;if(!d||e.pointerId!==d.pointer)return;
 penMoveDrag=null;
 if(e.type==='pointercancel'){render();return}
 const dx=Math.round(d.dx||0),dy=Math.round(d.dy||0);
 if(!dx&&!dy){render();return}
 penMoveId=null;
 commit(records=>{
  const pen=by(records.zones,d.id);
  if(!pen)return;
  records.shedPenMoveBefore={id:d.id,shape:d.original};
  pen.shape=d.original.map(([x,y])=>[x+dx,y+dy]);
 },'Pen moved without changing its outline. Undo last pen move is available.');
}
document.addEventListener('pointerup',finishPenMove,true);
document.addEventListener('pointercancel',finishPenMove,true);
function recordPoint(e,board){
 const r=board.getBoundingClientRect();
 const point=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map((value,axis)=>{
  const fraction=Math.min(1,Math.max(0,value));
  const steps=mapPage==='shed'?shedGridSizes[shedGridSize][axis]*(axis===1?(data.shedHeightScale??1):1):1000;
  return Math.round(fraction*steps)*1000/steps;
 });
 if(draft.vertex==null){
  if(draft.points.length>=100){say('This outline has reached 100 corners.');return}
  draft.points.push(point);
 }else{draft.points[draft.vertex]=point;draft.vertex=null}
 render();
}
document.addEventListener('change',e=>{
 if(e.target.id!=='shed-grid-size'||!Object.hasOwn(shedGridSizes,e.target.value))return;
 shedGridSize=e.target.value;
 render();
 $('shed-grid-size').focus({preventScroll:true});
});
function renderCalves(){
 $('calf-list').innerHTML=data.calves.filter(c=>c.tag.toLowerCase().includes(query.trim().toLowerCase())).map(c=>'<div class="card row"><div><strong>Tag '+esc(c.tag)+'</strong><p>'+esc(c.deathDate?'Deceased '+c.deathDate:c.weaned?'Weaned '+c.weaned:by(data.groups,c.group)?.name??'Ungrouped')+'</p><p>'+esc((c.type==='Beef'?'Beef':c.type==='Dairy'?'Friesian heifer':'Calf')+' · Born '+(c.birth||'unknown')+(c.birthBasis&&c.birthBasis!=='Dated note'?' (estimated)':''))+'</p></div>'+button('Open calf','open-calf',c.id)+'</div>').join('')||'<p class="hint">No matching calf records.</p>';
}
function show(title,body,onSave,saveLabel='Save'){
 const dialog=$('dialog');
 if(dialog.open)dialog.close();
 dialog.innerHTML='<h2>'+esc(title)+'</h2><form>'+body+'<div class="actions">'+(onSave?'<button class="primary">'+esc(saveLabel)+'</button>':'')+button(onSave?'Cancel':'Close','close')+'</div><p id="form-error" role="alert"></p></form>';
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();if(onSave?.(Object.fromEntries(new FormData(e.target))))dialog.close()};
 dialog.showModal();
}
function error(message){$('form-error').textContent=message;return false}
function move(groupId,zoneId,settings={}){
 const g=by(data.groups,groupId),z=by(data.zones,zoneId);
 if(!g||!z||g.zone===z.id)return false;
 const entry={group:g.name,from:by(data.zones,g.zone).name,to:z.name,count:settings.headcount===null?groupCalves(g.id).length:settings.headcount??groupHeadcount(g),at:new Date().toISOString()};
 return commit(d=>{const group=by(d.groups,groupId);Object.assign(group,settings,{zone:zoneId});d.moves.push(entry)},g.name+' moved to '+z.name+'.');
}

function recordDeceased(calfId,existing=false){
 const calf=by(data.calves,calfId);if(!calf)return;
 show((existing?'Edit deceased record · ':'Record deceased calf · ')+calf.tag,
 '<p>Calf '+esc(calf.tag)+' · history is retained.</p>'+
 field('Date of death',input('deathDate',calf.deathDate||today(),'type="date" required max="'+today()+'"'))+
 field('Cause of death','<textarea name="deathCause" required placeholder="Cause of death, or Unknown">'+esc(calf.deathCause??'')+'</textarea>'),v=>{
  if(!v.deathDate||v.deathDate>today())return error('Enter a date on or before today.');
  v.deathCause=v.deathCause.trim();
  if(!v.deathCause)return error('Enter a cause of death, or Unknown.');
  return commit(d=>{const c=by(d.calves,calfId);const wasActive=!c.deathDate&&!c.weaned;c.deathDate=v.deathDate;c.deathCause=v.deathCause;if(wasActive){const g=by(d.groups,c.group);if(g&&g.headcount!=null&&g.headcount>0)g.headcount--;}},'Deceased calf '+calf.tag+' recorded.');
 },existing?'Save changes':'Confirm deceased calf');
}
function penCalfPicker(zoneId,keepMultiple=false){
 const zone=by(data.zones,zoneId);
 if(!zone||zone.kind!=='Pen'||zone.strawStorage||editing)return;
 if(!keepMultiple)penMultiAdd=false;
 const body='<p>Search for an existing calf by ear tag. Selecting it adds the calf to the existing pen group in '+esc(zone.name)+'.</p>'+
  field('Calf number', '<input id="pen-calf-search" class="search" type="search" inputmode="numeric" autocomplete="off" placeholder="Enter calf ear tag" aria-label="Search calf number">')+
  '<label class="multi-pen-option"><input id="pen-multiple" type="checkbox"'+(penMultiAdd?' checked':'')+'> Add multiple calves</label>'+ '<div id="pen-calf-results" aria-live="polite"></div>';
 show('Add calf to '+zone.name,body);
 const inputEl=$('pen-calf-search');
 const renderMatches=()=>{
  const term=inputEl.value.trim().toLowerCase();
  const matches=term?data.calves.filter(c=>!c.weaned&&!c.deathDate&&String(c.tag).toLowerCase().includes(term)).slice(0,30):[];
  $('pen-calf-results').innerHTML=!term?'<p class="hint">Enter a calf number to search.</p>':
   matches.length?matches.map(c=>{
    const group=by(data.groups,c.group),location=group&&by(data.zones,group.zone);
    return '<div class="card row"><span><strong>Tag '+esc(c.tag)+'</strong><small> · '+esc(location?.name??'Ungrouped')+'</small></span>'+button('Add to pen','pen-assign-calf',zoneId+'|'+c.id)+'</div>';
   }).join(''):'<p class="hint">No matching active calf found.</p>';
 };
 $('pen-multiple').addEventListener('change',e=>{penMultiAdd=e.target.checked});
 inputEl.addEventListener('input',renderMatches);
 renderMatches();
 inputEl.focus();
}
function assignExistingCalfToPen(zoneId,calfId){
 const zone=by(data.zones,zoneId),calf=by(data.calves,calfId);
 if(!zone||zone.kind!=='Pen'||zone.strawStorage||!calf||calf.weaned||calf.deathDate){say('That active calf or pen is no longer available.');return}
 const original=by(data.groups,calf.group);
 if(original?.zone===zoneId){if(penMultiAdd)penCalfPicker(zoneId,true);else $('dialog').close();say('Calf '+calf.tag+' is already in '+zone.name+'.');return}
 const groupsInPen=data.groups.filter(g=>g.zone===zoneId);
 const target=groupsInPen.find(g=>g.autoPenGroup)||groupsInPen[0];
 const newGroupId=target?.id??id();
 const groupName=target?.name??('Pen group - '+zone.name);
 const saved=commit(d=>{
  const c=by(d.calves,calfId);
  if(!target)d.groups.push({id:newGroupId,name:groupName,type:c.type==='Beef'?'Beef':'Dairy',zone:zoneId,autoPenGroup:true});
  c.group=newGroupId;
  d.moves.push({group:groupName,from:original?by(data.zones,original.zone)?.name??'Unknown':'Ungrouped',to:zone.name,count:1,at:new Date().toISOString()});
 },'Calf '+calf.tag+' added to '+zone.name+' · '+groupName+'.');
 if(saved){if(penMultiAdd)penCalfPicker(zoneId,true);else $('dialog').close();}
}
function extendShedGrid(records){
 const halveHeight=shape=>shape.map(([x,y])=>[x,y/2]);
 for(const zone of records.zones){
  if(mapFor(zone)==='shed'&&zone.shape)zone.shape=halveHeight(zone.shape);
 }
 if(records.shedOutline)records.shedOutline=halveHeight(records.shedOutline);
 for(const entry of [records.shedPenMoveBefore,...(records.shedClusterMoveBefore??[]),...(records.shedPenShapesBeforeSquare??[])]){
  if(entry?.shape)entry.shape=halveHeight(entry.shape);
 }
 records.shedHeightScale=2;
}
function resetShedLayout(records){
 const shedIds=new Set(records.zones.filter(zone=>mapFor(zone)==='shed').map(zone=>zone.id));
 const shedGroups=new Set(records.groups.filter(group=>shedIds.has(group.zone)).map(group=>group.id));
 records.zones=records.zones.filter(zone=>!shedIds.has(zone.id));
 records.groups=records.groups.filter(group=>!shedGroups.has(group.id));
 for(const calf of records.calves)if(shedGroups.has(calf.group))calf.group='';
 if(records.images)delete records.images.shed;
 if(records.layout){
  delete records.layout.shed;
  for(const zoneId of shedIds)delete records.layout[zoneId];
 }
 const range=records.lastCalfRangeAssignment;
 if(range&&(range.assignments.some(row=>shedGroups.has(row.before)||shedGroups.has(row.after))||
  range.counts.some(row=>shedGroups.has(row.id))))delete records.lastCalfRangeAssignment;
 for(const prop of ['shedOutline','shedPosition','shedNumberingUndo','shedClusterMoveBefore','shedPenMoveBefore','shedPenShapesBeforeSquare'])delete records[prop];
 records.shedReset=true;
}
function resetShedForm(){
 if(storageLoadFailed){say('Restore your saved records before resetting the shed.');return}
 show('Reset shed layout','<p>Remove all shed pens, the shed outline and its reference photo. Calves in shed groups return to Ungrouped in the register. Paddock and yard groups stay in place.</p><p>A pre-reset backup will be available in Records.</p>',()=>{
  try{localStorage.setItem(shedBackupKey,JSON.stringify(data));}
  catch{return error('Could not save the pre-reset backup. The shed layout is unchanged.');}
  draft=null;clusterMoveIds=[];clusterMoveDrag=null;penMoveId=null;penMoveDrag=null;shedPlacement=null;
  return commit(resetShedLayout,'Shed cleared. Choose Add pen to draw on the grid.');
 },'Reset shed');
}
function cancelPenHold(){if(penHoldTimer!==null)clearTimeout(penHoldTimer);penHoldTimer=null;penHoldStart=null}
document.addEventListener('pointerdown',e=>{
 if(tab!=='Map'||mapPage!=='shed'||editing||draft||!e.isPrimary||e.button!==0)return;
 if(e.target.closest('button:not(.group),[data-layout-resize],[data-layout-move]'))return;
 const target=e.target.closest('[data-zone]');
 const zone=target&&by(data.zones,target.dataset.zone);
 if(!zone||zone.kind!=='Pen'||zone.strawStorage)return;
 cancelPenHold();
 penHoldTriggered=false;
 penHoldStart={pointer:e.pointerId,x:e.clientX,y:e.clientY,zoneId:zone.id};
 penHoldTimer=setTimeout(()=>{
  const targetZone=penHoldStart?.zoneId;
  cancelPenHold();
  if(!targetZone)return;
  penHoldTriggered=true;
  drag=null;
  penCalfPicker(targetZone);
 },550);
});
document.addEventListener('pointermove',e=>{
 if(penHoldStart?.pointer===e.pointerId&&Math.hypot(e.clientX-penHoldStart.x,e.clientY-penHoldStart.y)>12)cancelPenHold();
});
for(const eventName of ['pointerup','pointercancel','scroll'])document.addEventListener(eventName,cancelPenHold,true);
document.addEventListener('contextmenu',e=>{
 const z=e.target.closest('[data-zone]');
 if(tab==='Map'&&mapPage==='shed'&&!editing&&z&&by(data.zones,z.dataset.zone)?.kind==='Pen'&&!by(data.zones,z.dataset.zone)?.strawStorage){
  e.preventDefault();
  if(!penHoldTriggered){cancelPenHold();penCalfPicker(z.dataset.zone)}
 }
});

function parseDailyNote(note,year){
 const rows=[],review=[],seen=new Set(data.calves.map(c=>c.tag.toLowerCase()));
 let birth='',truck=0,duplicates=0;
 for(const raw of note.split(/\r?\n/)){
  const line=raw.trim();
  if(!line)continue;
  const heading=line.match(/^(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{4}))?(?=$|[.\s])/);
  if(heading){
   const [,day,month,explicitYear]=heading;
   const date=(explicitYear??year)+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
   const check=new Date(date+'T00:00:00Z');
   birth=Number.isFinite(+check)&&check.toISOString().slice(0,10)===date&&date<=today()?date:'';
   if(!birth)review.push(line);
   continue;
  }
  if(line.includes('🚛')){truck++;continue}
  const match=line.match(/^(\d+)\s*[-–—]\s*[HB]\d*\b[.\s]*(.*?)\s*(🐄|🥩)\uFE0F?\s*(\d+)(?:\s|\.|$)(.*)$/iu);
  if(!match||!birth){review.push(line);continue}
  const [,,before,icon,tag,after]=match;
  if(seen.has(tag)){duplicates++;continue}
  seen.add(tag);
  rows.push({tag,dam:'',birth,type:icon==='🐄'?'Dairy':'Beef',notes:[before.trim(),after.trim()].filter(Boolean).join(' ')});
 }
 return {rows,review,truck,duplicates};
}
function importCalves(){
 const groupOptions=type=>option('','Ungrouped','')+data.groups.filter(g=>[type,'Mixed'].includes(groupType(g))).map(g=>option(g.id,g.name,'')).join('');
 show('Import daily calf note',field('Daily note','<textarea name="note" required></textarea>')+
  field('Year for dates without a year',input('year',today().slice(0,4),'type="number" min="1900" max="'+today().slice(0,4)+'" required'))+
  field('Dairy group',select('dairy',groupOptions('Dairy')))+field('Beef group',select('beef',groupOptions('Beef'))),v=>{
  const {rows,review,truck,duplicates}=parseDailyNote(v.note,v.year);
  const summary='<p>'+rows.length+' ready · '+truck+' truck rows skipped · '+duplicates+' duplicate tags skipped</p>';
  const needsReview=review.length?'<h3>Skipped for review</h3><ul>'+review.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul>':'';
  const list='<ul>'+rows.map(c=>'<li>'+esc(c.type+' '+c.tag+' · '+c.birth+(c.notes?' · '+c.notes:''))+'</li>').join('')+'</ul>';
  show('Preview calf import',summary+list+needsReview,rows.length?()=>{
   const existing=new Set(data.calves.map(c=>c.tag.toLowerCase()));
   const newRows=rows.filter(c=>!existing.has(c.tag.toLowerCase()));
   return commit(d=>{
    for(const calf of newRows)d.calves.push({...calf,id:id(),group:calf.type==='Dairy'?v.dairy:v.beef,weaned:'',health:[]});
   },newRows.length+' calf records added.');
  }:null,'Import '+rows.length+' calves');
  return false;
 },'Preview import');
}
function calfForm(c,group=c?.group??''){
 show(c?'Edit calf':'Add calf',field('Ear tag',input('tag',c?.tag,'required maxlength="40"'))+field('Birth date',input('birth',c?.birth||(!c?today():''),'type="date" max="'+today()+'"'))+field('Dam tag',input('dam',c?.dam,'maxlength="40"'))+field('Group',select('group',option('','Ungrouped',group)+data.groups.map(g=>option(g.id,g.name,group)).join('')))+field('Weaned date',input('weaned',c?.weaned,'type="date" max="'+today()+'"'))+field('Notes','<textarea name="notes">'+esc(c?.notes)+'</textarea>'),v=>{
  v.tag=v.tag.trim();
  if(!v.tag)return error('Enter an ear tag.');
  if(data.calves.some(r=>r.id!==c?.id && r.tag.toLowerCase()===v.tag.toLowerCase()))return error('That ear tag already exists.');
  if(v.birth&&v.weaned&&v.weaned<v.birth)return error('Weaning date must be on or after the birth date.');
  return commit(d=>{if(c)Object.assign(by(d.calves,c.id),v);else d.calves.push({...v,id:id(),health:[]})},'Calf saved.');
 });
}
document.addEventListener('input',e=>{if(e.target.id==='search'){query=e.target.value;renderCalves()}});
let vaccineSwipeX=null;
document.addEventListener('touchstart',e=>{
 const row=e.target.closest('.vaccine-swipe');if(!row)return;
 vaccineSwipeX={row,x:e.touches[0].clientX,y:e.touches[0].clientY};
},{passive:true});
document.addEventListener('touchend',e=>{
 if(!vaccineSwipeX)return;
 const {row,x,y}=vaccineSwipeX;vaccineSwipeX=null;
 const t=e.changedTouches[0],dx=t.clientX-x,dy=t.clientY-y;
 if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)row.classList.toggle('revealed',dx<0);
},{passive:true});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b){const board=e.target.closest('#board');if(draft&&board)recordPoint(e,board);return}
 const a=b.dataset.action,k=b.dataset.id;
 if(a==='tab'){cancelPenHold();clusterMoveIds=[];clusterMoveDrag=null;penMoveId=null;penMoveDrag=null;draft=null;shedPlacement=null;tab=k;render();return}
 if(a==='close'){$('dialog').close();return}
 if(a==='extend-shed-grid'){
  if(!editing||mapPage!=='shed'||draft||data.shedHeightScale===2)return;
  penMoveId=null;penMoveDrag=null;clusterMoveIds=[];clusterMoveDrag=null;
  commit(extendShedGrid,'Shed grid extended down.');return;
 }
 if(a==='reset-shed'){resetShedForm();return}
 if(a==='layout'){draft=null;clusterMoveIds=[];clusterMoveDrag=null;penMoveId=null;penMoveDrag=null;shedPlacement=null;editing=!editing;render();return}


 if(a==='move-pen-cluster'){
  const pens=data.zones.filter(z=>z.kind==='Pen'&&mapFor(z)==='shed'&&Array.isArray(z.shape)&&z.shape.length>=3);
  if(pens.length<2){say('At least two drawn pens are needed.');return}
  show('Select pen cluster','<p>Select all the pens in one block, without selecting pens on the other side of the alleyway.</p><div class="shed-pen-choices">'+pens.map(z=>'<label><input type="checkbox" class="cluster-choice" value="'+esc(z.id)+'"> '+esc(z.name)+'</label>').join('')+'</div>',()=>{
   const chosen=[...$('dialog').querySelectorAll('.cluster-choice:checked')].map(el=>el.value);
   if(chosen.length<2)return error('Select two or more pens in the cluster.');
   draft=null;penMoveId=null;clusterMoveIds=chosen;render();$('board')?.scrollIntoView({block:'nearest'});return true;
  },'Move selected pens');return;
 }
 if(a==='cancel-move-cluster'){clusterMoveIds=[];clusterMoveDrag=null;render();return}
 if(a==='undo-cluster-move'){
  const prior=data.shedClusterMoveBefore;if(!prior?.length)return;
  clusterMoveIds=[];clusterMoveDrag=null;
  commit(d=>{for(const old of prior){const z=by(d.zones,old.id);if(z)z.shape=structuredClone(old.shape)}delete d.shedClusterMoveBefore},'Cluster move undone.');return;
 }
 if(a==='move-shed-pen'){
  const pen=by(data.zones,k);
  if(!pen||pen.kind!=='Pen'||mapFor(pen)!=='shed'||!Array.isArray(pen.shape))return;
  draft=null;penMoveId=k;render();$('board')?.scrollIntoView({block:'nearest'});return;
 }
 if(a==='cancel-move-pen'){penMoveId=null;penMoveDrag=null;render();return}
 if(a==='undo-move-pen'){
  if(!data.shedPenMoveBefore)return;
  const original=data.shedPenMoveBefore;
  penMoveId=null;penMoveDrag=null;
  commit(d=>{const pen=by(d.zones,original.id);if(pen)pen.shape=original.shape;delete d.shedPenMoveBefore},'Last pen move undone.');return;
 }
 if(a==='align-selected-shed-pens'){
  const pens=data.zones.filter(z=>z.kind==='Pen'&&mapFor(z)==='shed'&&Array.isArray(z.shape)&&z.shape.length>=3)
    .sort((a,b)=>(Number(a.name.match(/\\d+/)?.[0])||999)-(Number(b.name.match(/\\d+/)?.[0])||999));
  if(pens.length<2){say('At least two drawn pens are needed for alignment.');return}
  const choices='<p>Choose the direction, then select only pens that should share the same edges. Unselected pens will not move.</p>'+
   '<fieldset style="margin:10px 0;padding:10px;border:1px solid #9aab99;border-radius:8px"><legend>Alignment direction</legend>'+
   '<label style="display:block;margin:5px 0"><input type="radio" name="shed-align-direction" value="horizontal" checked> Horizontal — line up top and bottom edges</label>'+
   '<label style="display:block;margin:5px 0"><input type="radio" name="shed-align-direction" value="vertical"> Vertical — line up left and right edges</label></fieldset>'+
   '<div class="shed-pen-choices">'+pens.map(z=>'<label><input type="checkbox" class="align-choice" value="'+esc(z.id)+'"> '+esc(z.name)+'</label>').join('')+'</div>'+
   '<p class="hint">Do not select pens across alleyways or pens that need to remain offset. Undo pen alignment restores the last adjustment.</p>';
  show('Align selected pens',choices,()=>{
   const selected=[...$('dialog').querySelectorAll('.align-choice:checked')].map(input=>input.value);
   if(selected.length<2)return error('Choose at least two pens to align.');
   const direction=$('dialog').querySelector('input[name="shed-align-direction"]:checked')?.value||'horizontal';
   const chosen=pens.filter(z=>selected.includes(z.id));
   const boxes=chosen.map(z=>{const xs=z.shape.map(p=>p[0]),ys=z.shape.map(p=>p[1]);return {id:z.id,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)}});
   const top=median(boxes.map(b=>b.top)),bottom=median(boxes.map(b=>b.bottom));
   const left=median(boxes.map(b=>b.left)),right=median(boxes.map(b=>b.right));
   if(direction==='horizontal'&&bottom-top<4)return error('These outlines cannot be aligned horizontally.');
   if(direction==='vertical'&&right-left<4)return error('These outlines cannot be aligned vertically.');
   return commit(d=>{
    d.shedPenShapesBeforeSquare=chosen.map(z=>({id:z.id,shape:structuredClone(z.shape)}));
    for(const b of boxes){
     const z=by(d.zones,b.id);
     if(z)z.shape=direction==='vertical'
      ?[[left,b.top],[right,b.top],[right,b.bottom],[left,b.bottom]]
      :[[b.left,top],[b.right,top],[b.right,bottom],[b.left,bottom]];
    }
   },selected.length+' selected pens aligned '+(direction==='vertical'?'vertically':'horizontally')+'. Unselected pens unchanged.');
  },'Align selected pens');
  return;
 }
 if(a==='fix-pen-numbering'){fixPenNumberingForm();return}
 if(a==='undo-pen-numbering'){
  const before=data.shedNumberingUndo;
  if(!Array.isArray(before)||!before.length)return;
  if(before.some(row=>row.strawStorage&&data.groups.some(group=>group.zone===row.id))){
   show('Move calves first','<p>Move groups out of the pen that would return to straw before undoing.</p>');return;
  }
  commit(records=>{
   for(const row of before){
    const pen=by(records.zones,row.id);
    if(!pen)continue;
    pen.name=row.name;
    if(row.strawOrder==null)delete pen.strawOrder;else pen.strawOrder=row.strawOrder;
    if(row.strawStorage==null)delete pen.strawStorage;else pen.strawStorage=row.strawStorage;
   }
   delete records.shedNumberingUndo;
  },'Previous pen numbering restored.');return;
 }
 if(a==='toggle-straw'){
  const z=by(data.zones,k);if(!z||(!z.strawStorage&&!numberedShedPen(z)))return;
  if(!z.strawStorage&&data.groups.some(g=>g.zone===k)){show('Move calves first','<p>Move any groups out of this pen before converting it to straw. This protects existing calf locations.</p>');return}
  const toStraw=!z.strawStorage;
  show(toStraw?'Change pen to straw?':'Restore numbered pen?','<p>'+esc(toStraw?'This area turns yellow, displays STRAW and later pen numbers decrease by one.':'This area becomes a pen again and pen numbers adjust.')+'</p>',()=>commit(d=>{
   savePenNumberingUndo(d);
   by(d.zones,k).strawStorage=toStraw;renumberShedPens(d);
  },toStraw?'Area changed to straw.':'Straw area restored to a pen.'),toStraw?'Change to straw':'Restore pen');
  return;
 }
 if(a==='square-shed-pens'){
  const pens=data.zones.filter(z=>z.kind==='Pen'&&mapFor(z)==='shed'&&Array.isArray(z.shape)&&z.shape.length>=3);
  if(!pens.length){say('No drawn shed pens to straighten.');return}
  show('Square up shed pens?','<p>Make every drawn shed pen rectangular, with horizontal and vertical sides. Pen names, calves and groups are kept. You can undo this adjustment.</p>',()=>commit(d=>{
    d.shedPenShapesBeforeSquare=pens.map(z=>({id:z.id,shape:structuredClone(z.shape)}));
    pens.forEach(p=>{
      const xs=p.shape.map(v=>v[0]),ys=p.shape.map(v=>v[1]);
      const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
      const target=by(d.zones,p.id);
      if(target)target.shape=[[left,top],[right,top],[right,bottom],[left,bottom]];
    });
  },'Shed pen outlines squared up.'),'Square up pens');
  return;
 }
 if(a==='undo-square-shed-pens'){
  if(!data.shedPenShapesBeforeSquare)return;
  commit(d=>{
    for(const original of d.shedPenShapesBeforeSquare){
      const pen=by(d.zones,original.id);
      if(pen)pen.shape=original.shape;
    }
    delete d.shedPenShapesBeforeSquare;
  },'Previous shed pen outlines restored.');
  return;
 }
 if(a==='save-shed-position'){
  if(!shedPlacement){say('Drag the shed to a new position first.');return}
  const offset=shedPlacement;shedPlacement=null;
  if(!commit(d=>{d.shedPosition=offset},'Shed position saved.'))shedPlacement=offset;
  return;
 }
 if(a==='map-page'){if(mapPage==='shed'||k==='shed'){editing=false;simpleStart=null;simpleDraw=false;}cancelPenHold();penMoveId=null;penMoveDrag=null;draft=null;shedPlacement=null;mapPage=k;render();return}
 if(a==='outline'){draft={id:k,points:structuredClone((k==='shed-footprint'?data.shedOutline:by(data.zones,k).shape)??[]),vertex:null};render();$('board').scrollIntoView({block:'nearest'});return}
 if(a==='vertex'){draft.vertex=draft.vertex===Number(k)?null:Number(k);render();return}
 if(a==='remove-point'){draft.points.splice(draft.vertex,1);draft.vertex=null;render();return}
 if(a==='undo-point'){draft.points.pop();draft.vertex=null;render();return}
 if(a==='redraw'){draft.points=[];draft.vertex=null;render();return}
 if(a==='cancel-outline'){draft=null;render();return}
 if(a==='save-outline'){
  const p=draft.points;
  const area=outlineArea(p);
  if(new Set(p.map(String)).size<3||area<10){say('Add at least three corners that enclose an area.');return}
  const saved=draft;draft=null;
  if(!commit(d=>{if(saved.id==='shed-footprint')d.shedOutline=saved.points;else by(d.zones,saved.id).shape=saved.points},'Outline saved.'))draft=saved;
  return;
 }
 if(a==='image'||a==='separate-image'){
  const picker=$('map-image');
  picker.dataset.page=mapPage;
  picker.dataset.zone=a==='separate-image'?k:'';
  picker.click();return;
 }
 if(a==='remove-image'){commit(d=>{delete d.images[mapPage]},'Reference image removed.');return}

 if(a==='delete-vaccination'){
  const [gid,name]=k.split('|');
  if(!['firstVaccinated','vaccinated'].includes(name))return;
  const group=by(data.groups,gid);
  if(!group||!group[name])return;
  show('Delete vaccination date?','<p>'+esc(name==='firstVaccinated'?'First vaccination':'Last vaccination')+' · '+esc(group[name])+'</p><p>This removes only this recorded date. Other group and calf records will be kept.</p>',()=>commit(d=>{by(d.groups,gid)[name]=''},'Vaccination date deleted.'),'Delete vaccination');
  return;
 }
 if(a==='vaccinated-today'){
  const form=b.form;
  const date=today();
  if(form.elements.firstVaccinated.value===date){say('The first dose is already recorded for today.');return}
  if(!form.elements.firstVaccinated.value)form.elements.firstVaccinated.value=date;
  form.elements.vaccinated.value=date;
  form.elements.vaccinationDue.value='';
  form.requestSubmit();
  return;
 }
 if(a==='calf'){calfForm(by(data.calves,k));return}
 if(a==='import-calves'){importCalves();return}
 if(a==='assign-range'){assignRangeForm(k);return}
 if(a==='undo-range'){undoRangeForm();return}
 if(a==='register-details'){showRegisterDetails();return}
 if(a==='retry-register'){if(!storageLoadFailed&&data.simpleShedV2&&data.simpleShedRows!==SR){
 const next=structuredClone(data);const oldRows=next.simpleShedRows??30;
 for(const z of next.zones)if(mapFor(z)==='shed'&&Array.isArray(z.shape))z.shape=z.shape.map(([x,y])=>[x,y*oldRows/SR]);
 next.simpleShedRows=SR;
 try{localStorage.setItem(key,JSON.stringify(next));data=next;render()}catch{say('Could not save expanded shed grid. Existing records are unchanged.');}
}
if(!storageLoadFailed)loadRegister2026();return}
 if(a==='recover-farm'){recoverFarmForm();return}
 if(a==='farm-recovery-details'){showFarmRecovery();return}
 if(a==='add-group-calf'){calfForm(undefined,k);return}
 if(a==='edit-death'){recordDeceased(k,true);return}
 if(a==='record-death'){recordDeceased(k);return}
 if(a==='pen-assign-calf'){const [zoneId,calfId]=k.split('|');assignExistingCalfToPen(zoneId,calfId);return}
 if(a==='zone'){
  const z=by(data.zones,k);
  const addingPen=!z&&mapPage==='shed';
  const mapArea=z?.mapArea??(!z&&mapPage.startsWith('location:')?mapPage:undefined);
  show(z?'Edit location':addingPen?'Add pen':'Add location',field('Name',input('name',z?.name,'required maxlength="60"'))+field('Type',select('kind',(addingPen?['Pen']:mapArea||z?.separateImage?['Paddock','Yard']:['Pen','Paddock','Yard']).map(v=>option(v,v,z?.kind??(mapPage==='shed'?'Pen':'Paddock'))).join(''))),v=>{
   v.name=v.name.trim();if(!v.name)return error('Enter a name.');
   if((mapArea||z?.separateImage)&&v.kind==='Pen')return error('Keep this location as a paddock or yard.');
   if(z?.shape && mapFor(z)!==mapFor({...z,...v}))return error('This location has an outline on its current map. Keep its current map type.');
   const zoneId=z?.id??id();
   const saved=commit(d=>{if(z)Object.assign(by(d.zones,k),v);else d.zones.push({...v,id:zoneId,...(mapArea?{mapArea}:{})});if(addingPen||z&&mapFor(z)==='shed')delete d.shedNumberingUndo},'Map updated.');
   if(saved&&addingPen){draft={id:zoneId,points:[],vertex:null};render();$('board').scrollIntoView({block:'nearest'});}
   return saved;
  });return;
 }
 if(a==='group'){
  show('Add group',field('Group name',input('name','','required maxlength="60"'))+typeField('Dairy')+field('Starting location',select('zone',data.zones.map(z=>option(z.id,z.name,data.zones.find(r=>mapFor(r)===mapPage)?.id)).join(''))),v=>{
   v.name=v.name.trim();if(!v.name)return error('Enter a group name.');
   if(!by(data.zones,v.zone))return error('Add a location before creating a group.');
   return commit(d=>d.groups.push({...v,id:id()}),'Group added. Add calves from the Calves tab.');
  });return;
 }
 if(a==='open-group'){
  const g=by(data.groups,k);if(!g)return;
  const calves=data.calves.filter(c=>c.group===k&&!c.deathDate);
  const tags=calves.map(c=>'<div class="card row"><span>Tag '+esc(c.tag)+(c.weaned?' · Weaned':'')+'</span>'+button('Open','open-calf',c.id)+(!c.weaned?button('Deceased','record-death',c.id):'')+'</div>').join('');
  const heading=groupType(g)+' Group '+groupNumber(g)+' · '+g.name;
  const summary='<p>'+esc(by(data.zones,g.zone).name)+' · '+groupHeadcount(g)+' calves</p>';
  const reminder=vaccinationStart(g)?'<p class="'+(vaccinationDue(g)?'alert':'hint')+'">'+esc(vaccinationStatus(g)+' · '+vaccinationLabel(g))+'</p>':'';
  const headcount=field('Headcount',input('headcount',g.headcount,'type="number" min="0" max="'+Number.MAX_SAFE_INTEGER+'" step="1" placeholder="'+groupCalves(k).length+'"'));
  const vaccinations=(!g.firstVaccinated||vaccinationWindow(g)?button(g.firstVaccinated?'Vaccinated today · booster':'Vaccinated today · first dose','vaccinated-today'):'')+
   field('First vaccination',input('firstVaccinated',g.firstVaccinated,'type="date" max="'+today()+'"'))+field('Last vaccinated',input('vaccinated',g.vaccinated,'type="date" max="'+today()+'"'))+field('Override next due date',input('vaccinationDue',g.vaccinationDue,'type="date"'))+'<p class="hint">With a first vaccination date, the app shows your 4–6 week booster window. Leave the override blank to use that window.</p>'+['firstVaccinated','vaccinated'].filter(name=>g[name]).map(name=>'<div class="vaccine-swipe" data-vaccine="'+name+'" data-group="'+esc(g.id)+'"><span>'+esc(name==='firstVaccinated'?'First vaccination':'Last vaccination')+' · '+esc(g[name])+'</span>'+button('Delete','delete-vaccination',g.id+'|'+name)+'</div>').join('')+'<p class="hint">Swipe a recorded vaccination left to reveal Delete, or tap Delete directly.</p>';
  const destination=field('Move to',select('destination',data.zones.map(z=>option(z.id,z.name,g.zone)).join('')));
  const register='<h3>Calf ear tags</h3>'+(tags||'<p class="hint">No individual calves recorded yet.</p>')+button('Add calf to group','add-group-calf',k)+button('Assign calf range','assign-range',k);
  show(heading,summary+reminder+headcount+'<p class="hint">Leave headcount blank to count the unweaned calves recorded in this group.</p>'+vaccinations+typeField(groupType(g))+destination+register,v=>{
   const settings={type:v.type,headcount:v.headcount===''?null:Number(v.headcount),firstVaccinated:v.firstVaccinated,vaccinated:v.vaccinated,vaccinationDue:v.vaccinationDue};
   if(settings.headcount!==null&&(!Number.isSafeInteger(settings.headcount)||settings.headcount<0))return error('Enter a whole headcount of zero or more.');
   if(settings.firstVaccinated&&settings.vaccinated&&settings.vaccinated<settings.firstVaccinated)return error('Last vaccination must be on or after the first vaccination.');
   if(settings.vaccinated&&settings.vaccinationDue&&settings.vaccinationDue<settings.vaccinated)return error('Set a new due date or clear the previous reminder.');
   if(v.destination!==g.zone)return move(k,v.destination,settings);
   return commit(d=>{Object.assign(by(d.groups,k),settings)},'Group details saved.');
  });return;
 }
 if(a==='open-calf'){
  const c=by(data.calves,k),g=by(data.groups,c.group);
  show('Calf '+c.tag,'<p>'+esc(c.deathDate?'Deceased '+c.deathDate+' · '+(c.deathCause||'Unknown'):c.weaned?'Weaned '+c.weaned:g?g.name+' · '+by(data.zones,g.zone).name:'Ungrouped')+'</p><p>Born '+esc(c.birth||'—')+' · Dam '+esc(c.dam||'—')+'</p>'+(c.birthBasis?'<p class="hint">'+esc(c.birthBasis)+'</p>':'')+'<p>'+esc(c.notes)+'</p><div class="actions">'+button('Log health entry','health',k,true)+button('Edit calf','calf',k)+(c.deathDate?button('Edit death details','edit-death',k):!c.weaned?button('Mark deceased','record-death',k):'')+'</div><h3>Health history</h3>'+(c.health.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(h=>'<article class="card"><strong>'+esc(h.date)+'</strong><p>'+esc(h.note)+'</p>'+(h.treatment?'<p>Treatment · '+esc(h.treatment)+'</p>':'')+(h.follow?'<p>Follow-up · '+esc(h.follow)+(h.done?' · Checked':'')+'</p>':'')+'</article>').join('')||'<p>No entries yet.</p>'));return;
 }
 if(a==='health'){
  show('Log health entry',field('Entry date',input('date',today(),'type="date" required max="'+today()+'"'))+field('Observation or reason','<textarea name="note" required></textarea>')+field('Treatment given','<textarea name="treatment" placeholder="Product, dose and time if applicable"></textarea>')+field('Follow-up date',input('follow','','type="date"')),v=>{
   if(!v.note.trim())return error('Enter an observation or reason.');
   if(v.follow&&v.follow<v.date)return error('Follow-up must be on or after the entry date.');
   return commit(d=>by(d.calves,k).health.push({...v,id:id(),done:false}),'Health entry saved.');
  });return;
 }
 if(a==='checked'){
  const [cid,hid]=k.split('|');
  commit(d=>{by(by(d.calves,cid).health,hid).done=true},'Follow-up checked.');return;
 }
 if(a==='export'||a==='export-shed-backup'){
  const beforeReset=a==='export-shed-backup';
  const backup=beforeReset?localStorage.getItem(shedBackupKey):JSON.stringify(data,null,2);
  if(!backup)return;
  const filename='calf-paddock-'+(beforeReset?'before-shed-reset-':'')+today()+'.json';
  const url=URL.createObjectURL(new Blob([backup],{type:'application/json'}));
  show('Export backup','<p><a id="backup-download">Download backup file</a></p><details><summary>Copy backup as text</summary><p>Select all the text and copy it into a plain-text file if the download fails.</p><textarea id="backup-text" aria-label="Backup JSON" readonly rows="6"></textarea></details>');
  const link=$('backup-download');
  link.href=url;
  link.download=filename;
  $('backup-text').value=backup;
  $('dialog').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
  return;
 }
 if(a==='delete-move'){
  const index=Number(k);
  const entry=data.moves[index];
  if(!entry)return;
  show('Delete this move?','<p>'+esc(entry.group)+' · '+esc(entry.from)+' → '+esc(entry.to)+'</p><p>The group will stay in its current location.</p>',()=>
   commit(d=>d.moves.splice(index,1),'Move record deleted.'),'Delete move');
  return;
 }
 if(a==='restore')$('restore').click();
});
function validImage(image){
 return image && typeof image.src==='string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image.src)
  && image.src.length<=2500000 && Number.isFinite(image.ratio) && image.ratio>0;
}
$('map-image').onchange=async e=>{
 const picker=e.target, file=picker.files[0],page=picker.dataset.page,zoneId=picker.dataset.zone;
 picker.value='';if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>25000000){
  say('Choose a PNG, JPEG or WebP image up to 25 MB.');return;
 }
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const reference={src:canvas.toDataURL('image/jpeg',.8),ratio:canvas.width/canvas.height};
  if(!validImage(reference))throw Error();
  const zone=zoneId&&by(data.zones,zoneId);
  if(zoneId&&(!zone||zone.shape||mapFor(zone)!=='farm')){
   say('That location can no longer move to a separate image.');return;
  }
  const targetPage=zone?'location:'+zoneId:page;
  if(targetPage.startsWith('location:')&&!zone&&!data.zones.some(z=>mapFor(z)===targetPage))return;
  if(commit(d=>{
   if(zone)by(d.zones,zoneId).separateImage=true;
   d.images??={};d.images[targetPage]=reference;
  },'Reference image saved.')&&zone&&tab==='Map'&&editing&&mapPage===page&&!draft){
   mapPage=targetPage;render();
  }
 }catch{say('Could not load that reference image.')}finally{URL.revokeObjectURL(url)}
};
function validOutline(shape){
 return Array.isArray(shape)&&shape.length>=3&&shape.length<=100&&shape.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1000));
}
function validBackup(x){
 const unique=rows=>Array.isArray(rows)&&rows.every(r=>r&&typeof r.id==='string'&&r.id.length)&&new Set(rows.map(r=>r.id)).size===rows.length;
 const strings=(r,keys)=>keys.every(k=>typeof r[k]==='string');
 return x?.version===1
  &&(x.shedHeightScale===undefined||x.shedHeightScale===2)
  &&(x.layout===undefined||(x.layout&&typeof x.layout==='object'&&!Array.isArray(x.layout)&&Object.values(x.layout).every(validOutline)))
  &&(x.shedPosition===undefined||(Array.isArray(x.shedPosition)&&x.shedPosition.length===2&&x.shedPosition.every(n=>Number.isFinite(n)&&Math.abs(n)<=1000)))&&(x.shedOutline===undefined||validOutline(x.shedOutline))&&unique(x.zones)&&x.zones.every(z=>strings(z,['name'])&&['Yard','Pen','Paddock'].includes(z.kind)&&(z.separateImage===undefined||(z.separateImage===true&&z.kind!=='Pen'))&&(z.mapArea===undefined||(!z.separateImage&&z.kind!=='Pen'&&x.zones.some(owner=>owner.separateImage&&z.mapArea===mapFor(owner))))&&(z.shape===undefined||validOutline(z.shape)))
  &&(x.images===undefined||(x.images&&typeof x.images==='object'&&!Array.isArray(x.images)&&Object.entries(x.images).every(([k,v])=>(['farm','shed'].includes(k)||x.zones.some(z=>mapFor(z)===k))&&validImage(v))))
  &&unique(x.groups)&&x.groups.every(g=>strings(g,['name'])&&by(x.zones,g.zone)&&(g.type===undefined||groupTypes.includes(g.type))
   &&(g.headcount==null||(Number.isSafeInteger(g.headcount)&&g.headcount>=0))
   &&[g.firstVaccinated,g.vaccinated,g.vaccinationDue].every(value=>value===undefined||value===''||(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z')))))
  &&unique(x.calves)&&x.calves.every(c=>strings(c,['tag','birth','dam','group','weaned','notes'])&&(!c.group||by(x.groups,c.group))&&(c.deathDate===undefined||(typeof c.deathDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(c.deathDate)))&&(c.deathCause===undefined||typeof c.deathCause==='string')&&unique(c.health)&&c.health.every(h=>strings(h,['date','note','treatment','follow'])&&typeof h.done==='boolean'))
  &&Array.isArray(x.moves)&&x.moves.every(m=>m&&strings(m,['group','from','to','at'])&&Number.isInteger(m.count));
}
$('restore').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  const next=JSON.parse(await file.text());if(!validBackup(next))throw Error();
  show('Restore backup','<p>This will replace the current records with '+next.calves.length+' calf records and '+next.groups.length+' groups from the selected file.</p>',()=>{
   if(!commit(d=>{delete d.images;delete d.shedOutline;delete d.shedPosition;delete d.layout;delete d.shedReset;delete d.shedHeightScale;delete d.shedNumberingUndo;Object.assign(d,next)},'Backup restored.'))return false;
   draft=null;mapPage=farmHome();editing=false;return true;
  });
 }catch{say('That file is not a valid Calf Paddock backup.')}
};
function previewShedPosition(x,y){
 const footprint=fitOutlines([shedFootprint()],'shed',[760,45,190,140])[0].shape;
 const label=footprint?labelPoint(footprint):[855,115];
 const points=[...(footprint??[]),[label[0]-65,label[1]-45],[label[0]+65,label[1]+45]];
 shedPlacement=[x,y].map((value,i)=>{
  const axis=points.map(point=>point[i]);
  return Math.round(Math.min(1000-Math.max(...axis),Math.max(-Math.min(...axis),value)));
 });
 const translate=([px,py])=>[px+shedPlacement[0],py+shedPlacement[1]];
 const handle=$('shed-handle');
 handle.parentElement.style.cssText=position(translate(label));
 if(footprint)$('overview-shed').setAttribute('points',pointsAttr(footprint.map(translate)));
}
document.addEventListener('keydown',e=>{
 const steps={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,-5],ArrowDown:[0,5]};
 const step=steps[e.key];
 if(e.target.id!=='shed-handle'||!step)return;
 e.preventDefault();
 const [x,y]=shedPlacement??data.shedPosition??[0,0];
 previewShedPosition(x+step[0],y+step[1]);
});
document.addEventListener('pointerdown',e=>{
 if(e.target.id==='shed-handle'&&e.button===0&&e.isPrimary){
  const {width,height}=$('board').getBoundingClientRect();
  shedDrag={pointer:e.pointerId,x:e.clientX,y:e.clientY,width,height,offset:shedPlacement??data.shedPosition??[0,0],previous:shedPlacement};
  e.target.setPointerCapture(e.pointerId);
  return;
 }
 const calf=e.target.closest('[data-calf-drag]');
  if(calf&&mapPage==='shed'&&!editing&&e.button===0&&e.isPrimary){
   calfDrag={pointer:e.pointerId,x:e.clientX,y:e.clientY,calf:calf.dataset.calfDrag};return;
  }
  const el=e.target.closest('[data-group]');if(!el||e.button!==0||!e.isPrimary)return;
 drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,group:el.dataset.group};
});
document.addEventListener('pointermove',e=>{
 if(calfDrag?.pointer===e.pointerId){
  if(!calfDrag.ghost&&Math.hypot(e.clientX-calfDrag.x,e.clientY-calfDrag.y)>9){
   $('view').setPointerCapture(e.pointerId);
   calfDrag.ghost=document.createElement('div');calfDrag.ghost.className='ghost';
   calfDrag.ghost.textContent='Calf '+(by(data.calves,calfDrag.calf)?.tag??'');
   document.body.append(calfDrag.ghost);
  }
  if(calfDrag.ghost){
   calfDrag.ghost.style.left=e.clientX+'px';calfDrag.ghost.style.top=e.clientY+'px';
   $('dead-calf-bucket')?.classList.toggle('target',Boolean(document.elementFromPoint(e.clientX,e.clientY)?.closest('#dead-calf-bucket')));
  }
  return;
 }
 if(shedDrag?.pointer===e.pointerId){
  const {x,y,width,height,offset}=shedDrag;
  previewShedPosition(offset[0]+(e.clientX-x)*1000/width,offset[1]+(e.clientY-y)*1000/height);
  return;
 }
 if(!drag||drag.pointer!==e.pointerId)return;
 if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>8){
  $('view').setPointerCapture(e.pointerId);
  drag.ghost=document.createElement('div');drag.ghost.className='ghost';
  drag.ghost.setAttribute('aria-hidden','true');
  drag.ghost.innerHTML=calfIcon(groupType(by(data.groups,drag.group)));
  document.body.append(drag.ghost);
 }
 if(!drag.ghost)return;
 drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
 const hit=document.elementFromPoint(e.clientX,e.clientY);
 const page=hit?.closest('[data-action="map-page"]')?.dataset.id;
 if(page&&page!==mapPage){mapPage=page;if(page==='overview'){draft=null;shedPlacement=null;editing=false}render()}
 drag.target?.classList.remove('target');
 drag.target=hit?.closest('[data-zone]');
 drag.target?.classList.add('target');
});
let suppressClick=false;
document.addEventListener('click',e=>{if(suppressClick&&e.detail){e.stopImmediatePropagation();e.preventDefault();suppressClick=false}},true);
function finishDrag(e){
 if(calfDrag?.pointer===e.pointerId){
  const current=calfDrag;calfDrag=null;
  if(!current.ghost)return;
  current.ghost.remove();
  const bucket=document.elementFromPoint(e.clientX,e.clientY)?.closest('#dead-calf-bucket');
  $('dead-calf-bucket')?.classList.remove('target');
  if(e.type==='pointerup'){
   suppressClick=true;setTimeout(()=>{suppressClick=false},350);
   if(bucket)recordDeceased(current.calf);
  }
  return;
 }
 if(shedDrag?.pointer===e.pointerId){
  const previous=shedDrag.previous;
  shedDrag=null;
  if(e.type!=='pointerup'){
   shedPlacement=previous;
   render();
  }
  return;
 }
 if(!drag||e.pointerId!==drag.pointer)return;
 const current=drag;drag=null;
 if(!current.ghost)return;
 current.ghost.remove();current.target?.classList.remove('target');
 if(e.type!=='pointerup')return;
 suppressClick=true;setTimeout(()=>{suppressClick=false},350);
 const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-zone]');
 if(target)move(current.group,target.dataset.zone);
}
document.addEventListener('pointerup',finishDrag);document.addEventListener('pointercancel',finishDrag);

let layoutDrag;
function layoutShape(id,shape){return data.layout?.[id]??shape}
function layoutHandles(z){
 const xs=z.shape.map(p=>p[0]),ys=z.shape.map(p=>p[1]);
 const x=Math.max(...xs),y=Math.max(...ys);
 return '<button class="layout-resize" data-layout-resize="'+esc(z.id)+'" aria-label="Resize '+esc(z.name??'shed')+'" style="'+position([x,y])+'">↘</button>';
}
document.addEventListener('pointerdown',e=>{
 if(!editing||mapPage!=='overview'||draft||e.button!==0||!e.isPrimary)return;
 const resize=e.target.closest('[data-layout-resize]');
 const move=e.target.closest('[data-layout-move]');
 const zone=e.target.closest('[data-zone]');
 if(!resize&&!move&&(!zone||e.target.closest('[data-group]')))return;
 const id=resize?.dataset.layoutResize??move?.dataset.layoutMove??zone.dataset.zone;
 const polygon=id==='shed'?$('overview-shed'):[...$('board').querySelectorAll('polygon[data-zone]')].find(p=>p.dataset.zone===id);
 if(!polygon)return;
 const shape=polygon.getAttribute('points').trim().split(/\s+/).map(p=>p.split(',').map(Number));
 const xs=shape.map(p=>p[0]),ys=shape.map(p=>p[1]);
 const box=$('board').getBoundingClientRect();
 layoutDrag={id,shape,resize:!!resize,x:e.clientX,y:e.clientY,box,left:Math.min(...xs),top:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys),pointer:e.pointerId};
 e.preventDefault();e.stopImmediatePropagation();$('view').setPointerCapture(e.pointerId);
},true);
document.addEventListener('pointermove',e=>{
 const d=layoutDrag;if(!d||d.pointer!==e.pointerId)return;
 e.preventDefault();e.stopImmediatePropagation();
 const dx=(e.clientX-d.x)*1000/d.box.width,dy=(e.clientY-d.y)*1000/d.box.height;
 let points;
 if(d.resize){
  const minW=Math.min(d.width,Math.max(90,100000/d.box.width));
  const minH=Math.min(d.height,Math.max(75,75000/d.box.height));
  const w=Math.max(minW,Math.min(1000-d.left,d.width+dx));
  const h=Math.max(minH,Math.min(1000-d.top,d.height+dy));
  points=d.shape.map(([x,y])=>[d.left+(x-d.left)*w/(d.width||1),d.top+(y-d.top)*h/(d.height||1)]);
 }else{
  const mx=Math.max(-d.left,Math.min(1000-d.left-d.width,dx));
  const my=Math.max(-d.top,Math.min(1000-d.top-d.height,dy));
  points=d.shape.map(([x,y])=>[x+mx,y+my]);
 }
 d.next=points.map(p=>p.map(n=>Math.round(n)));
 data.layout??={};data.layout[d.id]=d.next;render();
},true);
function finishLayout(e){
 const d=layoutDrag;if(!d||d.pointer!==e.pointerId)return;
 layoutDrag=null;e.stopImmediatePropagation();
 if(e.type==='pointerup'&&d.next)commit(next=>{next.layout??={};next.layout[d.id]=d.next},'Layout saved.');
 else {data.layout??={};data.layout[d.id]=d.shape;render()}
 suppressClick=true;setTimeout(()=>{suppressClick=false},350);
}
document.addEventListener('pointerup',finishLayout,true);
document.addEventListener('pointercancel',finishLayout,true);

render();
recoverMissingFarm();
if(!storageLoadFailed&&!data.simpleShedV2){
 const next=structuredClone(data);resetShedLayout(next);delete next.shedHeightScale;next.simpleShedV2=true;
 try{localStorage.setItem(key,JSON.stringify(next));data=next;mapPage=farmHome();render()}catch{say('Could not save the new shed layout. Existing records are unchanged.');}
}
if(!storageLoadFailed)loadRegister2026();

function registerSummary(){
 const imported=data.calfRegisterImport;
 if(!imported)return '<div class="card"><p>The 2026 birth register has not loaded into this browser.</p>'+button('Load 2026 register','retry-register','',true)+'</div>';
 return '<div class="card"><strong>2026 birth register</strong><p>322 beef expected alive · 205 Friesian heifers expected alive</p><p class="alert">208 heifer tags are listed: three deceased heifers still need their tags identified.</p><p class="hint">New records are Ungrouped until their current pen or paddock is verified. Estimated birthdates are marked.</p>'+button('View import and deaths','register-details')+'</div>';
}
function showRegisterDetails(){
 const imported=data.calfRegisterImport;
 if(!imported){show('2026 calf register',registerSummary());return;}
 const deaths=imported.deaths.map(d=>'<li>'+esc((d.type==='Beef'?'Beef':'Friesian heifer')+' '+(d.tag==='Unknown'?'— tag unknown':d.tag)+' · '+d.date+' · '+d.notes)+'</li>').join('');
 show('2026 register imported','<p>'+imported.added+' new calves added · '+imported.matched+' existing tags matched · '+imported.filledBirths+' missing birthdates filled</p><p>Existing group assignments, recorded birthdates and health entries were kept.</p><p class="alert">Three heifer deaths have unknown tags. Those three calves remain among the 208 listed heifer tags until verified. Death tag 205 is provisionally treated as 6205.</p><h3>Recorded deaths</h3><ul>'+deaths+'</ul><p class="hint">The four known beef deaths and three known heifer death tags were excluded from the new records.</p>');
}
function loadRegister2026(){
 if(data.calfRegisterImport?.id===calfRegister2026.id)return;
 const result=mergeCalfRegister(data,calfRegister2026,id,new Date().toISOString());
 try{
  const backupKey=key+'-before-register-2026';
  if(!localStorage.getItem(backupKey))localStorage.setItem(backupKey,JSON.stringify(data));
  localStorage.setItem(key,JSON.stringify(result.next));
 }catch{
  say('The 2026 register could not be saved. Your existing records are unchanged. Export a backup and check available browser storage, then use Load 2026 register in Calves.');return;
 }
 data=result.next;tab='Calves';render();
 say('2026 register loaded: '+result.added+' calves added, '+result.matched+' existing tags matched. Three unidentified heifer deaths remain flagged.');
}

function assignRangeForm(selectedGroup=''){
 if(!data.groups.length){show('Create a group first','<p>Go to Map, tap Add group, give it a name and choose its pen or paddock. Then return to Calves → Assign calf range.</p>');return;}
 const options=option('','Choose a group',selectedGroup)+data.groups.map(g=>option(g.id,g.name+' · '+groupType(g),selectedGroup)).join('');
 show('Assign calf range','<p>Both end numbers are included. Only calves already in your register will be assigned.</p>'+field('First calf tag',input('start','','inputmode="numeric" pattern="[0-9]+" required placeholder="90"'))+field('Last calf tag',input('end','','inputmode="numeric" pattern="[0-9]+" required placeholder="170"'))+field('Destination group',select('target',options))+field('Calves to include',select('scope',option('all','All eligible calves in range','all')+option('ungrouped','Only Ungrouped calves','all')))+field('Group headcounts',select('recount',option('yes','Recount affected groups from calf records','yes')+option('no','Keep existing manual headcounts','yes'))),v=>{
  let plan;try{plan=planCalfRange(data,v.start,v.end,v.target,v.scope==='ungrouped')}catch(e){return error(e.message)}
  if(!plan.selected.length)return error('No calves to move. '+plan.already.length+' already in this group; '+plan.mismatched.length+' have a different calf type; '+plan.weaned.length+' weaned; '+plan.assignedSkipped.length+' already in other groups.');
  const affected=new Set([plan.target.id,...plan.selected.map(c=>c.group).filter(Boolean)]);
  const projected=applyCalfRange(data,plan,v.recount==='yes');
  const counts=[...affected].map(gid=>{const before=by(data.groups,gid),after=by(projected.groups,gid);const count=after.headcount??projected.calves.filter(c=>c.group===gid&&!c.weaned).length;return '<li>'+esc(before.name+': '+groupHeadcount(before)+' → '+count)+'</li>'}).join('');
  const reassigned=plan.selected.filter(c=>c.group).length;
  const summary='<p><strong>'+plan.selected.length+' calves → '+esc(plan.target.name)+'</strong></p><p>Tags '+plan.start+' to '+plan.end+' inclusive · '+reassigned+' moving from other groups</p><p>'+plan.already.length+' already in destination · '+plan.missingCount+' tags not in register · '+plan.mismatched.length+' different calf type skipped · '+plan.weaned.length+' weaned skipped · '+plan.assignedSkipped.length+' in other groups skipped</p><h3>Group headcounts after assignment</h3><ul>'+counts+'</ul>'+(v.recount==='yes'?'<p class="hint">Affected groups will count their recorded, unweaned calves. Any manual headcount is replaced.</p>':'<p class="hint">Manual headcounts are kept and may need adjusting.</p>')+(plan.selected.some(c=>c.type==='Dairy')&&data.calfRegisterImport?.unidentifiedDeaths?'<p class="alert">Three deceased heifers still have unknown tags; verify the selected heifers in the field.</p>':'')+'<details><summary>Selected calf tags</summary><p>'+esc(plan.selected.map(c=>c.tag).join(', '))+'</p></details>';
  show('Preview group assignment',summary,()=>{
   let next;try{next=applyCalfRange(data,plan,v.recount==='yes')}catch(e){return error(e.message)}
   return commit(d=>Object.assign(d,next),plan.selected.length+' calves assigned to '+plan.target.name+'. You can undo this in Calves.');
  },'Assign '+plan.selected.length+' calves');return false;
 },'Preview assignment');
}
function undoRangeForm(){
 const count=data.lastCalfRangeAssignment?.assignments.length;
 if(!count)return;
 show('Undo range assignment','<p>Return '+count+' calves to their previous groups and restore the previous headcount settings.</p>',()=>{
  let next;try{next=undoCalfRange(data)}catch(e){return error(e.message)}
  return commit(d=>{delete d.lastCalfRangeAssignment;Object.assign(d,next)},'Range assignment undone.');
 },'Undo assignment');
}

function recoveryCandidates(){
 const sources=[];
 try{const raw=localStorage.getItem(key+'-before-register-2026');const saved=raw&&JSON.parse(raw);if(validBackup(saved)&&hasFarmLayout(saved))sources.push({label:'the backup from before the calf import',records:saved});}catch{}
 if(validBackup(savedFarmRecovery))sources.push({label:'the saved 9 November farm backup',records:savedFarmRecovery});
 if(data.shedHeightScale===2){
  for(const source of sources){
   if(source.records.shedHeightScale===2)continue;
   source.records=structuredClone(source.records);
   extendShedGrid(source.records);
  }
 }
 return sources;
}
function recoverMissingFarm(){
 if(storageLoadFailed||data.shedReset||data.farmRecovery?.id==='farm-recovery-20261115')return;
 const sources=recoveryCandidates();
 // Complete existing layouts are left alone. Recovery is automatic only when the farm view is missing.
 if(hasFarmLayout(data)&&data.groups.length)return;
 let next=structuredClone(data),used=[];
 for(const source of sources.slice(0,1)){
  const result=mergeMissingFarm(next,source.records);
  if(result.zonesAdded||result.shapesAdded||result.groupsAdded||result.imagesAdded||(!next.shedOutline&&result.next.shedOutline))used.push(source.label);
  next=result.next;
 }
 if(!used.length)return;
 next.farmRecovery={id:'farm-recovery-20261115',sources:used,at:new Date().toISOString()};
 if(saveRecoveredFarm(next)){
  tab='Map';mapPage=farmHome();render();say('Recovered missing paddocks, shed pens and saved groups. Your calf register is kept.');
 }
}
function saveRecoveredFarm(next){
 try{
  const snapshotKey=key+'-before-farm-recovery';
  if(!localStorage.getItem(snapshotKey))localStorage.setItem(snapshotKey,JSON.stringify(data));
  localStorage.setItem(key,JSON.stringify(next));
 }catch{say('Recovery could not be saved. Your existing records and backups are unchanged.');return false;}
 data=next;return true;
}
function farmRecoverySummary(){
 if(!data.farmRecovery)return '';
 return '<div class="card"><strong>Farm layout recovered</strong><p>Recovered missing farm data from '+esc(data.farmRecovery.sources.join(' and '))+'. The calf register has been kept.</p><p class="hint">The 9 November backup may not include later groups or layout edits.</p>'+button('Recovery details','farm-recovery-details')+'</div>';
}
function showFarmRecovery(){
 show('Farm recovery',farmRecoverySummary()+'<p>'+data.zones.length+' locations · '+data.groups.length+' groups · '+data.calves.length+' calf records currently saved.</p><p>If a newer group or outline is still missing, use a newer exported backup. Do not clear browser data: the pre-import backup may still contain your newer setup.</p>');
}
function recoverFarmForm(){
 if(storageLoadFailed){show('Saved records need checking','<p>The current saved records could not be read. They have not been overwritten. Please export or locate your latest backup before restoring it here.</p>');return;}
 const sources=recoveryCandidates();
 const choices=option('','Choose a backup','')+sources.map((source,i)=>option(String(i),source.label+' · '+source.records.groups.length+' groups · '+source.records.zones.length+' locations','')).join('');
 show('Recover paddocks and groups','<p>This adds missing paddocks, shed pens, reference maps and groups. Existing calf records and existing outlines are kept.</p>'+field('Recovery backup',select('source',choices)),v=>{
  const source=sources[Number(v.source)];if(v.source===''||!source)return error('Choose a backup.');
  const result=mergeMissingFarm(data,source.records);
  show('Preview farm recovery','<p>From '+esc(source.label)+'</p><p>'+result.zonesAdded+' locations added · '+result.shapesAdded+' outlines recovered · '+result.groupsAdded+' groups added · '+result.imagesAdded+' reference maps recovered</p><p>Your '+data.calves.length+' calf records will be kept.</p>',()=>{
   const fresh=mergeMissingFarm(data,source.records).next;
   fresh.farmRecovery={id:'farm-recovery-20261115',sources:[source.label],at:new Date().toISOString()};
   if(!saveRecoveredFarm(fresh))return false;mapPage=farmHome();tab='Map';render();say('Farm layout recovered.');return true;
  },'Recover farm layout');return false;
 },'Preview recovery');
}
