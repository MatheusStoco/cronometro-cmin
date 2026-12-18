// ============================================================
// Cronômetro de centiminutos — "banco" na planilha do Google
// O app fica no arquivo app.html deste projeto.
// Endereço do app: URL do /exec + ?k=CHAVE
// ============================================================
const CHAVE = 'TROQUE-ESTA-CHAVE'; // a chave real fica só no Apps Script

const CARROS = [['Duster','XJD'],['Kardian','XJF'],['Geely EX5','XG40A'],['Kwid','XBB'],['Boreal','X1312']];
const CAB_POSTOS = ['id','UET','Posto','Operador','Cronoanalista','Criado em','Atualizado em','Ciclos','dados (não editar)'];
const COL_DADOS = CAB_POSTOS.length; // última coluna
const CAB_CICLOS = ['posto_id','UET','Posto','Operador','Cronoanalista','Nº','Carro','Código','Início','Turno','cmin','segundos'];
const COL_INICIO = CAB_CICLOS.indexOf('Início') + 1;

function aba(nome, cab) {
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName(nome);
  if (!s) {
    s = ss.insertSheet(nome);
    s.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
    s.setFrozenRows(1);
  }
  return s;
}

// --- Turnos: lidos da aba "Turnos" (Turno | Início | Fim), editável na planilha
function turnos() {
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName('Turnos');
  if (!s) {
    s = ss.insertSheet('Turnos');
    s.getRange(1, 1, 4, 3).setValues([['Turno', 'Início', 'Fim'], ['1T', "'05:40", "'14:20"], ['2T', "'14:20", "'22:52"], ['3T', "'22:52", "'05:40"]]);
  }
  const n = s.getLastRow() - 1;
  if (n < 1) return [];
  return s.getRange(2, 1, n, 3).getDisplayValues().filter(r => r[0])
    .map(r => ({ t: r[0], a: minutos(r[1]), b: minutos(r[2]) }));
}
function minutos(x) {
  const m = String(x).match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
// Turno pelo horário de início do ciclo (horário de Brasília). Início inclusivo, fim exclusivo.
function turnoDe(ms, T) {
  const h = Utilities.formatDate(new Date(ms), 'America/Sao_Paulo', 'HH:mm:ss').split(':').map(Number);
  const t = h[0] * 60 + h[1] + h[2] / 60;
  for (const x of T) {
    if (x.a == null || x.b == null) continue;
    const dentro = x.a < x.b ? (t >= x.a && t < x.b) : (t >= x.a || t < x.b);
    if (dentro) return x.t;
  }
  return '';
}

function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Endereço /exec:
//   ?k=CHAVE   -> abre o app do cronômetro
//   ?key=CHAVE -> devolve os postos em JSON
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.k === CHAVE) {
    const t = HtmlService.createTemplateFromFile('app');
    t.chave = CHAVE;
    return t.evaluate()
      .setTitle('Cronômetro cmin')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
  }
  if (p.key !== CHAVE) return resposta({ ok: false, erro: 'chave' });
  return resposta({ ok: true, postos: listar() });
}

function listar() {
  const s = aba('Postos', CAB_POSTOS);
  const n = s.getLastRow() - 1;
  const postos = [];
  if (n > 0) {
    s.getRange(2, COL_DADOS, n, 1).getValues().forEach(r => {
      try { if (r[0]) postos.push(JSON.parse(r[0])); } catch (err) {}
    });
  }
  return postos;
}

// Chamadas feitas pelo app aberto em ?k=
function apiListar(chave) {
  if (chave !== CHAVE) return { ok: false, erro: 'chave' };
  return { ok: true, postos: listar() };
}
function apiSalvar(chave, json) {
  if (chave !== CHAVE) return { ok: false, erro: 'chave' };
  return salvar(JSON.parse(json));
}

// App grava um posto inteiro (a cada toque num carro)
function doPost(e) {
  let corpo;
  try { corpo = JSON.parse(e.postData.contents); } catch (err) { return resposta({ ok: false, erro: 'json' }); }
  if (corpo.key !== CHAVE) return resposta({ ok: false, erro: 'chave' });
  return resposta(salvar(corpo.posto));
}

function salvar(p) {
  if (!p || !p.id) return { ok: false, erro: 'posto' };

  const trava = LockService.getScriptLock();
  trava.waitLock(25000);
  try {
    const sp = aba('Postos', CAB_POSTOS);
    const sc = aba('Ciclos', CAB_CICLOS);

    // --- aba Postos: atualiza ou cria a linha do posto
    const n = sp.getLastRow() - 1;
    const ids = n > 0 ? sp.getRange(2, 1, n, 1).getValues().map(r => String(r[0])) : [];
    const i = ids.indexOf(String(p.id));
    if (i >= 0) {
      let atual = {};
      try { atual = JSON.parse(sp.getRange(i + 2, COL_DADOS).getValue() || '{}'); } catch (err) {}
      if ((atual.u || 0) > (p.u || 0)) return { ok: true, ignorado: true }; // planilha já tem versão mais nova
    }
    const linha = [String(p.id), p.uet || '', p.name || '', p.oper || '', p.crono || '', new Date(p.created),
                   new Date(p.u || Date.now()), (p.recs || []).length, JSON.stringify(p)];
    if (i >= 0) sp.getRange(i + 2, 1, 1, linha.length).setValues([linha]);
    else { sp.appendRow(linha); sp.getRange(sp.getLastRow(), 1).setNumberFormat('@').setValue(String(p.id)); }

    // --- aba Ciclos: refaz as linhas deste posto
    const nc = sc.getLastRow() - 1;
    let resto = [];
    if (nc > 0) resto = sc.getRange(2, 1, nc, CAB_CICLOS.length).getValues().filter(r => String(r[0]) !== String(p.id));
    const T = turnos();
    const novos = (p.recs || []).map((r, k) => {
      const c = CARROS[r.car] || ['?', ''];
      const op = r.op != null ? r.op : (p.oper || ''); // operador de cada ciclo (rodízio)
      return [String(p.id), p.uet || '', p.name || '', op, p.crono || '', k + 1, c[0], c[1],
              new Date(r.start), turnoDe(r.start, T), Math.round(r.ms / 60) / 10, Math.round(r.ms / 100) / 10];
    });
    const tudo = resto.concat(novos);
    if (nc > 0) sc.getRange(2, 1, nc, CAB_CICLOS.length).clearContent();
    if (tudo.length) {
      sc.getRange(2, 1, tudo.length, CAB_CICLOS.length).setValues(tudo);
      sc.getRange(2, 1, tudo.length, 1).setNumberFormat('@');
      sc.getRange(2, COL_INICIO, tudo.length, 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
    }
    return { ok: true };
  } finally {
    trava.releaseLock();
  }
}

// Recalcula a aba Ciclos inteira a partir dos postos (use se mudar os horários dos turnos)
function reprocessar() {
  listar().forEach(p => salvar(p));
}

// Rode esta função uma vez pelo editor para criar as abas e autorizar o script
function configurar() {
  aba('Postos', CAB_POSTOS);
  aba('Ciclos', CAB_CICLOS);
  SpreadsheetApp.getActive().setSpreadsheetTimeZone('America/Sao_Paulo');
}
