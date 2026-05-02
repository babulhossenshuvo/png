(function(){
'use strict';
const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
const state={files:[],activeIdx:0,quality:80,format:'webp',lockRatio:true,cropRatio:'free',isCropping:false,cropStart:null};

function formatSize(b){if(b<1024)return b+' B';if(b<1048576)return(b/1024).toFixed(1)+' KB';return(b/1048576).toFixed(2)+' MB';}
function toast(m,t='info'){const d=document.createElement('div');d.className='toast '+t;d.textContent=m;$('#toast-container').appendChild(d);setTimeout(()=>{d.remove();},3000);}
function mime(f){return{webp:'image/webp',jpeg:'image/jpeg',png:'image/png',avif:'image/avif'}[f]||'image/webp';}
function ext(f){return f==='jpeg'?'jpg':f;}

// File handling
function addFiles(fileList){
  Array.from(fileList).forEach(f=>{
    if(!f.type.startsWith('image/'))return;
    state.files.push({file:f,img:null,blob:null,url:null,status:'pending',thumbUrl:null});
  });
  loadImages();
}

function loadImages(){
  state.files.forEach((item,i)=>{
    if(item.img)return;
    const r=new FileReader();
    r.onload=e=>{
      const img=new Image();
      img.onload=()=>{item.img=img;item.thumbUrl=e.target.result;if(i===state.files.length-1)initUI();else renderBulkList();};
      img.src=e.target.result;
    };
    r.readAsDataURL(item.file);
  });
}

function initUI(){
  $('#upload-section').classList.add('hidden');
  $('#workspace').classList.remove('hidden');
  if(state.files.length>1)$('#bulk-queue').classList.remove('hidden');
  else $('#bulk-queue').classList.add('hidden');
  renderBulkList();
  selectFile(state.files.length>0?0:0);
}

function selectFile(idx){
  if(!state.files[idx])return;
  state.activeIdx=idx;
  const item=state.files[idx];
  const img=item.img;
  if(!img)return;
  $('#file-name').textContent=item.file.name;
  $('#file-original-size').textContent=formatSize(item.file.size);
  $('#file-dimensions').textContent=img.naturalWidth+'×'+img.naturalHeight;
  $('#resize-width').value=img.naturalWidth;
  $('#resize-height').value=img.naturalHeight;
  $('#crop-w').value=img.naturalWidth;
  $('#crop-h').value=img.naturalHeight;
  $('#crop-x').value=0;$('#crop-y').value=0;
  const bn=item.file.name.replace(/\.[^/.]+$/,'').replace(/[_\s]+/g,'-').toLowerCase();
  $('#seo-filename').value=bn;
  $('#btn-download').classList.toggle('hidden',!item.blob);
  $('#compare-stats').classList.add('hidden');
  if(item.blob&&item.url){
    showProcessed(item);
  } else {
    drawImg(img);
  }
  renderBulkList();
}

function drawImg(img){
  const c=$('#preview-canvas'),ctx=c.getContext('2d');
  c.width=img.naturalWidth;c.height=img.naturalHeight;
  ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(img,0,0);
}

function showProcessed(item){
  const p=new Image();
  p.onload=()=>{drawImg(p);showStats(item,p);};
  p.src=item.url;
}

function showStats(item,pImg){
  $('#stat-original-size').textContent=formatSize(item.file.size);
  $('#stat-processed-size').textContent=formatSize(item.blob.size);
  const s=((1-item.blob.size/item.file.size)*100).toFixed(1);
  $('#stat-saved').textContent=(s>0?s+'%':'Larger');
  $('#stat-dimensions').textContent=pImg.naturalWidth+'×'+pImg.naturalHeight;
  $('#compare-stats').classList.remove('hidden');
}

// Bulk list render
function renderBulkList(){
  const list=$('#bulk-list');list.innerHTML='';
  const totalSize=state.files.reduce((a,f)=>a+f.file.size,0);
  $('#bulk-total-size').textContent=formatSize(totalSize);
  $('#bulk-count').textContent=state.files.length+' files';
  state.files.forEach((item,i)=>{
    const div=document.createElement('div');
    div.className='bulk-item'+(i===state.activeIdx?' active':'');
    const statusClass=item.status;
    const savedTxt=item.blob?(' → '+formatSize(item.blob.size)):'';
    div.innerHTML=`
      <div class="bulk-item-thumb">${item.thumbUrl?'<img src="'+item.thumbUrl+'">':''}</div>
      <div class="bulk-item-info">
        <div class="bulk-item-name">${item.file.name}</div>
        <div class="bulk-item-meta"><span>${formatSize(item.file.size)}${savedTxt}</span></div>
        ${item.status==='processing'?'<div class="bulk-item-progress"><div class="bulk-item-progress-fill" style="width:50%"></div></div>':''}
      </div>
      <div class="bulk-item-status">
        <span class="bulk-status-badge ${statusClass}">${statusClass}</span>
        ${item.blob?'<span class="bulk-item-saved">-'+((1-item.blob.size/item.file.size)*100).toFixed(0)+'%</span>':''}
      </div>
      <button class="bulk-item-remove" data-idx="${i}">✕</button>`;
    div.addEventListener('click',e=>{if(!e.target.closest('.bulk-item-remove'))selectFile(i);});
    list.appendChild(div);
  });
  // Remove buttons
  list.querySelectorAll('.bulk-item-remove').forEach(btn=>{
    btn.addEventListener('click',e=>{
      e.stopPropagation();
      const idx=parseInt(btn.dataset.idx);
      if(state.files[idx]&&state.files[idx].url)URL.revokeObjectURL(state.files[idx].url);
      state.files.splice(idx,1);
      if(!state.files.length){$('#workspace').classList.add('hidden');$('#upload-section').classList.remove('hidden');return;}
      if(state.activeIdx>=state.files.length)state.activeIdx=state.files.length-1;
      initUI();
    });
  });
  // Show/hide download all
  const allDone=state.files.length>1&&state.files.every(f=>f.status==='done');
  $('#btn-download-all').classList.toggle('hidden',!allDone);
}

// Process single image
async function processOne(item){
  if(!item.img)return;
  item.status='processing';renderBulkList();
  const img=item.img;
  const w=parseInt($('#resize-width').value)||img.naturalWidth;
  const h=parseInt($('#resize-height').value)||img.naturalHeight;
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,0,0,img.naturalWidth,img.naturalHeight,0,0,w,h);
  const m=mime(state.format),q=state.quality/100;
  return new Promise(res=>{
    c.toBlob(blob=>{
      if(blob){
        if(item.url)URL.revokeObjectURL(item.url);
        item.blob=blob;item.url=URL.createObjectURL(blob);item.status='done';
      }else{item.status='error';}
      renderBulkList();res();
    },m,q);
  });
}

// Process current
$('#btn-process').addEventListener('click',async()=>{
  const item=state.files[state.activeIdx];if(!item)return;
  $('#processing-overlay').classList.remove('hidden');
  $('#progress-fill').style.width='50%';
  await processOne(item);
  $('#progress-fill').style.width='100%';
  setTimeout(()=>{
    $('#processing-overlay').classList.add('hidden');
    $('#btn-download').classList.remove('hidden');
    showProcessed(item);
    toast('Processed! '+formatSize(item.blob.size),'success');
  },300);
});

// Process All
$('#btn-process-all').addEventListener('click',async()=>{
  $('#processing-overlay').classList.remove('hidden');
  $('#processing-text').textContent='Processing all images...';
  for(let i=0;i<state.files.length;i++){
    $('#progress-fill').style.width=((i/state.files.length)*100)+'%';
    $('#processing-text').textContent=`Processing ${i+1}/${state.files.length}...`;
    await processOne(state.files[i]);
  }
  $('#progress-fill').style.width='100%';
  setTimeout(()=>{
    $('#processing-overlay').classList.add('hidden');
    toast(`All ${state.files.length} images processed!`,'success');
    renderBulkList();
    selectFile(state.activeIdx);
  },300);
});

// Download current
$('#btn-download').addEventListener('click',()=>{
  const item=state.files[state.activeIdx];if(!item||!item.blob)return;
  const fn=($('#seo-filename').value||'image')+'.'+ext(state.format);
  const a=document.createElement('a');a.href=item.url;a.download=fn;a.click();
  toast('Downloaded: '+fn,'success');
});

// Download All as ZIP
$('#btn-download-all').addEventListener('click',async()=>{
  if(typeof JSZip==='undefined'){toast('ZIP library loading...','info');return;}
  const zip=new JSZip();
  state.files.forEach((item,i)=>{
    if(!item.blob)return;
    const fn=item.file.name.replace(/\.[^/.]+$/,'')+'.'+ext(state.format);
    zip.file(fn,item.blob);
  });
  const content=await zip.generateAsync({type:'blob'});
  const a=document.createElement('a');a.href=URL.createObjectURL(content);
  a.download='pixelforge-bulk.zip';a.click();
  toast('ZIP downloaded!','success');
});

// Upload events
$('#browse-btn').addEventListener('click',e=>{e.stopPropagation();$('#file-input').click();});
$('#upload-zone').addEventListener('click',()=>$('#file-input').click());
$('#file-input').addEventListener('change',e=>{if(e.target.files.length)addFiles(e.target.files);});
$('#upload-zone').addEventListener('dragover',e=>{e.preventDefault();$('#upload-zone').classList.add('drag-over');});
$('#upload-zone').addEventListener('dragleave',()=>$('#upload-zone').classList.remove('drag-over'));
$('#upload-zone').addEventListener('drop',e=>{e.preventDefault();$('#upload-zone').classList.remove('drag-over');if(e.dataTransfer.files.length)addFiles(e.dataTransfer.files);});
$('#btn-add-more').addEventListener('click',()=>$('#file-input').click());
$('#btn-remove-all').addEventListener('click',()=>{state.files.forEach(f=>{if(f.url)URL.revokeObjectURL(f.url);});state.files=[];$('#workspace').classList.add('hidden');$('#upload-section').classList.remove('hidden');});
$('#btn-new-file').addEventListener('click',()=>{state.files.forEach(f=>{if(f.url)URL.revokeObjectURL(f.url);});state.files=[];$('#file-input').value='';$('#workspace').classList.add('hidden');$('#upload-section').classList.remove('hidden');});
$('#btn-reset').addEventListener('click',()=>{state.quality=80;$('#quality-slider').value=80;$('#quality-value').textContent='80%';state.format='webp';state.files.forEach(f=>{f.blob=null;f.status='pending';if(f.url)URL.revokeObjectURL(f.url);f.url=null;});selectFile(state.activeIdx);renderBulkList();toast('Reset','info');});

// Nav
$$('.nav-link').forEach(l=>l.addEventListener('click',e=>{e.preventDefault();$$('.nav-link').forEach(n=>n.classList.remove('active'));l.classList.add('active');$$('.control-section').forEach(s=>s.classList.remove('active'));const p=$('#panel-'+l.dataset.section);if(p)p.classList.add('active');$('#crop-overlay-canvas').classList.toggle('hidden',l.dataset.section!=='crop');}));

// Preview tabs
$$('.preview-tab').forEach(t=>t.addEventListener('click',()=>{$$('.preview-tab').forEach(x=>x.classList.remove('active'));t.classList.add('active');const item=state.files[state.activeIdx];if(!item)return;if(t.dataset.preview==='processed'&&item.url)showProcessed(item);else if(item.img)drawImg(item.img);}));

// Quality
$('#quality-slider').addEventListener('input',e=>{state.quality=parseInt(e.target.value);$('#quality-value').textContent=state.quality+'%';});
$$('.quality-presets .preset-btn').forEach(b=>b.addEventListener('click',()=>{$$('.quality-presets .preset-btn').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.quality=parseInt(b.dataset.quality);$('#quality-slider').value=state.quality;$('#quality-value').textContent=state.quality+'%';}));

// Format
$$('.format-btn').forEach(b=>b.addEventListener('click',()=>{$$('.format-btn').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.format=b.dataset.format;}));

// Resize
$('#btn-lock-ratio').addEventListener('click',()=>{state.lockRatio=!state.lockRatio;$('#btn-lock-ratio').classList.toggle('active',state.lockRatio);});
$('#resize-width').addEventListener('input',()=>{const item=state.files[state.activeIdx];if(!item||!item.img)return;const w=parseInt($('#resize-width').value)||0;if(state.lockRatio&&w>0){$('#resize-height').value=Math.round(w/(item.img.naturalWidth/item.img.naturalHeight));}});
$('#resize-height').addEventListener('input',()=>{const item=state.files[state.activeIdx];if(!item||!item.img)return;const h=parseInt($('#resize-height').value)||0;if(state.lockRatio&&h>0){$('#resize-width').value=Math.round(h*(item.img.naturalWidth/item.img.naturalHeight));}});
$$('.scale-presets .preset-btn').forEach(b=>b.addEventListener('click',()=>{$$('.scale-presets .preset-btn').forEach(x=>x.classList.remove('active'));b.classList.add('active');const item=state.files[state.activeIdx];if(!item||!item.img)return;const s=parseFloat(b.dataset.scale);$('#resize-width').value=Math.round(item.img.naturalWidth*s);$('#resize-height').value=Math.round(item.img.naturalHeight*s);}));
$$('.shopify-presets .preset-btn').forEach(b=>b.addEventListener('click',()=>{const[w,h]=b.dataset.preset.split('x').map(Number);$('#resize-width').value=w;$('#resize-height').value=h;state.lockRatio=false;$('#btn-lock-ratio').classList.remove('active');}));

// Crop
$$('.crop-ratios .preset-btn').forEach(b=>b.addEventListener('click',()=>{$$('.crop-ratios .preset-btn').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.cropRatio=b.dataset.ratio;}));
$('#btn-apply-crop').addEventListener('click',()=>{const item=state.files[state.activeIdx];if(!item||!item.img)return;const cx=parseInt($('#crop-x').value)||0,cy=parseInt($('#crop-y').value)||0,cw=parseInt($('#crop-w').value)||item.img.naturalWidth,ch=parseInt($('#crop-h').value)||item.img.naturalHeight;const tc=document.createElement('canvas');tc.width=cw;tc.height=ch;tc.getContext('2d').drawImage(item.img,cx,cy,cw,ch,0,0,cw,ch);const ni=new Image();ni.onload=()=>{item.img=ni;$('#resize-width').value=cw;$('#resize-height').value=ch;drawImg(ni);toast('Crop applied!','success');};ni.src=tc.toDataURL();});

// Auto compress
$('#btn-auto-compress').addEventListener('click',async()=>{
  const tv=parseFloat($('#target-size-input').value);const item=state.files[state.activeIdx];
  if(!tv||!item||!item.img){toast('Enter target size','error');return;}
  const tb=$('#target-size-unit').value==='MB'?tv*1048576:tv*1024;
  $('#processing-overlay').classList.remove('hidden');$('#processing-text').textContent='Finding optimal quality...';
  const img=item.img,w=parseInt($('#resize-width').value)||img.naturalWidth,h=parseInt($('#resize-height').value)||img.naturalHeight;
  const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,img.naturalWidth,img.naturalHeight,0,0,w,h);
  let lo=1,hi=100,bq=50,bb=null;
  for(let i=0;i<10;i++){const mid=Math.floor((lo+hi)/2);$('#progress-fill').style.width=(10+i*8)+'%';const blob=await new Promise(r=>c.toBlob(b=>r(b),mime(state.format),mid/100));if(!blob)break;if(blob.size<=tb){bq=mid;bb=blob;lo=mid+1;}else{hi=mid-1;}}
  if(bb){state.quality=bq;$('#quality-slider').value=bq;$('#quality-value').textContent=bq+'%';if(item.url)URL.revokeObjectURL(item.url);item.blob=bb;item.url=URL.createObjectURL(bb);item.status='done';showProcessed(item);$('#btn-download').classList.remove('hidden');renderBulkList();}
  $('#processing-overlay').classList.add('hidden');
  toast(bb?`Compressed to ${formatSize(bb.size)} at ${bq}%`:'Cannot reach target','success');
});

// SEO preview
['#seo-filename','#seo-alt'].forEach(s=>$(s).addEventListener('input',()=>{$('#seo-preview-fn').textContent=($('#seo-filename').value||'image')+'.'+ext(state.format);$('#seo-preview-alt').textContent=$('#seo-alt').value||'Alt text here';}));

// ===== Support Modal =====
$('#btn-support-nav').addEventListener('click',e=>{
  e.preventDefault();e.stopPropagation();
  $('#support-modal').classList.remove('hidden');
});
$('#modal-close').addEventListener('click',()=>{$('#support-modal').classList.add('hidden');});
$('#support-modal').addEventListener('click',e=>{if(e.target===e.currentTarget)$('#support-modal').classList.add('hidden');});

})();
