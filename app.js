"use strict";

// Endereço do Apps Script da planilha privada (metas_planilha/Codigo.gs no repositório
// privado): confere o login e guarda metas, fotos e os dados do perfil.
const URL_METAS = "https://script.google.com/macros/s/AKfycbwZwTLclOYGJVVpUOg_vRFthg6Ax2eeuQxP9Jywpacnr8i4a0PaI2nK8GbDztnHzUQ/exec";

const $ = (id) => document.getElementById(id);
const CHAVE_ATLETA = "atleta-id";        // último atleta que usou este aparelho
const CHAVE_SESSAO = "sessao";           // { id, token } de quem entrou com a senha
const CHAVE_FOTOS = "fotos";             // { id: { foto, versao } }, só para quem entrou
const CHAVE_ADIADO = "escolha-adiada";   // tocou em "Agora não"
const CHAVE_METAS = "metas";             // { id: { "2026-11": { treinos, km, enviada } } }
const CHAVE_TRILHA = "trilha";           // aba de conquistas escolhida
const LIMITES = { treinos: [1, 200], km: [1, 3000] };
const PADRAO = { treinos: 12, km: 50 };

// ---------- Utilidades ----------
function ler(chave) { try { return localStorage.getItem(chave); } catch (e) { return null; } }
function gravar(chave, valor) {
  try { valor === null ? localStorage.removeItem(chave) : localStorage.setItem(chave, valor); } catch (e) {}
}
function lerJSON(chave, padrao) { try { return JSON.parse(ler(chave)) || padrao; } catch (e) { return padrao; } }

const semAcento = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fmtKm = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmtNum = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const fmtValor = (n, tipo) => (tipo === "km" ? fmtKm(n) : fmtNum(n));
const unidade = (n, tipo) => (tipo === "km" ? "km" : n === 1 ? "treino" : "treinos");
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
  "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function el(tag, props = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const f of filhos) if (f !== null && f !== undefined && f !== false) e.append(f);
  return e;
}
const SVG_NS = "http://www.w3.org/2000/svg";
function sv(tag, attrs = {}, ...filhos) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) e.setAttribute(k, v);
  for (const f of filhos) if (f !== null && f !== undefined && f !== false) e.append(f);
  return e;
}
function icone(caminho, viewBox = "0 0 24 24") {
  const s = sv("svg", { viewBox, "aria-hidden": "true" });
  s.innerHTML = caminho;   // só caminhos fixos deste arquivo, nunca dados
  return s;
}
const ICONES = {
  seta: '<path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  grupo: '<circle cx="9" cy="8" r="3.4" fill="currentColor"/><path d="M2.5 19.5c.4-3.6 3-5.8 6.5-5.8s6.1 2.2 6.5 5.8z" fill="currentColor"/><circle cx="16.8" cy="9" r="2.7" fill="currentColor" opacity=".7"/><path d="M15.3 13.9c.5-.1 1-.2 1.5-.2 2.8 0 4.8 1.8 5.2 4.8h-4.6c-.3-1.9-1-3.4-2.1-4.6z" fill="currentColor" opacity=".7"/>',
  coroa: '<path d="M2 14 0 2l7 5 6-7 6 7 7-5-2 12z" fill="currentColor"/>',
  trofeu: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v3.5M8.5 20.5h7M9.5 17.5h5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  ok: '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  atencao: '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7v6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.3" fill="currentColor"/>',
  x: '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m9 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  treinos: '<rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="m9 15 2 2 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  km: '<circle cx="6" cy="18" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.6 18H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="18.5" cy="4" r="2.3" fill="currentColor"/>',
  medalha: '<circle cx="12" cy="9" r="6" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8.6 14 7 21.5l5-2.6 5 2.6-1.6-7.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
};

document.querySelectorAll("[data-icone]").forEach((s) => s.append(icone(ICONES[s.dataset.icone])));

function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function somarMes(mes, n) {
  let [a, m] = mes.split("-").map(Number);
  m += n;
  while (m > 12) { m -= 12; a += 1; }
  while (m < 1) { m += 12; a -= 1; }
  return `${a}-${String(m).padStart(2, "0")}`;
}
function nomeMes(mes, comAno = false) {
  const [a, m] = mes.split("-").map(Number);
  return MESES[m - 1] + (comAno ? ` de ${a}` : "");
}
function diasNoMes(mes) { const [a, m] = mes.split("-").map(Number); return new Date(a, m, 0).getDate(); }
function dataBR(iso) { const [a, m, d] = iso.slice(0, 10).split("-"); return `${d}/${m}/${a}`; }
function diaSemana(iso) { const [a, m, d] = iso.split("-").map(Number); return DIAS[new Date(a, m - 1, d).getDay()]; }
function iniciais(nome) {
  const p = nome.replace(/\(.*?\)/g, "").split(/\s+/)
    .filter((x) => x && !/^(da|de|do|das|dos|e|di)$/i.test(x));
  return ((p[0] || "?")[0] + ((p[1] || "")[0] || "")).toUpperCase();
}
function textoAtualizado() {
  return dados && dados.atualizado_em
    ? `Atualizado em ${dataBR(dados.atualizado_em)} às ${dados.atualizado_em.slice(11, 16)}` : "";
}

let avisoTimer = null;
function aviso(texto) {
  const a = $("aviso-rapido");
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { a.hidden = true; }, 2600);
}

// ---------- Estado ----------
let dados = null;
let escolhendo = false;      // tela de login aberta pelo botão "Entrar"
let loginDe = ler(CHAVE_ATLETA);   // atleta escolhido no login, esperando a senha
let entrando = false;        // conferindo a senha
let fotos = lerJSON(CHAVE_FOTOS, {});
let perfil = null;           // { id, estado: "carregando" | "ok" | "erro", email, nascimento }
let salvandoFoto = false;
let editandoMeta = false;    // formulário aberto por "Ajustar meta"
let trilhaAtual = ler(CHAVE_TRILHA) === "km" ? "km" : "treinos";
let grupoAberto = null;      // posição do pódio com a lista de empatados aberta
const abertos = new Set();   // atletas com o detalhe aberto no ranking
let meusAbertos = false;     // "Meus treinos" aberto no Início
let mesesAbertos = null;     // meses abertos em "Meus treinos" (padrão: só o mês atual)
let mesesRanking = [];       // meses escolhidos na aba Ranking (padrão: só o mês atual)
const ABAS = ["inicio", "desempenho", "conquistas", "ranking", "regras", "perfil"];   // perfil: aberto pelo menu

function sessao() {
  const s = lerJSON(CHAVE_SESSAO, null);
  return s && s.id && s.token ? s : null;
}
// Atleta que entrou neste aparelho
function atletaEscolhido() {
  const s = sessao();
  return s && dados ? dados.atletas.find((a) => a.id === s.id) || null : null;
}
function abaAtual() {
  const h = location.hash.slice(1);
  return ABAS.includes(h) && (h !== "perfil" || atletaEscolhido()) ? h : "inicio";
}

function mostrar() {
  if (!dados) return;
  const eu = atletaEscolhido();
  if (!eu && sessao()) limparSessao();   // atleta saiu da lista
  const telaEscolha = escolhendo || (!eu && ler(CHAVE_ADIADO) !== "1");

  $("estado").hidden = true;
  $("tela-escolha").hidden = !telaEscolha;
  document.body.classList.toggle("travado", telaEscolha);
  if (telaEscolha) {
    mostrarLogin();
  }

  $("avatar").hidden = !eu;
  if (eu) {
    $("avatar").replaceChildren(rosto(eu));
    $("avatar").setAttribute("aria-label", `Conta: ${eu.nome}`);
    $("menu-nome").textContent = eu.nome;
  } else {
    abrirMenu(false);
  }

  const aba = abaAtual();
  for (const a of ABAS) $(`tela-${a}`).hidden = a !== aba;
  document.querySelectorAll(".abas a").forEach((l) => {
    if (l.dataset.aba === aba) l.setAttribute("aria-current", "page");
    else l.removeAttribute("aria-current");
  });
  if (aba === "inicio") mostrarInicio(eu);
  else if (aba === "desempenho") mostrarDesempenho(eu);
  else if (aba === "conquistas") mostrarConquistas(eu);
  else if (aba === "ranking") mostrarRanking(eu);
  else if (aba === "perfil") mostrarPerfil(eu);
  else $("regra-inicio").textContent = dataBR(inicioRanking());
}

window.addEventListener("hashchange", () => { abrirMenu(false); mostrar(); window.scrollTo(0, 0); });

// ---------- Planilha privada (login, perfil, fotos e metas) ----------
async function pedir(acao, extra = {}) {
  const s = sessao();
  const resp = await fetch(URL_METAS, {
    method: "POST",
    body: JSON.stringify({ ...extra, acao, token: s ? s.token : undefined }),
  });
  const res = await resp.json();
  // Sessão vencida, ou data de nascimento corrigida no Treinus: entra de novo
  if (!res.ok && res.erro === "sessao" && s && (sessao() || {}).token === s.token) {
    limparSessao();
    loginDe = s.id;
    gravar(CHAVE_ADIADO, null);
    mostrar();
    erroSenha("Sua entrada venceu. Digite a senha de novo.");
  }
  return res;
}

function limparSessao() {
  gravar(CHAVE_SESSAO, null);
  gravar(CHAVE_FOTOS, null);
  fotos = {};
  perfil = null;
}

// Foto do atleta ou, sem foto, as iniciais
function rosto(a) {
  const f = fotos[a.id] && fotos[a.id].foto;
  return typeof f === "string" && f.startsWith("data:image/jpeg;base64,")
    ? el("img", { src: f, alt: "" }) : document.createTextNode(iniciais(a.nome));
}

// ---------- Login: escolhe o nome e digita a senha (data de nascimento) ----------
function mostrarLogin() {
  const atleta = loginDe && dados.atletas.find((a) => a.id === loginDe);
  if (!atleta) loginDe = null;
  $("passo-nome").hidden = !!atleta;
  $("passo-senha").hidden = !atleta;
  $("tela-escolha").setAttribute("aria-labelledby", atleta ? "t-senha" : "t-escolha");
  $("pular").hidden = entrando;
  if (atleta) {
    $("t-senha").textContent = `Olá, ${atleta.nome}`;
    $("entrar").disabled = $("trocar-nome").disabled = entrando;
    $("entrar").textContent = entrando ? "Entrando…" : "Entrar";
  } else {
    filtrarOpcoes();
  }
}

function erroSenha(texto) {
  $("senha-erro").textContent = texto || "";
  $("senha-erro").hidden = !texto;
}

// Vai colocando as barras enquanto digita: 10051990 -> 10/05/1990
$("senha").addEventListener("input", () => {
  const n = $("senha").value.replace(/\D/g, "").slice(0, 8);
  $("senha").value = [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join("/");
  erroSenha("");
});

function dataCompleta(texto) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  if (!m) return false;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return d.getDate() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1;
}

function textoEspera(min) {
  if (min >= 90) return `${Math.ceil(min / 60)} horas`;
  return min === 1 ? "1 minuto" : `${min} minutos`;
}

$("passo-senha").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (entrando || !loginDe) return;
  const senha = $("senha").value;
  if (!dataCompleta(senha)) {
    erroSenha("Digite a data completa, com o ano de 4 números. Exemplo: 05/03/1990.");
    $("senha").focus();
    return;
  }
  const id = loginDe;
  entrando = true;
  erroSenha("");
  mostrarLogin();
  let erro = "";
  try {
    const res = await pedir("entrar", { id, senha });
    if (res.ok) entrou(id, res.token);
    else if (res.erro === "senha") {
      erro = `Essa data não confere. ${res.restantes === 1 ? "Resta 1 tentativa" : `Restam ${res.restantes} tentativas`}. `
        + "Se ela estiver certa, peça à assessoria para conferir seu cadastro no Treinus.";
    } else if (res.erro === "bloqueado") {
      erro = `Muitas tentativas erradas. Tente de novo em ${textoEspera(res.minutos)}.`;
    } else if (res.erro === "sem_cadastro") {
      erro = "Seu acesso ainda não foi liberado. Fale com a assessoria.";
    } else erro = "Não consegui entrar agora. Tente de novo em alguns minutos.";
  } catch (e) {
    erro = "Não consegui conectar. Verifique sua internet e tente de novo.";
  }
  entrando = false;
  if (erro) { mostrarLogin(); erroSenha(erro); $("senha").focus(); } else mostrar();
});

function entrou(id, token) {
  gravar(CHAVE_SESSAO, JSON.stringify({ id, token }));
  gravar(CHAVE_ATLETA, id);
  gravar(CHAVE_ADIADO, null);
  escolhendo = false;
  editandoMeta = false;
  loginDe = null;
  delete $("meta-form").dataset.aberto;
  $("busca").value = "";
  $("senha").value = "";
  window.scrollTo(0, 0);
  sincronizar();
}

$("trocar-nome").addEventListener("click", () => {
  loginDe = null;
  $("senha").value = "";
  erroSenha("");
  mostrarLogin();
  $("tela-escolha").scrollTop = 0;
});

function filtrarOpcoes() {
  const termo = semAcento($("busca").value.trim());
  const nomes = dados.atletas
    .filter((a) => !termo || semAcento(a.nome).includes(termo))
    .sort((x, y) => semAcento(x.nome).localeCompare(semAcento(y.nome)));
  $("opcoes").replaceChildren(...nomes.map((a) =>
    el("li", {}, el("button", { type: "button", text: a.nome, onclick: () => escolher(a.id) }))));
  $("sem-resultado").hidden = nomes.length > 0;
}

function escolher(id) {
  loginDe = id;
  $("senha").value = "";
  erroSenha("");
  mostrarLogin();
  $("tela-escolha").scrollTop = 0;
  $("senha").focus();
}

function abrirEscolha() {
  escolhendo = true;
  mostrar();
  $("tela-escolha").scrollTop = 0;
}

$("busca").addEventListener("input", filtrarOpcoes);
$("pular").addEventListener("click", () => {
  if (!atletaEscolhido()) gravar(CHAVE_ADIADO, "1");
  escolhendo = false;
  $("busca").value = "";
  mostrar();
});
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-acao='escolher']")) abrirEscolha();
});

// Menu da conta (iniciais no topo): mostra quem está usando e o botão Sair.
// Trocar de atleta só depois de sair, para ninguém ficar alternando entre atletas.
function abrirMenu(abrir) {
  $("menu-conta").hidden = !abrir;
  $("avatar").setAttribute("aria-expanded", String(abrir));
}
$("avatar").addEventListener("click", () => {
  const abrir = $("menu-conta").hidden;
  abrirMenu(abrir);
  if (abrir) $("abrir-perfil").focus();
});
document.addEventListener("click", (e) => {
  if (!$("menu-conta").hidden && !e.target.closest("#menu-conta, #avatar")) abrirMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("menu-conta").hidden) { abrirMenu(false); $("avatar").focus(); }
});
$("abrir-perfil").addEventListener("click", () => { abrirMenu(false); location.hash = "perfil"; });
$("sair").addEventListener("click", () => {
  abrirMenu(false);
  limparSessao();
  loginDe = null;
  erroSenha("");
  gravar(CHAVE_ATLETA, null);
  gravar(CHAVE_ADIADO, null);
  escolhendo = false;
  editandoMeta = false;
  delete $("meta-form").dataset.aberto;
  abertos.clear();
  meusAbertos = false;
  mesesAbertos = null;
  grupoAberto = null;
  $("busca").value = "";
  history.replaceState(null, "", location.pathname + location.search);   // volta para o Início
  mostrar();
  $("tela-escolha").scrollTop = 0;
});

// ---------- Meu perfil ----------
function mostrarPerfil(eu) {
  $("perfil-foto").replaceChildren(rosto(eu));
  $("perfil-nome").textContent = eu.nome;
  const temFoto = !!fotos[eu.id];
  $("trocar-foto").textContent = salvandoFoto ? "Salvando…" : temFoto ? "Trocar foto" : "Colocar foto";
  $("trocar-foto").disabled = $("tirar-foto").disabled = salvandoFoto;
  $("tirar-foto").hidden = !temFoto || salvandoFoto;
  if (!perfil || perfil.id !== eu.id) carregarPerfil(eu.id);
  const texto = (v) => (perfil.estado === "carregando" ? "Carregando…" : perfil.estado === "erro" ? "–" : v || "Não informado");
  $("perfil-email").textContent = texto(perfil.email);
  $("perfil-nascimento").textContent = texto(perfil.nascimento && dataBR(perfil.nascimento));
  $("perfil-erro").hidden = perfil.estado !== "erro";
}

async function carregarPerfil(id) {
  const meu = perfil = { id, estado: "carregando" };
  try {
    const res = await pedir("perfil");
    if (res.ok) Object.assign(meu, { estado: "ok", email: res.perfil.email, nascimento: res.perfil.nascimento });
    else meu.estado = "erro";
  } catch (e) { meu.estado = "erro"; }
  if (perfil === meu && abaAtual() === "perfil") mostrar();
}
$("perfil-tentar").addEventListener("click", () => { perfil = null; mostrar(); });

// Recorta o meio da foto em quadrado e reduz para 200 px. Refazer a imagem também
// apaga os dados escondidos nela, como o lugar onde foi tirada.
async function reduzirFoto(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    const tela = document.createElement("canvas");
    tela.width = tela.height = 200;
    const c = tela.getContext("2d");
    c.fillStyle = "#2a2526";   // fundo de imagens transparentes
    c.fillRect(0, 0, 200, 200);
    c.imageSmoothingQuality = "high";
    c.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, 200, 200);
    for (const q of [0.85, 0.7, 0.5, 0.3]) {
      const foto = tela.toDataURL("image/jpeg", q);
      if (foto.length <= 40000) return foto;
    }
    throw new Error("foto grande demais");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function gravarFoto(foto) {
  const eu = atletaEscolhido();
  if (!eu || salvandoFoto) return;
  salvandoFoto = true;
  mostrar();
  let texto = "Não consegui salvar. Tente de novo.";
  try {
    const res = await pedir("foto", { foto });
    if (res.ok && (sessao() || {}).id === eu.id) {
      if (foto) fotos[eu.id] = { foto, versao: res.versao };
      else delete fotos[eu.id];
      gravar(CHAVE_FOTOS, JSON.stringify(fotos));
      texto = foto ? "Foto salva!" : "Foto removida";
    }
  } catch (e) { texto = "Sem conexão. Tente de novo."; }
  salvandoFoto = false;
  mostrar();
  aviso(texto);
}

$("trocar-foto").addEventListener("click", () => $("arquivo-foto").click());
$("arquivo-foto").addEventListener("change", async () => {
  const arquivo = $("arquivo-foto").files[0];
  $("arquivo-foto").value = "";   // permite escolher a mesma foto de novo
  if (!arquivo) return;
  let foto;
  try { foto = await reduzirFoto(arquivo); } catch (e) { aviso("Não consegui abrir essa imagem. Tente outra."); return; }
  gravarFoto(foto);
});
$("tirar-foto").addEventListener("click", () => gravarFoto(null));

// ---------- Início ----------
function mostrarInicio(eu) {
  $("cta-escolher").hidden = !!eu;
  $("hero").hidden = !eu;
  $("meus").hidden = !eu;
  $("meta").hidden = !eu;
  $("atualizado-inicio").textContent = textoAtualizado();
  if (!eu) return;

  $("ola").textContent = `Olá, ${eu.nome}`;
  // O cartão mostra o ranking do mês atual
  const mes = mesAtual();
  const rk = rankingDe([mes]);
  const meu = rk.find((x) => x.id === eu.id);
  if (meu) {
    const empatados = rk.filter((x) => x.posicao === meu.posicao).length - 1;
    $("v-pos").textContent = `${meu.posicao}º`;
    $("r-pos1").textContent = `lugar no ranking de ${nomeMes(mes)}`;
    $("r-pos2").textContent = empatados
      ? `empatado com ${empatados} ${empatados === 1 ? "atleta" : "atletas"}`
      : `entre ${rk.length} ${rk.length === 1 ? "atleta" : "atletas"}`;
  } else {
    $("v-pos").textContent = "–";
    $("r-pos1").textContent = `ainda sem treinos em ${nomeMes(mes)}`;
    $("r-pos2").textContent = "o primeiro já te coloca no ranking do mês";
  }
  const treinosMes = meu ? meu.treinos : 0;
  $("v-treinos").textContent = treinosMes;
  $("r-treinos").textContent = treinosMes === 1 ? "treino no mês" : "treinos no mês";
  $("v-km").textContent = fmtKm(meu ? meu.km : 0);
  mostrarMeus(eu);
  mostrarMeta(eu);
}

// "Meus treinos": a mesma lista de dias do ranking, só da pessoa
function mostrarMeus(eu) {
  const dias = diasDe(eu);
  $("meus-resumo").textContent = dias.length
    ? `${dias.length} ${dias.length === 1 ? "dia" : "dias"} com corrida desde ${nomeMes(mesInicio(), true)}`
    : "Nenhuma corrida registrada ainda";
  $("ver-meus").setAttribute("aria-expanded", String(meusAbertos));
  $("meus-dias").hidden = !meusAbertos;
  if (meusAbertos) preencherMeus($("meus-dias"), dias);
}

// Com mais de um mês, agrupa por mês (mais recente primeiro): o mês atual vem aberto,
// os anteriores fechados. Com um mês só, mostra a lista de dias direto.
function preencherMeus(cont, dias) {
  const atual = mesAtual();
  const porMes = new Map();
  for (const d of dias) {
    const m = d[0].slice(0, 7);
    if (!porMes.has(m)) porMes.set(m, []);
    porMes.get(m).push(d);
  }
  const meses = [...new Set([atual, ...porMes.keys()])].sort().reverse();
  if (meses.length === 1) {
    cont.replaceChildren(...(dias.length ? dias.map(linhaDia)
      : [el("p", { class: "dt-motivo", text: "Nenhuma corrida registrada ainda." })]));
    return;
  }
  if (!mesesAbertos) mesesAbertos = new Set([atual]);
  cont.replaceChildren(...meses.map((m) => {
    const ds = porMes.get(m) || [];
    const { treinos, km } = somarDias(ds);
    const seta = icone(ICONES.seta);
    seta.classList.add("seta");
    const grupo = el("details", { class: "mes-grupo", open: mesesAbertos.has(m) },
      el("summary", {},
        el("span", { class: "mes-nome", text: cap(nomeMes(m, true)) }),
        el("span", { class: "mes-resumo", text: `${treinos} ${treinos === 1 ? "treino" : "treinos"} · ${fmtKm(km)} km` }),
        seta),
      ...(ds.length ? ds.map(linhaDia) : [el("p", { class: "dt-motivo", text: `Nenhuma corrida em ${nomeMes(m)} ainda.` })]));
    grupo.addEventListener("toggle", () => { if (grupo.open) mesesAbertos.add(m); else mesesAbertos.delete(m); });
    return grupo;
  }));
}
$("ver-meus").addEventListener("click", () => {
  const eu = atletaEscolhido();
  if (!eu) return;
  meusAbertos = !meusAbertos;
  mostrarMeus(eu);
});

// ---------- Metas ----------
// Duas metas por mês: nº de treinos e km. Ficam no aparelho e na planilha privada.
const TIPOS = ["treinos", "km"];

const numOuNulo = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
function normalizarMeta(m) {
  if (!m || typeof m !== "object") return null;
  if ("tipo" in m) {   // formato antigo (uma meta só por mês): vira o formato novo e é reenviado
    return { treinos: m.tipo === "treinos" ? numOuNulo(m.valor) : null,
      km: m.tipo === "km" ? numOuNulo(m.valor) : null, enviada: false };
  }
  return { treinos: numOuNulo(m.treinos), km: numOuNulo(m.km), enviada: !!m.enviada };
}
const temMeta = (m) => !!m && (m.treinos !== null || m.km !== null);

function todasMetas() {
  const bruto = lerJSON(CHAVE_METAS, {});
  const t = {};
  for (const [id, meses] of Object.entries(bruto || {})) {
    if (!meses || typeof meses !== "object") continue;
    t[id] = {};
    for (const [mes, m] of Object.entries(meses)) {
      const n = normalizarMeta(m);
      if (temMeta(n)) t[id][mes] = n;
    }
  }
  return t;
}
function metasDo(id) { return todasMetas()[id] || {}; }
function gravarMetaLocal(id, mes, meta) {
  const t = todasMetas();
  (t[id] = t[id] || {})[mes] = meta;
  gravar(CHAVE_METAS, JSON.stringify(t));
}
const descrever = (valor, tipo) => `${fmtNum(valor)} ${unidade(valor, tipo)}`;
const mesAtual = () => hojeISO().slice(0, 7);

function mostrarMeta(eu) {
  const mes = mesAtual();
  const meta = metasDo(eu.id)[mes];
  const definida = temMeta(meta);
  const formAberto = editandoMeta || !definida;

  $("t-meta").textContent = !definida ? `Defina uma meta para ${nomeMes(mes)}`
    : editandoMeta ? `Editar metas de ${nomeMes(mes)}` : `Metas de ${nomeMes(mes)}`;
  $("meta-acomp").hidden = formAberto;
  $("meta-form").hidden = !formAberto;
  if (formAberto) {
    if (!$("meta-form").dataset.aberto) abrirForm(eu);
    $("cancelar").hidden = !definida;
    $("form-info").textContent = definida
      ? "Ajuste suas metas do mês."
      : `Quantos treinos e quantos km você quer fazer em ${nomeMes(mes)}? Contam pelas mesmas regras do ranking (veja a aba Regras).`;
  } else {
    delete $("meta-form").dataset.aberto;
    desenharAcompanhamento(eu, mes, meta);
  }
  mostrarHistorico(eu);
}

function abrirForm(eu) {
  const metas = metasDo(eu.id);
  const mes = mesAtual();
  const base = metas[mes] || metas[somarMes(mes, -1)] || {};   // sugere as metas do mês passado
  for (const t of TIPOS) $(`f-${t}`).value = base[t] ?? PADRAO[t];
  $("f-erro").hidden = true;
  $("meta-form").dataset.aberto = "1";
}

document.querySelectorAll("[data-passo]").forEach((b) => b.addEventListener("click", () => {
  const tipo = b.dataset.campo;
  const campo = $(`f-${tipo}`);
  const passo = (tipo === "km" ? 5 : 1) * Number(b.dataset.passo);
  const [min, max] = LIMITES[tipo];
  campo.value = Math.min(max, Math.max(min, Math.round(Number(campo.value) || 0) + passo));
}));

$("meta-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const eu = atletaEscolhido();
  if (!eu) return;
  const meta = { enviada: false };
  for (const t of TIPOS) {
    const campo = $(`f-${t}`);
    const v = Number(campo.value);
    const [min, max] = LIMITES[t];
    if (campo.value === "" || !Number.isInteger(v) || v < min || v > max) {
      $("f-erro").textContent = `${t === "km" ? "Km" : "Treinos"}: digite um número inteiro entre ${min} e ${max}.`;
      $("f-erro").hidden = false;
      campo.focus();
      return;
    }
    meta[t] = v;
  }
  const mes = mesAtual();
  gravarMetaLocal(eu.id, mes, meta);
  editandoMeta = false;
  delete $("meta-form").dataset.aberto;
  mostrar();
  aviso(`Metas de ${nomeMes(mes)} salvas!`);
  enviarPendentes();
});

$("ajustar").addEventListener("click", () => {
  const eu = atletaEscolhido();
  if (!eu) return;
  editandoMeta = true;
  abrirForm(eu);
  mostrar();
  $("meta").scrollIntoView({ behavior: "smooth", block: "start" });
});
$("cancelar").addEventListener("click", () => {
  editandoMeta = false;
  delete $("meta-form").dataset.aberto;
  mostrar();
});

// Envia para a planilha as metas salvas aqui (só as de quem entrou)
async function enviarPendentes() {
  const s = sessao();
  if (!s) return;
  for (const [mes, m] of Object.entries(metasDo(s.id))) {
    if (m.enviada) continue;
    try {
      const res = await pedir("metas", { mes, treinos: m.treinos, km: m.km });
      if (!sessao()) return;
      if (!res.ok) continue;
      const atual = todasMetas();
      const agora = atual[s.id] && atual[s.id][mes];
      if (agora && agora.treinos === m.treinos && agora.km === m.km) {
        agora.enviada = true;
        gravar(CHAVE_METAS, JSON.stringify(atual));
      }
    } catch (e) { /* sem internet: tenta de novo na próxima abertura */ }
  }
}

// Envia o que falta e traz as metas de outro aparelho e as fotos novas dos atletas
async function sincronizar() {
  const s = sessao();
  if (!s) return;
  await enviarPendentes();
  if (!sessao()) return;
  try {
    const versoes = Object.fromEntries(Object.entries(fotos).map(([id, f]) => [id, f.versao]));
    const res = await pedir("sincronizar", { fotos: versoes });
    if (!res.ok || (sessao() || {}).token !== s.token) return;
    const metasMudaram = juntarMetas(s.id, res.metas || []);
    const fotosMudaram = juntarFotos(res.fotos || {}, res.fotos_removidas || []);
    if (metasMudaram && !editandoMeta) delete $("meta-form").dataset.aberto;
    if (metasMudaram || fotosMudaram) mostrar();
  } catch (e) { /* sem internet: fica com o que está neste aparelho */ }
}

function juntarMetas(id, recebidas) {
  const todas = todasMetas();
  const minhas = (todas[id] = todas[id] || {});
  let mudou = false;
  for (const r of recebidas) {
    if (!/^\d{4}-\d{2}$/.test(r.mes)) continue;
    const m = normalizarMeta(r);
    if (!temMeta(m)) continue;
    const local = minhas[r.mes];
    if (local && !local.enviada) continue;   // mudança feita aqui e ainda não enviada vale mais
    if (!local || local.treinos !== m.treinos || local.km !== m.km) {
      minhas[r.mes] = { treinos: m.treinos, km: m.km, enviada: true };
      mudou = true;
    }
  }
  if (mudou) gravar(CHAVE_METAS, JSON.stringify(todas));
  return mudou;
}

function juntarFotos(novas, removidas) {
  if (salvandoFoto) return false;   // a própria foto está mudando agora
  for (const [id, f] of Object.entries(novas)) fotos[id] = { foto: f.foto, versao: f.versao };
  for (const id of removidas) delete fotos[id];
  const mudou = Object.keys(novas).length > 0 || removidas.length > 0;
  if (mudou) gravar(CHAVE_FOTOS, JSON.stringify(fotos));
  return mudou;
}

// ---------- Acompanhamento das metas ----------
function serieDoMes(eu, mes, tipo) {
  const n = diasNoMes(mes);
  const porDia = new Array(n + 1).fill(0);
  for (const [data, , km] of eu.corridas || []) {
    if (data.startsWith(mes)) porDia[Number(data.slice(8, 10))] += tipo === "km" ? km : 1;
  }
  const acum = [0];
  for (let d = 1; d <= n; d++) acum[d] = acum[d - 1] + porDia[d];
  return { n, porDia, acum };
}

function barraProgresso(pct, rotulo, classe = "barra") {
  const fill = el("span");
  fill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  return el("div", { class: classe, role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100",
    "aria-valuenow": String(Math.min(100, pct)), "aria-label": rotulo }, fill);
}

// Um bloco por meta: número, barra, ritmo e, logo abaixo, o gráfico de evolução no mês
function blocoProgresso(eu, mes, tipo, meta, n, hoje) {
  const { porDia, acum } = serieDoMes(eu, mes, tipo);
  const feito = acum[hoje];
  const pct = Math.round((feito / meta) * 100);
  let ic, texto;
  if (feito >= meta) {
    ic = ICONES.trofeu;
    texto = [el("strong", { text: "Meta batida!" }), " Tudo o que vier agora é bônus."];
  } else {
    const falta = meta - feito;
    const diasRest = n - hoje + 1;
    const noRitmo = feito >= (meta * hoje) / n;
    ic = noRitmo ? ICONES.ok : ICONES.atencao;
    texto = [el("strong", { text: noRitmo ? "No ritmo." : "Abaixo do ritmo." }),
      ` Faltam ${fmtValor(falta, tipo)} ${unidade(falta, tipo)} em ${diasRest} ${diasRest === 1 ? "dia" : "dias"}.`];
  }
  const nome = tipo === "km" ? "Quilômetros" : "Treinos";

  const grafico = el("div", { class: "grafico" });
  desenharGrafico(grafico, { n, acum, hoje, meta: { tipo, valor: meta }, mes });
  const linhas = [];
  for (let d = n; d >= 1; d--) {   // do dia mais recente para o mais antigo
    if (!porDia[d]) continue;
    const iso = `${mes}-${String(d).padStart(2, "0")}`;
    linhas.push(el("tr", {},
      el("td", { text: `${dataBR(iso).slice(0, 5)} (${diaSemana(iso)})` }),
      el("td", { text: fmtValor(porDia[d], tipo) }),
      el("td", { text: fmtValor(acum[d], tipo) })));
  }
  if (!linhas.length) linhas.push(el("tr", {}, el("td", { colspan: "3", text: "Nenhum treino neste mês ainda." })));

  return el("div", { class: `bloco-meta t-${tipo}` },
    el("div", { class: "bm-cab" }, el("span", { class: "ic-tipo" }, icone(ICONES[tipo])), el("h3", { class: "bm-rotulo", text: nome }), el("span", { class: "bm-pct", text: `${pct}%` })),
    el("p", { class: "bm-num" }, el("strong", { text: fmtValor(feito, tipo) }), el("span", { text: ` de ${descrever(meta, tipo)}` })),
    barraProgresso(pct, `Progresso da meta de ${nome.toLowerCase()}`),
    el("p", { class: "status" }, icone(ic), el("span", {}, ...texto)),
    el("h4", { class: "sub", text: `Evolução de ${tipo === "km" ? "km" : "treinos"} no mês` }),
    el("div", { class: "legenda", "aria-hidden": "true" },
      el("span", {}, el("i", { class: "chave chave-real" }), "Realizado"),
      el("span", {}, el("i", { class: "chave chave-meta" }), "Ritmo para bater a meta")),
    grafico,
    el("details", { class: "tabela" }, el("summary", { text: "Ver dias com treino" }),
      el("table", {},
        el("thead", {}, el("tr", {}, el("th", { scope: "col", text: "Dia" }),
          el("th", { scope: "col", text: "No dia" }), el("th", { scope: "col", text: "Acumulado" }))),
        el("tbody", {}, ...linhas))));
}

function desenharAcompanhamento(eu, mes, meta) {
  const n = diasNoMes(mes);
  const hoje = Number(hojeISO().slice(8, 10));
  $("metas-prog").replaceChildren(...TIPOS.filter((t) => meta[t] !== null).map((t) =>
    blocoProgresso(eu, mes, t, meta[t], n, hoje)));
}

// Meses que terminaram: meta x realizado
function mostrarHistorico(eu) {
  const atual = mesAtual();
  const metas = metasDo(eu.id);
  const meses = Object.keys(metas).filter((m) => m < atual && m >= mesInicio()).sort().reverse();
  $("historico").hidden = !meses.length;
  $("hist-lista").replaceChildren(...meses.map((mes) => {
    const meta = metas[mes];
    const linhas = TIPOS.filter((t) => meta[t] !== null).map((t) => {
      const { n, acum } = serieDoMes(eu, mes, t);
      const feito = acum[n];
      const bateu = feito >= meta[t];
      const pct = Math.round((feito / meta[t]) * 100);
      return el("div", { class: `hist-linha t-${t}` },
        el("span", { class: "hist-rotulo", text: t === "km" ? "Km" : "Treinos" }),
        el("span", { class: "hist-valor" }, el("strong", { text: fmtValor(feito, t) }),
          ` de ${descrever(meta[t], t)} · ${pct}%`),
        el("span", { class: `hist-chip${bateu ? " ok" : ""}` }, icone(bateu ? ICONES.ok : ICONES.x),
          bateu ? "Batida" : "Não batida"),
        barraProgresso(pct, `${t === "km" ? "Km" : "Treinos"} em ${nomeMes(mes)}`, "barra mini"));
    });
    return el("li", { class: "hist-mes" }, el("h3", { text: cap(nomeMes(mes, true)) }), ...linhas);
  }));
}

function passoBonito(bruto) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(bruto, 1e-9))));
  const f = bruto / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

function desenharGrafico(cont, { n, acum, hoje, meta, mes }) {
  const W = 320, H = 180, M = { e: 34, d: 14, t: 18, b: 26 };
  const iw = W - M.e - M.d, ih = H - M.t - M.b;
  const maior = Math.max(meta.valor, acum[hoje], 1);
  const passo = Math.max(meta.tipo === "km" ? 1 : 1, passoBonito(maior / 3));
  const ymax = Math.ceil((maior * 1.04) / passo) * passo;
  const x = (d) => M.e + (d / n) * iw;
  const y = (v) => M.t + ih - (v / ymax) * ih;
  const fmt = (v) => fmtValor(v, meta.tipo);

  const svg = sv("svg", {
    viewBox: `0 0 ${W} ${H}`, role: "img", tabindex: "0",
    "aria-label": `Evolução em ${nomeMes(mes)}: ${fmt(acum[hoje])} de ${descrever(meta.valor, meta.tipo)} até o dia ${hoje}. `
      + "Use as setas para ver cada dia.",
  });

  for (let v = 0; v <= ymax + 1e-9; v += passo) {
    svg.append(sv("line", { x1: M.e, x2: W - M.d, y1: y(v), y2: y(v), stroke: "var(--grade)", "stroke-width": 1 }));
    svg.append(sv("text", { x: M.e - 7, y: y(v) + 3.5, "text-anchor": "end", fill: "var(--suave)",
      "font-size": 10, style: "font-variant-numeric: tabular-nums" }, fmtNum(v)));
  }
  const marcas = [1, 8, 15, 22, n];
  const mesCurto = nomeMes(mes).slice(0, 3);
  for (const d of marcas) {
    svg.append(sv("text", { x: x(d), y: H - 7, "text-anchor": d === n ? "end" : "middle", fill: "var(--suave)",
      "font-size": 10 }, d === 1 ? `1 ${mesCurto}` : String(d)));
  }

  // Ritmo para bater a meta (linha de referência, tracejada)
  svg.append(sv("line", { x1: x(0), y1: y(0), x2: x(n), y2: y(meta.valor),
    stroke: "var(--meta-linha)", "stroke-width": 2, "stroke-dasharray": "5 5", "stroke-linecap": "round" }));
  svg.append(sv("text", { x: x(n), y: y(meta.valor) - 8, "text-anchor": "end", fill: "var(--suave)",
    "font-size": 10.5, "font-weight": 700 }, `Meta ${fmtNum(meta.valor)}`));

  // Realizado (acumulado até hoje)
  const pts = [];
  for (let d = 0; d <= hoje; d++) pts.push(`${x(d).toFixed(1)},${y(acum[d]).toFixed(1)}`);
  svg.append(sv("path", { d: `M${pts.join("L")}L${x(hoje).toFixed(1)},${y(0)}L${x(0)},${y(0)}Z`,
    fill: "var(--tipo, var(--amarelo))", "fill-opacity": 0.12 }));
  svg.append(sv("polyline", { points: pts.join(" "), fill: "none", stroke: "var(--tipo, var(--amarelo))",
    "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
  const fx = x(hoje), fy = y(acum[hoje]);
  svg.append(sv("circle", { cx: fx, cy: fy, r: 4.5, fill: "var(--tipo, var(--amarelo))", stroke: "#231f20", "stroke-width": 2 }));
  // Valor de hoje: abaixo do ponto quando a linha da meta passa por cima (atrasado), senão acima
  const atrasado = acum[hoje] < (meta.valor * hoje) / n;
  const direita = fx > W - 60;
  svg.append(sv("text", { x: direita ? fx - 9 : fx + 9, y: atrasado ? fy + 19 : fy - 10,
    "text-anchor": direita ? "end" : "start", fill: "var(--texto)", "font-size": 12, "font-weight": 800 },
  fmt(acum[hoje])));

  // Camada de leitura: linha vertical que acompanha o dedo/mouse + caixa com os valores
  const guia = sv("line", { y1: M.t, y2: M.t + ih, stroke: "rgba(255,255,255,.35)", "stroke-width": 1, visibility: "hidden" });
  const ponto = sv("circle", { r: 4.5, fill: "var(--tipo, var(--amarelo))", stroke: "#231f20", "stroke-width": 2, visibility: "hidden" });
  svg.append(guia, ponto);
  const dica = el("div", { class: "dica", hidden: true });
  let diaAtivo = null;

  function mostrarDia(d) {
    d = Math.max(1, Math.min(n, d));
    diaAtivo = d;
    guia.setAttribute("x1", x(d)); guia.setAttribute("x2", x(d));
    guia.setAttribute("visibility", "visible");
    const ideal = (meta.valor * d) / n;
    const linhas = [el("div", { class: "dica-titulo", text: `${d} de ${nomeMes(mes)}` })];
    if (d <= hoje) {
      ponto.setAttribute("cx", x(d)); ponto.setAttribute("cy", y(acum[d]));
      ponto.setAttribute("visibility", "visible");
      linhas.push(el("div", { class: "dica-linha" }, el("i", { class: "chave chave-real" }),
        el("strong", { text: fmt(acum[d]) }), el("span", { text: `${unidade(acum[d], meta.tipo)} realizado` })));
    } else {
      ponto.setAttribute("visibility", "hidden");
    }
    const idealR = Math.round(ideal * 10) / 10;
    linhas.push(el("div", { class: "dica-linha" }, el("i", { class: "chave chave-meta" }),
      el("strong", { text: fmt(idealR) }), el("span", { text: `${unidade(idealR, meta.tipo)} no ritmo da meta` })));
    dica.replaceChildren(...linhas);
    dica.hidden = false;
    const larg = cont.clientWidth, esc = larg / W;
    const topo = Math.min(y(d <= hoje ? acum[d] : ideal), y(ideal)) * esc;
    const caixa = dica.offsetWidth;
    let esq = x(d) * esc + 12;
    if (esq + caixa > larg) esq = x(d) * esc - caixa - 12;
    dica.style.left = `${Math.max(0, esq)}px`;
    dica.style.top = `${Math.max(0, topo - 20)}px`;
  }
  function esconder() {
    diaAtivo = null;
    dica.hidden = true;
    guia.setAttribute("visibility", "hidden");
    ponto.setAttribute("visibility", "hidden");
  }
  function diaDoPonteiro(e) {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    return Math.round(((px - M.e) / iw) * n);
  }
  svg.addEventListener("pointermove", (e) => mostrarDia(diaDoPonteiro(e)));
  svg.addEventListener("pointerdown", (e) => mostrarDia(diaDoPonteiro(e)));
  svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") esconder(); });
  // Foco pelo teclado (Tab) mostra o dia de hoje; no toque, vale o dia tocado
  svg.addEventListener("focus", () => { if (svg.matches(":focus-visible")) mostrarDia(hoje); });
  svg.addEventListener("blur", esconder);
  cont.esconderDica = esconder;
  svg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      mostrarDia((diaAtivo || hoje) + (e.key === "ArrowRight" ? 1 : -1));
    } else if (e.key === "Escape") esconder();
  });
  cont.replaceChildren(svg, dica);
}
// Toque fora do gráfico esconde a caixa de valores (no celular ela fica até tocar fora)
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".grafico")) document.querySelectorAll(".grafico").forEach((g) => g.esconderDica && g.esconderDica());
});

// ---------- Desempenho: totais do ano, médias por semana e gráficos por mês ----------
const diasEntre = (ini, fim) => Math.round((Date.parse(fim) - Date.parse(ini)) / 86400000) + 1;   // conta os dois
// Semanas do período (com fração); a primeira semana conta inteira, para a média não sair inflada
const semanasEntre = (ini, fim) => Math.max(1, diasEntre(ini, fim) / 7);

function mostrarDesempenho(eu) {
  $("des-cta").hidden = !!eu;
  $("des-dados").hidden = !eu;
  if (!eu) return;
  const hoje = hojeISO();
  const ano = hoje.slice(0, 4);
  const ini = `${ano}-01-01` < inicioRanking() ? inicioRanking() : `${ano}-01-01`;
  const doAno = (eu.corridas || []).filter(([data]) => data.startsWith(ano));
  const treinos = doAno.length;
  const km = doAno.reduce((soma, c) => soma + c[2], 0);
  const semanas = semanasEntre(ini, hoje);

  $("des-periodo").textContent = `De ${dataBR(ini)} até hoje`;
  $("des-treinos").textContent = treinos.toLocaleString("pt-BR");
  $("des-treinos-rot").textContent = `${treinos === 1 ? "treino" : "treinos"} em ${ano}`;
  $("des-km").textContent = fmtKm(km);
  $("des-km-rot").textContent = `km em ${ano}`;
  $("des-med-treinos").textContent = fmtKm(treinos / semanas);
  $("des-med-km").textContent = fmtKm(km / semanas);
  $("des-nota").textContent = "As médias contam todas as semanas do período, inclusive as sem treino.";

  const meses = resumoPorMes(eu, hoje);
  for (const tipo of TIPOS) {
    desenharBarras($(`des-graf-${tipo}`), meses, tipo);
    $(`des-tab-${tipo}`).replaceChildren(...meses.filter((m) => !m.futuro).reverse().map((m) =>
      el("tr", {}, el("td", { text: cap(nomeMes(m.mes, true)) }),
        el("td", { text: fmtValor(m[tipo], tipo) }),
        el("td", { text: fmtKm(m[tipo] / m.semanas) }))));
  }
}

// Um item por mês desde o início do ranking: no máximo os últimos 12. No começo, completa
// com os próximos meses (futuro: true) até 6, para o gráfico não ficar com uma barra só.
function resumoPorMes(eu, hoje) {
  const atual = hoje.slice(0, 7);
  const meses = [];
  for (let m = mesInicio(); m <= atual; m = somarMes(m, 1)) meses.push(m);
  const mostrados = meses.slice(-12);
  while (mostrados.length < 6) mostrados.push(somarMes(mostrados[mostrados.length - 1] || atual, 1));
  return mostrados.map((mes) => {
    const corridas = (eu.corridas || []).filter(([data]) => data.startsWith(mes));
    const primeiro = `${mes}-01` < inicioRanking() ? inicioRanking() : `${mes}-01`;
    const ultimo = mes === atual ? hoje : `${mes}-${String(diasNoMes(mes)).padStart(2, "0")}`;
    return {
      mes, atual: mes === atual, futuro: mes > atual,
      treinos: corridas.length, km: corridas.reduce((soma, c) => soma + c[2], 0),
      semanas: semanasEntre(primeiro, ultimo),
    };
  });
}

function desenharBarras(cont, meses, tipo) {
  const W = 320, H = 178, M = { e: 4, d: 4, t: 24, b: 34 };
  const iw = W - M.e - M.d, ih = H - M.t - M.b, base = M.t + ih;
  const passo = iw / meses.length;
  const larg = Math.min(24, passo * 0.62);
  const maior = Math.max(...meses.map((m) => m[tipo]), 1);
  const cx = (i) => M.e + passo * (i + 0.5);
  const alt = (v) => (v / maior) * ih;
  const passados = meses.filter((m) => !m.futuro);
  const nome = tipo === "km" ? "Km" : "Treinos";

  const svg = sv("svg", {
    viewBox: `0 0 ${W} ${H}`, role: "img", tabindex: "0",
    "aria-label": `${nome} por mês. ${passados.map((m) => `${cap(nomeMes(m.mes, true))}: ${fmtValor(m[tipo], tipo)}`).join("; ")}. `
      + "Use as setas para ver cada mês.",
  });
  const faixa = sv("rect", { y: M.t - 20, width: passo, height: ih + 20, rx: 8, fill: "rgba(255,255,255,.06)", visibility: "hidden" });
  svg.append(faixa, sv("line", { x1: M.e, x2: W - M.d, y1: base, y2: base, stroke: "var(--grade)", "stroke-width": 1 }));

  meses.forEach((m, i) => {
    const h = alt(m[tipo]);
    if (h > 0) {
      // Topo arredondado e base reta, apoiada na linha
      const r = Math.min(4, h), x0 = cx(i) - larg / 2, x1 = x0 + larg, y0 = base - h;
      svg.append(sv("path", {
        d: `M${x0},${base}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x1 - r}Q${x1},${y0} ${x1},${y0 + r}V${base}Z`,
        fill: "var(--tipo)",
      }));
    }
    if (!m.futuro) {
      // Valor em cima da barra; km sem casa decimal para caber (o toque mostra o valor exato)
      svg.append(sv("text", { x: cx(i), y: base - h - 7, "text-anchor": "middle",
        fill: m[tipo] ? "var(--texto)" : "var(--suave)", "font-size": meses.length > 9 ? 10 : 12, "font-weight": 800,
        style: "font-variant-numeric: tabular-nums" }, Math.round(m[tipo]).toLocaleString("pt-BR")));
    }
    svg.append(sv("text", { x: cx(i), y: base + 15, "text-anchor": "middle", "font-size": 10.5,
      "font-weight": m.atual ? 800 : 500, fill: m.atual ? "var(--texto)" : m.futuro ? "var(--apagado)" : "var(--suave)" },
    nomeMes(m.mes).slice(0, 3)));
    // O ano aparece no primeiro mês e em cada janeiro
    if (i === 0 || m.mes.endsWith("-01")) {
      svg.append(sv("text", { x: cx(i), y: base + 28, "text-anchor": "middle", "font-size": 9.5,
        fill: m.futuro ? "var(--apagado)" : "var(--suave)" }, m.mes.slice(0, 4)));
    }
  });

  // Toque, mouse ou setas mostram os valores exatos do mês
  const dica = el("div", { class: "dica", hidden: true });
  let ativo = null;
  function mostrarMes(i) {
    i = Math.max(0, Math.min(passados.length - 1, i));
    ativo = i;
    const m = meses[i];
    faixa.setAttribute("x", cx(i) - passo / 2);
    faixa.setAttribute("visibility", "visible");
    dica.replaceChildren(
      el("div", { class: "dica-titulo", text: `${cap(nomeMes(m.mes, true))}${m.atual ? " (até hoje)" : ""}` }),
      el("div", { class: "dica-linha" }, el("strong", { text: fmtValor(m[tipo], tipo) }), el("span", { text: unidade(m[tipo], tipo) })),
      el("div", { class: "dica-linha" }, el("strong", { text: fmtKm(m[tipo] / m.semanas) }),
        el("span", { text: `${tipo === "km" ? "km" : "treinos"} por semana` })));
    dica.hidden = false;
    const esc = cont.clientWidth / W, caixa = dica.offsetWidth;
    let esq = (cx(i) + passo / 2) * esc + 6;
    if (esq + caixa > cont.clientWidth) esq = (cx(i) - passo / 2) * esc - caixa - 6;
    dica.style.left = `${Math.max(0, esq)}px`;
    dica.style.top = "0px";
  }
  function esconder() {
    ativo = null;
    dica.hidden = true;
    faixa.setAttribute("visibility", "hidden");
  }
  const noPonteiro = (e) => {
    const r = svg.getBoundingClientRect();
    const i = Math.floor((((e.clientX - r.left) / r.width) * W - M.e) / passo);
    if (i >= 0 && i < passados.length) mostrarMes(i); else esconder();
  };
  svg.addEventListener("pointermove", noPonteiro);
  svg.addEventListener("pointerdown", noPonteiro);
  svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") esconder(); });
  svg.addEventListener("focus", () => { if (svg.matches(":focus-visible")) mostrarMes(passados.length - 1); });
  svg.addEventListener("blur", esconder);
  svg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      mostrarMes((ativo === null ? passados.length - 1 : ativo) + (e.key === "ArrowRight" ? 1 : -1));
    } else if (e.key === "Escape") esconder();
  });
  cont.esconderDica = esconder;
  cont.replaceChildren(svg, dica);
}

// ---------- Conquistas ----------
const SELOS = {
  treinos: [
    [1, "Primeira corrida"], [5, "Aquecendo"], [10, "Pegando ritmo"], [20, "Constância"],
    [30, "Disciplina"], [50, "Meio centenário"], [75, "Imparável"], [100, "Centenário"],
    [150, "Elite"], [200, "Lenda"], [250, "Inabalável"], [300, "Hall da fama"],
  ],
  km: [
    [10, "Primeiros 10 km"], [21, "Meia maratona"], [42, "Maratona"], [75, "Ultra"],
    [100, "Centena"], [200, "Estradeiro"], [300, "Desbravador"], [500, "Meio milhar"],
    [750, "Incansável"], [1000, "Mil km"], [1500, "Lendário"], [2000, "Sem limites"],
  ],
};
// Cores vivas dos selos conquistados: [base, brilho, cor do número]
const CORES = [
  ["#ffcc2a", "#ffe58a", "#1a1617"], ["#ff9f1c", "#ffc978", "#1a1617"], ["#ff6b35", "#ffa47f", "#1a1617"],
  ["#f43f5e", "#ff8da0", "#ffffff"], ["#ec4899", "#f7a2cf", "#ffffff"], ["#c026d3", "#e58cf0", "#ffffff"],
  ["#8b5cf6", "#c0a6ff", "#ffffff"], ["#4f6bff", "#a0b0ff", "#ffffff"], ["#0ea5e9", "#7dd6fb", "#1a1617"],
  ["#14b8a6", "#7ae7d9", "#1a1617"], ["#22c55e", "#8ceab0", "#1a1617"], ["#a3e635", "#d4f59a", "#1a1617"],
];

document.querySelectorAll("[data-trilha]").forEach((b) => b.addEventListener("click", () => {
  trilhaAtual = b.dataset.trilha;
  gravar(CHAVE_TRILHA, trilhaAtual);
  mostrar();
}));

function mostrarConquistas(eu) {
  const tipo = trilhaAtual;
  document.querySelectorAll("[data-trilha]").forEach((b) =>
    b.setAttribute("aria-selected", String(b.dataset.trilha === tipo)));
  $("trilha").setAttribute("aria-labelledby", `aba-${tipo}`);

  const valor = eu ? (tipo === "km" ? eu.km : eu.treinos) : 0;
  const selos = SELOS[tipo];
  const feitos = selos.filter(([v]) => valor >= v).length;
  const nomeTipo = tipo === "km" ? "quilômetros" : "treinos";
  $("conq-cta").hidden = !!eu;
  $("conq-periodo").textContent = `Acumulado de ${nomeMes(mesInicio(), true)} até hoje`;
  $("conq-resumo").textContent = eu
    ? `Você conquistou ${feitos} de ${selos.length} selos de ${nomeTipo}. Os selos somam todos os seus treinos desde ${dataBR(inicioRanking())}.`
    : "Entre com seu nome para ver quais selos você já conquistou.";

  const idxProx = selos.findIndex(([v]) => valor < v);
  const card = $("conq-proximo");
  card.hidden = !eu;
  card.className = `card proximo t-${tipo}`;
  $("trilha").className = `trilha t-${tipo}`;
  if (eu) {
    if (idxProx < 0) {
      card.replaceChildren(el("div", { class: "proximo-icone" }, icone(ICONES.trofeu)),
        el("span", { class: "proximo-rotulo", text: "Trilha completa" }),
        el("span", { class: "proximo-titulo", text: `Você conquistou todos os selos de ${nomeTipo}!` }));
    } else {
      const [alvo, nome] = selos[idxProx];
      const falta = alvo - valor;
      const fill = el("span");
      fill.style.width = `${Math.min(100, (valor / alvo) * 100)}%`;
      card.replaceChildren(
        el("div", { class: "proximo-icone" }, icone(ICONES.medalha)),
        el("span", { class: "proximo-rotulo", text: "Próximo selo" }),
        el("span", { class: "proximo-titulo", text: `${fmtNum(alvo)} ${unidade(alvo, tipo)} · ${nome}` }),
        el("div", { class: "barra", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(alvo),
          "aria-valuenow": String(valor), "aria-label": "Progresso até o próximo selo" }, fill),
        el("p", { class: "proximo-texto",
          text: `${fmtValor(valor, tipo)} de ${fmtNum(alvo)} · faltam ${fmtValor(falta, tipo)} ${unidade(falta, tipo)}` }));
    }
  }

  desenharTrilha($("trilha"), selos, valor, tipo, eu ? idxProx : -1);
  $("trilha-lista").replaceChildren(...selos.map(([v, nome]) =>
    el("li", { text: `${fmtNum(v)} ${unidade(v, tipo)}, ${nome}: ${valor >= v ? "conquistado" : "ainda não conquistado"}` })));
}

function desenharTrilha(cont, selos, valor, tipo, idxProx) {
  const W = 360, ESP = 132, TOPO = 66;
  const DESVIO = [0, 86, 0, -86];
  const pos = selos.map((_, i) => [W / 2 + DESVIO[i % 4], TOPO + i * ESP]);
  const H = TOPO + (selos.length - 1) * ESP + 96;
  const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" });

  const defs = sv("defs");
  defs.innerHTML =
    '<filter id="fosco" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/>'
    + '<feComponentTransfer><feFuncR type="linear" slope=".42" intercept=".06"/><feFuncG type="linear" slope=".42" intercept=".06"/>'
    + '<feFuncB type="linear" slope=".42" intercept=".06"/></feComponentTransfer></filter>'
    + '<filter id="sombra" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000" flood-opacity=".45"/></filter>';
  selos.forEach((_, i) => {
    const [base, brilho] = CORES[i % CORES.length];
    defs.insertAdjacentHTML("beforeend",
      `<radialGradient id="g-${tipo}-${i}" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="${brilho}"/><stop offset="1" stop-color="${base}"/></radialGradient>`);
  });
  svg.append(defs);

  // Caminho: curvas entre os selos; a parte já percorrida fica amarela
  const curva = (a, b) => [a, [a[0], a[1] + ESP * 0.55], [b[0], b[1] - ESP * 0.55], b];
  const ponto = (c, t) => {   // ponto da curva de Bézier e as duas metades (de Casteljau)
    const l = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const [p0, p1, p2, p3] = c;
    const a = l(p0, p1), b = l(p1, p2), d = l(p2, p3), e = l(a, b), f = l(b, d), g = l(e, f);
    return [p0, a, e, g];
  };
  const caminho = (c) => `M${c[0]}C${c[1]} ${c[2]} ${c[3]}`;
  for (let i = 0; i < selos.length - 1; i++) {
    const c = curva(pos[i], pos[i + 1]);
    svg.append(sv("path", { d: caminho(c), fill: "none", stroke: "#3a3435", "stroke-width": 7,
      "stroke-linecap": "round", "stroke-dasharray": "1 13" }));
    const ini = selos[i][0], fim = selos[i + 1][0];
    if (valor > ini) {
      const t = Math.min(1, (valor - ini) / (fim - ini));
      svg.append(sv("path", { d: caminho(t >= 1 ? c : ponto(c, t)), fill: "none", stroke: "var(--tipo, var(--amarelo))",
        "stroke-width": 7, "stroke-linecap": "round" }));
    }
  }

  selos.forEach(([v, nome], i) => {
    const [cx, cy] = pos[i];
    const ganho = valor >= v;
    const [, , corTexto] = CORES[i % CORES.length];
    const g = sv("g", { transform: `translate(${cx} ${cy})`, class: i === idxProx ? "selo-proximo" : null });
    if (i === idxProx) {
      g.append(sv("circle", { class: "anel", r: 45, fill: "none", stroke: "var(--tipo, var(--amarelo))", "stroke-width": 2,
        "stroke-dasharray": "6 6", opacity: 0.8 }));
    }
    const medalha = sv("g", { filter: ganho ? "url(#sombra)" : "url(#fosco)", opacity: ganho ? 1 : 0.9 });
    const fita = (s) => {
      const d = `M${s * 10} 22 L${s * 22} 56 L${s * 13} 51 L${s * 6} 60 L${s * -2} 28 Z`;
      return sv("g", {}, sv("path", { d, fill: CORES[i % CORES.length][0] }),
        sv("path", { d, fill: "#000", "fill-opacity": 0.25 }));
    };
    medalha.append(fita(-1), fita(1),
      sv("circle", { r: 36, fill: `url(#g-${tipo}-${i})` }),
      sv("circle", { r: 29.5, fill: "none", stroke: corTexto === "#ffffff" ? "rgba(255,255,255,.5)" : "rgba(26,22,23,.22)",
        "stroke-width": 1.6 }),
      sv("text", { y: 5, "text-anchor": "middle", fill: corTexto, "font-size": String(v).length >= 4 ? 17 : String(v).length === 3 ? 20 : 24,
        "font-weight": 900, "letter-spacing": "-0.5" }, fmtNum(v)),
      sv("text", { y: 18, "text-anchor": "middle", fill: corTexto, "font-size": 7.5, "font-weight": 800,
        "letter-spacing": 1.2 }, tipo === "km" ? "KM" : v === 1 ? "TREINO" : "TREINOS"));
    g.append(medalha);
    if (!ganho) {
      const cadeado = sv("g", { transform: "translate(25 -25)" });
      cadeado.append(sv("circle", { r: 11, fill: "#2a2526", stroke: "var(--fundo)", "stroke-width": 2.5 }),
        sv("rect", { x: -4.5, y: -1.5, width: 9, height: 7, rx: 1.5, fill: "#8a8381" }),
        sv("path", { d: "M-2.6 -1.5v-2.2a2.6 2.6 0 0 1 5.2 0v2.2", fill: "none", stroke: "#8a8381", "stroke-width": 1.6 }));
      g.append(cadeado);
    }
    g.append(sv("text", { y: 77, "text-anchor": "middle", fill: ganho ? "var(--texto)" : "var(--apagado)",
      "font-size": 12.5, "font-weight": 750, stroke: "var(--fundo)", "stroke-width": 5,
      "stroke-linejoin": "round", "paint-order": "stroke" }, nome));
    svg.append(g);
  });
  cont.replaceChildren(svg);
}

// ---------- Ranking ----------
// Início do ranking (regras.py) e meses que já existem, do mais recente ao mais antigo
const inicioRanking = () => (dados && (dados.inicio_ranking || dados.inicio)) || hojeISO();
const mesInicio = () => inicioRanking().slice(0, 7);
function mesesDisponiveis() {
  const lista = [];
  for (let m = mesAtual(); m >= mesInicio() && lista.length < 120; m = somarMes(m, -1)) lista.push(m);
  return lista.length ? lista : [mesAtual()];
}

// Treinos e km de uma lista de dias (cada dia com corrida que contou = 1 treino)
function somarDias(dias) {
  let treinos = 0, km = 0;
  for (const [, cs] of dias) {
    const contam = cs.filter((c) => c[2]);
    if (contam.length) { treinos += 1; km += contam.reduce((s, c) => s + c[1], 0); }
  }
  return { treinos, km };
}

// Ranking dos meses escolhidos: cada atleta com só os dias desses meses, já com posição
function rankingDe(meses) {
  const sel = new Set(meses);
  const lista = [];
  for (const a of dados.atletas) {
    const dias = diasDe(a).filter(([data]) => sel.has(data.slice(0, 7)));
    const { treinos, km } = somarDias(dias);
    if (treinos) lista.push({ ...a, dias, treinos, km, posicao: 0 });
  }
  lista.sort((x, y) => y.treinos - x.treinos || semAcento(x.nome).localeCompare(semAcento(y.nome)));
  let posicao = 0, anterior = null;
  for (const x of lista) {
    // Empates ficam na mesma posição, sem pular números (1, 2, 2, 3...)
    if (x.treinos !== anterior) { posicao += 1; anterior = x.treinos; }
    x.posicao = posicao;
  }
  return lista;
}

// "dezembro", "dezembro a fevereiro", "dezembro, janeiro e março" (ano só se não for o atual)
function nomePeriodo(meses) {
  const ano = mesAtual().slice(0, 4);
  const nome = (m) => nomeMes(m, m.slice(0, 4) !== ano);
  if (meses.length === 1) return nome(meses[0]);
  const seguidos = meses.every((m, i) => !i || somarMes(meses[i - 1], 1) === m);
  if (seguidos) return `${nome(meses[0])} a ${nome(meses[meses.length - 1])}`;
  const nomes = meses.map(nome);
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

function mesesEscolhidos() {
  const disp = mesesDisponiveis();
  mesesRanking = mesesRanking.filter((m) => disp.includes(m));
  if (!mesesRanking.length) mesesRanking = [disp[0]];
  return [...mesesRanking].sort();
}

function trocarMeses(novos) {
  mesesRanking = novos;
  abertos.clear();
  grupoAberto = null;
  mostrar();
}

function montarMeses() {
  const disp = mesesDisponiveis();
  $("meses-bloco").hidden = disp.length < 2;
  if (disp.length < 2) return;
  const chips = disp.map((m) => {
    const marcado = mesesRanking.includes(m);
    const [ano, n] = m.split("-");
    return el("button", {
      type: "button", class: `mes-chip${m === mesAtual() ? " atual" : ""}`, "aria-pressed": String(marcado),
      "aria-label": `${cap(nomeMes(m, true))}${m === mesAtual() ? " (mês atual)" : ""}`,
      onclick: () => {
        if (marcado && mesesRanking.length === 1) { aviso("Deixe pelo menos um mês marcado"); return; }
        trocarMeses(marcado ? mesesRanking.filter((x) => x !== m) : [...mesesRanking, m]);
      },
    }, el("span", { text: cap(MESES[Number(n) - 1].slice(0, 3)) }), el("small", { text: ano }));
  });
  const todos = disp.every((m) => mesesRanking.includes(m));
  chips.push(el("button", {
    type: "button", class: "mes-chip todos", "aria-pressed": String(todos),
    onclick: () => trocarMeses(todos ? [mesAtual()] : [...disp]),
  }, el("span", { text: "Todos" }), el("small", { text: "os meses" })));
  $("meses-ranking").replaceChildren(...chips);
}

function mostrarRanking(eu) {
  const meses = mesesEscolhidos();
  const ranqueados = rankingDe(meses);
  const periodo = nomePeriodo(meses);
  $("t-rank").textContent = `Ranking de ${periodo}`;
  const ini = `${meses[0]}-01` < inicioRanking() ? inicioRanking() : `${meses[0]}-01`;
  const ultimo = meses[meses.length - 1];
  const ate = ultimo === mesAtual() ? "até hoje" : `a ${dataBR(`${ultimo}-${String(diasNoMes(ultimo)).padStart(2, "0")}`)}`;
  $("periodo").textContent = `De ${dataBR(ini)} ${ate} · ${ranqueados.length} ${ranqueados.length === 1 ? "atleta" : "atletas"}`;
  montarMeses();
  $("atualizado-ranking").textContent = textoAtualizado();
  $("ver-minha").hidden = !(eu && ranqueados.some((x) => x.id === eu.id));

  // Totais de toda a assessoria no período, pelas regras do ranking
  let totTreinos = 0, totKm = 0;
  for (const x of ranqueados) { totTreinos += x.treinos; totKm += x.km; }
  $("tot-treinos").textContent = totTreinos.toLocaleString("pt-BR");
  $("tot-km").textContent = fmtKm(totKm);
  montarPodio(ranqueados, eu);
  montarLista(ranqueados, eu, periodo);
}

const textoTreinos = (n) => `${n} ${n === 1 ? "treino" : "treinos"}`;

function montarPodio(ranqueados, eu) {
  const grupos = { 1: [], 2: [], 3: [] };
  for (const a of ranqueados) if (grupos[a.posicao]) grupos[a.posicao].push(a);
  if (grupoAberto && grupos[grupoAberto].length < 2) grupoAberto = null;

  const degraus = [2, 1, 3].map((p) => {
    const g = grupos[p];
    const souEu = eu && g.some((a) => a.id === eu.id);
    let pessoa;
    if (!g.length) {
      pessoa = el("div", { class: "podio-pessoa" },
        el("span", { class: "podio-avatar vazio", text: "–" }),
        el("span", { class: "podio-nome", text: "Ninguém ainda" }));
    } else if (g.length === 1) {
      const a = g[0];
      pessoa = el("div", { class: "podio-pessoa" },
        el("span", { class: "podio-avatar" }, rosto(a)),
        el("span", { class: "podio-nome" }, a.nome, souEu ? el("span", { class: "voce", text: "Você" }) : null));
    } else {
      const avatar = el("span", { class: "podio-avatar" }, icone(ICONES.grupo),
        el("span", { class: "grupo-conta", text: String(g.length) }));
      pessoa = el("button", {
        class: "podio-pessoa", type: "button", "aria-expanded": String(grupoAberto === p), "aria-controls": "podio-grupo",
        onclick: () => { grupoAberto = grupoAberto === p ? null : p; mostrar(); },
      }, avatar, el("span", { class: "podio-nome" }, `${g.length} atletas`,
        souEu ? el("span", { class: "voce", text: "Você" }) : null));
    }
    let coroa = null;
    if (p === 1 && g.length) {
      coroa = icone(ICONES.coroa, "0 0 26 14");
      coroa.classList.add("coroa");
    }
    return el("div", { class: `degrau d${p}` },
      coroa,
      pessoa,
      el("span", { class: "podio-valor", text: g.length ? textoTreinos(g[0].treinos) : "" }),
      el("div", { class: "bloco", text: `${p}º` }));
  });
  $("podio").replaceChildren(...degraus);

  const painel = $("podio-grupo");
  painel.hidden = !grupoAberto;
  if (grupoAberto) {
    const g = grupos[grupoAberto];
    painel.replaceChildren(
      el("h3", { text: `${grupoAberto}º lugar · ${g.length} atletas empatados com ${textoTreinos(g[0].treinos)}` }),
      el("ul", { class: "chips" }, ...g.map((a) =>
        el("li", { class: eu && a.id === eu.id ? "eu" : null, text: a.nome }))));
  }
}

function montarLista(ranqueados, eu, periodo) {
  const comFotos = Object.keys(fotos).length > 0;
  const itens = ranqueados.map((a) => {
    const souEu = eu && a.id === eu.id;
    const aberto = abertos.has(a.id);
    const li = el("li", { class: [souEu ? "eu" : "", a.posicao <= 3 ? `p${a.posicao}` : ""].join(" ").trim() || null,
      "data-id": a.id });
    const idDetalhe = `det-${a.id}`;
    const botao = el("button", { class: "linha", type: "button", "aria-expanded": String(aberto), "aria-controls": idDetalhe },
      el("span", { class: "pos", text: `${a.posicao}º` }),
      comFotos ? el("span", { class: "mini-avatar", "aria-hidden": "true" }, rosto(a)) : null,
      el("span", { class: "nome" }, a.nome, souEu ? el("span", { class: "voce", text: "Você" }) : null),
      el("span", { class: "total" }, el("strong", { text: String(a.treinos) }), a.treinos === 1 ? "treino" : "treinos"),
      icone(ICONES.seta));
    botao.querySelector("svg").classList.add("seta");
    const detalhe = el("div", { class: "detalhe", id: idDetalhe, hidden: !aberto });
    if (aberto) preencherDetalhe(detalhe, a);
    botao.addEventListener("click", () => {
      const abrir = !abertos.has(a.id);
      if (abrir) { abertos.add(a.id); preencherDetalhe(detalhe, a); } else abertos.delete(a.id);
      botao.setAttribute("aria-expanded", String(abrir));
      detalhe.hidden = !abrir;
    });
    li.append(botao, detalhe);
    return li;
  });
  $("lista").replaceChildren(...itens);
  if (!itens.length) $("lista").append(el("li", { class: "vazio" }, el("p", { class: "estado", text: `Ainda não há treinos em ${periodo}.` })));
}

// Dias com corrida: [data, [[hora, km, 1 se contou / 0 se não]]], do mais recente.
// (ranking.json antigo, sem "dias": monta a partir de "corridas")
function diasDe(a) {
  return a.dias || (a.corridas || []).map(([data, hora, km]) => [data, [[hora, km, 1]]]);
}

function linhaDia([data, corridas]) {
  const contam = corridas.filter((c) => c[2]);
  const conta = contam.length > 0;
  const km = (conta ? contam : corridas).reduce((soma, c) => soma + c[1], 0);
  const varias = corridas.length > 1;
  const partes = [el("div", { class: "dt-cab" },
    el("span", { class: "dia", text: `${cap(diaSemana(data))}, ${dataBR(data).slice(0, 5)}` }),
    el("span", { class: "dt-hora", text: varias ? `${corridas.length} corridas` : corridas[0][0] }),
    el("span", { class: "km", text: `${fmtKm(km)} km` }))];
  if (varias) {
    partes.push(el("ul", { class: "dt-corridas" }, ...corridas.map(([hora, k, c]) =>
      el("li", { class: c ? null : "fora" },
        el("span", { class: "dt-h", text: hora || "—" }),
        c ? null : el("span", { class: "tag-fora", text: "não contou" }),
        el("span", { class: "km", text: `${fmtKm(k)} km` })))));
  }
  if (!conta) {
    partes.push(el("p", { class: "dt-motivo", text: "Não contou: menos de 3 km e o dia somou menos de 5 km." }));
  }
  return el("div", { class: `dia-treino${conta ? "" : " fora"}` }, ...partes);
}

function preencherDetalhe(detalhe, a, limite = 15) {
  const dias = diasDe(a);
  const linhas = dias.slice(0, limite).map(linhaDia);
  if (!dias.length) linhas.push(el("p", { class: "dt-motivo", text: "Nenhuma corrida registrada ainda." }));
  if (dias.length > limite) {
    linhas.push(el("button", { class: "link mais", type: "button", text: `Mostrar todos os dias (${dias.length})`,
      onclick: () => preencherDetalhe(detalhe, a, Infinity) }));
  }
  detalhe.replaceChildren(...linhas);
}

$("ver-minha").addEventListener("click", () => {
  const eu = atletaEscolhido();
  const li = eu && document.querySelector(`#lista li[data-id="${eu.id}"]`);
  if (!li) return;
  li.scrollIntoView({ behavior: "smooth", block: "center" });
  li.classList.remove("piscar");
  void li.offsetWidth;
  li.classList.add("piscar");
});

// ---------- Dados ----------
async function carregar() {
  try {
    const resp = await fetch(`ranking.json?t=${Date.now()}`, { cache: "no-store" });
    if (!resp.ok) throw new Error(resp.status);
    dados = await resp.json();
    mostrar();
  } catch (erro) {
    if (!dados) {
      $("estado").hidden = false;
      $("estado").textContent = "Não foi possível carregar o ranking. Verifique sua conexão e tente de novo.";
    }
  }
}

carregar().then(() => {
  sincronizar();
});
// Ao voltar para o app (ele pode ficar aberto em segundo plano), busca o ranking de novo
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && $("tela-escolha").hidden) carregar();
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

// ---------- Instalação: Android/Chrome oferece o botão; iPhone mostra a dica do Safari ----------
const instalado = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let pedidoInstalacao = null;
window.addEventListener("beforeinstallprompt", (evento) => {
  evento.preventDefault();
  pedidoInstalacao = evento;
  $("instalar").hidden = false;
});
$("botao-instalar").addEventListener("click", async () => {
  $("instalar").hidden = true;
  if (!pedidoInstalacao) return;
  pedidoInstalacao.prompt();
  await pedidoInstalacao.userChoice;
  pedidoInstalacao = null;
});
window.addEventListener("appinstalled", () => { $("instalar").hidden = true; });

const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
if (ehIOS && !instalado && ler("dica-ios-fechada") !== "1") $("dica-ios").hidden = false;
$("fechar-dica").addEventListener("click", () => {
  $("dica-ios").hidden = true;
  gravar("dica-ios-fechada", "1");
});
