// Sincronização com a conta Google (Firebase Auth + Firestore), igual nos apps.
// Sem internet ou sem login o app funciona normalmente: as mudanças ficam numa fila.
const config = {
  apiKey: 'AIzaSyBJ9XWhLOXjGhc-VV4TNIxzlRzZdFcaNzk',
  authDomain: 'meu-bolso-c00cd.firebaseapp.com',
  projectId: 'meu-bolso-c00cd',
  storageBucket: 'meu-bolso-c00cd.firebasestorage.app',
  messagingSenderId: '790780486014',
  appId: '1:790780486014:web:33eeaab54cf1741c65932f'
};
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
const copia = x => JSON.parse(JSON.stringify(x));

// app: nome único; colecao: pasta no Firestore; locais(): itens do aparelho (cada um com id);
// aplicar(lista): troca os itens do aparelho pelos da conta; botao: onde desenhar o login.
export function criarNuvem({ app, colecao, locais, aplicar, botao }) {
  const K_FILA = app + '-nuvem-fila', K_DONO = app + '-nuvem-dono';
  const ler = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } };
  let fila = ler(K_FILA, {});
  let A, fs, auth, db, usuario = null, parar = null, pronto = false;
  let estado = 'carregando', aviso = '';

  const caminho = () => ['usuarios', usuario.uid, colecao];
  const falhou = e => { console.error(e); mostrar('erro', 'Não consegui sincronizar. Vou tentar de novo quando você reabrir o app.'); };

  function enviar() {
    if (!usuario || !pronto) return;
    for (const [id, x] of Object.entries(fila)) {
      const ref = fs.doc(db, ...caminho(), id);
      delete fila[id];
      // Sem await: sem internet o Firestore guarda e envia depois.
      (x ? fs.setDoc(ref, x) : fs.deleteDoc(ref)).catch(e => { if (!(id in fila)) fila[id] = x; gravar(K_FILA, fila); falhou(e); });
    }
    gravar(K_FILA, fila);
  }

  function mudou(id, obj) {
    fila[id] = obj ? copia(obj) : null;
    gravar(K_FILA, fila);
    enviar();
  }

  function escutar() {
    const uid = usuario.uid;
    let primeira = ler(K_DONO, null) !== uid;
    pronto = !primeira;
    if (pronto) enviar();
    parar = fs.onSnapshot(fs.collection(db, ...caminho()), { includeMetadataChanges: true }, s => {
      const remotos = new Map(s.docs.map(d => [d.id, d.data()]));
      if (primeira) {
        // Só junta depois de ouvir o servidor, para nunca apagar nada por engano.
        if (s.metadata.fromCache) return;
        const dono = ler(K_DONO, null);
        if (dono && dono !== uid) { fila = {}; aplicar([]); } // outra conta: não mistura
        else for (const x of locais()) if (!remotos.has(x.id) && !(x.id in fila)) fila[x.id] = copia(x);
        gravar(K_DONO, uid);
        primeira = false; pronto = true;
      } else if (s.empty && s.metadata.fromCache && !s.metadata.hasPendingWrites) return;
      for (const [id, x] of Object.entries(fila)) x ? remotos.set(id, x) : remotos.delete(id);
      aplicar([...remotos.values()]);
      enviar();
      mostrar(s.metadata.fromCache || s.metadata.hasPendingWrites ? 'enviando' : 'ok');
    }, falhou);
  }

  // ---------- botão de conta ----------
  const textos = {
    carregando: 'Conectando…', fora: 'Sem internet para sincronizar.', saiu: 'Entre para ver os mesmos dados no celular e no PC.',
    enviando: 'Sincronizando…', ok: 'Tudo sincronizado.', erro: 'Erro ao sincronizar.'
  };
  const caixa = document.createElement('dialog');
  caixa.className = 'conta-caixa';
  document.body.append(caixa);
  function mostrar(novo, msg = '') {
    estado = novo; aviso = msg;
    botao.className = 'conta ' + estado + (usuario ? ' logado' : '');
    botao.replaceChildren();
    const bola = document.createElement('span');
    bola.className = 'conta-bola';
    bola.textContent = usuario ? (usuario.displayName || usuario.email || '?')[0].toUpperCase() : 'G';
    const rotulo = document.createElement('span');
    rotulo.className = 'conta-texto';
    rotulo.textContent = usuario ? (estado === 'ok' ? 'Sincronizado' : estado === 'erro' ? 'Erro' : 'Sincronizando…') : 'Entrar com Google';
    botao.append(bola, rotulo);
    botao.setAttribute('aria-label', usuario ? `Conta ${usuario.email}. ${textos[estado]}` : 'Entrar com Google');
    if (caixa.open) preencher();
  }
  function preencher() {
    caixa.replaceChildren();
    const el = (tag, txt, cls) => { const e = document.createElement(tag); e.textContent = txt; if (cls) e.className = cls; return e; };
    caixa.append(el('h2', usuario ? usuario.email : 'Sua conta'), el('p', aviso || textos[estado]));
    const linha = el('div', '', 'conta-acoes');
    const fechar = el('button', 'Fechar'); fechar.onclick = () => caixa.close();
    linha.append(fechar);
    if (usuario) {
      const sair = el('button', 'Sair da conta');
      sair.onclick = () => { caixa.close(); A.signOut(auth); };
      linha.append(sair);
      caixa.append(el('p', 'Sair aqui também sai dos seus outros apps neste aparelho.', 'conta-nota'));
    }
    caixa.append(linha);
  }
  const entrar = () => A.signInWithPopup(auth, new A.GoogleAuthProvider()).catch(e => {
    console.error(e);
    mostrar('saiu', `Não foi possível entrar (${e.code || 'erro'}).`);
    preencher(); caixa.showModal();
  });
  botao.onclick = () => {
    if (!usuario && estado !== 'fora' && A) return entrar();
    preencher(); caixa.showModal();
  };
  mostrar('carregando');

  (async () => {
    try {
      const [core, a, f] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(SDK + m + '.js')));
      A = a; fs = f;
      const fb = core.initializeApp(config);
      auth = A.getAuth(fb);
      db = fs.initializeFirestore(fb, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
      A.onAuthStateChanged(auth, u => {
        parar?.(); parar = null; usuario = u; pronto = false;
        if (!u) return mostrar('saiu');
        mostrar('enviando');
        escutar();
      });
    } catch (e) {
      console.warn(e);
      mostrar('fora');
    }
  })();

  return { mudou };
}
