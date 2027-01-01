import {criarNuvem} from './nuvem.js';
const $=s=>document.querySelector(s), CHAVE='estante-v1';
const ST={lendo:'Lendo',lido:'Lidos',quero:'Quero ler'};
// Confere os campos de um livro que veio de fora (backup, conta ou versão antiga). Devolve null se não dá para usar.
const num=v=>{const n=Math.floor(+v);return n>0&&isFinite(n)?n:0};
function limparLivro(x){
  if(!x||!x.id||!x.titulo||!Object.hasOwn(ST,x.status))return null;
  const total=num(x.total),atual=num(x.atual),capa=String(x.capa||'');
  const l={...x,id:String(x.id),titulo:String(x.titulo),autor:String(x.autor||''),total,atual:total?Math.min(atual,total):atual,
    capa:/^(https?:\/\/|data:image\/)/i.test(capa)?capa:''};
  if(/^\d{4}-\d{2}-\d{2}$/.test(l.fim))l.fim=String(l.fim);else delete l.fim;
  return l;
}
let livros=[]; try{livros=(JSON.parse(localStorage.getItem(CHAVE))||[]).map(limparLivro).filter(Boolean)}catch(e){}
let aba='todos',filtro='';
function guardar(){try{localStorage.setItem(CHAVE,JSON.stringify(livros))}catch(e){alert('Não consegui salvar neste aparelho.')}}
// Grava no aparelho e avisa a conta Google só do que mudou.
function salvar(){
  let antes=[];try{antes=JSON.parse(localStorage.getItem(CHAVE))||[]}catch(e){}
  const velhos=new Map(antes.map(l=>[l.id,JSON.stringify(l)]));
  for(const l of livros){if(velhos.get(l.id)!==JSON.stringify(l))nuvem.mudou(l.id,l);velhos.delete(l.id)}
  for(const id of velhos.keys())nuvem.mudou(id,null);
  guardar();render()
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
// cor fixa por título, para os livros sem capa não ficarem todos iguais
const CORES=['#7a3b33','#2f4b6e','#3f5a3a','#6b3f6e','#8a5a1f','#1f5c5f','#4a4a52','#8c3b54'];
const cor=t=>CORES[[...String(t||'')].reduce((s,c)=>(s*31+c.codePointAt(0))>>>0,7)%CORES.length];
const capa=l=>l.capa?`<img class="capa" src="${esc(l.capa)}" alt="">`:`<div class="capa" style="background:${cor(l.titulo)}">${esc(l.titulo)}</div>`;
const pct=l=>l.total?Math.min(100,Math.round(l.atual/l.total*100)):0;
const hoje=()=>new Date().toLocaleDateString('sv-SE');
const limpo=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const faltam=l=>l.total?`Faltam ${Math.max(0,l.total-l.atual)} de ${l.total} páginas`:'Informe o total de páginas';
function render(){
  const conta=s=>livros.filter(l=>l.status==s).length;
  const lidos=conta('lido'),lendo=conta('lendo');
  const terminados=inicio=>livros.filter(l=>l.status=='lido'&&l.fim?.startsWith(inicio)).length;
  const noMes=terminados(hoje().slice(0,7)),noAno=terminados(hoje().slice(0,4));
  $('#resumo').textContent=livros.length?`${lidos} ${lidos==1?'lido':'lidos'}, ${lendo} em leitura, ${conta('quero')} na fila`:'Os livros que você leu, lê e quer ler';
  $('#ritmo').textContent=noAno?`Terminados: ${noMes} neste mês, ${noAno} em ${hoje().slice(0,4)}`:'';
  $('#abas').innerHTML=Object.entries({todos:'Todos',...ST}).map(([k,v])=>`<button data-a="${k}" aria-pressed="${k==aba}">${v}</button>`).join('');
  const q=limpo(filtro.trim());
  const lendoAgora=aba=='todos'&&!q?livros.filter(l=>l.status=='lendo'):[];
  $('#agora').innerHTML=lendoAgora.map(l=>`<article data-id="${esc(l.id)}">${capa(l)}<div><h2>${esc(l.titulo)}</h2><p>${esc(l.autor)}</p>
    <div class="barra" role="progressbar" aria-valuenow="${pct(l)}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso"><i style="width:${pct(l)}%"></i></div>
    <p class="quanto">${faltam(l)}${l.total?` (${pct(l)}%)`:''}</p><button type="button" class="btn pri" data-pagina>Atualizar página</button></div></article>`).join('');
  const lista=livros.filter(l=>(aba=='todos'||l.status==aba)&&(!q||limpo(l.titulo+' '+(l.autor||'')).includes(q)));
  $('#grade').innerHTML=lista.map(l=>`<button type="button" class="livro ${esc(l.status)}" data-id="${esc(l.id)}"><span class="pe">${capa(l)}</span><span class="nome">${esc(l.titulo)}</span><small>${
    l.status=='lendo'?(l.total?pct(l)+'% lido':'lendo'):l.status=='lido'?(l.fim?'lido em '+esc(l.fim.split('-').reverse().join('/')):'lido'):'quero ler'}</small></button>`).join('')
    ||`<p class="vazio">${q?'Nenhum livro com esse nome na sua estante.':'Esta prateleira está vazia. Use “Adicionar livro” para começar.'}</p>`;
}
// Nenhum site de busca segura a tela: depois de 8 segundos segue com os outros.
const ESPERA=8000, pegar=u=>fetch(u,{signal:AbortSignal.timeout(ESPERA)});
async function google(q){
  const r=await pegar('https://www.googleapis.com/books/v1/volumes?maxResults=20&q='+encodeURIComponent(q));
  if(!r.ok)throw 0;
  return ((await r.json()).items||[]).map(({volumeInfo:v})=>({titulo:v.title,autor:(v.authors||[]).join(', '),total:v.pageCount||0,capa:(v.imageLinks?.thumbnail||'').replace('http:','https:')}));
}
async function openlib(q){
  const r=await pegar('https://openlibrary.org/search.json?limit=20&fields=title,author_name,cover_i,number_of_pages_median&q='+encodeURIComponent(q));
  if(!r.ok)throw 0;
  return (await r.json()).docs.map(d=>({titulo:d.title,autor:(d.author_name||[]).join(', '),total:d.number_of_pages_median||0,capa:d.cover_i?`https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`:''}));
}
async function apple(q){
  const r=await pegar('https://itunes.apple.com/search?country=br&media=ebook&limit=20&term='+encodeURIComponent(q));
  if(!r.ok)throw 0;
  return (await r.json()).results.map(d=>({titulo:d.trackName,autor:d.artistName||'',total:0,capa:(d.artworkUrl100||'').replace('100x100','400x400')}));
}
async function brasilapi(n){
  const r=await pegar('https://brasilapi.com.br/api/isbn/v1/'+n);
  if(r.status==404)return [];
  if(!r.ok)throw 0;
  const d=await r.json();
  return [{titulo:d.title,autor:(d.authors||[]).join(', '),total:d.page_count||0,capa:(d.cover_url||'').replace('http:','https:')}];
}
async function porIsbn(n){
  const r=await Promise.allSettled([brasilapi(n),google('isbn:'+n),openlib('isbn:'+n)]);
  if(r.every(x=>x.status=='rejected'))throw 0;
  const a=r.flatMap(x=>x.value||[]).filter(x=>x.titulo);
  if(!a.length)return a;
  const total=a.find(x=>x.total)?.total||0;
  let capa=a.find(x=>x.capa)?.capa||'';
  if(!capa){const u=`https://covers.openlibrary.org/b/isbn/${n}-M.jpg`;
    if(await new Promise(ok=>{const i=new Image();i.onload=()=>ok(i.width>1);i.onerror=()=>ok(false);setTimeout(()=>ok(false),ESPERA);i.src=u+'?default=false'}))capa=u}
  return a.map(x=>({...x,total:x.total||total,capa:x.capa||capa}));
}
async function buscar(q){
  const n=q.replace(/[\s-]/g,'').toUpperCase();
  if(/^(\d{9}[\dX]|97[89]\d{10})$/.test(n))return porIsbn(n);
  const r=await Promise.allSettled([google(q),google('intitle:'+q),apple(q),openlib(q)]);
  if(r.every(x=>x.status=='rejected'))throw 0;
  const listas=r.map(x=>x.value||[]),vistas=new Set(),a=[];
  for(let i=0;i<20;i++)for(const l of listas){const x=l[i];if(x&&x.capa&&!vistas.has(x.capa)){vistas.add(x.capa);a.push(x)}}
  const todos=listas.flat(),chave=t=>String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/[:(\-]/)[0].trim();
  return (a.length?a:todos).map(x=>{if(x.total)return x;
    const n=todos.filter(y=>y.total&&chave(y.titulo)==chave(x.titulo)).map(y=>y.total).sort((p,q)=>p-q);
    return n.length?{...x,total:n[n.length>>1],estimado:true}:x});
}
function reduzir(arquivo){
  return new Promise((ok,erro)=>{const img=new Image(),url=URL.createObjectURL(arquivo);
    img.onload=()=>{const c=document.createElement('canvas');c.width=300;c.height=450;
      const e=Math.max(300/img.width,450/img.height),w=img.width*e,h=img.height*e;
      c.getContext('2d').drawImage(img,(300-w)/2,(450-h)/2,w,h);URL.revokeObjectURL(url);ok(c.toDataURL('image/jpeg',.8))};
    img.onerror=erro;img.src=url});
}
const dlg=$('#dlg');
function abrirBusca(){
  dlg.innerHTML=`<form id="fb"><h2>Adicionar livro</h2><label for="q">Nome do livro ou ISBN</label><input id="q" required placeholder="Ex.: Dom Casmurro"><div class="linha"><button class="btn pri">Buscar capa</button><button type="button" class="btn" id="man">Sem capa</button><button type="button" class="btn" id="x">Fechar</button></div></form><div id="res"></div>`;
  dlg.showModal();
  $('#x').onclick=()=>dlg.close();
  $('#man').onclick=()=>editar({titulo:$('#q').value.trim(),autor:'',total:0,capa:''});
  $('#fb').onsubmit=async e=>{e.preventDefault();const res=$('#res');res.textContent='Buscando…';
    try{const a=await buscar($('#q').value.trim());
      res.innerHTML=a.length?a.map((l,i)=>`<button type="button" class="res" data-i="${i}">${capa(l)}<div>${esc(l.titulo)}<br><small>${esc(l.autor)}${l.total?' · '+(l.estimado?'cerca de ':'')+l.total+' pág.':''}</small></div></button>`).join(''):'Nada encontrado. Tente com o nome do autor ou use "Sem capa".';
      res.onclick=ev=>{const d=ev.target.closest('.res');if(d)editar({...a[d.dataset.i]})};
    }catch(err){res.textContent='Não consegui buscar. Verifique a internet e tente de novo.'}
  };
}
function editar(l){
  const novo=!l.id;
  dlg.innerHTML=`<form id="fe"><h2>${novo?'Novo livro':'Editar livro'}</h2><div class="campos"><div class="lado"><div id="prev">${capa(l)}</div>
  <label for="foto">Trocar capa por uma foto</label><input id="foto" type="file" accept="image/*"></div><div>
  <label for="t">Título</label><input id="t" required value="${esc(l.titulo)}">
  <label for="au">Autor</label><input id="au" value="${esc(l.autor)}">
  <label for="s">Situação</label><select id="s">${Object.entries({lendo:'Estou lendo',lido:'Já li',quero:'Quero ler'}).map(([k,v])=>`<option value="${k}" ${k==(l.status||'lendo')?'selected':''}>${v}</option>`).join('')}</select>
  <div id="campoFim"><label for="fim">Terminei em</label><input id="fim" type="date" max="${hoje()}" value="${esc(l.fim||'')}"></div>
  <div class="linha"><a class="btn" target="_blank" rel="noopener" href="https://www.amazon.com.br/s?k=${encodeURIComponent('livro '+l.titulo+' '+(l.autor||''))}">Ver na Amazon</a><a class="btn" target="_blank" rel="noopener" href="https://lista.mercadolivre.com.br/${encodeURIComponent('livro '+l.titulo).replace(/%20/g,'-')}">Ver no Mercado Livre</a><a class="btn" target="_blank" rel="noopener" href="https://www.estantevirtual.com.br/busca?q=${encodeURIComponent(l.titulo+' '+(l.autor||''))}">Ver em sebos</a></div>
  <label for="tp">Total de páginas (confira com o seu exemplar)</label><input id="tp" type="number" min="0" inputmode="numeric" value="${l.total||''}">
  <label for="pa">Página em que estou</label><input id="pa" type="number" min="0" inputmode="numeric" value="${l.atual||''}"></div></div>
  <div class="linha"><button class="btn pri">Salvar</button><button type="button" class="btn" id="x">Cancelar</button>${novo?'':'<button type="button" class="btn" id="del">Excluir</button>'}</div></form>`;
  if(!dlg.open)dlg.showModal();
  $('#x').onclick=()=>dlg.close();
  // Ao marcar como lido, já sugere a data de hoje (dá para mudar ou apagar).
  const mostrarFim=()=>$('#campoFim').hidden=$('#s').value!='lido';
  $('#s').onchange=()=>{if($('#s').value=='lido'&&l.status!='lido'&&!$('#fim').value)$('#fim').value=hoje();mostrarFim()};
  mostrarFim();
  $('#foto').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{l={...l,capa:await reduzir(f)};$('#prev').innerHTML=capa(l)}catch(err){alert('Não consegui ler essa imagem.')}};
  if(!novo)$('#del').onclick=()=>{if(confirm('Excluir este livro?')){livros=livros.filter(x=>x.id!==l.id);dlg.close();salvar()}};
  $('#fe').onsubmit=e=>{e.preventDefault();
    const total=+$('#tp').value||0;let atual=+$('#pa').value||0,status=$('#s').value;
    if(total&&atual>total)atual=total;
    if(status=='lendo'&&total&&atual==total)status='lido';
    if(status=='lido')atual=total;
    const {estimado,...base}=l;
    const d={...base,titulo:$('#t').value.trim(),autor:$('#au').value.trim(),total,atual,status,id:l.id||String(Date.now())};
    if(novo)livros.unshift(d);else livros=livros.map(x=>x.id===d.id?d:x);
    // Data de término: a do campo; se terminou só ao informar a última página, hoje.
    const fim=status!='lido'?'':$('#s').value=='lido'?$('#fim').value:hoje();
    if(fim)d.fim=fim;else delete d.fim;
    dlg.close();salvar()};
}
$('#add').onclick=abrirBusca;
$('#abas').onclick=e=>{if(e.target.dataset.a){aba=e.target.dataset.a;render()}};
$('#grade').onclick=e=>{const d=e.target.closest('.livro');if(d)editar(livros.find(l=>l.id===d.dataset.id))};
$('#agora').onclick=e=>{const d=e.target.closest('article');if(!d)return;editar(livros.find(l=>l.id===d.dataset.id));if(e.target.closest('[data-pagina]'))$('#pa').select()};
$('#filtro').oninput=e=>{filtro=e.target.value;render()};
$('#exp').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(livros)],{type:'application/json'}));a.download='estante-backup.json';a.click()};
$('#imp').onclick=()=>$('#arq').click();
$('#arq').onchange=async e=>{try{const d=JSON.parse(await e.target.files[0].text());
  if(!Array.isArray(d))throw 0;
  // O id vira endereço na conta Google, então só aceita letras, números, - e _.
  const novos=d.map(x=>limparLivro(x&&{...x,id:String(x.id??'').replace(/[^\w-]/g,'')})).filter(Boolean),ruins=d.length-novos.length;
  if(!novos.length)throw 0;
  if(confirm(`Importar ${novos.length} livro(s)? Os outros livros da estante continuam.`+(ruins?` ${ruins} registro(s) com problema ficam de fora.`:''))){
    const t=x=>String(x.titulo).trim().toLowerCase();
    livros=[...novos,...livros.filter(l=>!novos.some(n=>n.id===l.id||t(n)===t(l)))];salvar()}
}catch(err){alert('Arquivo de backup inválido.')}e.target.value=''};
const nuvem=criarNuvem({app:'estante',colecao:'estante',botao:$('#conta'),
  locais:()=>livros,
  aplicar:lista=>{const ordem=l=>+l.id||0;
    livros=lista.map(limparLivro).filter(Boolean).sort((a,b)=>ordem(b)-ordem(a));guardar();render()}});
render();
navigator.storage?.persist?.();
if('serviceWorker'in navigator&&location.protocol=='https:')navigator.serviceWorker.register('sw.js');
